// Agenda: tudo que tem data para pagar ou lembrar, num lugar só.
// Junta o que já existe no app (gastos fixos, faturas, viagens) com boletos e lembretes da tabela `agenda`.
import type { SQLiteDatabase } from 'expo-sqlite';
import { dataISO, formatarReais } from '../utils/formato';
import { interpretar, normalizar } from '../utils/interpretar';
import { listarContas, listarTodasCategorias, listarTodosServicos } from './banco';
import { faturasDoCartao, listarRecorrentes, registrarLancamento } from './extras';

export type TipoAgenda = 'fixo' | 'fatura' | 'boleto' | 'lembrete' | 'viagem';

export type ItemAgenda = {
  /** identifica o item entre aberturas do app (usada para não duplicar o evento no Google Agenda) */
  chave: string;
  tipo: TipoAgenda;
  titulo: string;
  data: string; // AAAA-MM-DD
  valor: number | null;
  pago: boolean;
  icone: string;
  cor: string;
  /** linha da tabela agenda (boleto/lembrete) */
  agendaId?: number;
  recorrenteId?: number;
  contaId?: number;
  eventoId?: number;
  origem?: string;
  observacao?: string | null;
};

export type LinhaAgenda = {
  id: number;
  tipo: 'boleto' | 'lembrete';
  titulo: string;
  data: string;
  valor_centavos: number | null;
  observacao: string | null;
  pago: number;
  pago_tid: number | null;
  origem: string;
  origem_id: string | null;
  descartado: number;
};

export const COR_AGENDA: Record<TipoAgenda, string> = {
  fixo: '#F5A524',
  fatura: '#9B5CFF',
  boleto: '#F05252',
  lembrete: '#4F9DFF',
  viagem: '#22B585',
};
const ICONE_AGENDA: Record<TipoAgenda, string> = {
  fixo: 'calendar-sync',
  fatura: 'credit-card-outline',
  boleto: 'barcode',
  lembrete: 'bell-outline',
  viagem: 'airplane',
};

const ultimoDia = (a: number, m: number) => new Date(a, m, 0).getDate();
const noMes = (mes: string, dia: number) => {
  const [a, m] = mes.split('-').map(Number);
  return `${mes}-${String(Math.min(dia, ultimoDia(a, m))).padStart(2, '0')}`;
};
function mesesEntre(de: string, ate: string) {
  const r: string[] = [];
  let [a, m] = de.slice(0, 7).split('-').map(Number);
  const fim = ate.slice(0, 7);
  for (let i = 0; i < 36; i++) {
    const mes = `${a}-${String(m).padStart(2, '0')}`;
    if (mes > fim) break;
    r.push(mes);
    m++;
    if (m > 12) {
      m = 1;
      a++;
    }
  }
  return r;
}

// ------------------------------------------------------------------ leitura

export function listarLinhasAgenda(db: SQLiteDatabase, de: string, ate: string) {
  return db.getAllAsync<LinhaAgenda>('SELECT * FROM agenda WHERE descartado = 0 AND data BETWEEN ? AND ? ORDER BY data, id', [de, ate]);
}

export function obterItemAgenda(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<LinhaAgenda>('SELECT * FROM agenda WHERE id = ?', [id]);
}

/** Tudo que vence ou acontece entre `de` e `ate` (datas AAAA-MM-DD), em ordem de data. */
export async function itensDaAgenda(db: SQLiteDatabase, de: string, ate: string): Promise<ItemAgenda[]> {
  const itens: ItemAgenda[] = [];
  const meses = mesesEntre(de, ate);

  // gastos fixos: um por mês; "pago" quando o lançamento do mês já foi feito
  for (const r of await listarRecorrentes(db)) {
    if (!r.ativa || r.tipo !== 'despesa') continue;
    for (const mes of meses) {
      if (mes < r.inicio) continue;
      const data = noMes(mes, r.dia);
      if (data < de || data > ate) continue;
      itens.push({
        chave: `fixo:${r.id}:${mes}`,
        tipo: 'fixo',
        titulo: r.descricao || r.servico_nome || r.categoria_nome,
        data,
        valor: r.valor_centavos,
        pago: r.ultimo_mes !== null && r.ultimo_mes >= mes,
        icone: r.servico_icone ?? r.categoria_icone ?? ICONE_AGENDA.fixo,
        cor: r.servico_cor ?? r.categoria_cor ?? COR_AGENDA.fixo,
        recorrenteId: r.id,
      });
    }
  }

  // faturas dos cartões
  const cartoes = await db.getAllAsync<{ id: number; nome: string; cor: string; dia_fechamento: number; dia_vencimento: number }>(
    "SELECT id, nome, cor, dia_fechamento, dia_vencimento FROM contas WHERE tipo = 'cartao' AND ativa = 1",
  );
  for (const c of cartoes) {
    for (const f of await faturasDoCartao(db, c)) {
      const data = noMes(f.mes, c.dia_vencimento);
      if (data < de || data > ate || f.total <= 0) continue;
      const falta = f.total - f.pago;
      itens.push({
        chave: `fatura:${c.id}:${f.mes}`,
        tipo: 'fatura',
        titulo: `Fatura ${c.nome}`,
        data,
        valor: falta > 0 ? falta : f.total,
        pago: falta <= 0,
        icone: ICONE_AGENDA.fatura,
        cor: c.cor || COR_AGENDA.fatura,
        contaId: c.id,
      });
    }
  }

  // viagens com data marcada: início e volta
  const viagens = await db.getAllAsync<{ id: number; nome: string; icone: string; cor: string; data_inicio: string | null; data_fim: string | null }>(
    'SELECT id, nome, icone, cor, data_inicio, data_fim FROM eventos WHERE ativo = 1 AND data_inicio IS NOT NULL',
  );
  for (const v of viagens) {
    const marcos: [string | null, string][] = [
      [v.data_inicio, v.nome],
      [v.data_fim && v.data_fim !== v.data_inicio ? v.data_fim : null, `Volta: ${v.nome}`],
    ];
    for (const [data, titulo] of marcos) {
      if (!data || data < de || data > ate) continue;
      itens.push({ chave: `viagem:${v.id}:${data}`, tipo: 'viagem', titulo, data, valor: null, pago: false, icone: v.icone, cor: v.cor, eventoId: v.id });
    }
  }

  // boletos e lembretes anotados
  for (const l of await listarLinhasAgenda(db, de, ate)) {
    itens.push({
      chave: `agenda:${l.id}`,
      tipo: l.tipo,
      titulo: l.titulo,
      data: l.data,
      valor: l.valor_centavos,
      pago: !!l.pago,
      icone: ICONE_AGENDA[l.tipo],
      cor: COR_AGENDA[l.tipo],
      agendaId: l.id,
      origem: l.origem,
      observacao: l.observacao,
    });
  }

  const ordem: TipoAgenda[] = ['boleto', 'fatura', 'fixo', 'lembrete', 'viagem'];
  return itens.sort((a, b) => a.data.localeCompare(b.data) || ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo));
}

/** Total a pagar e já pago entre as datas (só itens com valor). */
export function resumoDaAgenda(itens: ItemAgenda[]) {
  let aPagar = 0;
  let pago = 0;
  for (const i of itens) {
    if (i.valor === null || i.tipo === 'viagem') continue;
    if (i.pago) pago += i.valor;
    else aPagar += i.valor;
  }
  return { aPagar, pago };
}

// ------------------------------------------------------------------ escrita

export type DadosAgenda = {
  id?: number;
  tipo: 'boleto' | 'lembrete';
  titulo: string;
  data: string;
  valorCentavos: number | null;
  observacao?: string | null;
};

export async function salvarItemAgenda(db: SQLiteDatabase, d: DadosAgenda, origem: { tipo: string; id: string } | null = null) {
  const titulo = d.titulo.trim().slice(0, 60);
  if (!titulo) throw new Error('Dê um nome.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.data)) throw new Error('Data inválida.');
  if (d.tipo === 'boleto' && !(d.valorCentavos && d.valorCentavos > 0)) throw new Error('Boleto precisa de valor.');
  const valor = d.valorCentavos && d.valorCentavos > 0 ? d.valorCentavos : null;
  const obs = d.observacao?.trim().slice(0, 200) || null;
  if (d.id) {
    await db.runAsync('UPDATE agenda SET tipo = ?, titulo = ?, data = ?, valor_centavos = ?, observacao = ? WHERE id = ?', [d.tipo, titulo, d.data, valor, obs, d.id]);
    return d.id;
  }
  const r = await db.runAsync(
    'INSERT INTO agenda (tipo, titulo, data, valor_centavos, observacao, origem, origem_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [d.tipo, titulo, d.data, valor, obs, origem?.tipo ?? 'manual', origem?.id ?? null],
  );
  return r.lastInsertRowId;
}

/**
 * Apaga um item. O que veio da agenda do celular só é escondido: assim ele não volta
 * na próxima leitura.
 */
export async function excluirItemAgenda(db: SQLiteDatabase, id: number) {
  const l = await obterItemAgenda(db, id);
  if (!l) return;
  if (l.origem === 'calendario' || l.origem === 'notificacao') await db.runAsync('UPDATE agenda SET descartado = 1 WHERE id = ?', [id]);
  else await db.runAsync('DELETE FROM agenda WHERE id = ?', [id]);
}

/** Conta para pagar boleto: a primeira conta comum (não cartão). */
async function contaParaPagar(db: SQLiteDatabase, preferida?: number | null) {
  const contas = await listarContas(db);
  if (preferida && contas.some((c) => c.id === preferida)) return preferida;
  return (contas.find((c) => c.tipo !== 'cartao') ?? contas[0])?.id ?? null;
}

/**
 * "Paguei": lança o gasto na conta e marca o item como pago.
 * Devolve o id do lançamento (para abrir e ajustar categoria ou conta).
 */
export async function pagarItemAgenda(db: SQLiteDatabase, id: number, valorCentavos?: number, contaId?: number | null, hoje = new Date()) {
  const l = await obterItemAgenda(db, id);
  if (!l || l.pago) return null;
  const valor = valorCentavos ?? l.valor_centavos;
  if (!valor || valor <= 0) throw new Error('Informe o valor.');
  const conta = await contaParaPagar(db, contaId);
  if (!conta) throw new Error('Cadastre uma conta primeiro.');
  const categorias = await listarTodasCategorias(db);
  const servicos = await listarTodosServicos(db);
  const nome = l.titulo.replace(/^boleto\s+/i, '');
  const base = interpretar(`${nome} 1`, categorias, servicos, await listarContas(db));
  const despesas = categorias.filter((c) => c.tipo === 'despesa');
  const categoriaId =
    base && base.tipo === 'despesa' ? base.categoriaId : (despesas.find((c) => /^contas?\b/.test(normalizar(c.nome))) ?? despesas.find((c) => normalizar(c.nome) === 'outros') ?? despesas[0])?.id;
  if (!categoriaId) throw new Error('Cadastre uma categoria de gasto primeiro.');
  // pago depois do vencimento: entra na data de hoje; antes, também hoje (é quando o dinheiro saiu)
  const data = dataISO(hoje);
  let tid = 0;
  await db.withTransactionAsync(async () => {
    tid = await registrarLancamento(db, {
      tipo: 'despesa',
      valorCentavos: valor,
      categoriaId,
      servicoId: base && base.tipo === 'despesa' ? base.servicoId : null,
      contaId: conta,
      data,
      comentario: l.titulo,
    });
    await db.runAsync('UPDATE agenda SET pago = 1, pago_tid = ?, valor_centavos = COALESCE(valor_centavos, ?) WHERE id = ?', [tid, valor, id]);
  });
  return tid;
}

/** Desfaz o "Paguei": apaga o lançamento criado por ele. */
export async function desfazerPagamento(db: SQLiteDatabase, id: number) {
  const l = await obterItemAgenda(db, id);
  if (!l || !l.pago) return;
  await db.withTransactionAsync(async () => {
    if (l.pago_tid) await db.runAsync('DELETE FROM transacoes WHERE id = ?', [l.pago_tid]);
    await db.runAsync('UPDATE agenda SET pago = 0, pago_tid = NULL WHERE id = ?', [id]);
  });
}

/** Lembrete sem valor: só marca como feito. */
export function marcarFeito(db: SQLiteDatabase, id: number, feito: boolean) {
  return db.runAsync('UPDATE agenda SET pago = ? WHERE id = ?', [feito ? 1 : 0, id]);
}

/** Boleto lido de uma notificação do banco ("Você tem um novo boleto"). Não duplica. */
export async function anotarBoletoDaNotificacao(
  db: SQLiteDatabase,
  b: { notificacaoId: string; titulo: string; valorCentavos: number; vencimento: string | null; recebidoEm: Date },
) {
  const ja = await db.getFirstAsync<{ id: number }>("SELECT id FROM agenda WHERE origem = 'notificacao' AND origem_id = ?", [b.notificacaoId]);
  if (ja) return null;
  const data = b.vencimento ?? dataISO(b.recebidoEm);
  // o mesmo boleto anotado de outro jeito (à mão ou lido da agenda): não repete
  if (await parecidoNoDia(db, b.titulo, data, b.valorCentavos)) return null;
  return salvarItemAgenda(db, { tipo: 'boleto', titulo: b.titulo, data, valorCentavos: b.valorCentavos }, { tipo: 'notificacao', id: b.notificacaoId });
}

/** Já existe na agenda algo parecido perto dessa data? (mesma palavra no nome, ou mesmo valor) */
async function parecidoNoDia(db: SQLiteDatabase, titulo: string, data: string, valor: number | null) {
  const perto = await db.getAllAsync<{ titulo: string; valor_centavos: number | null }>(
    "SELECT titulo, valor_centavos FROM agenda WHERE data BETWEEN date(?, '-3 day') AND date(?, '+3 day')",
    [data, data],
  );
  return perto.some((p) => (valor !== null && p.valor_centavos === valor) || mesmaCoisa(p.titulo, titulo));
}

const GENERICAS = new Set(['boleto', 'conta', 'fatura', 'pagar', 'pagamento', 'vencimento', 'vence', 'lembrete', 'lembrar']);
/** "Boleto MIDWAY" e "Pagar boleto Midway" falam da mesma coisa. */
export function mesmaCoisa(a: string, b: string) {
  const palavras = (t: string) => new Set(normalizar(t).split(/[^a-z0-9]+/).filter((p) => p.length >= 4 && !GENERICAS.has(p)));
  const pa = palavras(a);
  for (const p of palavras(b)) if (pa.has(p)) return true;
  return false;
}

// ------------------------------------------------------------------ agenda do celular (Google Agenda)

/** Lembretes e eventos da agenda do celular que parecem uma conta a pagar. */
const PARECE_CONTA =
  /\b(boleto|fatura|vencimento|vence|pagar|pagamento|aluguel|condominio|iptu|ipva|licenciamento|mensalidade|parcela|conta de (?:luz|agua|gas|internet|telefone|celular)|energia|sabesp|enel|claro|vivo|tim)\b/;

export type EventoLido = { id: string; titulo: string; notas: string; inicio: Date };

/** Transforma um evento da agenda (ex.: criado pela Muse: "Pagar boleto Midway R$ 60") em item da agenda. */
export function boletoDoEvento(e: EventoLido): DadosAgenda | null {
  const texto = `${e.titulo} ${e.notas}`;
  if (!PARECE_CONTA.test(normalizar(texto))) return null;
  const m = texto.match(/R\$\s?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+(?:,\d{2})?)/);
  const valor = m ? Math.round(Number(m[1].replace(/\./g, '').replace(',', '.')) * 100) : null;
  const titulo = e.titulo
    .replace(/R\$\s?[\d.,]+/g, '')
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/\s+[-–·:]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  if (!titulo) return null;
  return { tipo: valor ? 'boleto' : 'lembrete', titulo, data: dataISO(e.inicio), valorCentavos: valor && valor > 0 ? valor : null };
}

/** Anota os eventos lidos que ainda não estão na agenda. Devolve quantos entraram. */
export async function anotarEventosLidos(db: SQLiteDatabase, eventos: EventoLido[], hoje = new Date()) {
  const de = dataISO(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 7));
  const ate = dataISO(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 90));
  const doApp = await itensDaAgenda(db, de, ate); // fixos e faturas que o app já conhece
  let novos = 0;
  for (const e of eventos) {
    const d = boletoDoEvento(e);
    if (!d) continue;
    const origemId = `${e.id}|${d.data}`;
    const ja = await db.getFirstAsync<{ id: number }>("SELECT id FROM agenda WHERE origem = 'calendario' AND origem_id = ?", [origemId]);
    if (ja) continue;
    const repetido = doApp.some((i) => i.tipo !== 'viagem' && Math.abs(diasEntre(i.data, d.data)) <= 3 && (mesmaCoisa(i.titulo, d.titulo) || (d.valorCentavos !== null && i.valor === d.valorCentavos)));
    if (repetido || (await parecidoNoDia(db, d.titulo, d.data, d.valorCentavos))) continue;
    await salvarItemAgenda(db, d, { tipo: 'calendario', id: origemId });
    novos++;
  }
  return novos;
}

function diasEntre(a: string, b: string) {
  const [x, y] = [a, b].map((s) => {
    const [ano, m, d] = s.split('-').map(Number);
    return Date.UTC(ano, m - 1, d);
  });
  return Math.round((y - x) / 86_400_000);
}

// ---- o que o app escreve na agenda do celular

export type EventoDesejado = { chave: string; titulo: string; data: string; notas: string; assinatura: string };
export type EventoGravado = { id: string; assinatura: string; data: string };

export const MARCA_MERRECA = 'Criado pelo Merreca';

/** Os vencimentos que devem estar na agenda do celular (de hoje em diante, ainda não pagos). */
export function eventosDesejados(itens: ItemAgenda[], hoje: string, ocultarValores: boolean): EventoDesejado[] {
  return itens
    .filter((i) => i.data >= hoje && !i.pago && i.tipo !== 'viagem')
    .map((i) => {
      const valor = i.valor !== null && !ocultarValores ? ` · ${formatarReais(i.valor)}` : '';
      const titulo = `${i.tipo === 'lembrete' ? '🔔' : '💸'} ${i.titulo}${valor}`;
      const notas = `${MARCA_MERRECA}. Quando pagar, marque no app e o lembrete some daqui.`;
      return { chave: i.chave, titulo, data: i.data, notas, assinatura: `${titulo}|${i.data}` };
    });
}

/**
 * Compara o que deveria estar na agenda com o que o app já gravou lá.
 * Função pura: decide criar, atualizar e apagar. Eventos de datas passadas ficam (é histórico),
 * só deixam de ser acompanhados.
 */
export function planejarSincronizacao(desejados: EventoDesejado[], gravados: Record<string, EventoGravado>, hoje: string) {
  const criar: EventoDesejado[] = [];
  const atualizar: { evento: EventoDesejado; id: string }[] = [];
  const apagar: { chave: string; id: string }[] = [];
  const esquecer: string[] = [];
  const querido = new Map(desejados.map((d) => [d.chave, d]));
  for (const d of desejados) {
    const g = gravados[d.chave];
    if (!g) criar.push(d);
    else if (g.assinatura !== d.assinatura) atualizar.push({ evento: d, id: g.id });
  }
  for (const [chave, g] of Object.entries(gravados)) {
    if (querido.has(chave)) continue;
    if (g.data >= hoje) apagar.push({ chave, id: g.id });
    else esquecer.push(chave);
  }
  return { criar, atualizar, apagar, esquecer };
}
