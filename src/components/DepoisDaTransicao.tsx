import { useNavigation } from 'expo-router';
import { useEffect, useState, type ComponentType } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { espaco, raio, useTema } from '../tema';

/**
 * Telas pesadas só montam depois que a animação de entrada termina. Durante o deslize
 * aparece um esqueleto leve; assim a transição não engasga com consultas e animações da lista.
 */
export function useTransicaoTerminou(atrasoMax = 450) {
  const nav = useNavigation();
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    // @ts-expect-error: evento da pilha nativa ('transitionEnd')
    const sair = nav.addListener('transitionEnd', () => setPronto(true));
    const t = setTimeout(() => setPronto(true), atrasoMax);
    return () => {
      sair();
      clearTimeout(t);
    };
  }, [nav, atrasoMax]);
  return pronto;
}

function Esqueleto({ cabecalho }: { cabecalho: boolean }) {
  const { c } = useTema();
  const insets = useSafeAreaInsets();
  const brilho = useSharedValue(0.5);
  useEffect(() => {
    brilho.set(withRepeat(withTiming(1, { duration: 700 }), -1, true));
    return () => cancelAnimation(brilho);
  }, [brilho]);
  const estilo = useAnimatedStyle(() => ({ opacity: brilho.get() }));
  return (
    <View style={{ flex: 1, backgroundColor: c.fundo, padding: espaco.md, paddingTop: cabecalho ? espaco.md : insets.top + espaco.sm }}>
      <Animated.View style={[{ gap: espaco.sm }, estilo]}>
        {!cabecalho && (
          <>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.card }} />
            <View style={{ width: '55%', height: 30, borderRadius: 10, backgroundColor: c.card, marginTop: espaco.md }} />
          </>
        )}
        <View style={{ height: 130, borderRadius: raio.lg, backgroundColor: c.card, marginTop: espaco.sm }} />
        <View style={{ height: 72, borderRadius: raio.lg, backgroundColor: c.card }} />
        <View style={{ height: 72, borderRadius: raio.lg, backgroundColor: c.card }} />
        <View style={{ height: 72, borderRadius: raio.lg, backgroundColor: c.card }} />
      </Animated.View>
    </View>
  );
}

/** Envolve a tela: esqueleto durante o deslize, conteúdo real logo depois (com um fade curto). */
/** `cabecalho`: a tela usa o cabeçalho da pilha (o esqueleto não deixa o espaço da barra de status). */
export function comTransicao<P extends object>(Tela: ComponentType<P>, { cabecalho = false } = {}) {
  function ComTransicao(props: P) {
    const pronto = useTransicaoTerminou();
    if (!pronto) return <Esqueleto cabecalho={cabecalho} />;
    return (
      <Animated.View entering={FadeIn.duration(160)} style={{ flex: 1 }}>
        <Tela {...props} />
      </Animated.View>
    );
  }
  ComTransicao.displayName = `ComTransicao(${Tela.displayName ?? Tela.name ?? 'Tela'})`;
  return ComTransicao;
}
