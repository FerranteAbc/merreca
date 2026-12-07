import * as Haptics from 'expo-haptics';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

const PressableAnimado = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  escala?: number; // quanto encolhe ao tocar
  vibrar?: boolean; // feedback tátil leve
};

/** Botão que "afunda" levemente ao toque, com mola. Base de todos os toques do app. */
export function Tocavel({ style, escala = 0.97, vibrar, onPressIn, onPressOut, onPress, ...resto }: Props) {
  const s = useSharedValue(1);
  const animado = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));

  return (
    <PressableAnimado
      {...resto}
      onPressIn={(e) => {
        s.set(withTiming(escala, { duration: 120 }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.set(withTiming(1, { duration: 160 }));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (vibrar) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.(e);
      }}
      style={[style, animado]}
    />
  );
}
