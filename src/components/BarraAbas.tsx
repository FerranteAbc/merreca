import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTema } from '../tema';
import { useTecladoAberto } from '../utils/teclado';
import { Tocavel } from './Tocavel';
import { Icone } from './ui';

const ABAS: Record<string, { rotulo: string; icone: string; iconeAtivo: string }> = {
  index: { rotulo: 'Início', icone: 'home-variant-outline', iconeAtivo: 'home-variant' },
  transacoes: { rotulo: 'Extrato', icone: 'swap-horizontal', iconeAtivo: 'swap-horizontal-bold' },
  orcamentos: { rotulo: 'Planejar', icone: 'bullseye', iconeAtivo: 'bullseye-arrow' },
};

/** Ícone da aba com um brilho verde-limão que "acende" embaixo quando ativa. */
function ItemAba({ nome, ativo, onPress }: { nome: string; ativo: boolean; onPress: () => void }) {
  const { c } = useTema();
  const info = ABAS[nome];
  const s = useSharedValue(ativo ? 1 : 0);
  useEffect(() => {
    s.value = withTiming(ativo ? 1 : 0, { duration: 220 });
  }, [ativo, s]);

  const brilho = useAnimatedStyle(() => ({ opacity: s.value, }));

  return (
    <Pressable onPress={onPress} style={estilos.item} accessibilityRole="tab" accessibilityLabel={info.rotulo} accessibilityState={{ selected: ativo }}>
      <Icone nome={ativo ? info.iconeAtivo : info.icone} size={27} color={ativo ? c.destaque : c.textoSec} />
      {/* brilho: mancha difusa + pontinho */}
      <Animated.View style={[estilos.brilho, { backgroundColor: c.destaque, shadowColor: c.destaque }, brilho]} />
    </Pressable>
  );
}

/** Menu inferior flutuante em pílula + botão redondo do Assistente ao lado. */
export function BarraAbas({ state, navigateToTab }: BottomTabBarProps) {
  const { c, escuro } = useTema();
  const insets = useSafeAreaInsets();
  const teclado = useTecladoAberto();
  const assistente = state.routes.findIndex((r) => r.name === 'assistente');
  const assistenteAtivo = state.index === assistente;

  const ir = (indice: number) => {
    if (state.index !== indice) {
      Haptics.selectionAsync();
      navigateToTab(state.routes[indice].key);
    }
  };

  const item = (nome: string) => {
    const indice = state.routes.findIndex((r) => r.name === nome);
    if (indice < 0) return null;
    return <ItemAba key={nome} nome={nome} ativo={state.index === indice} onPress={() => ir(indice)} />;
  };

  if (teclado) return null; // some enquanto digita

  const fundoBarra = escuro ? 'rgba(30,31,34,0.97)' : 'rgba(255,255,255,0.97)';

  return (
    <Animated.View
      entering={FadeInDown.delay(200).duration(320)}
      pointerEvents="box-none"
      style={[estilos.container, { bottom: Math.max(insets.bottom, 10) + 4 }]}
    >
      <View style={[estilos.pilula, { backgroundColor: fundoBarra, borderColor: c.borda }]}>
        {item('index')}
        {item('transacoes')}
        <View style={estilos.item}>
          <Tocavel
            vibrar
            escala={0.88}
            accessibilityLabel="Adicionar transação"
            onPress={() => router.push('/transacao')}
            style={[estilos.mais, { backgroundColor: c.destaque, shadowColor: c.destaque }]}
          >
            <Icone nome="plus" size={28} color={c.sobreDestaque} />
          </Tocavel>
        </View>
        {item('orcamentos')}
      </View>

      <Tocavel
        vibrar
        escala={0.9}
        accessibilityLabel="Assistente"
        onPress={() => ir(assistente)}
        style={[
          estilos.circulo,
          { backgroundColor: assistenteAtivo ? c.destaque : fundoBarra, borderColor: assistenteAtivo ? c.destaque : c.borda },
        ]}
      >
        <Icone nome="creation" size={28} color={assistenteAtivo ? c.sobreDestaque : c.texto} />
      </Tocavel>
    </Animated.View>
  );
}

const sombra = {
  elevation: 12,
  shadowColor: '#000',
  shadowOpacity: 0.3,
  shadowRadius: 20,
  shadowOffset: { width: 0, height: 8 },
};

const estilos = StyleSheet.create({
  container: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', gap: 10, alignItems: 'center' },
  pilula: { flex: 1, height: 70, borderRadius: 35, borderWidth: 1, flexDirection: 'row', alignItems: 'center', ...sombra },
  item: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center' },
  brilho: {
    position: 'absolute',
    bottom: 6,
    width: 22,
    height: 4,
    borderRadius: 2,
    shadowOpacity: 1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  mais: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
  },
  circulo: { width: 70, height: 70, borderRadius: 35, borderWidth: 1, alignItems: 'center', justifyContent: 'center', ...sombra },
});
