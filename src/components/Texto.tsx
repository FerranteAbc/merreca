import { Text, type TextProps } from 'react-native';
import { fonte, useTema } from '../tema';

const VARIANTES = {
  destaque: { fontFamily: fonte.extra, fontSize: 32, letterSpacing: -0.8 },
  titulo: { fontFamily: fonte.extra, fontSize: 24, letterSpacing: -0.5 },
  subtitulo: { fontFamily: fonte.negrito, fontSize: 17, letterSpacing: -0.2 },
  corpo: { fontFamily: fonte.medio, fontSize: 15 },
  forte: { fontFamily: fonte.semi, fontSize: 15 },
  rotulo: { fontFamily: fonte.medio, fontSize: 13 },
  legenda: { fontFamily: fonte.medio, fontSize: 12 },
} as const;

export type VarianteTexto = keyof typeof VARIANTES;

type Props = TextProps & { variante?: VarianteTexto; cor?: string; sec?: boolean };

/** Texto com a fonte e a cor do tema. Use "sec" para o cinza secundário. */
export function Texto({ variante = 'corpo', cor, sec, style, ...resto }: Props) {
  const { c } = useTema();
  const corPadrao = variante === 'rotulo' || variante === 'legenda' || sec ? c.textoSec : c.texto;
  return <Text {...resto} style={[VARIANTES[variante], { color: cor ?? corPadrao }, style]} />;
}
