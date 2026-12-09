// Como o app chama a pessoa nas notificações: "parceiro", "parceira" ou neutro.
export type Tratamento = 'parceiro' | 'parceira' | 'neutro';

export const OPCOES_TRATAMENTO: { valor: Tratamento; rotulo: string }[] = [
  { valor: 'parceiro', rotulo: 'Parceiro' },
  { valor: 'parceira', rotulo: 'Parceira' },
  { valor: 'neutro', rotulo: 'Neutro' },
];

export function lerTratamento(v?: string | null): Tratamento {
  return v === 'parceiro' || v === 'parceira' ? v : 'neutro';
}

const sorteia = <T,>(lista: T[], semente: number) => lista[Math.abs(semente) % lista.length];

/**
 * Texto "resenha" para a notificação do celular quando uma compra é registrada sozinha.
 * `semente` escolhe a frase (para não repetir sempre a mesma).
 */
export function mensagemResenha(p: {
  tratamento: Tratamento;
  nome?: string;
  tipo: 'despesa' | 'renda';
  valor: string | null; // já formatado, ou null para esconder
  onde: string; // loja ou descrição
  conta: string | null;
  semente: number;
}) {
  const voc = p.tratamento === 'neutro' ? (p.nome ? p.nome.split(' ')[0] : null) : p.tratamento;
  const oi = sorteia(voc ? [`E aí, ${voc}!`, `Fala, ${voc}!`, `Opa, ${voc}!`] : ['E aí!', 'Fala!', 'Opa!'], p.semente);
  const valor = p.valor ? ` de ${p.valor}` : '';
  const naConta = p.conta ? ` no ${p.conta}` : '';
  if (p.tipo === 'renda') {
    const emoji = sorteia(['🤑', '💰', '🎉'], p.semente);
    return {
      titulo: `${oi} ${emoji}`,
      corpo: `Caiu dinheiro${valor}${p.onde ? ` (${p.onde})` : ''}${naConta}. Já anotei aqui. Toque pra ver mais 👀`,
    };
  }
  const emoji = sorteia(['💸', '🧾', '🛒', '👀'], p.semente);
  const frases = [
    `Sua compra${valor} em ${p.onde || 'uma loja'} foi registrada${naConta}. Toque pra ver mais 👀`,
    `Anotei a compra${valor} em ${p.onde || 'uma loja'}${naConta}. Confere se a categoria tá certa? 👀`,
    `Passou o cartão${valor} em ${p.onde || 'uma loja'}? Já tá no Merreca${naConta}. Toque pra ver mais ✅`,
  ];
  return { titulo: `${oi} ${emoji}`, corpo: sorteia(frases, p.semente >> 3) };
}

/** Narrativa da notificação "sua retrospectiva está pronta" (do mês ou do ano). */
export function mensagemRetrospectiva(p: { tratamento: Tratamento; nome?: string; tipo: 'mes' | 'ano'; rotulo: string; semente: number }) {
  const voc = p.tratamento === 'neutro' ? (p.nome ? p.nome.split(' ')[0] : null) : p.tratamento;
  const oi = sorteia(voc ? [`E aí, ${voc}!`, `Fala, ${voc}!`, `Atenção, ${voc}!`] : ['E aí!', 'Fala!', 'Atenção!'], p.semente);
  if (p.tipo === 'ano') {
    return {
      titulo: `${oi} 🎉 Sua retrospectiva de ${p.rotulo} tá pronta`,
      corpo: sorteia(
        [
          `O ano inteiro em slides: mês mais caro, seu favorito, maior gasto e quanto sobrou. Toque pra ver ✨`,
          `${p.rotulo} foi uma jornada e tá tudo aqui: categoria campeã, dia perigoso e quanto você guardou. Bora? 🍿`,
          `Pega a pipoca: seu ${p.rotulo} em números saiu do forno. Toque pra ver mais 👀`,
        ],
        p.semente >> 2,
      ),
    };
  }
  return {
    titulo: `${oi} 🎬 Sua retrospectiva de ${p.rotulo} tá pronta`,
    corpo: sorteia(
      [
        `${p.rotulo[0].toUpperCase()}${p.rotulo.slice(1)} acabou! Qual foi a categoria campeã? Teve dia perigoso? Toque pra ver 👀`,
        `O resumo de ${p.rotulo} saiu do forno: onde foi parar o dinheiro e quanto sobrou. Bora ver? 🍿`,
        `Fechamos ${p.rotulo}. Vem ver seu mês em slides e já planejar o próximo 🚀`,
      ],
      p.semente >> 2,
    ),
  };
}
