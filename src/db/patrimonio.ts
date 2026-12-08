// Patrimônio: tudo o que você tem menos tudo o que deve.
// Parte vem do próprio app (contas, cartões, caixinhas, quem te deve) e parte você
// cadastra à mão (investimentos, bens como carro e imóvel, e dívidas como financiamentos).
import type { SQLiteDatabase } from 'expo-sqlite';
import { mesAtual } from '../utils/formato';
import { listarContas } from './banco';
import { listarCaixinhas, totalAReceber } from './extras';
import { valorFuturo } from '../utils/simuladores';

export type TipoItem = 'investimento' | 'bem' | 'divida';

export type ItemPatrimonio = {
  id: number;
  nome: string;
  tipo: TipoItem;
  icone: string;
  cor: string;
  valor_centavos: number;
  taxa_anual: number | null;
  atualizado_em: string;
};

export const SUGESTOES: Record<TipoItem, { nome: string; icone: string; cor: string }[]> = {
  investimento: [
    { nome: 'Tesouro Selic', icone: 'bank-outline', cor: '#22B585' },
    { nome: 'CDB', icone: 'safe', cor: '#4F9DFF' },
    { nome: 'Ações', icone: 'chart-line', cor: '#9B5CFF' },
    { nome: 'Fundos imobiliários', icone: 'office-building-outline', cor: '#F5A524' },
    { nome: 'Cripto', icone: 'bitcoin', cor: '#F7931A' },
    { nome: 'Previdência', icone: 'umbrella-outline', cor: '#14B8A6' },
  ],
  bem: [
    { nome: 'Carro', icone: 'car-outline', cor: '#4F9DFF' },
    { nome: 'Moto', icone: 'motorbike', cor: '#F05252' },
    { nome: 'Imóvel', icone: 'home-outline', cor: '#22B585' },
    { nome: 'Celular', icone: 'cellphone', cor: '#8A8F98' },
    { nome: 'Computador', icone: 'laptop', cor: '#9B5CFF' },
  ],
  divida: [
    { nome: 'Financiamento', icone: 'home-city-outline', cor: '#F05252' },
    { nome: 'Empréstimo', icone: 'cash-minus', cor: '#F5A524' },
    { nome: 'Crédito estudantil', icone: 'school-outline', cor: '#9B5CFF' },
  ],
};

export const ROTULO_TIPO: Record<TipoItem, string> = { investimento: 'Investimentos', bem: 'Bens', divida: 'Dívidas' };

export function listarItens(db: SQLiteDatabase) {
  return db.getAllAsync<ItemPatrimonio>('SELECT * FROM patrimonio ORDER BY tipo, valor_centavos DESC');
}

export function obterItem(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<ItemPatrimonio>('SELECT * FROM patrimonio WHERE id = ?', [id]);
}

export async function salvarItem(
  db: SQLiteDatabase,
  i: { id?: number | null; nome: string; tipo: TipoItem; icone: string; cor: string; valorCentavos: number; taxaAnual?: number | null },
) {
  const nome = i.nome.trim().slice(0, 40);
  if (!nome) throw new Error('Dê um nome.');
  if (!Number.isFinite(i.valorCentavos) || i.valorCentavos < 0) throw new Error('Valor inválido.');
  const taxa = i.tipo === 'investimento' && i.taxaAnual !== null && i.taxaAnual !== undefined && Number.isFinite(i.taxaAnual) ? Math.min(Math.max(i.taxaAnual, -100), 1000) : null;
  if (i.id) {
    await db.runAsync(
      `UPDATE patrimonio SET nome = ?, tipo = ?, icone = ?, cor = ?, valor_centavos = ?, taxa_anual = ?, atualizado_em = date('now', 'localtime') WHERE id = ?`,
      [nome, i.tipo, i.icone, i.cor, Math.round(i.valorCentavos), taxa, i.id],
    );
    return i.id;
  }
  const r = await db.runAsync('INSERT INTO patrimonio (nome, tipo, icone, cor, valor_centavos, taxa_anual) VALUES (?, ?, ?, ?, ?, ?)', [
    nome, i.tipo, i.icone, i.cor, Math.round(i.valorCentavos), taxa,
  ]);
  return r.lastInsertRowId;
}

export function excluirItem(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM patrimonio WHERE id = ?', [id]);
}

export type ResumoPatrimonio = {
  contas: number; // saldo das contas (pode ser negativo)
  caixinhas: number;
  aReceber: number;
  investimentos: number;
  bens: number;
  faturas: number; // o que está usado nos cartões
  dividas: number;
  ativos: number;
  passivos: number;
  liquido: number;
  projecao12m: number; // investimentos daqui a 12 meses, pelas taxas informadas
};

/** Junta os números. Função pura para poder ser testada. */
export function calcularResumo(p: {
  saldosContas: number[];
  usadoCartoes: number[];
  caixinhas: number;
  aReceber: number;
  itens: Pick<ItemPatrimonio, 'tipo' | 'valor_centavos' | 'taxa_anual'>[];
}): ResumoPatrimonio {
  const soma = (t: TipoItem) => p.itens.filter((i) => i.tipo === t).reduce((s, i) => s + i.valor_centavos, 0);
  const contas = p.saldosContas.reduce((s, v) => s + v, 0);
  const faturas = p.usadoCartoes.reduce((s, v) => s + Math.max(0, v), 0);
  const investimentos = soma('investimento');
  const bens = soma('bem');
  const dividas = soma('divida');
  const ativos = Math.max(0, contas) + p.caixinhas + p.aReceber + investimentos + bens;
  const passivos = Math.max(0, -contas) + faturas + dividas;
  const projecao12m = p.itens
    .filter((i) => i.tipo === 'investimento')
    .reduce((s, i) => s + (i.taxa_anual ? valorFuturo({ inicial: i.valor_centavos, mensal: 0, taxaAnual: i.taxa_anual, meses: 12 }).final : i.valor_centavos), 0);
  return { contas, caixinhas: p.caixinhas, aReceber: p.aReceber, investimentos, bens, faturas, dividas, ativos, passivos, liquido: ativos - passivos, projecao12m };
}

export async function resumoPatrimonio(db: SQLiteDatabase): Promise<ResumoPatrimonio> {
  const contas = await listarContas(db);
  const caixinhas = (await listarCaixinhas(db)).reduce((s, c) => s + c.guardado_centavos, 0);
  return calcularResumo({
    saldosContas: contas.filter((c) => c.tipo !== 'cartao').map((c) => c.saldo_centavos),
    // no cartão, gasto deixa o saldo negativo: o negativo é o que você deve
    usadoCartoes: contas.filter((c) => c.tipo === 'cartao').map((c) => -c.saldo_centavos),
    caixinhas,
    aReceber: await totalAReceber(db),
    itens: await listarItens(db),
  });
}

/** Guarda o patrimônio líquido do mês atual (atualiza se já existir). */
export async function registrarFotoDoMes(db: SQLiteDatabase, liquido: number) {
  await db.runAsync(
    'INSERT INTO patrimonio_historico (mes, total_centavos) VALUES (?, ?) ON CONFLICT(mes) DO UPDATE SET total_centavos = excluded.total_centavos',
    [mesAtual(), liquido],
  );
}

export function historicoPatrimonio(db: SQLiteDatabase, meses = 12) {
  return db.getAllAsync<{ mes: string; total_centavos: number }>(
    'SELECT * FROM (SELECT * FROM patrimonio_historico ORDER BY mes DESC LIMIT ?) ORDER BY mes',
    [meses],
  );
}
