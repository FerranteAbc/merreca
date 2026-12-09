import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useTema } from '../tema';
import { obterMoldura } from '../tema/molduras';
import { Texto } from './Texto';

/** Foto de perfil (ou a inicial do nome), com a moldura escolhida em volta. */
export function Avatar({ tamanho, borda = 2, moldura: forcada }: { tamanho: number; borda?: number; moldura?: string }) {
  const { c, nome, foto, moldura: escolhida } = useTema();
  // ex.: backup restaurado em outro celular, onde o arquivo da foto não existe
  const [falhou, setFalhou] = useState<string | null>(null);
  const m = obterMoldura(forcada ?? escolhida);
  const comMoldura = m.cores.length > 1;
  const anel = Math.max(3, Math.round(tamanho * 0.06));

  const miolo = (
    <View
      style={{
        width: tamanho,
        height: tamanho,
        borderRadius: tamanho / 2,
        backgroundColor: c.card,
        borderWidth: comMoldura ? 2 : borda,
        borderColor: comMoldura ? c.fundo : c.destaque,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {foto && falhou !== foto ? (
        <Image source={{ uri: foto }} onError={() => setFalhou(foto)} style={{ width: '100%', height: '100%' }} accessibilityLabel="Foto de perfil" />
      ) : (
        <Texto variante="destaque" style={{ fontSize: tamanho * 0.4, lineHeight: tamanho * 0.5 }}>
          {nome.charAt(0).toUpperCase()}
        </Texto>
      )}
    </View>
  );
  if (!comMoldura) return miolo;
  return (
    <AnelMoldura tamanho={tamanho + anel * 2} cores={m.cores} animado={!!m.animado}>
      {miolo}
    </AnelMoldura>
  );
}

/** Anel em degradê; nas molduras animadas, o degradê gira devagar. */
function AnelMoldura({ tamanho, cores, animado, children }: { tamanho: number; cores: string[]; animado: boolean; children: React.ReactNode }) {
  const reduzir = useReducedMotion();
  const giro = useSharedValue(0);
  const girar = animado && !reduzir;
  useEffect(() => {
    if (!girar) return;
    giro.set(withRepeat(withTiming(1, { duration: 4000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(giro);
  }, [giro, girar]);
  const estilo = useAnimatedStyle(() => ({ transform: [{ rotate: `${giro.get() * 360}deg` }] }));
  return (
    <View style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <Animated.View style={[{ position: 'absolute', width: tamanho, height: tamanho }, estilo]}>
        <LinearGradient colors={cores as [string, string, ...string[]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />
      </Animated.View>
      {children}
    </View>
  );
}
