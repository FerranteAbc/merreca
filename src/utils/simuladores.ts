// Contas dos simuladores. Tudo em centavos; taxas em % (ex.: 10.5 = 10,5% ao ano).
// Funções puras: testadas fora do celular.

/** Taxa anual efetiva -> taxa mensal equivalente (juros compostos). */
export function taxaMensal(taxaAnual: number) {
  return Math.pow(1 + taxaAnual / 100, 1 / 12) - 1;
}

/**
 * Juros compostos com aporte mensal (feito no fim de cada mês).
 * `serie` traz o saldo ao fim de cada mês (índice 0 = começo).
 */
export function valorFuturo(p: { inicial: number; mensal: number; taxaAnual: number; meses: number }) {
  const i = taxaMensal(p.taxaAnual);
  const meses = Math.max(0, Math.min(Math.round(p.meses), 1200));
  const serie = [p.inicial];
  let saldo = p.inicial;
  for (let m = 0; m < meses; m++) {
    saldo = saldo * (1 + i) + p.mensal;
    serie.push(saldo);
  }
  const investido = p.inicial + p.mensal * meses;
  return { final: Math.round(saldo), investido: Math.round(investido), juros: Math.round(saldo - investido), serie: serie.map(Math.round) };
}

/** Quanto guardar por mês para chegar na meta em `meses`. */
export function aporteParaMeta(p: { meta: number; inicial: number; taxaAnual: number; meses: number }) {
  const n = Math.max(1, Math.round(p.meses));
  const i = taxaMensal(p.taxaAnual);
  const cresce = p.inicial * Math.pow(1 + i, n);
  if (cresce >= p.meta) return 0;
  const falta = p.meta - cresce;
  return Math.ceil(i === 0 ? falta / n : (falta * i) / (Math.pow(1 + i, n) - 1));
}

/** Quantos meses até a meta guardando `mensal` por mês (null se nunca chega em 100 anos). */
export function mesesParaMeta(p: { meta: number; inicial: number; mensal: number; taxaAnual: number }) {
  const i = taxaMensal(p.taxaAnual);
  let saldo = p.inicial;
  for (let m = 0; m <= 1200; m++) {
    if (saldo >= p.meta) return m;
    saldo = saldo * (1 + i) + p.mensal;
  }
  return null;
}

export type Parcela = { n: number; parcela: number; juros: number; amortizacao: number; saldo: number };

/**
 * Financiamento pelos sistemas Price (parcelas iguais) ou SAC (amortização igual, parcelas caindo).
 * `taxaMensalPct` é a taxa do contrato ao mês (ex.: 1.2 = 1,2% a.m.).
 */
export function financiamento(p: { valor: number; entrada: number; taxaMensalPct: number; meses: number; sistema: 'price' | 'sac' }) {
  const pv = Math.max(0, p.valor - p.entrada);
  const n = Math.max(1, Math.min(Math.round(p.meses), 600));
  const i = p.taxaMensalPct / 100;
  const tabela: Parcela[] = [];
  let saldo = pv;
  const pmt = i === 0 ? pv / n : (pv * i) / (1 - Math.pow(1 + i, -n));
  for (let k = 1; k <= n; k++) {
    const juros = saldo * i;
    const amortizacao = p.sistema === 'price' ? pmt - juros : pv / n;
    const parcela = p.sistema === 'price' ? pmt : amortizacao + juros;
    saldo = Math.max(0, saldo - amortizacao);
    tabela.push({ n: k, parcela: Math.round(parcela), juros: Math.round(juros), amortizacao: Math.round(amortizacao), saldo: Math.round(saldo) });
  }
  const totalPago = tabela.reduce((s, x) => s + x.parcela, 0) + p.entrada;
  return { financiado: pv, primeira: tabela[0].parcela, ultima: tabela[n - 1].parcela, totalPago, juros: totalPago - p.valor, tabela };
}

/**
 * À vista com desconto ou parcelado sem juros?
 * Compara o desconto com o quanto o dinheiro renderia enquanto as parcelas são pagas
 * (valor presente das parcelas descontado pelo rendimento).
 */
export function aVistaOuParcelado(p: { preco: number; descontoPct: number; parcelas: number; rendimentoAnual: number }) {
  const aVista = Math.round(p.preco * (1 - p.descontoPct / 100));
  const n = Math.max(1, Math.round(p.parcelas));
  const parcela = p.preco / n;
  const i = taxaMensal(p.rendimentoAnual);
  // 1ª parcela no mês que vem
  let vp = 0;
  for (let k = 1; k <= n; k++) vp += parcela / Math.pow(1 + i, k);
  const custoParcelado = Math.round(vp);
  return { aVista, parcela: Math.round(parcela), custoParcelado, melhor: aVista <= custoParcelado ? ('avista' as const) : ('parcelado' as const), diferenca: Math.abs(custoParcelado - aVista) };
}
