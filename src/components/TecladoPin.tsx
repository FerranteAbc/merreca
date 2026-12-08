import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { raio } from '../tema';
import { Texto } from './Texto';
import { Tocavel } from './Tocavel';
import { Icone } from './ui';

/**
 * Bolinhas do PIN + teclado numérico. Controlado: quem usa guarda o texto.
 * `erro` muda de valor a cada erro para a fileira tremer (balanço curto, sem mola).
 */
export function TecladoPin(p: {
  pin: string;
  onChange: (pin: string) => void;
  tamanho?: number; // quantas bolinhas mostrar
  erro?: number;
  desativado?: boolean;
  corTexto: string;
  corTecla: string;
  corBolinha: string;
  extra?: { icone: string; rotulo: string; onPress: () => void }; // botão no canto (ex.: digital)
}) {
  const tam = Math.max(p.tamanho ?? 4, p.pin.length);
  const x = useSharedValue(0);
  useEffect(() => {
    if (!p.erro) return;
    x.set(withSequence(withTiming(-10, { duration: 50 }), withTiming(10, { duration: 70 }), withTiming(-6, { duration: 60 }), withTiming(0, { duration: 60 })));
  }, [p.erro, x]);
  const tremer = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  const tecla = (t: string) => {
    if (p.desativado) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (t === 'apagar') p.onChange(p.pin.slice(0, -1));
    else if (p.pin.length < 6) p.onChange(p.pin + t);
  };

  const linhas = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['extra', '0', 'apagar'],
  ];

  return (
    <View style={{ alignItems: 'center', width: '100%' }}>
      <Animated.View style={[{ flexDirection: 'row', gap: 16, marginBottom: 28, minHeight: 16 }, tremer]}>
        {Array.from({ length: tam }, (_, i) => (
          <View key={i} style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: p.corBolinha, backgroundColor: i < p.pin.length ? p.corBolinha : 'transparent' }} />
        ))}
      </Animated.View>
      <View style={{ gap: 12, width: '100%', maxWidth: 300 }}>
        {linhas.map((l) => (
          <View key={l.join()} style={{ flexDirection: 'row', gap: 12 }}>
            {l.map((t) => {
              if (t === 'extra')
                return p.extra ? (
                  <Tocavel key={t} onPress={p.extra.onPress} accessibilityLabel={p.extra.rotulo} style={{ flex: 1, height: 64, alignItems: 'center', justifyContent: 'center' }}>
                    <Icone nome={p.extra.icone} size={30} color={p.corTexto} />
                  </Tocavel>
                ) : (
                  <View key={t} style={{ flex: 1 }} />
                );
              return (
                <Tocavel
                  key={t}
                  escala={0.92}
                  onPress={() => tecla(t)}
                  accessibilityLabel={t === 'apagar' ? 'Apagar' : t}
                  style={{ flex: 1, height: 64, borderRadius: raio.total, backgroundColor: t === 'apagar' ? 'transparent' : p.corTecla, alignItems: 'center', justifyContent: 'center', opacity: p.desativado ? 0.4 : 1 }}
                >
                  {t === 'apagar' ? (
                    <Icone nome="backspace-outline" size={26} color={p.corTexto} />
                  ) : (
                    <Texto variante="titulo" cor={p.corTexto} style={{ fontSize: 26 }}>
                      {t}
                    </Texto>
                  )}
                </Tocavel>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}
