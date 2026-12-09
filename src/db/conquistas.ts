// Conquistas: cuidar bem do dinheiro desbloqueia molduras para a foto, fundos e cores exclusivos.
// A nota só conta de meses já fechados (o mês corrente muda todo dia e seria fácil "ganhar" no dia 2).
// O que foi desbloqueado fica para sempre, mesmo que um mês depois vá mal.
import type { SQLiteDatabase } from 'expo-sqlite';
import { mesAtual } from '../utils/formato';
import { definirAjuste, obterAjustes } from './banco';
import { desafiosGanhos } from './desafios';
import { evolucaoComNotas } from './evolucao';

export type Premio = { tipo: 'moldura' | 'fundo' | 'acento'; id: string; nome: string };

export type Conquista = {
  id: string;
  titulo: string;
  descricao: string;
  icone: string;
  cor: string;
  premios: Premio[];
};

export const CONQUISTAS: Conquista[] = [
  {
    id: 'primeiros-passos',
    titulo: 'Primeiros passos',
    descricao: 'Registre 10 lançamentos',
    icone: 'shoe-print',
    cor: '#9AA4B2',
    premios: [{ tipo: 'moldura', id: 'prata', nome: 'Moldura Prata' }],
  },
  {
    id: 'cadeado',
    titulo: 'Cofre trancado',
    descricao: 'Ligue o bloqueio com digital ou PIN',
    icone: 'shield-lock-outline',
    cor: '#4F9DFF',
    premios: [{ tipo: 'moldura', id: 'cyber', nome: 'Moldura Cyber' }],
  },
  {
    id: 'constancia',
    titulo: 'Constância',
    descricao: 'Registre gastos em 30 dias diferentes',
    icone: 'calendar-check-outline',
    cor: '#22B585',
    premios: [
      { tipo: 'fundo', id: 'esmeralda', nome: 'Fundo Esmeralda' },
      { tipo: 'acento', id: 'esmeralda', nome: 'Cor Esmeralda' },
    ],
  },
  {
    id: 'nota-bom',
    titulo: 'Mês no azul',
    descricao: 'Feche um mês com nota Bom ou Ótimo (60+)',
    icone: 'star-outline',
    cor: '#4F9DFF',
    premios: [{ tipo: 'moldura', id: 'neon', nome: 'Moldura Neon (animada)' }],
  },
  {
    id: 'nota-otimo',
    titulo: 'Nota máxima',
    descricao: 'Feche um mês com nota Ótimo (80+)',
    icone: 'trophy-outline',
    cor: '#F5C542',
    premios: [
      { tipo: 'moldura', id: 'ouro', nome: 'Moldura Ouro' },
      { tipo: 'fundo', id: 'ouro-vivo', nome: 'Fundo Ouro vivo (animado)' },
    ],
  },
  {
    id: 'sobra-3',
    titulo: 'Sobrou de novo',
    descricao: 'Gaste menos do que entrou em 3 meses seguidos',
    icone: 'piggy-bank-outline',
    cor: '#E11D48',
    premios: [
      { tipo: 'acento', id: 'rubi', nome: 'Cor Rubi' },
      { tipo: 'fundo', id: 'diamante', nome: 'Fundo Diamante (animado)' },
    ],
  },
  {
    id: 'limites',
    titulo: 'Dentro do combinado',
    descricao: 'Feche um mês respeitando todos os limites',
    icone: 'bullseye-arrow',
    cor: '#FF7A1A',
    premios: [{ tipo: 'moldura', id: 'fogo', nome: 'Moldura Fogo (animada)' }],
  },
  {
    id: 'serie-3',
    titulo: 'Embalou',
    descricao: '3 meses seguidos com nota Bom ou Ótimo',
    icone: 'fire',
    cor: '#9B5CFF',
    premios: [{ tipo: 'fundo', id: 'cosmos-vivo', nome: 'Fundo Cosmos (animado)' }],
  },
  {
    id: 'desafio-1',
    titulo: 'Topou o desafio',
    descricao: 'Vença um desafio semanal',
    icone: 'flag-checkered',
    cor: '#22B585',
    premios: [{ tipo: 'moldura', id: 'aurora', nome: 'Moldura Aurora (animada)' }],
  },
  {
    id: 'desafio-5',
    titulo: 'Viciado em desafio',
    descricao: 'Vença 5 desafios semanais',
    icone: 'medal-outline',
    cor: '#FF7A1A',
    premios: [{ tipo: 'fundo', id: 'vitoria', nome: 'Fundo Vitória (animado)' }],
  },
  {
    id: 'lenda',
    titulo: 'Lenda da Merreca',
    descricao: '6 meses seguidos com nota Ótimo',
    icone: 'crown-outline',
    cor: '#FF3B30',
    premios: [
      { tipo: 'moldura', id: 'arco-iris', nome: 'Moldura Arco-íris (animada)' },
      { tipo: 'fundo', id: 'campeao', nome: 'Fundo Campeão (animado)' },
    ],
  },
];

/** Qual conquista libera cada prêmio (para mostrar o cadeado com o requisito). */
export function conquistaDoPremio(tipo: Premio['tipo'], id: string): Conquista | undefined {
  return CONQUISTAS.find((c) => c.premios.some((p) => p.tipo === tipo && p.id === id));
}

export type DadosConquistas = {
  lancamentos: number;
  diasComRegistro: number;
  bloqueio: boolean;
  desafiosGanhos: number;
  /** meses fechados, do mais antigo ao mais recente */
  meses: { nota: number; sobrou: boolean; limitesOk: boolean }[];
};

export type ProgressoConquista = { id: string; feito: boolean; atual: number; meta: number };

const seguidosNoFim = <T,>(l: T[], ok: (x: T) => boolean) => {
  let n = 0;
  for (let i = l.length - 1; i >= 0 && ok(l[i]); i--) n++;
  return n;
};
/** Maior sequência em qualquer ponto (uma série boa no passado também vale). */
const maiorSequencia = <T,>(l: T[], ok: (x: T) => boolean) => {
  let melhor = 0;
  let atual = 0;
  for (const x of l) {
    atual = ok(x) ? atual + 1 : 0;
    melhor = Math.max(melhor, atual);
  }
  return melhor;
};

/** Função pura: quanto falta para cada conquista. */
export function calcularProgresso(d: DadosConquistas): ProgressoConquista[] {
  const algum = (ok: (m: DadosConquistas['meses'][number]) => boolean) => (d.meses.some(ok) ? 1 : 0);
  const p = (id: string, atual: number, meta: number): ProgressoConquista => ({ id, atual: Math.min(atual, meta), meta, feito: atual >= meta });
  return [
    p('primeiros-passos', d.lancamentos, 10),
    p('cadeado', d.bloqueio ? 1 : 0, 1),
    p('constancia', d.diasComRegistro, 30),
    p('nota-bom', algum((m) => m.nota >= 60), 1),
    p('nota-otimo', algum((m) => m.nota >= 80), 1),
    p('sobra-3', maiorSequencia(d.meses, (m) => m.sobrou), 3),
    p('limites', algum((m) => m.limitesOk), 1),
    p('serie-3', maiorSequencia(d.meses, (m) => m.nota >= 60), 3),
    p('desafio-1', d.desafiosGanhos, 1),
    p('desafio-5', d.desafiosGanhos, 5),
    p('lenda', maiorSequencia(d.meses, (m) => m.nota >= 80), 6),
  ];
}
// usado pela tela: mostra a sequência atual (não a melhor)
export const sequenciaAtual = seguidosNoFim;

export async function dadosDasConquistas(db: SQLiteDatabase, hoje = mesAtual()): Promise<DadosConquistas> {
  const n = await db.getFirstAsync<{ lanc: number; dias: number }>('SELECT COUNT(*) AS lanc, COUNT(DISTINCT data) AS dias FROM transacoes');
  const aj = await obterAjustes(db);
  const notas = (await evolucaoComNotas(db, 12)).filter((m) => m.mes < hoje);
  return {
    lancamentos: n?.lanc ?? 0,
    diasComRegistro: n?.dias ?? 0,
    bloqueio: aj.bloqueio === '1',
    desafiosGanhos: await desafiosGanhos(db),
    meses: notas.map((m) => {
      const lim = m.nota.partes.find((x) => x.titulo === 'Limites por categoria');
      return { nota: m.nota.valor, sobrou: m.renda > m.despesa, limitesOk: !!lim && lim.pontos === lim.maximo && !lim.detalhe.startsWith('Crie') };
    }),
  };
}

/** Conquistas já ganhas: { id: 'AAAA-MM-DD' }. */
export async function conquistasGanhas(db: SQLiteDatabase): Promise<Record<string, string>> {
  try {
    const v = JSON.parse((await obterAjustes(db)).conquistas ?? '{}');
    return v && typeof v === 'object' ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** Confere tudo e grava o que acabou de ser ganho. Devolve as conquistas novas. */
export async function verificarConquistas(db: SQLiteDatabase, hoje = new Date()): Promise<Conquista[]> {
  const ganhas = await conquistasGanhas(db);
  const progresso = calcularProgresso(await dadosDasConquistas(db));
  const novas = progresso.filter((p) => p.feito && !ganhas[p.id]);
  if (!novas.length) return [];
  const data = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
  for (const p of novas) ganhas[p.id] = data;
  await definirAjuste(db, 'conquistas', JSON.stringify(ganhas));
  return CONQUISTAS.filter((c) => novas.some((p) => p.id === c.id));
}

/** O prêmio está liberado? (itens sem conquista são de graça; o modo testador libera tudo) */
export function premioLiberado(ganhas: Record<string, string>, tipo: Premio['tipo'], id: string, testador = false) {
  const c = conquistaDoPremio(tipo, id);
  return testador || !c || !!ganhas[c.id];
}

/** Modo testador: tocar 7 vezes na versão, em Ajustes. Libera todos os prêmios só neste aparelho. */
export async function modoTestador(db: SQLiteDatabase) {
  return (await obterAjustes(db)).testador === '1';
}
