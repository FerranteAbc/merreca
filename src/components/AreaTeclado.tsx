import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

/**
 * Empurra o conteúdo para cima do teclado, acompanhando a animação dele quadro a quadro.
 *
 * No Android o app desenha de ponta a ponta (edge-to-edge, padrão do Expo 58), então a janela
 * não encolhe quando o teclado abre. A altura que o evento do teclado do React Native informa
 * não inclui a barra de navegação do Android, por isso o campo ficava meio escondido.
 * O react-native-keyboard-controller lê a altura real (insets do teclado) direto do sistema.
 */
export function AreaTeclado({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { height } = useReanimatedKeyboardAnimation(); // negativo com o teclado aberto
  const espaco = useAnimatedStyle(() => ({ paddingBottom: Math.max(0, -height.value) }));
  return <Animated.View style={[{ flex: 1 }, style, espaco]}>{children}</Animated.View>;
}
