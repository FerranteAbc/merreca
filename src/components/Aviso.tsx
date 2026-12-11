import { useEffect, useState } from 'react';
import { useTema } from '../tema';
import { Folha, type Acao } from './Folha';

/** Mesmo formato dos botões do Alert do React Native, para trocar um pelo outro sem mexer nas telas. */
export type BotaoAviso = { text?: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void | Promise<void> };
type Opcoes = { icone?: string };
type Pedido = { id: number; titulo: string; texto?: string; botoes: BotaoAviso[]; icone?: string };

let ouvinte: ((p: Pedido) => void) | null = null;
let fila: Pedido[] = [];
let proximoId = 1;

/**
 * Aviso no visual do app, no lugar do Alert cinza do Android. Mesma assinatura do Alert.alert:
 * avisar('Título', 'texto', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Apagar', style: 'destructive', onPress }]).
 */
export function avisar(titulo: string, texto?: string, botoes?: BotaoAviso[], opcoes?: Opcoes) {
  const pedido: Pedido = { id: proximoId++, titulo, texto, botoes: botoes?.length ? botoes : [{ text: 'Ok' }], icone: opcoes?.icone };
  if (ouvinte) ouvinte(pedido);
  else fila.push(pedido); // a tela pediu antes do host montar: mostra assim que ele aparecer
}

const ERRO = /^(não|nao|erro|ops|falhou|senha incorreta|algo deu errado)|não (foi possível|deu)/i;

/** Fica uma vez no layout raiz. */
export function AvisoHost() {
  const { c } = useTema();
  const [atual, setAtual] = useState<Pedido | null>(() => {
    const ultimo = fila.at(-1) ?? null;
    fila = [];
    return ultimo;
  });

  useEffect(() => {
    ouvinte = setAtual;
    return () => {
      ouvinte = null;
    };
  }, []);

  if (!atual) return null;

  const cancelar = atual.botoes.find((b) => b.style === 'cancel');
  const acoes = atual.botoes.filter((b) => b !== cancelar);
  // o Android põe o botão principal à direita (o último); aqui ele vem primeiro, cheio
  const ordem = [...acoes].reverse();
  const perigo = ordem.some((b) => b.style === 'destructive');
  const erro = !perigo && ERRO.test(atual.titulo);
  const icone = atual.icone ?? (perigo ? 'alert-outline' : erro ? 'alert-circle-outline' : acoes.length > 1 || cancelar ? 'help-circle-outline' : 'information-outline');
  const cor = perigo || erro ? c.despesa : undefined;

  const tocar = (b?: BotaoAviso) => {
    // fecha antes: se o botão abrir outro aviso, ele aparece no lugar deste
    setAtual(null);
    b?.onPress?.();
  };
  const paraAcao = (b: BotaoAviso): Acao => ({ texto: b.text ?? 'Ok', perigo: b.style === 'destructive', onPress: () => tocar(b) });
  const [principal, ...outras] = ordem.length ? ordem : [cancelar ?? { text: 'Ok' }];

  return (
    <Folha
      key={atual.id}
      visivel
      onFechar={() => tocar(cancelar)}
      icone={icone}
      cor={cor}
      titulo={atual.titulo}
      texto={atual.texto ?? ''}
      principal={paraAcao(principal)}
      outras={outras.map(paraAcao)}
      secundaria={ordem.length && cancelar ? paraAcao(cancelar) : undefined}
    />
  );
}
