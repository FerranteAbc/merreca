// Evolução mês a mês e "nota" de saúde financeira (0 a 100).
// A nota é transparente: cada parte mostra quantos pontos deu e por quê.
import type { SQLiteDatabase } from 'expo-sqlite';
import type { Cores } from '../tema';
import { deslocarMes, formatarReais, mesAtual } from '../utils/formato';

export type MesEvolucao = {
  mes: string; // AAAA-MM
  renda: number;
  despesa: number;
};

export type ParteNota = { titulo: string; pontos: number; maximo: number; detalhe: string };
export type Nota = { valor: number; faixa: 'otimo' | 'bom' | 'atencao' | 'ruim'; partes: ParteNota[] };

export const ROTULO_FAIXA: Record<Nota['faixa'], string> = {
  otimo: 'Ótimo',
  bom: 'Bom',
  atencao: 'Atenção',
  ruim: 'Ruim',
};

/** Cor de cada faixa da nota. */
export function corDaFaixa(c: Cores, faixa: Nota['faixa']) {
  return { otimo: c.renda, bom: '#4F9DFF', atencao: c.alerta, ruim: c.despesa }[faixa];
}

const limitar = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

/**
 * Calcula a nota de um mês.
 * - Sobra do mês (50 pts): guardar 20% ou mais da renda vale nota cheia; gastar mais do que entrou vale 0.
 * - Comparação com a média dos 3 meses anteriores (25 pts): gastar igual ou menos vale nota cheia; 30% acima vale 0.
 * - Limites por categoria (25 pts): proporção de limites respeitados. Sem limites criados, metade dos pontos.
 */
export function calcularNota(
  atual: MesEvolucao,
  anteriores: MesEvolucao[],
  limites: { gasto: number; limite: number }[],
): Nota {
  const partes: ParteNota[] = [];

  // 1) sobra
  const sobra = atual.renda - atual.despesa;
  const taxa = atual.renda > 0 ? sobra / atual.renda : atual.despesa > 0 ? -1 : 0;
  const pSobra = Math.round(50 * limitar(taxa / 0.2));
  partes.push({
    titulo: 'Sobra do mês',
    pontos: pSobra,
    maximo: 50,
    detalhe:
      atual.renda === 0
        ? atual.despesa > 0
          ? 'Teve gasto, mas nenhuma entrada registrada'
          : 'Sem movimentação no mês'
        : taxa >= 0
          ? `Sobrou ${Math.round(taxa * 100)}% do que entrou (meta: 20%)`
          : `Gastou ${formatarReais(atual.despesa - atual.renda)} a mais do que entrou`,
  });

  // 2) tendência
  const base = anteriores.filter((m) => m.despesa > 0);
  if (base.length === 0) {
    partes.push({ titulo: 'Comparação com meses anteriores', pontos: 13, maximo: 25, detalhe: 'Ainda não há meses anteriores para comparar' });
  } else {
    const media = base.reduce((s, m) => s + m.despesa, 0) / base.length;
    const aumento = (atual.despesa - media) / media;
    const pTend = Math.round(25 * limitar(1 - aumento / 0.3));
    partes.push({
      titulo: 'Comparação com meses anteriores',
      pontos: pTend,
      maximo: 25,
      detalhe:
        Math.abs(aumento) < 0.01
          ? 'Gastou o mesmo que a média dos meses anteriores'
          : aumento < 0
            ? `Gastou ${Math.round(-aumento * 100)}% menos que a média`
            : `Gastou ${Math.round(aumento * 100)}% mais que a média`,
    });
  }

  // 3) limites
  if (limites.length === 0) {
    partes.push({ titulo: 'Limites por categoria', pontos: 13, maximo: 25, detalhe: 'Crie limites em Planejar para ganhar estes pontos' });
  } else {
    const ok = limites.filter((l) => l.gasto <= l.limite).length;
    partes.push({
      titulo: 'Limites por categoria',
      pontos: Math.round((25 * ok) / limites.length),
      maximo: 25,
      detalhe: `${ok} de ${limites.length} ${limites.length === 1 ? 'limite respeitado' : 'limites respeitados'}`,
    });
  }

  const valor = partes.reduce((s, p) => s + p.pontos, 0);
  const faixa = valor >= 80 ? 'otimo' : valor >= 60 ? 'bom' : valor >= 40 ? 'atencao' : 'ruim';
  return { valor, faixa, partes };
}

/** Entradas e saídas dos últimos `meses` meses (o último é o mês `ate`). Meses sem nada vêm zerados. */
export async function evolucaoMensal(db: SQLiteDatabase, meses = 6, ate = mesAtual()): Promise<MesEvolucao[]> {
  const inicio = deslocarMes(ate, -(meses - 1));
  const linhas = await db.getAllAsync<{ mes: string; tipo: 'despesa' | 'renda'; total: number }>(
    `SELECT substr(data, 1, 7) AS mes, tipo, SUM(valor_centavos) AS total
       FROM transacoes WHERE substr(data, 1, 7) BETWEEN ? AND ? GROUP BY mes, tipo`,
    [inicio, ate],
  );
  const lista: MesEvolucao[] = [];
  for (let i = 0; i < meses; i++) {
    const mes = deslocarMes(inicio, i);
    lista.push({
      mes,
      renda: linhas.find((l) => l.mes === mes && l.tipo === 'renda')?.total ?? 0,
      despesa: linhas.find((l) => l.mes === mes && l.tipo === 'despesa')?.total ?? 0,
    });
  }
  return lista;
}

/** Limites de cada categoria com o gasto de um mês. */
async function limitesDoMes(db: SQLiteDatabase, mes: string) {
  return db.getAllAsync<{ gasto: number; limite: number }>(
    `SELECT o.limite_centavos AS limite,
            COALESCE((SELECT SUM(t.valor_centavos) FROM transacoes t
                       WHERE t.categoria_id = o.categoria_id AND t.tipo = 'despesa' AND substr(t.data, 1, 7) = ?), 0) AS gasto
       FROM orcamentos o JOIN categorias c ON c.id = o.categoria_id WHERE c.ativa = 1`,
    [mes],
  );
}

/** Evolução dos últimos meses com a nota de cada um. */
export async function evolucaoComNotas(db: SQLiteDatabase, meses = 6) {
  // busca 3 meses a mais para a comparação do primeiro mês mostrado
  const todos = await evolucaoMensal(db, meses + 3);
  const resultado: (MesEvolucao & { nota: Nota })[] = [];
  for (let i = 3; i < todos.length; i++) {
    const atual = todos[i];
    resultado.push({ ...atual, nota: calcularNota(atual, todos.slice(i - 3, i), await limitesDoMes(db, atual.mes)) });
  }
  // meses antes de começar a usar o app não entram (dariam nota baixa sem motivo)
  const primeiro = resultado.findIndex((m) => m.renda > 0 || m.despesa > 0);
  return primeiro === -1 ? [] : resultado.slice(primeiro);
}

export type Sequencia = { id: string; icone: string; titulo: string; meses: number };

/** Quantos meses seguidos (do mais recente para trás) cumprem a condição. */
function seguidos<T>(lista: T[], ok: (x: T) => boolean) {
  let n = 0;
  for (let i = lista.length - 1; i >= 0 && ok(lista[i]); i--) n++;
  return n;
}

/** Sequências para motivar: nota boa, sobra no azul e limites respeitados, mês após mês. */
export function calcularSequencias(itens: (MesEvolucao & { nota: Nota })[]): Sequencia[] {
  const limites = (x: { nota: Nota }) => x.nota.partes.find((p) => p.titulo === 'Limites por categoria');
  return [
    { id: 'nota', icone: 'star-shooting-outline', titulo: 'com nota Bom ou Ótimo', meses: seguidos(itens, (x) => x.nota.valor >= 60) },
    { id: 'sobra', icone: 'piggy-bank-outline', titulo: 'gastando menos do que entrou', meses: seguidos(itens, (x) => x.renda > x.despesa) },
    {
      id: 'limites',
      icone: 'bullseye-arrow',
      titulo: 'dentro de todos os limites',
      meses: seguidos(itens, (x) => {
        const p = limites(x);
        return !!p && p.pontos === p.maximo && !p.detalhe.startsWith('Crie');
      }),
    },
  ];
}

/** Os 12 meses de um ano (entradas e saídas) e as categorias que mais pesaram. */
export async function visaoAnual(db: SQLiteDatabase, ano: number) {
  const linhas = await db.getAllAsync<{ mes: string; tipo: 'despesa' | 'renda'; total: number }>(
    `SELECT substr(data, 1, 7) AS mes, tipo, SUM(valor_centavos) AS total
       FROM transacoes WHERE substr(data, 1, 4) = ? GROUP BY mes, tipo`,
    [String(ano)],
  );
  const meses: MesEvolucao[] = Array.from({ length: 12 }, (_, i) => {
    const mes = `${ano}-${String(i + 1).padStart(2, '0')}`;
    return {
      mes,
      renda: linhas.find((l) => l.mes === mes && l.tipo === 'renda')?.total ?? 0,
      despesa: linhas.find((l) => l.mes === mes && l.tipo === 'despesa')?.total ?? 0,
    };
  });
  const categorias = await db.getAllAsync<{ id: number; nome: string; icone: string; cor: string; total: number }>(
    `SELECT c.id, c.nome, c.icone, c.cor, SUM(t.valor_centavos) AS total
       FROM transacoes t JOIN categorias c ON c.id = t.categoria_id
      WHERE t.tipo = 'despesa' AND substr(t.data, 1, 4) = ?
      GROUP BY c.id ORDER BY total DESC LIMIT 5`,
    [String(ano)],
  );
  return { meses, categorias, ...resumirAno(meses) };
}

/** Totais, média e melhor/pior mês (só meses com movimento). Função pura. */
export function resumirAno(meses: MesEvolucao[]) {
  const usados = meses.filter((m) => m.renda || m.despesa);
  const renda = meses.reduce((s, m) => s + m.renda, 0);
  const despesa = meses.reduce((s, m) => s + m.despesa, 0);
  const sobra = (m: MesEvolucao) => m.renda - m.despesa;
  const ordenados = [...usados].sort((a, b) => sobra(b) - sobra(a));
  return {
    renda,
    despesa,
    mediaGasto: usados.length ? Math.round(despesa / usados.length) : 0,
    melhor: ordenados[0] ?? null,
    pior: ordenados.length > 1 ? ordenados[ordenados.length - 1] : null,
    mesesComDados: usados.length,
  };
}
