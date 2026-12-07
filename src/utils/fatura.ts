// Regras de fatura do cartão de crédito.
// A fatura é identificada pelo mês de VENCIMENTO (AAAA-MM).
// Compra feita no dia do fechamento ou depois cai na fatura seguinte.

function somarMes(ano: number, mes: number, delta: number) {
  const d = new Date(ano, mes - 1 + delta, 1);
  return { ano: d.getFullYear(), mes: d.getMonth() + 1 };
}

const fmt = (ano: number, mes: number) => `${ano}-${String(mes).padStart(2, '0')}`;

/** Dia válido no mês (ex.: dia 31 em fevereiro vira 28/29). */
export function diaNoMes(ano: number, mes: number, dia: number) {
  return Math.min(dia, new Date(ano, mes, 0).getDate());
}

/** Em qual fatura (mês de vencimento) cai uma compra feita em `dataISO`. */
export function mesDaFatura(dataISO: string, diaFechamento: number, diaVencimento: number): string {
  const [a, m, d] = dataISO.split('-').map(Number);
  const fechaEsteMes = diaNoMes(a, m, diaFechamento);
  // mês em que a fatura dessa compra fecha
  const fecha = d >= fechaEsteMes ? somarMes(a, m, 1) : { ano: a, mes: m };
  // vencimento depois do fechamento no mesmo mês, ou no mês seguinte
  const vence = diaVencimento > diaFechamento ? fecha : somarMes(fecha.ano, fecha.mes, 1);
  return fmt(vence.ano, vence.mes);
}

/** Datas de fechamento e vencimento de uma fatura. */
export function datasDaFatura(mesFatura: string, diaFechamento: number, diaVencimento: number) {
  const [a, m] = mesFatura.split('-').map(Number);
  const vencimento = new Date(a, m - 1, diaNoMes(a, m, diaVencimento));
  const mf = diaVencimento > diaFechamento ? { ano: a, mes: m } : somarMes(a, m, -1);
  const fechamento = new Date(mf.ano, mf.mes - 1, diaNoMes(mf.ano, mf.mes, diaFechamento));
  return { fechamento, vencimento };
}

export type StatusFatura = 'aberta' | 'fechada' | 'paga' | 'vencida' | 'futura';

export function statusDaFatura(
  mesFatura: string,
  diaFechamento: number,
  diaVencimento: number,
  total: number,
  pago: number,
  hoje = new Date(),
): StatusFatura {
  const { fechamento, vencimento } = datasDaFatura(mesFatura, diaFechamento, diaVencimento);
  const h = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  if (total > 0 && pago >= total) return 'paga';
  if (total <= 0 && h > vencimento) return 'paga';
  if (h > vencimento) return 'vencida';
  if (h >= fechamento) return 'fechada';
  // aberta = a que está recebendo compras agora
  const [a, m] = mesFatura.split('-').map(Number);
  const p = somarMes(a, m, -1);
  const anterior = datasDaFatura(fmt(p.ano, p.mes), diaFechamento, diaVencimento);
  return h >= anterior.fechamento ? 'aberta' : 'futura';
}

/** Soma meses a uma data ISO mantendo o dia (31/01 + 1 mês = 28/02). */
export function somarMesesISO(dataISO: string, meses: number) {
  const [a, m, d] = dataISO.split('-').map(Number);
  const alvo = somarMes(a, m, meses);
  const dia = diaNoMes(alvo.ano, alvo.mes, d);
  return `${fmt(alvo.ano, alvo.mes)}-${String(dia).padStart(2, '0')}`;
}
