import { useEffect, useRef, useState } from 'react';
import type { TextProps } from 'react-native';
import { useDinheiro } from '../tema';
import { Texto, type VarianteTexto } from './Texto';

/** Número que "conta" do valor anterior até o novo (efeito de contador). */
export function useContador(alvo: number, duracao = 700) {
  const [valor, setValor] = useState(alvo);
  const atual = useRef(alvo);

  useEffect(() => {
    const inicio = atual.current;
    if (inicio === alvo) return;
    const t0 = Date.now();
    let quadro = 0;
    const passo = () => {
      const p = Math.min((Date.now() - t0) / duracao, 1);
      const suave = 1 - Math.pow(1 - p, 3); // desacelera no final
      const v = Math.round(inicio + (alvo - inicio) * suave);
      atual.current = v;
      setValor(v);
      if (p < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [alvo, duracao]);

  return valor;
}

/** Valor em reais animado. */
export function ValorAnimado({
  centavos,
  variante = 'destaque',
  cor,
  ...resto
}: TextProps & { centavos: number; variante?: VarianteTexto; cor?: string }) {
  const valor = useContador(centavos);
  const dinheiro = useDinheiro();
  return (
    <Texto variante={variante} cor={cor} numberOfLines={1} adjustsFontSizeToFit {...resto}>
      {dinheiro(valor)}
    </Texto>
  );
}
