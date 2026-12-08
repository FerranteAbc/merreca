// Eventos e viagens: uma etiqueta para juntar gastos de várias categorias (ex.: "Viagem Floripa").
import type { SQLiteDatabase } from 'expo-sqlite';

export type Evento = { id: number; nome: string; icone: string; cor: string; ativo: number; criado_em: string; total: number; qtd: number; inicio: string | null; fim: string | null };

export const ICONES_EVENTO = ['airplane', 'beach', 'party-popper', 'cake-variant', 'car', 'tent', 'ticket-outline', 'gift-outline', 'home-heart', 'school-outline'];
export const CORES_EVENTO = ['#4F9DFF', '#22B585', '#F5A524', '#F05252', '#9B5CFF', '#EC4899', '#14B8A6', '#8A8F98'];

const SQL = `
  SELECT e.*,
         COALESCE(SUM(CASE WHEN t.tipo = 'despesa' THEN t.valor_centavos ELSE 0 END), 0) AS total,
         COUNT(t.id) AS qtd, MIN(t.data) AS inicio, MAX(t.data) AS fim
    FROM eventos e LEFT JOIN transacoes t ON t.evento_id = e.id`;

export function listarEventos(db: SQLiteDatabase) {
  return db.getAllAsync<Evento>(`${SQL} GROUP BY e.id ORDER BY e.ativo DESC, e.id DESC`);
}

export function obterEvento(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<Evento>(`${SQL} WHERE e.id = ? GROUP BY e.id`, [id]);
}

export async function salvarEvento(db: SQLiteDatabase, e: { id?: number | null; nome: string; icone: string; cor: string }) {
  const nome = e.nome.trim().slice(0, 40);
  if (!nome) throw new Error('Dê um nome ao evento.');
  if (e.id) {
    await db.runAsync('UPDATE eventos SET nome = ?, icone = ?, cor = ? WHERE id = ?', [nome, e.icone, e.cor, e.id]);
    return e.id;
  }
  return (await db.runAsync('INSERT INTO eventos (nome, icone, cor) VALUES (?, ?, ?)', [nome, e.icone, e.cor])).lastInsertRowId;
}

export function definirEventoAtivo(db: SQLiteDatabase, id: number, ativo: boolean) {
  return db.runAsync('UPDATE eventos SET ativo = ? WHERE id = ?', [ativo ? 1 : 0, id]);
}

/** Apaga o evento; os lançamentos continuam, só perdem a etiqueta. */
export async function excluirEvento(db: SQLiteDatabase, id: number) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE transacoes SET evento_id = NULL WHERE evento_id = ?', [id]);
    await db.runAsync('DELETE FROM eventos WHERE id = ?', [id]);
  });
}

/** Gastos do evento por categoria (para o resumo). */
export function gastosDoEventoPorCategoria(db: SQLiteDatabase, id: number) {
  return db.getAllAsync<{ id: number; nome: string; icone: string; cor: string; total: number }>(
    `SELECT c.id, c.nome, c.icone, c.cor, SUM(t.valor_centavos) AS total
       FROM transacoes t JOIN categorias c ON c.id = t.categoria_id
      WHERE t.evento_id = ? AND t.tipo = 'despesa'
      GROUP BY c.id ORDER BY total DESC`,
    [id],
  );
}
