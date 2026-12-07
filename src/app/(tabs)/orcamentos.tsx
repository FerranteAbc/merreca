import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Caixinhas } from '../../components/planejar/Caixinhas';
import { Fixos } from '../../components/planejar/Fixos';
import { Limites } from '../../components/planejar/Limites';
import { CabecalhoTela, ESPACO_MENU, Segmentado } from '../../components/ui';
import { espaco, useTema } from '../../tema';

type Secao = 'limites' | 'caixinhas' | 'fixos';

/** Aba Planejar: limites por categoria, caixinhas (objetivos) e gastos fixos. */
export default function TelaPlanejar() {
  const { c } = useTema();
  const insets = useSafeAreaInsets();
  const { aba } = useLocalSearchParams<{ aba?: Secao }>();
  const [secao, setSecao] = useState<Secao>(aba ?? 'limites');
  // quando outra tela abre o Planejar numa seção específica (?aba=fixos), troca para ela
  const [abaAnterior, setAbaAnterior] = useState(aba);
  if (aba !== abaAnterior) {
    setAbaAnterior(aba);
    if (aba) setSecao(aba);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: espaco.md, paddingTop: 0, paddingBottom: ESPACO_MENU }} showsVerticalScrollIndicator={false}>
      <CabecalhoTela titulo="Planejar" topo={insets.top} />
      <View style={{ marginBottom: espaco.md }}>
        <Segmentado<Secao>
          opcoes={[
            { valor: 'limites', rotulo: 'Limites' },
            { valor: 'caixinhas', rotulo: 'Caixinhas' },
            { valor: 'fixos', rotulo: 'Fixos' },
          ]}
          valor={secao}
          onChange={setSecao}
          fundo={c.card}
          corAtiva={c.cardElevado}
        />
      </View>
      <Animated.View key={secao} entering={FadeIn.duration(250)}>
        {secao === 'limites' && <Limites />}
        {secao === 'caixinhas' && <Caixinhas />}
        {secao === 'fixos' && <Fixos />}
      </Animated.View>
    </ScrollView>
  );
}
