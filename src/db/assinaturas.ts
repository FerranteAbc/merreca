// Detector de assinaturas: gastos que se repetem todo mês (Netflix, Spotify, academia...)
// e ainda não são gasto fixo. Sugere virar fixo e mostra quanto custam por ano.
import type { SQLiteDatabase } from 'expo-sqlite';
import { normalizar } from '../utils/interpretar';
import { definirAjuste, obterAjustes } from './banco';
import { listarRecorrentes } from './extras';

export type LinhaAssinatura = {
  data: string;
  valor_centavos: number;
  comentario: string | null;
  servico_id: number | null;
  servico_nome: string | null;
  categoria_id: number;
  conta_id: number | null;
};

export type Assinatura = {
  chave: string;
  nome: string;
  valorMedio: number;
  meses: number;
  dia: number;
  porAno: number;
  categoriaId: number;
  servicoId: number | null;
  contaId: number | null;
};

const mediana = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

/** Chave que junta os lançamentos da mesma coisa: o serviço, ou o texto da descrição. */
function chaveDe(l: LinhaAssinatura) {
  if (l.servico_id) return `s:${l.servico_id}`;
  const t = normalizar(l.comentario ?? '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length >= 3 ? `t:${t}` : null;
}

/**
 * Função pura: acha o que se repete em pelo menos 3 meses diferentes (dos últimos 6),
 * com valor parecido (até 15% da mediana) e no máximo uma vez por mês.
 */
export function acharAssinaturas(linhas: LinhaAssinatura[], jaFixos: Set<string>, ignoradas: Set<string>): Assinatura[] {
  const grupos = new Map<string, LinhaAssinatura[]>();
  for (const l of linhas) {
    const k = chaveDe(l);
    if (!k || jaFixos.has(k) || ignoradas.has(k)) continue;
    grupos.set(k, [...(grupos.get(k) ?? []), l]);
  }
  const r: Assinatura[] = [];
  for (const [chave, itens] of grupos) {
    const porMes = new Map<string, LinhaAssinatura[]>();
    for (const i of itens) porMes.set(i.data.slice(0, 7), [...(porMes.get(i.data.slice(0, 7)) ?? []), i]);
    // assinatura é uma vez por mês; muitas compras no mesmo mês é hábito (padaria), não assinatura
    if (porMes.size < 3 || itens.length > porMes.size + 1) continue;
    const valores = itens.map((i) => i.valor_centavos);
    const med = mediana(valores);
    if (!valores.every((v) => Math.abs(v - med) <= med * 0.15)) continue;
    const ultimo = [...itens].sort((a, b) => b.data.localeCompare(a.data))[0];
    r.push({
      chave,
      nome: (ultimo.servico_nome ?? ultimo.comentario ?? 'Assinatura').trim(),
      valorMedio: med,
      meses: porMes.size,
      dia: Number(ultimo.data.slice(8, 10)),
      porAno: med * 12,
      categoriaId: ultimo.categoria_id,
      servicoId: ultimo.servico_id,
      contaId: ultimo.conta_id,
    });
  }
  return r.sort((a, b) => b.porAno - a.porAno);
}

export async function detectarAssinaturas(db: SQLiteDatabase, hoje = new Date()): Promise<Assinatura[]> {
  const desde = new Date(hoje.getFullYear(), hoje.getMonth() - 5, 1);
  const de = `${desde.getFullYear()}-${String(desde.getMonth() + 1).padStart(2, '0')}-01`;
  const linhas = await db.getAllAsync<LinhaAssinatura>(
    `SELECT t.data, t.valor_centavos, t.comentario, t.servico_id, s.nome AS servico_nome, t.categoria_id, t.conta_id
       FROM transacoes t LEFT JOIN servicos s ON s.id = t.servico_id
      WHERE t.tipo = 'despesa' AND t.parcela_grupo IS NULL AND t.recorrente_id IS NULL AND t.data >= ?`,
    [de],
  );
  // o que já é gasto fixo não aparece de novo
  const jaFixos = new Set<string>();
  for (const f of await listarRecorrentes(db)) {
    if (f.servico_id) jaFixos.add(`s:${f.servico_id}`);
    const t = normalizar(f.descricao ?? '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (t) jaFixos.add(`t:${t}`);
  }
  return acharAssinaturas(linhas, jaFixos, new Set(await ignoradas(db)));
}

async function ignoradas(db: SQLiteDatabase): Promise<string[]> {
  try {
    const v = JSON.parse((await obterAjustes(db)).assinaturasIgnoradas ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export async function ignorarAssinatura(db: SQLiteDatabase, chave: string) {
  const l = await ignoradas(db);
  if (!l.includes(chave)) await definirAjuste(db, 'assinaturasIgnoradas', JSON.stringify([...l, chave].slice(-100)));
}
