// Regras de negócio novas: lançamento com parcelas/divisão, cartão de crédito,
// gastos fixos, caçador de assinaturas, caixinhas e "quem me deve".
import type { SQLiteDatabase } from 'expo-sqlite';
import type { TipoTransacao } from '../constants/categorias';
import { datasDaFatura, mesDaFatura, somarMesesISO } from '../utils/fatura';
import { dataISO, mesAtual } from '../utils/formato';
import { normalizar } from '../utils/interpretar';
import { adicionarTransacao, obterAjustes, definirAjuste, type DadosTransacao, type Transacao } from './banco';

// ======================= Lançamento completo =======================

export type OpcoesLancamento = {
  parcelas?: number; // 1 = à vista
  dividirCom?: string[]; // nomes de quem vai te pagar uma parte
};

/**
 * Registra uma transação, opcionalmente parcelada e/ou dividida com outras pessoas.
 * Parcelado: cria N lançamentos, um por mês, com o valor dividido (centavos que sobram vão na 1ª).
 * Dividido: o gasto entra inteiro e cada pessoa fica devendo a parte dela.
 * Devolve o id do primeiro lançamento.
 */
export async function registrarLancamento(db: SQLiteDatabase, t: DadosTransacao, op: OpcoesLancamento = {}) {
  let primeiro = 0;
  await db.withTransactionAsync(async () => {
    primeiro = await lancarSemTransacao(db, t, op);
  });
  return primeiro;
}

/**
 * O mesmo que registrarLancamento, mas sem abrir transação: para quem já está dentro de uma
 * (o SQLite não aceita transação dentro de transação).
 */
export async function lancarSemTransacao(db: SQLiteDatabase, t: DadosTransacao, op: OpcoesLancamento = {}) {
  const parcelas = Math.max(1, Math.min(op.parcelas ?? 1, 48));
  let primeiro = 0;
  {
    if (parcelas === 1) {
      primeiro = (await adicionarTransacao(db, t)).lastInsertRowId;
    } else {
      const grupo = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const base = Math.floor(t.valorCentavos / parcelas);
      const sobra = t.valorCentavos - base * parcelas;
      for (let i = 0; i < parcelas; i++) {
        const r = await db.runAsync(
          `INSERT INTO transacoes (tipo, valor_centavos, categoria_id, conta_id, servico_id, data, comentario,
                                   parcela_grupo, parcela_num, parcela_total, evento_id, comprovante)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            t.tipo,
            base + (i === 0 ? sobra : 0),
            t.categoriaId,
            t.contaId,
            t.servicoId ?? null,
            somarMesesISO(t.data, i),
            t.comentario?.trim() || null,
            grupo,
            i + 1,
            parcelas,
            t.eventoId ?? null,
            i === 0 ? (t.comprovante ?? null) : null, // a foto fica na 1ª parcela
          ],
        );
        if (i === 0) primeiro = r.lastInsertRowId;
      }
    }

    const pessoas = (op.dividirCom ?? []).map((p) => p.trim()).filter(Boolean);
    if (pessoas.length && t.tipo === 'despesa') {
      const parte = Math.floor(t.valorCentavos / (pessoas.length + 1));
      for (const p of pessoas) {
        await db.runAsync(
          'INSERT INTO dividas (pessoa, valor_centavos, descricao, transacao_id, data) VALUES (?, ?, ?, ?, ?)',
          [p, parte, t.comentario?.trim() || null, primeiro, t.data],
        );
      }
    }
  }
  return primeiro;
}

export async function excluirParcelas(db: SQLiteDatabase, grupo: string) {
  await db.runAsync(
    'DELETE FROM dividas WHERE recebido = 0 AND transacao_id IN (SELECT id FROM transacoes WHERE parcela_grupo = ?)',
    [grupo],
  );
  return db.runAsync('DELETE FROM transacoes WHERE parcela_grupo = ?', [grupo]);
}

// ======================= Transferências e cartão =======================

export function transferir(
  db: SQLiteDatabase,
  t: { de: number; para: number; valorCentavos: number; data: string; fatura?: string; descricao?: string },
) {
  return db.runAsync(
    'INSERT INTO transferencias (de_conta_id, para_conta_id, valor_centavos, data, fatura, descricao) VALUES (?, ?, ?, ?, ?, ?)',
    [t.de, t.para, t.valorCentavos, t.data, t.fatura ?? null, t.descricao ?? null],
  );
}

export type Fatura = {
  mes: string; // AAAA-MM do vencimento
  total: number; // compras − estornos
  pago: number;
  transacoes: Transacao[];
};

/** Agrupa as compras do cartão por fatura. */
export async function faturasDoCartao(
  db: SQLiteDatabase,
  cartao: { id: number; dia_fechamento: number; dia_vencimento: number },
): Promise<Fatura[]> {
  const transacoes = await db.getAllAsync<Transacao>(
    `SELECT t.*, c.nome AS categoria_nome, c.icone AS categoria_icone, c.cor AS categoria_cor,
            ct.nome AS conta_nome, ct.tipo AS conta_tipo, s.nome AS servico_nome, s.icone AS servico_icone, s.cor AS servico_cor
       FROM transacoes t JOIN categorias c ON c.id = t.categoria_id
       LEFT JOIN contas ct ON ct.id = t.conta_id LEFT JOIN servicos s ON s.id = t.servico_id
      WHERE t.conta_id = ? ORDER BY t.data DESC, t.id DESC`,
    [cartao.id],
  );
  const pagamentos = await db.getAllAsync<{ fatura: string | null; total: number }>(
    'SELECT fatura, SUM(valor_centavos) AS total FROM transferencias WHERE para_conta_id = ? GROUP BY fatura',
    [cartao.id],
  );
  const mapa = new Map<string, Fatura>();
  const pegar = (mes: string) => {
    if (!mapa.has(mes)) mapa.set(mes, { mes, total: 0, pago: 0, transacoes: [] });
    return mapa.get(mes)!;
  };
  for (const t of transacoes) {
    const f = pegar(mesDaFatura(t.data, cartao.dia_fechamento, cartao.dia_vencimento));
    f.total += t.tipo === 'despesa' ? t.valor_centavos : -t.valor_centavos;
    f.transacoes.push(t);
  }
  for (const p of pagamentos) if (p.fatura) pegar(p.fatura).pago += p.total;
  // garante que a fatura atual aparece mesmo vazia
  pegar(mesDaFatura(dataISO(new Date()), cartao.dia_fechamento, cartao.dia_vencimento));
  return [...mapa.values()].sort((a, b) => a.mes.localeCompare(b.mes));
}

/** Uma data que cai dentro da fatura `mes`: hoje, se a fatura está aberta; senão, a véspera do fechamento. */
export function dataDentroDaFatura(mes: string, diaFechamento: number, diaVencimento: number, hoje = new Date()) {
  const h = dataISO(hoje);
  if (mesDaFatura(h, diaFechamento, diaVencimento) === mes) return h;
  const d = datasDaFatura(mes, diaFechamento, diaVencimento).fechamento;
  d.setDate(d.getDate() - 1);
  return dataISO(d);
}

/**
 * Acerta o total de uma fatura para o valor que o banco mostra.
 * Cria um lançamento "Ajuste de fatura" com a diferença: despesa se faltava gasto,
 * crédito (receita) se o app estava acima. Devolve a diferença em centavos.
 */
export async function ajustarFatura(
  db: SQLiteDatabase,
  cartao: { id: number; dia_fechamento: number; dia_vencimento: number },
  mes: string,
  totalAtual: number,
  totalReal: number,
) {
  const dif = totalReal - totalAtual;
  if (dif === 0) return 0;
  const tipo: TipoTransacao = dif > 0 ? 'despesa' : 'renda';
  const nome = 'Ajuste de fatura';
  let cat = await db.getFirstAsync<{ id: number }>('SELECT id FROM categorias WHERE nome = ? AND tipo = ?', [nome, tipo]);
  if (!cat) {
    const r = await db.runAsync('INSERT INTO categorias (nome, icone, cor, tipo) VALUES (?, ?, ?, ?)', [nome, 'tune-variant', '#8A8F98', tipo]);
    cat = { id: r.lastInsertRowId };
  }
  await db.runAsync(
    'INSERT INTO transacoes (tipo, valor_centavos, categoria_id, conta_id, data, comentario) VALUES (?, ?, ?, ?, ?, ?)',
    [tipo, Math.abs(dif), cat.id, cartao.id, dataDentroDaFatura(mes, cartao.dia_fechamento, cartao.dia_vencimento), 'Diferença para o valor do banco'],
  );
  return dif;
}

// ======================= Gastos fixos (recorrentes) =======================

export type Recorrente = {
  id: number;
  tipo: TipoTransacao;
  valor_centavos: number;
  categoria_id: number;
  servico_id: number | null;
  conta_id: number;
  dia: number;
  descricao: string | null;
  inicio: string;
  ultimo_mes: string | null;
  ativa: number;
  categoria_nome: string;
  categoria_icone: string;
  categoria_cor: string;
  servico_nome: string | null;
  servico_icone: string | null;
  servico_cor: string | null;
  conta_nome: string;
};

const SQL_RECORRENTES = `
  SELECT r.*, c.nome AS categoria_nome, c.icone AS categoria_icone, c.cor AS categoria_cor,
         s.nome AS servico_nome, s.icone AS servico_icone, s.cor AS servico_cor, ct.nome AS conta_nome
    FROM recorrentes r
    JOIN categorias c ON c.id = r.categoria_id
    JOIN contas ct ON ct.id = r.conta_id
    LEFT JOIN servicos s ON s.id = r.servico_id`;

export function listarRecorrentes(db: SQLiteDatabase) {
  return db.getAllAsync<Recorrente>(`${SQL_RECORRENTES} ORDER BY r.ativa DESC, r.dia`);
}

export function obterRecorrente(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<Recorrente>(`${SQL_RECORRENTES} WHERE r.id = ?`, [id]);
}

export type DadosRecorrente = {
  id?: number;
  tipo: TipoTransacao;
  valorCentavos: number;
  categoriaId: number;
  servicoId: number | null;
  contaId: number;
  dia: number;
  descricao: string;
  ativa: boolean;
  /** se o lançamento deste mês já foi feito à mão, começa no mês que vem */
  jaPagoEsteMes?: boolean;
};

export async function salvarRecorrente(db: SQLiteDatabase, r: DadosRecorrente) {
  const campos = [r.tipo, r.valorCentavos, r.categoriaId, r.servicoId, r.contaId, r.dia, r.descricao.trim() || null, r.ativa ? 1 : 0];
  if (r.id) {
    await db.runAsync(
      `UPDATE recorrentes SET tipo = ?, valor_centavos = ?, categoria_id = ?, servico_id = ?, conta_id = ?, dia = ?,
              descricao = ?, ativa = ? WHERE id = ?`,
      [...campos, r.id],
    );
    return r.id;
  }
  const mes = mesAtual();
  const res = await db.runAsync(
    `INSERT INTO recorrentes (tipo, valor_centavos, categoria_id, servico_id, conta_id, dia, descricao, ativa, inicio, ultimo_mes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [...campos, mes, r.jaPagoEsteMes ? mes : null],
  );
  return res.lastInsertRowId;
}

export function excluirRecorrente(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM recorrentes WHERE id = ?', [id]);
}

/**
 * Lança automaticamente os gastos fixos cujo dia já chegou.
 * Roda ao abrir o app; se ficou meses sem abrir, lança os meses que faltaram.
 * Devolve quantos lançamentos foram criados.
 */
export async function gerarRecorrentes(db: SQLiteDatabase, hoje = new Date()) {
  const lista = await db.getAllAsync<Recorrente>('SELECT * FROM recorrentes WHERE ativa = 1');
  const mesHoje = dataISO(hoje).slice(0, 7);
  let criados = 0;
  for (const r of lista) {
    let mes = r.ultimo_mes ? somarMesesISO(`${r.ultimo_mes}-01`, 1).slice(0, 7) : r.inicio;
    while (mes <= mesHoje) {
      const [a, m] = mes.split('-').map(Number);
      const dia = Math.min(r.dia, new Date(a, m, 0).getDate());
      if (mes === mesHoje && dia > hoje.getDate()) break; // ainda não chegou o dia
      await db.withTransactionAsync(async () => {
        await db.runAsync(
          `INSERT INTO transacoes (tipo, valor_centavos, categoria_id, conta_id, servico_id, data, comentario, recorrente_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [r.tipo, r.valor_centavos, r.categoria_id, r.conta_id, r.servico_id, `${mes}-${String(dia).padStart(2, '0')}`, r.descricao, r.id],
        );
        await db.runAsync('UPDATE recorrentes SET ultimo_mes = ? WHERE id = ?', [mes, r.id]);
      });
      criados++;
      mes = somarMesesISO(`${mes}-01`, 1).slice(0, 7);
    }
  }
  return criados;
}

export type Vencimento = { titulo: string; valor: number; data: string; icone: string; cor: string; tipo: 'fixo' | 'fatura' };

/** Fixos e faturas que vencem nos próximos `dias` dias. */
export async function proximosVencimentos(db: SQLiteDatabase, dias = 7, hoje = new Date()): Promise<Vencimento[]> {
  const fim = new Date(hoje);
  fim.setDate(fim.getDate() + dias);
  const lista: Vencimento[] = [];
  const h0 = dataISO(hoje);
  const h1 = dataISO(fim);

  for (const r of await listarRecorrentes(db)) {
    if (!r.ativa || r.tipo !== 'despesa') continue;
    for (const base of [hoje, fim]) {
      const a = base.getFullYear();
      const m = base.getMonth() + 1;
      const mes = `${a}-${String(m).padStart(2, '0')}`;
      const data = `${mes}-${String(Math.min(r.dia, new Date(a, m, 0).getDate())).padStart(2, '0')}`;
      const jaLancado = r.ultimo_mes !== null && r.ultimo_mes >= mes;
      if (data > h0 && data <= h1 && !jaLancado && !lista.some((v) => v.titulo === (r.descricao || r.servico_nome || r.categoria_nome) && v.data === data)) {
        lista.push({ titulo: r.descricao || r.servico_nome || r.categoria_nome, valor: r.valor_centavos, data, icone: r.servico_icone ?? r.categoria_icone, cor: r.servico_cor ?? r.categoria_cor, tipo: 'fixo' });
      }
    }
  }

  const cartoes = await db.getAllAsync<{ id: number; nome: string; cor: string; dia_fechamento: number; dia_vencimento: number }>(
    "SELECT id, nome, cor, dia_fechamento, dia_vencimento FROM contas WHERE tipo = 'cartao' AND ativa = 1",
  );
  for (const c of cartoes) {
    for (const f of await faturasDoCartao(db, c)) {
      const [a, m] = f.mes.split('-').map(Number);
      const venc = `${f.mes}-${String(Math.min(c.dia_vencimento, new Date(a, m, 0).getDate())).padStart(2, '0')}`;
      const falta = f.total - f.pago;
      if (falta > 0 && venc >= h0 && venc <= h1) {
        lista.push({ titulo: `Fatura ${c.nome}`, valor: falta, data: venc, icone: 'credit-card-outline', cor: c.cor, tipo: 'fatura' });
      }
    }
  }
  return lista.sort((a, b) => a.data.localeCompare(b.data));
}

// ======================= Caçador de assinaturas =======================

export type SugestaoFixo = {
  chave: string;
  nome: string;
  valor: number;
  meses: number;
  categoria_id: number;
  servico_id: number | null;
  conta_id: number;
  dia: number;
  icone: string;
  cor: string;
};

/**
 * Procura gastos que se repetem todo mês (mesmo serviço/descrição, valor parecido)
 * e que ainda não viraram gasto fixo. Ex.: Spotify cobrado em 3 meses seguidos.
 */
export async function cacarAssinaturas(db: SQLiteDatabase, hoje = new Date()): Promise<SugestaoFixo[]> {
  const desde = somarMesesISO(dataISO(hoje), -4);
  const linhas = await db.getAllAsync<Transacao>(
    `SELECT t.*, c.nome AS categoria_nome, c.icone AS categoria_icone, c.cor AS categoria_cor,
            s.nome AS servico_nome, s.icone AS servico_icone, s.cor AS servico_cor
       FROM transacoes t JOIN categorias c ON c.id = t.categoria_id LEFT JOIN servicos s ON s.id = t.servico_id
      WHERE t.tipo = 'despesa' AND t.recorrente_id IS NULL AND t.parcela_grupo IS NULL AND t.data >= ?
      ORDER BY t.data`,
    [desde],
  );
  const fixos = await db.getAllAsync<{ servico_id: number | null; descricao: string | null }>('SELECT servico_id, descricao FROM recorrentes');
  const ignoradas: string[] = JSON.parse((await obterAjustes(db)).assinaturasIgnoradas ?? '[]');

  const grupos = new Map<string, Transacao[]>();
  for (const t of linhas) {
    const chave = t.servico_id ? `s${t.servico_id}` : t.comentario ? `c${t.categoria_id}|${normalizar(t.comentario)}` : null;
    if (!chave) continue;
    grupos.set(chave, [...(grupos.get(chave) ?? []), t]);
  }

  const sugestoes: SugestaoFixo[] = [];
  for (const [chave, lista] of grupos) {
    if (ignoradas.includes(chave)) continue;
    const meses = new Set(lista.map((t) => t.data.slice(0, 7)));
    if (meses.size < 2) continue;
    const valores = lista.map((t) => t.valor_centavos).sort((a, b) => a - b);
    const mediana = valores[Math.floor(valores.length / 2)];
    if (valores.some((v) => Math.abs(v - mediana) > mediana * 0.15)) continue; // valores muito diferentes
    const ultimo = lista[lista.length - 1];
    const nome = ultimo.servico_nome ?? ultimo.comentario ?? ultimo.categoria_nome;
    const jaEhFixo = fixos.some(
      (f) => (ultimo.servico_id && f.servico_id === ultimo.servico_id) || (f.descricao && normalizar(f.descricao) === normalizar(nome)),
    );
    if (jaEhFixo) continue;
    sugestoes.push({
      chave,
      nome,
      valor: mediana,
      meses: meses.size,
      categoria_id: ultimo.categoria_id,
      servico_id: ultimo.servico_id,
      conta_id: ultimo.conta_id,
      dia: Number(ultimo.data.slice(8, 10)),
      icone: ultimo.servico_icone ?? ultimo.categoria_icone,
      cor: ultimo.servico_cor ?? ultimo.categoria_cor,
    });
  }
  return sugestoes.sort((a, b) => b.valor - a.valor);
}

export async function ignorarAssinatura(db: SQLiteDatabase, chave: string) {
  const atuais: string[] = JSON.parse((await obterAjustes(db)).assinaturasIgnoradas ?? '[]');
  await definirAjuste(db, 'assinaturasIgnoradas', JSON.stringify([...atuais, chave]));
}

// ======================= Caixinhas (objetivos) =======================

export type Caixinha = {
  id: number;
  nome: string;
  icone: string;
  cor: string;
  meta_centavos: number;
  prazo: string | null;
  criado_em: string;
  ativa: number;
  guardado_centavos: number;
  primeiro_deposito: string | null;
  foto: string | null;
};

const SQL_CAIXINHAS = `
  SELECT cx.*, COALESCE((SELECT SUM(valor_centavos) FROM caixinha_movimentos m WHERE m.caixinha_id = cx.id), 0) AS guardado_centavos,
         (SELECT MIN(data) FROM caixinha_movimentos m WHERE m.caixinha_id = cx.id AND m.valor_centavos > 0) AS primeiro_deposito
    FROM caixinhas cx`;

export function definirFotoCaixinha(db: SQLiteDatabase, id: number, foto: string | null) {
  return db.runAsync('UPDATE caixinhas SET foto = ? WHERE id = ?', [foto, id]);
}

export function listarCaixinhas(db: SQLiteDatabase) {
  return db.getAllAsync<Caixinha>(`${SQL_CAIXINHAS} WHERE cx.ativa = 1 ORDER BY cx.id`);
}

export function obterCaixinha(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<Caixinha>(`${SQL_CAIXINHAS} WHERE cx.id = ?`, [id]);
}

export async function salvarCaixinha(
  db: SQLiteDatabase,
  c: { id?: number; nome: string; icone: string; cor: string; meta: number; prazo: string | null },
) {
  if (c.id) {
    await db.runAsync('UPDATE caixinhas SET nome = ?, icone = ?, cor = ?, meta_centavos = ?, prazo = ? WHERE id = ?', [
      c.nome.trim(), c.icone, c.cor, c.meta, c.prazo, c.id,
    ]);
    return c.id;
  }
  const r = await db.runAsync('INSERT INTO caixinhas (nome, icone, cor, meta_centavos, prazo, criado_em) VALUES (?, ?, ?, ?, ?, ?)', [
    c.nome.trim(), c.icone, c.cor, c.meta, c.prazo, dataISO(new Date()),
  ]);
  return r.lastInsertRowId;
}

export function excluirCaixinha(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM caixinhas WHERE id = ?', [id]);
}

/** valor positivo guarda, negativo retira */
export function movimentarCaixinha(db: SQLiteDatabase, id: number, valorCentavos: number) {
  return db.runAsync('INSERT INTO caixinha_movimentos (caixinha_id, valor_centavos, data) VALUES (?, ?, ?)', [
    id, valorCentavos, dataISO(new Date()),
  ]);
}

/**
 * Previsão de quando a meta será atingida, pelo ritmo médio de depósitos.
 * Com prazo definido, diz quanto precisa guardar por mês.
 */
export function previsaoCaixinha(c: Caixinha, hoje = new Date()) {
  const falta = Math.max(c.meta_centavos - c.guardado_centavos, 0);
  if (falta === 0) return { concluida: true as const };
  let porMesNecessario: number | null = null;
  if (c.prazo) {
    const [a, m] = c.prazo.split('-').map(Number);
    const meses = Math.max((a - hoje.getFullYear()) * 12 + (m - (hoje.getMonth() + 1)), 1);
    porMesNecessario = Math.ceil(falta / meses);
  }
  let mesesRitmo: number | null = null;
  if (c.primeiro_deposito && c.guardado_centavos > 0) {
    const [a, m, d] = c.primeiro_deposito.split('-').map(Number);
    const diasDesde = Math.max((hoje.getTime() - new Date(a, m - 1, d).getTime()) / 86_400_000, 30);
    const porMes = (c.guardado_centavos / diasDesde) * 30;
    if (porMes > 0) mesesRitmo = Math.ceil(falta / porMes);
  }
  return { concluida: false as const, falta, porMesNecessario, mesesRitmo };
}

// ======================= Quem me deve =======================

export type Divida = {
  id: number;
  pessoa: string;
  valor_centavos: number;
  descricao: string | null;
  transacao_id: number | null;
  recebido: number;
  data: string;
};

export function listarDividas(db: SQLiteDatabase, incluirRecebidas = false) {
  return db.getAllAsync<Divida>(
    `SELECT * FROM dividas ${incluirRecebidas ? '' : 'WHERE recebido = 0'} ORDER BY recebido, data DESC, id DESC`,
  );
}

export async function totalAReceber(db: SQLiteDatabase) {
  return (await db.getFirstAsync<{ n: number }>('SELECT COALESCE(SUM(valor_centavos), 0) AS n FROM dividas WHERE recebido = 0'))?.n ?? 0;
}

export function criarDivida(db: SQLiteDatabase, d: { pessoa: string; valorCentavos: number; descricao?: string }) {
  return db.runAsync('INSERT INTO dividas (pessoa, valor_centavos, descricao, data) VALUES (?, ?, ?, ?)', [
    d.pessoa.trim(), d.valorCentavos, d.descricao?.trim() || null, dataISO(new Date()),
  ]);
}

/**
 * Marca como recebido. Se veio de um gasto dividido, o gasto original diminui
 * (assim o relatório mostra só a sua parte e o saldo da conta fica certo).
 */
export async function receberDivida(db: SQLiteDatabase, id: number) {
  await db.withTransactionAsync(async () => {
    const d = await db.getFirstAsync<Divida>('SELECT * FROM dividas WHERE id = ?', [id]);
    if (!d || d.recebido) return;
    await db.runAsync('UPDATE dividas SET recebido = 1 WHERE id = ?', [id]);
    if (d.transacao_id) {
      await db.runAsync(
        'UPDATE transacoes SET valor_centavos = valor_centavos - ? WHERE id = ? AND valor_centavos > ?',
        [d.valor_centavos, d.transacao_id, d.valor_centavos],
      );
    }
  });
}

export function excluirDivida(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM dividas WHERE id = ?', [id]);
}

// ---------------------------------------------------------------- pessoas (telefone para cobrar)

/** Só os dígitos, com DDI do Brasil quando faltar ("(11) 98765-4321" -> "5511987654321"). */
export function normalizarTelefone(t: string): string | null {
  let d = t.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return d.length >= 12 && d.length <= 15 ? d : null;
}

export async function salvarTelefonePessoa(db: SQLiteDatabase, nome: string, telefone: string | null) {
  const n = nome.trim();
  const t = telefone ? normalizarTelefone(telefone) : null;
  if (!n || !t) return;
  await db.runAsync('INSERT INTO pessoas (nome, telefone) VALUES (?, ?) ON CONFLICT(nome) DO UPDATE SET telefone = excluded.telefone', [n, t]);
}

export async function telefonesDasPessoas(db: SQLiteDatabase): Promise<Record<string, string>> {
  const r = await db.getAllAsync<{ nome: string; telefone: string }>('SELECT nome, telefone FROM pessoas WHERE telefone IS NOT NULL');
  return Object.fromEntries(r.map((x) => [x.nome.toLowerCase(), x.telefone]));
}

/** Mensagem curta e simpática para cobrar. */
export function mensagemDeCobranca(nome: string, valorTexto: string, descricoes: string[]) {
  const primeiro = nome.trim().split(' ')[0];
  const doQue = descricoes.filter(Boolean).slice(0, 3).join(', ');
  return `Oi ${primeiro}! Passando pra lembrar dos ${valorTexto}${doQue ? ` (${doQue})` : ''}. Quando puder, me manda um Pix 😉`;
}
