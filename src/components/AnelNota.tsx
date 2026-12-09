import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { Texto } from './Texto';

const CirculoAnimado = Animated.createAnimatedComponent(Circle);

/** Nota de 0 a 100 num anel que enche ao aparecer. */
export function AnelNota({ valor, cor, trilho, tamanho = 60, espessura = 6 }: { valor: number; cor: string; trilho: string; tamanho?: number; espessura?: number }) {
  const r = (tamanho - espessura) / 2;
  const volta = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withTiming(Math.max(0, Math.min(valor, 100)) / 100, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [p, valor]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: volta * (1 - p.get()) }));
  return (
    <View style={{ width: tamanho, height: tamanho, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={tamanho} height={tamanho} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={tamanho / 2} cy={tamanho / 2} r={r} stroke={trilho} strokeWidth={espessura} fill="none" />
        <CirculoAnimado cx={tamanho / 2} cy={tamanho / 2} r={r} stroke={cor} strokeWidth={espessura} fill="none" strokeLinecap="round" strokeDasharray={`${volta} ${volta}`} animatedProps={props} />
      </Svg>
      <Texto variante="subtitulo">{valor}</Texto>
    </View>
  );
}
