// Eventos e viagens: uma etiqueta para juntar gastos de várias categorias (ex.: "Viagem Floripa").
import type { SQLiteDatabase } from 'expo-sqlite';

export type Evento = {
  id: number;
  nome: string;
  icone: string;
  cor: string;
  ativo: number;
  criado_em: string;
  orcamento_centavos: number | null; // quanto pretende gastar
  data_inicio: string | null; // datas planejadas (viagem)
  data_fim: string | null;
  total: number;
  guardado: number; // reservado para a viagem
  qtd: number;
  inicio: string | null; // primeiro e último lançamento
  fim: string | null;
};

export const ICONES_EVENTO = ['airplane', 'beach', 'party-popper', 'cake-variant', 'car', 'tent', 'ticket-outline', 'gift-outline', 'home-heart', 'school-outline'];
export const CORES_EVENTO = ['#4F9DFF', '#22B585', '#F5A524', '#F05252', '#9B5CFF', '#EC4899', '#14B8A6', '#8A8F98'];

const SQL = `
  SELECT e.*,
         COALESCE(SUM(CASE WHEN t.tipo = 'despesa' THEN t.valor_centavos ELSE 0 END), 0) AS total,
         COUNT(t.id) AS qtd, MIN(t.data) AS inicio, MAX(t.data) AS fim,
         COALESCE((SELECT SUM(r.valor_centavos) FROM evento_reservas r WHERE r.evento_id = e.id), 0) AS guardado
    FROM eventos e LEFT JOIN transacoes t ON t.evento_id = e.id`;

export function listarEventos(db: SQLiteDatabase) {
  return db.getAllAsync<Evento>(`${SQL} GROUP BY e.id ORDER BY e.ativo DESC, e.id DESC`);
}

export function obterEvento(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<Evento>(`${SQL} WHERE e.id = ? GROUP BY e.id`, [id]);
}

export async function salvarEvento(
  db: SQLiteDatabase,
  e: { id?: number | null; nome: string; icone: string; cor: string; orcamento?: number | null; dataInicio?: string | null; dataFim?: string | null },
) {
  const nome = e.nome.trim().slice(0, 40);
  if (!nome) throw new Error('Dê um nome ao evento.');
  const orc = e.orcamento && e.orcamento > 0 ? Math.round(e.orcamento) : null;
  const ehData = (d?: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
  let ini = ehData(e.dataInicio);
  let fim = ehData(e.dataFim);
  if (ini && fim && fim < ini) [ini, fim] = [fim, ini];
  if (e.id) {
    await db.runAsync('UPDATE eventos SET nome = ?, icone = ?, cor = ?, orcamento_centavos = ?, data_inicio = ?, data_fim = ? WHERE id = ?', [nome, e.icone, e.cor, orc, ini, fim, e.id]);
    return e.id;
  }
  return (await db.runAsync('INSERT INTO eventos (nome, icone, cor, orcamento_centavos, data_inicio, data_fim) VALUES (?, ?, ?, ?, ?, ?)', [nome, e.icone, e.cor, orc, ini, fim])).lastInsertRowId;
}

/** Situação da viagem: quanto falta para começar, quantos dias restam e quanto dá para gastar por dia. */
export function situacaoDaViagem(e: Pick<Evento, 'orcamento_centavos' | 'data_inicio' | 'data_fim' | 'total'>, hoje: string) {
  const dias = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 86_400_000);
  const restaOrcamento = e.orcamento_centavos ? e.orcamento_centavos - e.total : null;
  if (e.data_inicio && hoje < e.data_inicio) return { fase: 'antes' as const, faltamDias: dias(hoje, e.data_inicio), restaOrcamento, porDia: null };
  if (e.data_inicio && e.data_fim && hoje <= e.data_fim) {
    const diasRestantes = dias(hoje, e.data_fim) + 1;
    return { fase: 'durante' as const, faltamDias: 0, restaOrcamento, porDia: restaOrcamento !== null ? Math.max(0, Math.floor(restaOrcamento / diasRestantes)) : null, diasRestantes };
  }
  return { fase: e.data_fim && hoje > e.data_fim ? ('depois' as const) : ('sem-data' as const), faltamDias: 0, restaOrcamento, porDia: null };
}

export function definirEventoAtivo(db: SQLiteDatabase, id: number, ativo: boolean) {
  return db.runAsync('UPDATE eventos SET ativo = ? WHERE id = ?', [ativo ? 1 : 0, id]);
}

/** Guarda (valor positivo) ou retira (negativo) dinheiro reservado para a viagem. */
export async function guardarParaEvento(db: SQLiteDatabase, id: number, valorCentavos: number, data: string) {
  if (!Number.isInteger(valorCentavos) || valorCentavos === 0) throw new Error('Valor inválido.');
  await db.runAsync('INSERT INTO evento_reservas (evento_id, valor_centavos, data) VALUES (?, ?, ?)', [id, valorCentavos, data]);
}

/** Apaga o evento; os lançamentos continuam, só perdem a etiqueta. */
export async function excluirEvento(db: SQLiteDatabase, id: number) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE transacoes SET evento_id = NULL WHERE evento_id = ?', [id]);
    await db.runAsync('DELETE FROM evento_reservas WHERE evento_id = ?', [id]);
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
