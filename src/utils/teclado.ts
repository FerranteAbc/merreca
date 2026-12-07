import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/** true enquanto o teclado está aberto (usado para esconder o menu flutuante). */
export function useTecladoAberto() {
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => setAberto(true));
    const f = Keyboard.addListener('keyboardDidHide', () => setAberto(false));
    return () => {
      a.remove();
      f.remove();
    };
  }, []);
  return aberto;
}
