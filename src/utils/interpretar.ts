// Entende mensagens curtas como "uber 27", "gastei 250 em um tênis novo no nubank"
// ou "recebi 1500 de salário" e transforma em uma transação. Roda 100% no celular.
import type { TipoTransacao } from '../constants/categorias';
import { dataISO } from './formato';

type Cat = { id: number; nome: string; tipo: TipoTransacao };
type Serv = { id: number; nome: string; categoria_id: number; tipo: TipoTransacao };
type Cnt = { id: number; nome: string };
type Ev = { id: number; nome: string; ativo: number };

export type Lancamento = {
  tipo: TipoTransacao;
  valorCentavos: number;
  categoriaId: number;
  servicoId: number | null;
  contaId: number;
  data: string;
  comentario: string;
  parcelas?: number;
  dividirCom?: string[];
  eventoId?: number | null;
};

/** minúsculas e sem acento, para comparar texto */
export function normalizar(t: string) {
  return t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}

// palavras-chave → nome da categoria padrão
const PALAVRAS: Record<string, string[]> = {
  Mercado: ['mercado', 'supermercado', 'feira', 'acougue', 'hortifruti', 'atacadao', 'assai', 'sacolao'],
  Restaurantes: ['almoco', 'janta', 'jantar', 'lanche', 'restaurante', 'pizza', 'hamburguer', 'burger', 'cafe', 'padaria', 'comida', 'marmita', 'sushi', 'acai', 'pastel'],
  Transporte: ['onibus', 'metro', 'gasolina', 'combustivel', 'etanol', 'estacionamento', 'pedagio', 'passagem', 'trem', 'taxi', 'corrida'],
  Casa: ['aluguel', 'condominio', 'iptu', 'movel', 'moveis', 'reforma'],
  Contas: ['luz', 'energia', 'agua', 'internet', 'celular', 'gas', 'boleto', 'telefone'],
  Saúde: ['farmacia', 'remedio', 'medico', 'consulta', 'academia', 'dentista', 'exame', 'hospital'],
  Educação: ['curso', 'faculdade', 'fiap', 'livro', 'mensalidade', 'apostila', 'certificacao'],
  Lazer: ['churrasco', 'cinema', 'show', 'bar', 'cerveja', 'jogo', 'viagem', 'balada', 'ingresso', 'festa'],
  Assinaturas: ['assinatura', 'streaming', 'mensalidade app'],
  Compras: ['roupa', 'tenis', 'camiseta', 'calca', 'presente', 'compra', 'compras', 'eletronico', 'fone'],
  Salário: ['salario', 'pagamento', 'holerite'],
  Freelance: ['freela', 'freelance', 'job', 'bico'],
  Vendas: ['vendi', 'venda'],
  Investimentos: ['rendimento', 'dividendo', 'dividendos', 'juros', 'cdb'],
};

// apelidos de serviços ("top 10" → Cartão TOP)
const APELIDOS: Record<string, string[]> = {
  'cartao top': ['top'],
  'bilhete unico': ['bilhete', 'bu'],
  'wellhub (gympass)': ['gympass', 'wellhub'],
  'shows e eventos': ['show', 'ingresso'],
  'plano de saude': ['convenio'],
  'metro / trem': ['metro', 'trem'],
};

/** Todos os jeitos de escrever o nome de um serviço. */
function nomesDoServico(nome: string) {
  const n = normalizar(nome);
  return [n, ...n.split(/[()/]/).map((x) => x.trim()), ...(APELIDOS[n] ?? [])].filter((x) => x.length >= 2);
}

const PALAVRAS_RENDA = ['recebi', 'ganhei', 'entrou', 'caiu', 'vendi', 'rendeu', 'reembolso', 'salario', 'freela', 'pix recebido'];
const PALAVRAS_PERGUNTA = ['quanto', 'onde', 'como', 'qual', 'quais', 'por que', 'porque', 'dica', 'dicas', 'devo', 'posso', 'estou', 'resumo'];
const PALAVRAS_VAZIAS = ['gastei', 'paguei', 'comprei', 'recebi', 'ganhei', 'entrou', 'caiu', 'foi', 'de', 'do', 'da', 'no', 'na', 'em', 'um', 'uma', 'com', 'pelo', 'pela', 'pra', 'para', 'o', 'a', 'os', 'as', 'reais', 'real', 'conto', 'contos', 'pila', 'r$', 'hoje', 'ontem', 'anteontem', 'dia', 'no', 'cartao', 'pix', 'debito', 'credito'];

export function ehPergunta(texto: string) {
  const t = normalizar(texto);
  return t.endsWith('?') || PALAVRAS_PERGUNTA.some((p) => t.startsWith(p + ' ') || t === p);
}

/** Tira a data da frase e devolve a data encontrada (ou hoje). */
function extrairData(t: string, hoje: Date): { data: Date; resto: string } {
  const d = new Date(hoje);
  if (/\banteontem\b/.test(t)) {
    d.setDate(d.getDate() - 2);
    return { data: d, resto: t.replace(/\banteontem\b/, ' ') };
  }
  if (/\bontem\b/.test(t)) {
    d.setDate(d.getDate() - 1);
    return { data: d, resto: t.replace(/\bontem\b/, ' ') };
  }
  // 05/12 ou 5/12/2026
  const m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (m) {
    const ano = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : hoje.getFullYear();
    const nova = new Date(ano, Number(m[2]) - 1, Number(m[1]));
    if (nova > hoje) nova.setFullYear(nova.getFullYear() - 1);
    return { data: nova, resto: t.replace(m[0], ' ') };
  }
  // "dia 5"
  const dia = t.match(/\bdia (\d{1,2})\b/);
  if (dia) {
    const nova = new Date(hoje.getFullYear(), hoje.getMonth(), Number(dia[1]));
    if (nova > hoje) nova.setMonth(nova.getMonth() - 1);
    return { data: nova, resto: t.replace(dia[0], ' ') };
  }
  return { data: d, resto: t };
}

/** Converte "1.250,90", "27", "27,5", "27.50" em centavos. */
function numeroParaCentavos(n: string): number {
  let s = n;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(',', '.');
  return Math.round(parseFloat(s) * 100);
}

/**
 * Acha a viagem/evento citado: pelo nome ("floripa", "viagem floripa") ou, se só existir um
 * evento ativo, pelas palavras "viagem"/"evento"/"trip". Devolve o evento e o texto sem ele.
 */
export function acharEvento(textoNormalizado: string, eventos: Ev[]): { evento: Ev; resto: string } | null {
  const t = ` ${textoNormalizado} `;
  const ativos = eventos.filter((e) => e.ativo);
  const escapar = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // 1) nome inteiro, depois cada palavra significativa do nome ("Viagem Floripa" -> "floripa")
  for (const e of [...ativos].sort((a, b) => b.nome.length - a.nome.length)) {
    const nome = normalizar(e.nome);
    const re = new RegExp(`\\s(?:(?:n[ao]|para|pra|da|do)\\s+)?${escapar(nome)}(?=\\s)`);
    if (re.test(t)) return { evento: e, resto: t.replace(re, ' ') };
  }
  for (const e of ativos) {
    const palavras = normalizar(e.nome)
      .split(/\s+/)
      .filter((p) => p.length >= 4 && !['viagem', 'evento', 'para', 'trip'].includes(p));
    for (const p of palavras) {
      const re = new RegExp(`\\s(?:(?:n[ao]|para|pra|em|de)\\s+)?(?:viagem\\s+(?:de\\s+|para\\s+|pra\\s+)?)?${escapar(p)}(?=\\s)`);
      if (re.test(t)) return { evento: e, resto: t.replace(re, ' ') };
    }
  }
  // 2) "na viagem" quando só há um evento ativo
  const generico = /\s(?:(?:n[ao]|para|pra|da|do)\s+)?(?:viagem|evento|trip)(?=\s)/;
  if (ativos.length === 1 && generico.test(t)) return { evento: ativos[0], resto: t.replace(generico, ' ') };
  return null;
}

export function interpretar(
  texto: string,
  categorias: Cat[],
  servicos: Serv[],
  contas: Cnt[],
  hoje = new Date(),
  eventos: Ev[] = [],
): Lancamento | null {
  if (!contas.length) return null;
  let t = ' ' + normalizar(texto) + ' ';

  // 0) viagem/evento citado ("uber 30 na viagem floripa")
  const ev = acharEvento(t.trim(), eventos);
  if (ev) t = ev.resto;

  // 1) data
  const { data, resto } = extrairData(t, hoje);
  t = resto;

  // 1b) parcelas: "em 3x", "3x", "12 vezes"
  let parcelas: number | undefined;
  const mParc = t.match(/\s(?:em\s+)?(\d{1,2})\s*(?:x|vezes)(?=\s)/);
  if (mParc && Number(mParc[1]) > 1) {
    parcelas = Number(mParc[1]);
    t = t.replace(mParc[0], ' ');
  }

  // 1c) divisão: "dividido em 4" / "rachei com joão e maria"
  let dividirCom: string[] | undefined;
  const mDivN = t.match(/\s(?:dividid[oa]|dividi|rachei|rachad[oa])\s+(?:em|por|entre)\s+(\d{1,2})(?:\s+pessoas)?(?=\s)/);
  const mDivCom = t.match(/\s(?:dividid[oa]|dividi|rachei|rachad[oa])\s+com\s+(.+)$/);
  if (mDivN && Number(mDivN[1]) > 1) {
    dividirCom = Array.from({ length: Number(mDivN[1]) - 1 }, (_, i) => `Pessoa ${i + 2}`);
    t = t.replace(mDivN[0], ' ');
  } else if (mDivCom) {
    const originais = texto.split(/\s+/);
    dividirCom = mDivCom[1]
      .split(/,|\se\s/)
      .map((n) => n.trim())
      .filter(Boolean)
      .map((n) => {
        const orig = originais.find((o) => normalizar(o) === n);
        const nome = orig ?? n;
        return nome.charAt(0).toUpperCase() + nome.slice(1);
      });
    t = t.replace(mDivCom[0], ' ');
  }

  // 2) serviço citado pelo nome (o nome mais longo ganha: "youtube music" antes de "youtube")
  const servico = [...servicos]
    .sort((a, b) => b.nome.length - a.nome.length)
    .find((s) => {
      return nomesDoServico(s.nome).some((n) => new RegExp(`(^|[^a-z0-9])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(t));
    });

  // 3) valor: números que não sejam o nome do serviço (ex.: "99 15" → serviço 99, valor 15)
  const nomeServ = servico ? normalizar(servico.nome) : '';
  const numeros = [...t.matchAll(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/g)]
    .map((m) => m[1])
    .filter((n) => n !== nomeServ);
  if (!numeros.length) return null;
  const valorCentavos = numeroParaCentavos(numeros[numeros.length - 1]);
  if (!(valorCentavos > 0)) return null;

  // 4) tipo
  const ehRenda = PALAVRAS_RENDA.some((p) => t.includes(` ${p} `)) || servico?.tipo === 'renda';
  const tipo: TipoTransacao = ehRenda ? 'renda' : 'despesa';

  // 5) categoria: a do serviço, senão por palavra-chave, senão "Outros"
  const doTipo = categorias.filter((c) => c.tipo === tipo);
  let categoriaId = servico && servico.tipo === tipo ? servico.categoria_id : undefined;
  if (!categoriaId) {
    for (const [nomeCat, palavras] of Object.entries(PALAVRAS)) {
      if (palavras.some((p) => t.includes(` ${p} `))) {
        const cat = doTipo.find((c) => normalizar(c.nome) === normalizar(nomeCat));
        if (cat) {
          categoriaId = cat.id;
          break;
        }
      }
    }
  }
  if (!categoriaId) {
    // nome da categoria escrito direto ("lazer 50")
    categoriaId = doTipo.find((c) => t.includes(` ${normalizar(c.nome)} `))?.id;
  }
  // compra parcelada de "celular"/"internet" é compra, não conta mensal
  const nomeCat = doTipo.find((c) => c.id === categoriaId)?.nome;
  if (parcelas && nomeCat && normalizar(nomeCat) === 'contas') {
    categoriaId = doTipo.find((c) => normalizar(c.nome) === 'compras')?.id ?? categoriaId;
  }
  // gasto de viagem sem categoria clara vai para Viagem/Lazer
  if (!categoriaId && ev && tipo === 'despesa') categoriaId = (doTipo.find((c) => /viage/.test(normalizar(c.nome))) ?? doTipo.find((c) => normalizar(c.nome) === 'lazer'))?.id;
  if (!categoriaId) categoriaId = doTipo.find((c) => normalizar(c.nome) === 'outros')?.id ?? doTipo[0]?.id;
  if (!categoriaId) return null;

  // 6) conta citada ("no nubank"), senão a primeira
  const conta = contas.find((c) => t.includes(` ${normalizar(c.nome)} `)) ?? contas[0];

  // 7) comentário: o que sobrou da frase, sem número, conta, serviço e palavras vazias
  let sobra = t;
  for (const n of numeros) sobra = sobra.replace(n, ' ');
  sobra = sobra.replace(normalizar(conta.nome), ' ');
  if (servico) for (const n of nomesDoServico(servico.nome)) sobra = sobra.replace(new RegExp(`(^|\\s)${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=\\s|$)`), ' ');
  const palavrasOriginais = texto.split(/\s+/);
  const restantes = sobra
    .split(/\s+/)
    .filter((p) => p && !PALAVRAS_VAZIAS.includes(p) && !/^r?\$?[\d.,]+$/.test(p));
  // recupera a grafia original (com acento) das palavras que sobraram
  let comentario = restantes
    .map((p) => palavrasOriginais.find((o) => normalizar(o) === p) ?? p)
    .join(' ')
    .trim();
  // não repete o nome da categoria como descrição ("mercado 50" → sem comentário)
  const nomeCategoria = categorias.find((c) => c.id === categoriaId)?.nome ?? '';
  if (normalizar(comentario) === normalizar(nomeCategoria)) comentario = '';

  return {
    tipo,
    valorCentavos,
    categoriaId,
    servicoId: servico && servico.tipo === tipo ? servico.id : null,
    contaId: conta.id,
    data: dataISO(data),
    comentario: comentario.charAt(0).toUpperCase() + comentario.slice(1),
    parcelas,
    dividirCom: tipo === 'despesa' ? dividirCom : undefined,
    eventoId: ev?.evento.id ?? null,
  };
}
