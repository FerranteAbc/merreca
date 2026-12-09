// Transforma as notificações de banco capturadas pelo módulo nativo em lançamentos.
// Roda quando o app abre ou volta para a frente. Nada sai do celular.
import type { SQLiteDatabase } from 'expo-sqlite';
import { LeitorNotificacoes, type NotificacaoBanco } from '../../modules/leitor-notificacoes';
import { dataISO } from '../utils/formato';
import { interpretar, normalizar } from '../utils/interpretar';
import { lerNotificacaoBanco } from '../utils/notificacaoBanco';
import { definirAjuste, listarContas, listarTodasCategorias, listarTodosServicos, obterAjustes, type Conta } from './banco';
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
};

export type Importado = { tid: number; banco: string; descricao: string; valor: number; tipo: 'despesa' | 'renda'; quando: number };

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

/** Conta do banco da notificação: "Nubank" acha a conta/cartão com "nu" no nome. */
export function contaDoBanco(banco: string, credito: boolean, contas: Pick<Conta, 'id' | 'nome' | 'tipo'>[]) {
  const chave = normalizar(banco).split(' ')[0]; // "nubank", "inter", "itau", "c6"...
  const doBanco = contas.filter((c) => normalizar(c.nome).includes(chave) || (chave === 'nubank' && /\bnu\b/.test(normalizar(c.nome))));
  const preferida = doBanco.find((c) => (credito ? c.tipo === 'cartao' : c.tipo !== 'cartao'));
  return (preferida ?? doBanco[0])?.id ?? null;
}

/** Monta as sugestões de lançamento a partir da fila de notificações. */
export async function montarSugestoes(db: SQLiteDatabase, fila: NotificacaoBanco[]): Promise<{ sugestoes: Sugestao[]; ignoradas: string[] }> {
  const categorias = await listarTodasCategorias(db);
  const servicos = await listarTodosServicos(db);
  const contas = await listarContas(db);
  const sugestoes: Sugestao[] = [];
  const ignoradas: string[] = [];

  for (const n of fila) {
    const lida = lerNotificacaoBanco(n.titulo, n.texto);
    if (!lida || !contas.length) {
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
    const contaId = contaDoBanco(n.banco, lida.credito, contas) ?? base?.contaId ?? contas[0].id;
    // mesmo valor e tipo num intervalo de um dia: provavelmente você já lançou à mão
    const igual = await db.getFirstAsync<{ id: number }>(
      `SELECT id FROM transacoes WHERE valor_centavos = ? AND tipo = ? AND data BETWEEN date(?, '-1 day') AND date(?, '+1 day') LIMIT 1`,
      [lida.valorCentavos, lida.tipo, data, data],
    );
    sugestoes.push({
      notificacao: n,
      tipo: lida.tipo,
      valorCentavos: lida.valorCentavos,
      categoriaId,
      servicoId: base && base.tipo === lida.tipo ? base.servicoId : null,
      contaId,
      data,
      comentario: lida.estabelecimento,
      duplicada: !!igual,
    });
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
  await anotarImportado(db, { tid, banco: s.notificacao.banco, descricao: s.comentario || 'Compra', valor: s.valorCentavos, tipo: s.tipo, quando: Date.now() });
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
  await definirAjuste(db, 'importadosBanco', JSON.stringify(lista.slice(0, 30)));
}

export async function lancarAutomatico(db: SQLiteDatabase) {
  return (await obterAjustes(db)).leitorAutomatico !== '0';
}

/**
 * Importa a fila. No modo automático, lança tudo que não parecer repetido; o que parecer
 * repetido fica esperando revisão. Fora do automático, tudo espera revisão.
 * Devolve quantos foram lançados agora.
 */
export async function importarPendentes(db: SQLiteDatabase): Promise<Importado[]> {
  if (!LeitorNotificacoes) return [];
  const fila = pendentesNativas();
  if (!fila.length) return [];
  const { sugestoes, ignoradas } = await montarSugestoes(db, fila);
  if (ignoradas.length) LeitorNotificacoes.remover(ignoradas);
  if (!(await lancarAutomatico(db))) return [];
  const feitos: Importado[] = [];
  const lancadas: string[] = [];
  for (const s of sugestoes) {
    if (s.duplicada) continue;
    const tid = await registrarSugestao(db, s);
    feitos.push({ tid, banco: s.notificacao.banco, descricao: s.comentario || 'Compra', valor: s.valorCentavos, tipo: s.tipo, quando: Date.now() });
    lancadas.push(s.notificacao.id);
  }
  if (lancadas.length) LeitorNotificacoes.remover(lancadas);
  return feitos;
}
