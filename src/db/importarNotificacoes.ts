// Transforma as notificações de banco capturadas pelo módulo nativo em lançamentos.
// Roda quando o app abre ou volta para a frente. Nada sai do celular.
import type { SQLiteDatabase } from 'expo-sqlite';
import { LeitorNotificacoes, type NotificacaoBanco } from '../../modules/leitor-notificacoes';
import { dataISO } from '../utils/formato';
import { interpretar, normalizar } from '../utils/interpretar';
import { lerNotificacaoBanco } from '../utils/notificacaoBanco';
import { definirAjuste, excluirTransacao, listarContas, listarTodasCategorias, listarTodosServicos, obterAjustes, type Conta } from './banco';
import { anotarBoletoDaNotificacao } from './agenda';
import { registrarLancamento } from './extras';

export type Sugestao = {
  notificacao: NotificacaoBanco;
  tipo: 'despesa' | 'renda';
  valorCentavos: number;
  categoriaId: number;
  servicoId: number | null;
  contaId: number;
  data: string;
  comentario: string;
  duplicada: boolean;
  /** boleto que chegou ou valor alto: só entra quando você tocar em Lançar */
  confirmar: boolean;
  /** boleto novo: vai para a Agenda em vez de virar gasto */
  boleto: { vencimento: string | null } | null;
};

export type Importado = { tid: number; banco: string; descricao: string; valor: number; tipo: 'despesa' | 'renda'; quando: number; conta?: string };

export const disponivel = () => LeitorNotificacoes !== null;

export function pendentesNativas(): NotificacaoBanco[] {
  if (!LeitorNotificacoes) return [];
  try {
    const v = JSON.parse(LeitorNotificacoes.pendentes());
    return Array.isArray(v) ? (v as NotificacaoBanco[]) : [];
  } catch {
    return [];
  }
}

/** Carteiras digitais: a compra é sempre no cartão, e o banco vem escrito no texto (ou não vem). */
const CARTEIRAS = ['Samsung Wallet', 'Google Wallet'];
/** Cartões de benefício: só as compras entram. */
const BENEFICIOS = ['Flash'];

/** Gastos que se repetem no mesmo dia com o mesmo valor (ida e volta): nunca contam como repetidos. */
export function ehGastoRepetivel(nomeCategoria: string, nomeServico: string | null, texto: string) {
  const t = normalizar(`${nomeCategoria} ${nomeServico ?? ''} ${texto}`);
  return /\b(transporte|metro|onibus|trem|cptm|sptrans|bilhete|cartao top|top|brt|vlt|barca)\b/.test(t);
}

/** Conta do banco da notificação: "Nubank" acha a conta/cartão com "nu" no nome. */
/** "final 1649", "•••• 1649", "**** 1649", "terminado em 1649" -> "1649" */
export function finalNoTexto(texto: string) {
  const m = texto.match(/(?:final(?:izado)?|terminad[oa]\s+em|[•*·.]{2,}|x{4})\s*(\d{4})\b/i);
  return m ? m[1] : null;
}

export function contaDoBanco(banco: string, credito: boolean, contas: Pick<Conta, 'id' | 'nome' | 'tipo' | 'final_cartao'>[], textoNotificacao = '') {
  // 1º: o final do cartão citado na notificação decide, seja qual for o app que avisou
  const fim = finalNoTexto(textoNotificacao);
  const porFinal = fim ? contas.find((c) => c.final_cartao === fim) : undefined;
  if (porFinal) return porFinal.id;

  if (CARTEIRAS.includes(banco)) {
    // Google Carteira / Samsung Wallet: procura o banco citado no texto ("Nubank •••• 1234")
    const t = ` ${normalizar(textoNotificacao)} `;
    const citado = contas.filter((c) => {
      const chave = normalizar(c.nome).split(' ')[0];
      return chave.length >= 2 && (t.includes(` ${chave} `) || (chave === 'nu' && t.includes(' nubank ')));
    });
    const cartaoCitado = citado.find((c) => c.tipo === 'cartao') ?? citado[0];
    if (cartaoCitado) return cartaoCitado.id;
    const cartoes = contas.filter((c) => c.tipo === 'cartao');
    return cartoes.length === 1 ? cartoes[0].id : null; // um cartão só: é ele
  }
  // "nubank", "inter", "itau", "c6"...; nomes com palavra genérica usam o nome inteiro ("banco do brasil")
  const palavras = normalizar(banco).split(' ');
  const chave = ['banco', 'mercado', 'google', 'samsung'].includes(palavras[0]) ? palavras.join(' ') : palavras[0];
  const doBanco = contas.filter((c) => normalizar(c.nome).includes(chave) || (chave === 'nubank' && /\bnu\b/.test(normalizar(c.nome))));
  const preferida = doBanco.find((c) => (credito ? c.tipo === 'cartao' : c.tipo !== 'cartao'));
  return (preferida ?? doBanco[0])?.id ?? null;
}

/** Monta as sugestões de lançamento a partir da fila de notificações. */
/** Avisos do mesmo pagamento chegam juntos (segundos de diferença). Compras de verdade repetidas, não. */
const JANELA_ECO_MS = 3 * 60_000;
/** Contra o que já foi lançado, conta a hora em que foi lançado (pouco depois do aviso). */
const JANELA_ECO_LANCADO_MS = 5 * 60_000;

export async function montarSugestoes(db: SQLiteDatabase, fila: NotificacaoBanco[]): Promise<{ sugestoes: Sugestao[]; ignoradas: string[] }> {
  const categorias = await listarTodasCategorias(db);
  const servicos = await listarTodosServicos(db);
  const contas = await listarContas(db);
  const sugestoes: Sugestao[] = [];
  const ignoradas: string[] = [];
  const listaImportados = await listarImportados(db);
  const importados = new Set(listaImportados.map((i) => i.tid)); // lançados pelas notificações
  // "eco": o mesmo pagamento avisado duas vezes (o banco manda 2 avisos, ou a Carteira e o banco)
  const aceitas: Sugestao[] = [];
  const usados = new Set<number>(); // lançamentos à mão já usados para marcar uma repetida

  for (const n of fila) {
    const lida = lerNotificacaoBanco(n.titulo, n.texto);
    // cartão de benefício: crédito do RH não é renda (o saldo do Flash funciona como limite)
    const beneficioEntrando = !!lida && BENEFICIOS.includes(n.banco) && lida.tipo === 'renda';
    if (!lida || !contas.length || beneficioEntrando) {
      ignoradas.push(n.id);
      continue;
    }
    // reaproveita o "cérebro" do Assistente para achar categoria e serviço pelo nome da loja
    const base = interpretar(`${lida.estabelecimento || 'compra'} 1`, categorias, servicos, contas);
    const doTipo = categorias.filter((c) => c.tipo === lida.tipo);
    const categoriaId =
      base && base.tipo === lida.tipo ? base.categoriaId : (doTipo.find((c) => normalizar(c.nome) === 'outros') ?? doTipo[0])?.id;
    if (!categoriaId) {
      ignoradas.push(n.id);
      continue;
    }
    const data = dataISO(new Date(n.quando));
    const contaId = contaDoBanco(n.banco, lida.credito, contas, `${n.titulo} ${n.texto}`) ?? base?.contaId ?? contas[0].id;
    const servicoId = base && base.tipo === lida.tipo ? base.servicoId : null;

    // Repetido = você já lançou à mão o mesmo valor por perto (um dia antes ou depois).
    // Cada notificação é uma compra de verdade, então duas notificações iguais (metrô na ida e
    // na volta) nunca se anulam: só lançamentos feitos à mão contam, e cada um "cobre" uma só.
    let duplicada = false;
    const nomeCat = categorias.find((c) => c.id === categoriaId)?.nome ?? '';
    const nomeServ = servicos.find((x) => x.id === servicoId)?.nome ?? null;
    if (!ehGastoRepetivel(nomeCat, nomeServ, `${n.titulo} ${n.texto}`)) {
      const candidatos = await db.getAllAsync<{ id: number }>(
        `SELECT id FROM transacoes WHERE valor_centavos = ? AND tipo = ? AND data BETWEEN date(?, '-1 day') AND date(?, '+1 day')`,
        [lida.valorCentavos, lida.tipo, data, data],
      );
      const livre = candidatos.find((c) => !importados.has(c.id) && !usados.has(c.id));
      if (livre) {
        usados.add(livre.id);
        duplicada = true;
      }
    }
    // eco dentro da mesma leva: mesmo valor e tipo, avisos com até 3 minutos de diferença
    const eco = aceitas.find((a) => a.tipo === lida.tipo && a.valorCentavos === lida.valorCentavos && Math.abs(a.notificacao.quando - n.quando) <= JANELA_ECO_MS);
    if (eco) {
      // fica com o nome de loja melhor dos dois avisos
      if (!eco.comentario && lida.estabelecimento) eco.comentario = lida.estabelecimento;
      ignoradas.push(n.id);
      continue;
    }
    // eco de um aviso que já foi lançado (em segundo plano, logo que chegou)
    const jaLancado = listaImportados.find((i) => i.tipo === lida.tipo && i.valor === lida.valorCentavos && Math.abs(i.quando - n.quando) <= JANELA_ECO_LANCADO_MS);
    if (jaLancado) {
      // o segundo aviso às vezes traz o nome da loja que faltou no primeiro
      if (lida.estabelecimento) await db.runAsync("UPDATE transacoes SET comentario = ? WHERE id = ? AND (comentario IS NULL OR comentario = '')", [lida.estabelecimento, jaLancado.tid]);
      ignoradas.push(n.id);
      continue;
    }
    const sugestao: Sugestao = {
      notificacao: n,
      tipo: lida.tipo,
      valorCentavos: lida.valorCentavos,
      categoriaId,
      servicoId,
      contaId,
      data,
      comentario: lida.estabelecimento,
      duplicada,
      confirmar: !!lida.confirmar,
      boleto: lida.boleto ?? null,
    };
    sugestoes.push(sugestao);
    aceitas.push(sugestao);
  }
  return { sugestoes, ignoradas };
}

export async function registrarSugestao(db: SQLiteDatabase, s: Sugestao) {
  const tid = await registrarLancamento(db, {
    tipo: s.tipo,
    valorCentavos: s.valorCentavos,
    categoriaId: s.categoriaId,
    servicoId: s.servicoId,
    contaId: s.contaId,
    data: s.data,
    comentario: s.comentario,
  });
  const conta = (await db.getFirstAsync<{ nome: string; tipo: string }>('SELECT nome, tipo FROM contas WHERE id = ?', [s.contaId])) ?? null;
  await anotarImportado(db, { tid, banco: s.notificacao.banco, descricao: s.comentario || 'Compra', valor: s.valorCentavos, tipo: s.tipo, quando: Date.now(), conta: conta ? `${conta.tipo === 'cartao' ? 'cartão ' : ''}${conta.nome}` : undefined });
  return tid;
}

export async function listarImportados(db: SQLiteDatabase): Promise<Importado[]> {
  try {
    const v = JSON.parse((await obterAjustes(db)).importadosBanco ?? '[]');
    return Array.isArray(v) ? (v as Importado[]) : [];
  } catch {
    return [];
  }
}

async function anotarImportado(db: SQLiteDatabase, i: Importado) {
  const lista = await listarImportados(db);
  lista.unshift(i);
  await definirAjuste(db, 'importadosBanco', JSON.stringify(lista.slice(0, 300)));
}

export async function lancarAutomatico(db: SQLiteDatabase) {
  return (await obterAjustes(db)).leitorAutomatico !== '0';
}

/**
 * Importa a fila. No modo automático, lança tudo que não parecer repetido; o que parecer
 * repetido fica esperando revisão. Fora do automático, tudo espera revisão.
 * Devolve quantos foram lançados agora.
 */
let importando = false;

/**
 * Importa a fila. O app aberto e a tarefa em segundo plano podem chamar ao mesmo tempo:
 * só uma roda por vez, para não lançar a mesma compra duas vezes.
 */
export type ResultadoImportacao = { feitos: Importado[]; boletos: { titulo: string; valor: number }[] };

export async function importarPendentes(db: SQLiteDatabase): Promise<ResultadoImportacao> {
  if (!LeitorNotificacoes || importando) return { feitos: [], boletos: [] };
  importando = true;
  try {
    return await importarFila(db);
  } finally {
    importando = false;
  }
}

async function importarFila(db: SQLiteDatabase): Promise<ResultadoImportacao> {
  const vazio: ResultadoImportacao = { feitos: [], boletos: [] };
  if (!LeitorNotificacoes) return vazio;
  await desfazerAlertasDeCotacao(db);
  const fila = pendentesNativas();
  if (!fila.length) return vazio;
  const { sugestoes: todas, ignoradas } = await montarSugestoes(db, fila);
  if (ignoradas.length) LeitorNotificacoes.remover(ignoradas);

  // boleto que chegou não é gasto ainda: vai para a Agenda, com lembrete
  const boletos: ResultadoImportacao['boletos'] = [];
  const paraAgenda: string[] = [];
  for (const s of todas.filter((x) => x.boleto)) {
    const id = await anotarBoletoDaNotificacao(db, {
      notificacaoId: s.notificacao.id,
      titulo: s.comentario || 'Boleto',
      valorCentavos: s.valorCentavos,
      vencimento: s.boleto?.vencimento ?? null,
      recebidoEm: new Date(s.notificacao.quando),
    });
    if (id) boletos.push({ titulo: s.comentario || 'Boleto', valor: s.valorCentavos });
    paraAgenda.push(s.notificacao.id);
  }
  if (paraAgenda.length) LeitorNotificacoes.remover(paraAgenda);
  const sugestoes = todas.filter((x) => !x.boleto);

  if (!(await lancarAutomatico(db))) return { feitos: [], boletos };
  const feitos: Importado[] = [];
  const lancadas: string[] = [];
  for (const s of sugestoes) {
    if (s.duplicada || s.confirmar) continue;
    const tid = await registrarSugestao(db, s);
    const registro = (await listarImportados(db))[0];
    feitos.push(registro?.tid === tid ? registro : { tid, banco: s.notificacao.banco, descricao: s.comentario || 'Compra', valor: s.valorCentavos, tipo: s.tipo, quando: Date.now() });
    lancadas.push(s.notificacao.id);
  }
  if (lancadas.length) LeitorNotificacoes.remover(lancadas);
  return { feitos, boletos };
}

/**
 * Até a 1.7.1 um alerta de cotação ("ARB caiu 6,1% em 24h ⬇️ / Agora está valendo R$ 0,57")
 * virava compra com a loja "24h". Desfaz esses lançamentos uma única vez.
 */
export async function desfazerAlertasDeCotacao(db: SQLiteDatabase) {
  if ((await obterAjustes(db)).limpouCotacao === '1') return 0;
  const lista = await listarImportados(db);
  const errados = lista.filter((i) => /^\d{1,2}h\b/i.test(i.descricao.trim()));
  for (const i of errados) {
    const t = await db.getFirstAsync<{ id: number }>('SELECT id FROM transacoes WHERE id = ? AND valor_centavos = ?', [i.tid, i.valor]);
    if (t) await excluirTransacao(db, t.id);
  }
  if (errados.length) await definirAjuste(db, 'importadosBanco', JSON.stringify(lista.filter((i) => !errados.includes(i))));
  await definirAjuste(db, 'limpouCotacao', '1');
  return errados.length;
}
