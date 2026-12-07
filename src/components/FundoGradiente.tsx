import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import type { Fundo } from '../tema/fundos';

type Cores = [string, string, ...string[]];

/**
 * Gradiente do topo da tela inicial. No modo animado, uma segunda camada com as cores
 * invertidas desliza e aparece/some bem devagar, sem mola nem pulo.
 */
export function FundoGradiente({ fundo, opacidade }: { fundo: Fundo; opacidade: number }) {
  const cores = fundo.cores as Cores;
  const reduzir = useReducedMotion();
  const animar = !!fundo.animado && !reduzir;
  const t = useSharedValue(0);

  useEffect(() => {
    if (!animar) return;
    t.set(withRepeat(withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [animar, t]);

  const camada = useAnimatedStyle(() => ({
    opacity: 0.15 + 0.85 * t.get(),
    transform: [{ translateX: -120 + 120 * t.get() }],
  }));

  return (
    <View style={{ flex: 1, opacity: opacidade, overflow: 'hidden' }}>
      <LinearGradient colors={cores} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.35 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      {animar && (
        <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: '140%' }, camada]}>
          <LinearGradient colors={[...cores].reverse() as Cores} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.6 }} style={{ flex: 1 }} />
        </Animated.View>
      )}
    </View>
  );
}
