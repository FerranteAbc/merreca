import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Texto } from '../../components/Texto';
import { Tocavel } from '../../components/Tocavel';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Caixinhas } from '../../components/planejar/Caixinhas';
import { Fixos } from '../../components/planejar/Fixos';
import { Limites } from '../../components/planejar/Limites';
import { CabecalhoTela, ESPACO_MENU, IconeCirculo, Segmentado } from '../../components/ui';
import { espaco, raio, useTema } from '../../tema';

type Secao = 'limites' | 'caixinhas' | 'fixos';

const FERRAMENTAS = [
  { titulo: 'Agenda', texto: 'Boletos e vencimentos', icone: 'calendar-check-outline', cor: '#F05252', rota: '/agenda' },
  { titulo: 'Patrimônio', texto: 'Bens e investimentos', icone: 'bank-outline', cor: '#22B585', rota: '/patrimonio' },
  { titulo: 'Simuladores', texto: 'Faça as contas', icone: 'calculator-variant-outline', cor: '#4F9DFF', rota: '/simuladores' },
  { titulo: 'Viagens', texto: 'Orçamento e datas', icone: 'airplane', cor: '#F5A524', rota: '/eventos' },
  { titulo: 'Visão anual', texto: 'Os 12 meses', icone: 'calendar-month-outline', cor: '#9B5CFF', rota: '/anual' },
  { titulo: 'Sua evolução', texto: 'Nota do mês', icone: 'chart-line', cor: '#EC4899', rota: '/evolucao' },
  { titulo: 'Relatório', texto: 'Bolhas e calendário', icone: 'chart-bubble', cor: '#14B8A6', rota: '/relatorio' },
];

/** Aba Planejar: ferramentas (patrimônio, simuladores, viagens...) e o orçamento do mês (limites, caixinhas, fixos). */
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

      {/* Ferramentas: cada uma abre uma tela própria */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
        {FERRAMENTAS.map((f, i) => (
          <Animated.View key={f.rota} entering={FadeInDown.delay(i * 45).duration(300)} style={{ width: '31.5%', flexGrow: 1 }}>
            <Tocavel
              vibrar
              escala={0.95}
              onPress={() => router.push(f.rota as never)}
              style={{ backgroundColor: c.card, borderRadius: raio.lg, padding: 12, minHeight: 104, justifyContent: 'space-between' }}
            >
              <IconeCirculo icone={f.icone} cor={f.cor} suave tamanho={38} />
              <View style={{ marginTop: 10 }}>
                <Texto variante="forte" numberOfLines={1} adjustsFontSizeToFit>
                  {f.titulo}
                </Texto>
                <Texto variante="legenda" numberOfLines={1}>
                  {f.texto}
                </Texto>
              </View>
            </Tocavel>
          </Animated.View>
        ))}
      </View>

      <Texto variante="subtitulo" style={{ marginTop: espaco.lg, marginBottom: espaco.sm }}>
        Orçamento do mês
      </Texto>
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
