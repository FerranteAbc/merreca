// Desafios semanais: 7 dias para cumprir uma meta pequena (ex.: sem delivery).
// Um por vez. Cumprir conta para as conquistas.
import type { SQLiteDatabase } from 'expo-sqlite';
import { dataISO } from '../utils/formato';

export type TipoDesafio = 'sem-categoria' | 'teto' | 'menos-que-passada' | 'registro';

export type Desafio = {
  id: number;
  tipo: TipoDesafio;
  alvo: string | null;
  inicio: string;
  fim: string;
  status: 'andamento' | 'ganhou' | 'perdeu' | 'desistiu';
};

export const MODELOS: { tipo: TipoDesafio; titulo: string; texto: string; icone: string; cor: string }[] = [
  { tipo: 'sem-categoria', titulo: 'Uma semana sem...', texto: 'Escolha uma categoria (delivery, lanche, apps...) e fique 7 dias sem gastar nela.', icone: 'food-off-outline', cor: '#FF4FA3' },
  { tipo: 'teto', titulo: 'Semana com teto', texto: 'Gaste no máximo um valor nos próximos 7 dias (fixos e parcelas não contam).', icone: 'speedometer-slow', cor: '#4F9DFF' },
  { tipo: 'menos-que-passada', titulo: 'Melhor que a semana passada', texto: 'Gaste menos nos próximos 7 dias do que nos 7 dias anteriores.', icone: 'trending-down', cor: '#22B585' },
  { tipo: 'registro', titulo: 'Tudo anotado', texto: 'Registre algo em pelo menos 5 dos próximos 7 dias.', icone: 'notebook-edit-outline', cor: '#F5A524' },
];

const somaDias = (iso: string, n: number) => {
  const [a, m, d] = iso.split('-').map(Number);
  return dataISO(new Date(a, m - 1, d + n));
};

export function desafioAtual(db: SQLiteDatabase) {
  return db.getFirstAsync<Desafio>("SELECT * FROM desafios WHERE status = 'andamento' ORDER BY id DESC LIMIT 1");
}

export function historicoDesafios(db: SQLiteDatabase) {
  return db.getAllAsync<Desafio>("SELECT * FROM desafios WHERE status != 'andamento' ORDER BY id DESC LIMIT 30");
}

export async function desafiosGanhos(db: SQLiteDatabase) {
  return (await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM desafios WHERE status = 'ganhou'"))?.n ?? 0;
}

export async function comecarDesafio(db: SQLiteDatabase, tipo: TipoDesafio, alvo: string | null, hoje = new Date()) {
  if (await desafioAtual(db)) throw new Error('Termine o desafio atual primeiro.');
  if (tipo === 'sem-categoria' && !alvo) throw new Error('Escolha a categoria.');
  if (tipo === 'teto' && !(Number(alvo) > 0)) throw new Error('Escolha o teto.');
  const inicio = dataISO(hoje);
  await db.runAsync('INSERT INTO desafios (tipo, alvo, inicio, fim) VALUES (?, ?, ?, ?)', [tipo, alvo, inicio, somaDias(inicio, 6)]);
}

export function desistirDesafio(db: SQLiteDatabase, id: number) {
  return db.runAsync("UPDATE desafios SET status = 'desistiu' WHERE id = ? AND status = 'andamento'", [id]);
}

export type Progresso = { atual: number; meta: number; diasPassados: number; perdeu: boolean; texto: string };

/** Onde o desafio está agora (os números da tela). */
export async function progressoDesafio(db: SQLiteDatabase, d: Desafio, hoje = new Date()): Promise<Progresso> {
  const h = dataISO(hoje);
  const ate = h < d.fim ? h : d.fim;
  const diasPassados = Math.min(7, Math.max(1, Math.round((new Date(ate + 'T12:00').getTime() - new Date(d.inicio + 'T12:00').getTime()) / 86_400_000) + 1));
  const gasto = async (de: string, a: string, extra = '', args: (string | number)[] = []) =>
    (
      await db.getFirstAsync<{ n: number }>(
        `SELECT COALESCE(SUM(valor_centavos), 0) AS n FROM transacoes
          WHERE tipo = 'despesa' AND recorrente_id IS NULL AND parcela_grupo IS NULL AND data BETWEEN ? AND ? ${extra}`,
        [de, a, ...args],
      )
    )?.n ?? 0;
  if (d.tipo === 'sem-categoria') {
    const n = await gasto(d.inicio, ate, 'AND categoria_id = ?', [Number(d.alvo)]);
    return { atual: n, meta: 0, diasPassados, perdeu: n > 0, texto: n > 0 ? 'Rolou um gasto nessa categoria' : `${diasPassados} de 7 dias sem gastar` };
  }
  if (d.tipo === 'teto') {
    const n = await gasto(d.inicio, ate);
    const teto = Number(d.alvo);
    return { atual: n, meta: teto, diasPassados, perdeu: n > teto, texto: n > teto ? 'Passou do teto' : 'gastos até agora' };
  }
  if (d.tipo === 'menos-que-passada') {
    const n = await gasto(d.inicio, ate);
    const antes = await gasto(somaDias(d.inicio, -7), somaDias(d.inicio, -1));
    return { atual: n, meta: antes, diasPassados, perdeu: n >= antes && antes > 0 && n > 0 && ate === d.fim, texto: `semana passada: ` };
  }
  const dias = (await db.getFirstAsync<{ n: number }>('SELECT COUNT(DISTINCT data) AS n FROM transacoes WHERE data BETWEEN ? AND ?', [d.inicio, ate]))?.n ?? 0;
  return { atual: dias, meta: 5, diasPassados, perdeu: dias + (7 - diasPassados) < 5, texto: `dias com registro` };
}

/** Fecha os desafios que terminaram (ou já perderam). Devolve os que acabaram agora. */
export async function avaliarDesafios(db: SQLiteDatabase, hoje = new Date()): Promise<Desafio[]> {
  const d = await desafioAtual(db);
  if (!d) return [];
  const h = dataISO(hoje);
  const p = await progressoDesafio(db, d, hoje);
  let status: Desafio['status'] | null = null;
  if (p.perdeu) status = 'perdeu';
  else if (h > d.fim) {
    if (d.tipo === 'menos-que-passada') status = p.atual < p.meta || (p.meta === 0 && p.atual === 0) ? 'ganhou' : 'perdeu';
    else if (d.tipo === 'registro') status = p.atual >= 5 ? 'ganhou' : 'perdeu';
    else status = 'ganhou';
  }
  if (!status) return [];
  await db.runAsync('UPDATE desafios SET status = ? WHERE id = ?', [status, d.id]);
  return [{ ...d, status }];
}
