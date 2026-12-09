// Entende o texto de notificações de banco ("Compra de R$ 25,90 APROVADA em UBER *TRIP")
// e transforma num lançamento. Função pura: testada fora do celular.
import { normalizar } from './interpretar';

export type CompraLida = {
  tipo: 'despesa' | 'renda';
  valorCentavos: number;
  estabelecimento: string; // como veio na notificação, limpo
  credito: boolean; // compra no cartão de crédito
};

// avisos que têm "R$" mas não são uma compra ou entrada de dinheiro
const IGNORAR =
  /recusad|negad|nao aprovad|nao autorizad|bloquead|estornad|cancelad|fatura|vence|vencimento|aumento de limite|limite (?:foi )?(?:ajustado|alterado|aumentado|liberado)|codigo|senha|token|investi|rendeu|rendimento|boleto gerado|agendad|lembrete|oferta|cashback disponivel|emprestimo|pre-aprovad|simul/;
const ENTRADA = /recebeu|recebido|recebida|caiu na sua conta|deposito|transferencia recebida|pix recebido/;
// "seu Pix foi recebido por Fulano" é dinheiro saindo
const SAIDA = /recebid[oa] por|enviad[oa]|voce (?:pagou|enviou|transferiu)/;

function limparNome(n: string) {
  return n
    .replace(/[*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^(?:no\s+)?(?:d[eé]bito|cr[eé]dito)\s+(?:em|no|na)\s+/i, '')
    .replace(/\s+(?:para o cartao|no cartao|com final|final|no credito|no debito|via pix)\b.*$/i, '')
    .replace(/[.,;:!]+$/, '')
    .trim()
    .slice(0, 40);
}

export function lerNotificacaoBanco(titulo: string, texto: string): CompraLida | null {
  const completo = `${titulo}. ${texto}`.replace(/\s+/g, ' ');
  const n = normalizar(completo);
  if (IGNORAR.test(n)) return null;

  const mValor = completo.match(/R\$\s?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/);
  if (!mValor) return null;
  const valorCentavos = Math.round(Number(mValor[1].replace(/\./g, '').replace(',', '.')) * 100);
  if (!(valorCentavos > 0)) return null;

  const tipo = ENTRADA.test(n) && !SAIDA.test(n) ? 'renda' : 'despesa';

  // estabelecimento: o que vem depois do valor, após "em/no/na/at/de"
  const depois = completo.slice((mValor.index ?? 0) + mValor[0].length);
  const mLocal =
    depois.match(/\b(?:aprovada|aprovado)?\s*(?:em|no|na|at|para|de)\s+(.+?)(?=\s+(?:para o cart|no cart|com final|final \d|foi |às |as \d|em \d{2}\/)|[.\n]|$)/i) ??
    completo.match(/\b(?:em|no|na|at)\s+(.+?)(?=\s+(?:no valor|de R\$)|[.\n]|$)/i);
  let estabelecimento = mLocal ? limparNome(mLocal[1]) : '';
  // não usa palavras genéricas como nome
  if (/^(sua conta|seu cartao|seu cartão|cartao|cartão|credito|crédito|debito|débito|pix)$/i.test(estabelecimento)) estabelecimento = '';
  if (!estabelecimento && titulo && !/compra|pagamento|pix|transfer/i.test(titulo)) estabelecimento = limparNome(titulo);

  const credito = (/\b(?:credito|cartao|visa|mastercard|master|elo|amex|hipercard)\b|\*{4}/.test(n) || /•{2,}/.test(completo)) && !/\bdebito\b/.test(n);
  return { tipo, valorCentavos, estabelecimento, credito };
}
