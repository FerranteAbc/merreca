import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeOut, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { fonte } from '../tema';
import { Logo } from './Logo';
import { Texto } from './Texto';

const CAMADAS_BRILHO = [300, 260, 220, 185, 150, 120, 90, 60];

/** Tela de carregamento: logo no centro, anel girando e "carregando..." (sempre escura, como a tela nativa). */
export function Carregando() {
  const giro = useSharedValue(0);
  useEffect(() => {
    giro.set(withRepeat(withTiming(360, { duration: 900, easing: Easing.linear }), -1));
  }, [giro]);
  const anel = useAnimatedStyle(() => ({ transform: [{ rotate: `${giro.value}deg` }] }));

  return (
    <Animated.View exiting={FadeOut.duration(450)} style={estilos.tela} pointerEvents="none">
      {/* brilho difuso atrás da logo: vários círculos bem fracos sobrepostos imitam um desfoque */}
      {CAMADAS_BRILHO.map((r) => (
        <View key={r} style={[estilos.brilho, { width: r * 2, height: r * 2, borderRadius: r }]} />
      ))}
      <Logo tamanho={64} comNome />
      <View style={estilos.rodape}>
        <Animated.View style={[estilos.anel, anel]} />
        <Texto cor="#9A9CA3" style={{ fontFamily: fonte.medio, fontSize: 14, marginTop: 16, letterSpacing: 0.5 }}>
          carregando...
        </Texto>
      </View>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  tela: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#09090B', alignItems: 'center', justifyContent: 'center', zIndex: 200 },
  brilho: { position: 'absolute', backgroundColor: '#FFFFFF', opacity: 0.012 },
  rodape: { position: 'absolute', bottom: 110, alignItems: 'center' },
  anel: { width: 34, height: 34, borderRadius: 17, borderWidth: 3, borderColor: 'rgba(255,255,255,0.12)', borderTopColor: '#E8E9EC' },
});
