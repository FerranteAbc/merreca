// Entende o texto de notificações de banco ("Compra de R$ 25,90 APROVADA em UBER *TRIP")
// e transforma num lançamento. Função pura: testada fora do celular.
import { normalizar } from './interpretar';

export type CompraLida = {
  tipo: 'despesa' | 'renda';
  valorCentavos: number;
  estabelecimento: string; // como veio na notificação, limpo
  credito: boolean; // compra no cartão de crédito
  /** Não lança sozinho: espera você conferir (boleto que chegou, valor muito alto). */
  confirmar?: boolean;
  /** boleto novo (DDA): vai para a Agenda, com o vencimento quando o aviso diz */
  boleto?: { vencimento: string | null };
  /** "Recebemos seu pagamento": você pagou a fatura do cartão. Dá baixa na fatura, não é compra. */
  pagamentoFatura?: true;
};

/** Acima disso nada é lançado sem você conferir: um aviso mal lido não vira um gasto absurdo. */
export const LIMITE_AUTOMATICO_CENTAVOS = 500_000; // R$ 5.000

// cotação, cripto e investimento: têm "R$" mas não são dinheiro entrando ou saindo
const MERCADO =
  /\b(?:caiu|subiu|valorizou|desvalorizou|disparou|despencou)\s+[\d,.]+\s*%|esta valendo|cotacao|cripto|bitcoin|\bbtc\b|\beth\b|\bacoes\b|\bfii\b|patrimonio|carteira de investimento|meta de|saldo (?:atual|disponivel|em conta) e|seu saldo/;
// precisa de pelo menos um sinal de que dinheiro se mexeu
const MOVIMENTO =
  /compra|pagamento|pago|paga\b|pagou|pix|transfer|\bted\b|\bdoc\b|debit|aprovad|saque|sacou|recebeu|recebid|deposit|caiu na sua conta|gasto|assinatura|cobranca|parcela|enviou|enviad/;
// boleto que chegou para pagar (DDA): vira um lançamento para você confirmar quando pagar
const BOLETO_NOVO = /novo boleto|boleto (?:novo|disponivel|chegou|registrado|para pagar|a pagar)|\bdda\b/;

// o banco do cartão confirmando que a fatura foi paga ("Recebemos seu pagamento no valor de R$ 1.600,00")
const PAGAMENTO_FATURA =
  /recebemos (?:o )?(?:seu )?pagamento|seu pagamento (?:de r\$ ?[\d.,]+ |no valor de r\$ ?[\d.,]+ )?(?:foi )?(?:recebido|confirmado|processado|creditado)|pagamento (?:d[ae] )?(?:sua )?fatura|fatura (?:foi )?paga|pagamento do (?:seu )?cartao|pagamento (?:recebido|confirmado|processado) (?:no|do|para o) (?:seu )?cartao/;
// ...mas lembrete, agendamento ou atraso não são pagamento feito
const FATURA_NAO_PAGA = /\bvence|vencimento|lembrete|agendad|programad|atras|em aberto|pendente|nao (?:foi|identificamos|recebemos|conseguimos)|recusad|minimo|parcelar|parcelamento/;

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
  if (MERCADO.test(n)) return null;
  if (BOLETO_NOVO.test(n) && !/\bpago\b|pagamento (?:realizado|efetuado|confirmado)/.test(n)) return lerBoletoNovo(titulo, texto, completo);
  if (PAGAMENTO_FATURA.test(n) && !FATURA_NAO_PAGA.test(n)) return lerPagamentoFatura(completo);
  if (IGNORAR.test(n)) return null;

  const mValor = completo.match(/R\$\s?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/);
  if (!mValor) return null;
  const valorCentavos = Math.round(Number(mValor[1].replace(/\./g, '').replace(',', '.')) * 100);
  if (!(valorCentavos > 0)) return null;

  const credito = (/\b(?:credito|cartao|visa|mastercard|master|elo|amex|hipercard)\b|\*{4}/.test(n) || /•{2,}/.test(completo)) && !/\bdebito\b/.test(n);
  // sem verbo de compra/pagamento e sem cartão citado: é propaganda ou aviso, não um gasto
  if (!MOVIMENTO.test(n) && !credito) return null;

  const tipo = ENTRADA.test(n) && !SAIDA.test(n) ? 'renda' : 'despesa';

  // estabelecimento: o que vem depois do valor, após "em/no/na/at/de"
  const depois = completo.slice((mValor.index ?? 0) + mValor[0].length);
  const mLocal =
    depois.match(/\b(?:aprovada|aprovado)?\s*(?:em|no|na|at|para|de)\s+(?!R\$)(.+?)(?=\s+(?:para o cart|no cart|com final|final \d|foi |às |as \d|em \d{2}\/)|[.\n]|$)/i) ??
    completo.match(/\b(?:em|no|na|at)\s+(.+?)(?=\s+(?:no valor|de R\$)|[.\n]|$)/i);
  let estabelecimento = mLocal ? limparNome(mLocal[1]) : '';
  // não usa palavras genéricas como nome
  if (/^(sua conta|seu cartao|seu cartão|cartao|cartão|credito|crédito|debito|débito|pix)$/i.test(estabelecimento)) estabelecimento = '';
  if (!estabelecimento && titulo && !/compra|pagamento|pix|transfer/i.test(titulo)) estabelecimento = limparNome(titulo);

  // "Compra", "Pagamento", uma data ("10/12/26") ou um horário não são nome de loja
  if (/^(?:compra|pagamento|transacao|transação|debito|débito|credito|crédito|aprovada?|pix)$/i.test(estabelecimento.trim()) || /^\d{1,2}\/\d{1,2}(?:\/\d{2,4})?(?:\s.*)?$/.test(estabelecimento.trim()) || /^\d{1,2}[:h]\d{2}/.test(estabelecimento.trim())) estabelecimento = '';
  // nome do próprio cartão não é loja ("Nubank Mastercard Gold")
  if (/^(?:nubank|nu|inter|itau|bradesco|santander|c6|caixa|picpay|mercado pago)?\s*(?:visa|mastercard|master|elo|amex)\b/i.test(estabelecimento)) estabelecimento = '';
  return { tipo, valorCentavos, estabelecimento, credito, confirmar: valorCentavos > LIMITE_AUTOMATICO_CENTAVOS || undefined };
}

function lerPagamentoFatura(completo: string): CompraLida | null {
  const mValor = completo.match(/R\$\s?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/);
  if (!mValor) return null;
  const valorCentavos = Math.round(Number(mValor[1].replace(/\./g, '').replace(',', '.')) * 100);
  if (!(valorCentavos > 0)) return null;
  return { tipo: 'despesa', valorCentavos, estabelecimento: 'Pagamento de fatura', credito: true, pagamentoFatura: true };
}

/** "Você tem um novo boleto" / "MIDWAY - R$ 60,00": quem cobra vem antes do valor. */
function lerBoletoNovo(titulo: string, texto: string, completo: string): CompraLida | null {
  const mValor = completo.match(/R\$\s?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/);
  if (!mValor) return null;
  const valorCentavos = Math.round(Number(mValor[1].replace(/\./g, '').replace(',', '.')) * 100);
  if (!(valorCentavos > 0)) return null;
  const antes = texto.match(/^\s*(.+?)\s*[-–:]\s*R\$/);
  const depois = completo.match(/boleto\s+(?:de|do|da)\s+(?!R\$)(.+?)(?=\s+(?:no valor|de R\$|vence|com vencimento)|[.\n]|$)/i);
  const quem = limparNome((antes?.[1] ?? depois?.[1] ?? '').replace(/^(?:voce tem um novo boleto|novo boleto)\s*/i, ''));
  return { tipo: 'despesa', valorCentavos, estabelecimento: quem ? `Boleto ${quem}` : 'Boleto', credito: false, confirmar: true, boleto: { vencimento: vencimentoNoTexto(completo) } };
}

/** "vence em 15/12", "vencimento: 15/12/2026" -> "2026-12-15" (ano que vem se a data já passou). */
export function vencimentoNoTexto(texto: string, hoje = new Date()): string | null {
  const m = texto.match(/venc\w*\s*(?:em|:|dia)?\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/i);
  if (!m) return null;
  const d = Number(m[1]);
  const mes = Number(m[2]);
  if (d < 1 || d > 31 || mes < 1 || mes > 12) return null;
  let ano = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : hoje.getFullYear();
  if (!m[3] && new Date(ano, mes - 1, d) < new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 30)) ano++;
  return `${ano}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
