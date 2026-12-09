import type { SQLiteDatabase } from 'expo-sqlite';

export type Retrospectiva = {
  ano: number;
  mes: string | null; // AAAA-MM na retrospectiva do mês; null na do ano
  registros: number;
  gasto: number;
  recebido: number;
  mesMaisCaro: { mes: string; total: number } | null;
  categoriaCampea: { nome: string; icone: string; cor: string; total: number } | null;
  servicoFavorito: { nome: string; vezes: number; total: number } | null;
  maiorGasto: { descricao: string; total: number; data: string } | null;
  diaDaSemana: { dia: number; total: number } | null; // 0 = domingo
  guardadoCaixinhas: number;
};

/**
 * Números para a retrospectiva em slides: do ano (`2026`) ou de um mês (`2026-11`).
 * No mês, "mesMaisCaro" vira o dia mais caro (AAAA-MM-DD).
 */
export async function gerarRetrospectiva(db: SQLiteDatabase, ano: number, mes: string | null = null): Promise<Retrospectiva> {
  const a = mes ?? String(ano);
  const n = a.length; // 4 (ano) ou 7 (mês): vem de número/regex, nunca de texto livre
  const um = async <T>(sql: string, params: (string | number)[] = [a]) => (await db.getFirstAsync<T>(sql, params)) ?? null;

  const totais = await um<{ registros: number; gasto: number; recebido: number }>(
    `SELECT COUNT(*) AS registros,
            COALESCE(SUM(CASE WHEN tipo = 'despesa' THEN valor_centavos END), 0) AS gasto,
            COALESCE(SUM(CASE WHEN tipo = 'renda' THEN valor_centavos END), 0) AS recebido
       FROM transacoes WHERE substr(data, 1, ${n}) = ? AND data <= date('now', 'localtime')`,
  );
  const mesMaisCaro = await um<{ mes: string; total: number }>(
    `SELECT substr(data, 1, ${mes ? 10 : 7}) AS mes, SUM(valor_centavos) AS total FROM transacoes
      WHERE tipo = 'despesa' AND substr(data, 1, ${n}) = ? AND data <= date('now', 'localtime') GROUP BY mes ORDER BY total DESC LIMIT 1`,
  );
  const categoriaCampea = await um<{ nome: string; icone: string; cor: string; total: number }>(
    `SELECT c.nome, c.icone, c.cor, SUM(t.valor_centavos) AS total FROM transacoes t JOIN categorias c ON c.id = t.categoria_id
      WHERE t.tipo = 'despesa' AND substr(t.data, 1, ${n}) = ? AND t.data <= date('now', 'localtime') GROUP BY c.id ORDER BY total DESC LIMIT 1`,
  );
  const servicoFavorito = await um<{ nome: string; vezes: number; total: number }>(
    `SELECT s.nome, COUNT(*) AS vezes, SUM(t.valor_centavos) AS total FROM transacoes t JOIN servicos s ON s.id = t.servico_id
      WHERE t.tipo = 'despesa' AND substr(t.data, 1, ${n}) = ? AND t.data <= date('now', 'localtime') GROUP BY s.id ORDER BY vezes DESC, total DESC LIMIT 1`,
  );
  const maiorGasto = await um<{ descricao: string; total: number; data: string }>(
    `SELECT COALESCE(t.comentario, s.nome, c.nome) AS descricao, t.valor_centavos AS total, t.data
       FROM transacoes t JOIN categorias c ON c.id = t.categoria_id LEFT JOIN servicos s ON s.id = t.servico_id
      WHERE t.tipo = 'despesa' AND substr(t.data, 1, ${n}) = ? AND t.data <= date('now', 'localtime') ORDER BY t.valor_centavos DESC LIMIT 1`,
  );
  const diaDaSemana = await um<{ dia: string; total: number }>(
    `SELECT strftime('%w', data) AS dia, SUM(valor_centavos) AS total FROM transacoes
      WHERE tipo = 'despesa' AND substr(data, 1, ${n}) = ? AND data <= date('now', 'localtime') GROUP BY dia ORDER BY total DESC LIMIT 1`,
  );
  const caixinhas = await um<{ n: number }>(
    `SELECT COALESCE(SUM(valor_centavos), 0) AS n FROM caixinha_movimentos WHERE substr(data, 1, ${n}) = ? AND data <= date('now', 'localtime')`,
  );

  return {
    ano,
    mes,
    registros: totais?.registros ?? 0,
    gasto: totais?.gasto ?? 0,
    recebido: totais?.recebido ?? 0,
    mesMaisCaro,
    categoriaCampea,
    servicoFavorito,
    maiorGasto,
    diaDaSemana: diaDaSemana ? { dia: Number(diaDaSemana.dia), total: diaDaSemana.total } : null,
    guardadoCaixinhas: caixinhas?.n ?? 0,
  };
}
