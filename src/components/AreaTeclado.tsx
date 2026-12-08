import { useEffect, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

/**
 * Empurra o conteúdo para cima do teclado.
 * No Android o app desenha de ponta a ponta (edge-to-edge, padrão do Expo 58), então a janela
 * não encolhe sozinha quando o teclado abre e o KeyboardAvoidingView não resolve: o campo
 * ficava escondido atrás do teclado. Aqui a altura do teclado vira um espaço embaixo.
 */
export function AreaTeclado({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const altura = useSharedValue(0);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const anima = (h: number) => altura.set(withTiming(h, { duration: 180, easing: Easing.out(Easing.cubic) }));
    const a = Keyboard.addListener('keyboardDidShow', (e) => anima(e.endCoordinates.height));
    const f = Keyboard.addListener('keyboardDidHide', () => anima(0));
    return () => {
      a.remove();
      f.remove();
    };
  }, [altura]);

  const espaco = useAnimatedStyle(() => ({ paddingBottom: altura.get() }));

  if (Platform.OS === 'ios')
    return (
      <KeyboardAvoidingView behavior="padding" style={[{ flex: 1 }, style]}>
        {children}
      </KeyboardAvoidingView>
    );
  return <Animated.View style={[{ flex: 1 }, style, espaco]}>{children}</Animated.View>;
}
