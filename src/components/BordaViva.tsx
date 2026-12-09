import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

/**
 * Borda com luz girando em volta do conteúdo: um degradê grande gira atrás
 * e o conteúdo fica por cima, deixando só a beirada aparecer.
 */
export function BordaViva({ cores, raio, espessura = 2, fundo, children, style }: { cores: string[]; raio: number; espessura?: number; fundo: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduzir = useReducedMotion();
  const giro = useSharedValue(0);
  const [lado, setLado] = useState(0);
  useEffect(() => {
    if (reduzir) return;
    giro.set(withRepeat(withTiming(1, { duration: 6000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(giro);
  }, [giro, reduzir]);
  const estilo = useAnimatedStyle(() => ({ transform: [{ rotate: `${giro.get() * 360}deg` }] }));
  return (
    <View
      style={[{ borderRadius: raio, padding: espessura, overflow: 'hidden' }, style]}
      onLayout={(e) => setLado(Math.ceil(Math.hypot(e.nativeEvent.layout.width, e.nativeEvent.layout.height)))}
    >
      {lado > 0 && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={[{ width: lado, height: lado }, estilo]}>
            <LinearGradient colors={cores as [string, string, ...string[]]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
          </Animated.View>
        </View>
      )}
      <View style={{ borderRadius: raio - espessura, backgroundColor: fundo, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}
