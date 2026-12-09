import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { BordaViva } from '../../components/BordaViva';
import { Texto } from '../../components/Texto';
import { Tocavel } from '../../components/Tocavel';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Caixinhas } from '../../components/planejar/Caixinhas';
import { Fixos } from '../../components/planejar/Fixos';
import { Limites } from '../../components/planejar/Limites';
import { CabecalhoTela, ESPACO_MENU, Icone, IconeCirculo, Segmentado } from '../../components/ui';
import { espaco, raio, useTema } from '../../tema';

type Secao = 'limites' | 'caixinhas' | 'fixos';

const FERRAMENTAS = [
  { titulo: 'Agenda', texto: 'Boletos e vencimentos', icone: 'calendar-check-outline', cor: '#F05252', rota: '/agenda' },
  { titulo: 'Desafios', texto: '7 dias, 1 meta', icone: 'flag-checkered', cor: '#22B585', rota: '/desafios' },
  { titulo: 'Casal', texto: 'Gastos da casa', icone: 'home-heart', cor: '#FF4FA3', rota: '/casal' },
  { titulo: 'Mercado', texto: 'Lista de compras', icone: 'cart-outline', cor: '#F5A524', rota: '/lista-compras' },
  { titulo: 'Assinaturas', texto: 'O que se repete', icone: 'repeat', cor: '#7B2FF7', rota: '/assinaturas' },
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
      {/* destaque: a primeira ferramenta (Agenda), larga e com borda viva */}
      {FERRAMENTAS.slice(0, 1).map((f) => (
        <Animated.View key={f.rota} entering={FadeInDown.duration(300)} style={{ marginBottom: espaco.sm }}>
          <BordaViva cores={[f.cor, 'transparent', 'transparent', c.destaque, 'transparent', 'transparent', f.cor]} raio={raio.lg + 2} fundo={c.card}>
            <Tocavel vibrar escala={0.97} onPress={() => router.push(f.rota as never)}>
              <LinearGradient colors={[f.cor + '40', f.cor + '08']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: espaco.md, flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 92 }}>
                <View pointerEvents="none" style={{ position: 'absolute', right: -10, bottom: -26, transform: [{ rotate: '-14deg' }], opacity: 0.14 }}>
                  <Icone nome={f.icone} size={120} color={f.cor} />
                </View>
                <IconeCirculo icone={f.icone} cor={f.cor} tamanho={50} />
                <View style={{ flex: 1 }}>
                  <Texto variante="subtitulo">{f.titulo}</Texto>
                  <Texto variante="legenda">{f.texto}</Texto>
                </View>
                <Icone nome="arrow-top-right" size={20} color={c.textoSec} />
              </LinearGradient>
            </Tocavel>
          </BordaViva>
        </Animated.View>
      ))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
        {FERRAMENTAS.slice(1).map((f, i) => (
          <Animated.View key={f.rota} entering={FadeInDown.delay(60 + i * 45).duration(300)} style={{ width: '31.5%', flexGrow: 1 }}>
            <Tocavel vibrar escala={0.95} onPress={() => router.push(f.rota as never)} style={{ borderRadius: raio.lg, overflow: 'hidden', backgroundColor: c.card, borderWidth: 1, borderColor: f.cor + '40' }}>
              <LinearGradient colors={[f.cor + '33', f.cor + '06']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 12, minHeight: 108, justifyContent: 'space-between' }}>
                <View pointerEvents="none" style={{ position: 'absolute', right: -14, bottom: -16, transform: [{ rotate: '-14deg' }], opacity: 0.13 }}>
                  <Icone nome={f.icone} size={72} color={f.cor} />
                </View>
                <IconeCirculo icone={f.icone} cor={f.cor} tamanho={38} />
                <View style={{ marginTop: 10 }}>
                  <Texto variante="forte" numberOfLines={1} adjustsFontSizeToFit>
                    {f.titulo}
                  </Texto>
                  <Texto variante="legenda" numberOfLines={1}>
                    {f.texto}
                  </Texto>
                </View>
              </LinearGradient>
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
