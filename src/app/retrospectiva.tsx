import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ScrollView, Share, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { Botao, Icone } from '../components/ui';
import { gerarRetrospectiva, type Retrospectiva } from '../db/retrospectiva';
import { espaco, useTema } from '../tema';
import { FUNDOS } from '../tema/fundos';
import { formatarData, formatarReais, nomeDoMes } from '../utils/formato';

const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const GRADIENTES = FUNDOS.filter((f) => f.cores).map((f) => f.cores!) as [string, string, ...string[]][];

type Slide = { rotulo: string; titulo: string; destaque?: string; detalhe?: string; icone: string };

/** "novembro" a partir de "2026-11" */
const nomeMesSo = (m: string) => nomeDoMes(m).split(' ')[0];
const proximoMes = (m: string) => {
  const [a, mm] = m.split('-').map(Number);
  return nomeMesSo(`${mm === 12 ? a + 1 : a}-${String((mm % 12) + 1).padStart(2, '0')}`);
};

function montarSlides(r: Retrospectiva, nome: string): Slide[] {
  const doMes = !!r.mes;
  const periodo = doMes ? nomeMesSo(r.mes!) : `${r.ano}`;
  const s: Slide[] = [
    {
      rotulo: doMes ? `${periodo} de ${r.ano}` : periodo,
      titulo: doMes ? `${nome}, bora ver como foi o seu ${periodo}?` : `${nome}, esse foi o seu ano em números`,
      icone: doMes ? 'movie-open-outline' : 'party-popper',
      detalhe: 'Deslize para o lado →',
    },
  ];
  s.push({ rotulo: 'Organização', titulo: 'Você registrou', destaque: `${r.registros}`, detalhe: r.registros === 1 ? 'movimentação' : 'movimentações no app', icone: 'notebook-check-outline' });
  const saldo = r.recebido - r.gasto;
  s.push({
    rotulo: doMes ? 'O mês todo' : 'O ano todo',
    titulo: `Entraram ${formatarReais(r.recebido)} e saíram`,
    destaque: formatarReais(r.gasto),
    detalhe: saldo >= 0 ? `Sobraram ${formatarReais(saldo)}. Mandou bem!` : `Faltaram ${formatarReais(-saldo)}. Dá para ajustar em ${doMes ? proximoMes(r.mes!) : r.ano + 1}.`,
    icone: 'cash-multiple',
  });
  if (r.categoriaCampea) {
    s.push({ rotulo: 'Categoria campeã', titulo: 'Onde mais foi dinheiro', destaque: r.categoriaCampea.nome, detalhe: `${formatarReais(r.categoriaCampea.total)} ${doMes ? 'no mês' : 'no ano'} · ${Math.round((r.categoriaCampea.total / (r.gasto || 1)) * 100)}% dos gastos`, icone: r.categoriaCampea.icone });
  }
  if (r.mesMaisCaro) {
    s.push(
      doMes
        ? { rotulo: 'Dia mais caro', titulo: 'O dia que pesou mais', destaque: formatarData(r.mesMaisCaro.mes), detalhe: `${formatarReais(r.mesMaisCaro.total)} em gastos`, icone: 'calendar-alert' }
        : { rotulo: 'Mês mais caro', titulo: 'O mês que pesou mais', destaque: nomeMesSo(r.mesMaisCaro.mes), detalhe: `${formatarReais(r.mesMaisCaro.total)} em gastos`, icone: 'calendar-alert' },
    );
  }
  if (r.servicoFavorito) {
    s.push({ rotulo: 'Seu favorito', titulo: `Você usou ${r.servicoFavorito.nome}`, destaque: `${r.servicoFavorito.vezes}x`, detalhe: `Total de ${formatarReais(r.servicoFavorito.total)}`, icone: 'heart-outline' });
  }
  if (r.maiorGasto) {
    s.push({ rotulo: 'Maior gasto', titulo: r.maiorGasto.descricao, destaque: formatarReais(r.maiorGasto.total), detalhe: `em ${formatarData(r.maiorGasto.data)}`, icone: 'trophy-outline' });
  }
  if (r.diaDaSemana) {
    s.push({ rotulo: 'Dia perigoso', titulo: 'O dia em que você mais gasta é', destaque: DIAS[r.diaDaSemana.dia], detalhe: 'Fica de olho nele 👀', icone: 'calendar-week' });
  }
  if (r.guardadoCaixinhas > 0) {
    s.push({ rotulo: 'Caixinhas', titulo: 'Você guardou', destaque: formatarReais(r.guardadoCaixinhas), detalhe: 'para os seus objetivos', icone: 'piggy-bank-outline' });
  }
  const proximo = doMes ? proximoMes(r.mes!) : `${r.ano + 1}`;
  s.push({ rotulo: proximo, titulo: `Bora fazer ${proximo} ainda melhor?`, detalhe: 'Defina limites e caixinhas na aba Planejar.', icone: 'rocket-launch-outline' });
  return s;
}

export default function TelaRetrospectiva() {
  const db = useSQLiteContext();
  const { c, nome } = useTema();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ ano?: string; mes?: string }>();
  const mes = params.mes && /^\d{4}-\d{2}$/.test(params.mes) ? params.mes : null;
  const ano = mes ? Number(mes.slice(0, 4)) : params.ano ? Number(params.ano) : new Date().getFullYear();
  const [slides, setSlides] = useState<Slide[]>([]);
  const [atual, setAtual] = useState(0);
  const [dados, setDados] = useState<Retrospectiva | null>(null);

  useEffect(() => {
    gerarRetrospectiva(db, ano, mes).then((r) => {
      setDados(r);
      setSlides(montarSlides(r, nome));
    });
  }, [db, ano, mes, nome]);

  function compartilhar() {
    if (!dados) return;
    const linhas = [
      `Meu ${dados.mes ? `${nomeMesSo(dados.mes)} de ${dados.ano}` : dados.ano} em números 📊`,
      `${dados.registros} movimentações registradas`,
      dados.categoriaCampea ? `Categoria campeã: ${dados.categoriaCampea.nome}` : '',
      dados.servicoFavorito ? `Favorito: ${dados.servicoFavorito.nome} (${dados.servicoFavorito.vezes}x)` : '',
      dados.guardadoCaixinhas > 0 ? 'E guardei dinheiro para meus objetivos 🐷' : '',
    ].filter(Boolean);
    Share.share({ message: linhas.join('\n') }); // não inclui valores em reais, por privacidade
  }

  if (dados && dados.registros === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: c.fundo, alignItems: 'center', justifyContent: 'center', padding: espaco.lg }}>
        <Icone nome="calendar-blank-outline" size={48} color={c.textoSec} />
        <Texto variante="subtitulo" style={{ marginTop: espaco.md, textAlign: 'center' }}>
          Ainda não há registros em {mes ? nomeDoMes(mes) : ano}
        </Texto>
        <Botao texto="Voltar" variante="secundario" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <StatusBar style="light" />
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setAtual(Math.round(e.nativeEvent.contentOffset.x / width))}
      >
        {slides.map((s, i) => (
          <LinearGradient key={i} colors={GRADIENTES[i % GRADIENTES.length]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width, height, justifyContent: 'center', padding: espaco.xl }}>
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.35)' }} />
            {/* key muda quando o slide aparece, para a animação rodar de novo */}
            <View key={atual === i ? 'visivel' : 'oculto'}>
              <Animated.View entering={FadeIn.duration(400)}>
                <Icone nome={s.icone} size={56} color="#fff" />
              </Animated.View>
              <Animated.View entering={FadeInDown.delay(100).duration(450)}>
                <Texto variante="rotulo" cor="rgba(255,255,255,0.8)" style={{ marginTop: espaco.lg, textTransform: 'uppercase', letterSpacing: 1.5 }}>
                  {s.rotulo}
                </Texto>
                <Texto variante="titulo" cor="#fff" style={{ marginTop: espaco.sm, fontSize: 28, lineHeight: 34 }}>
                  {s.titulo}
                </Texto>
              </Animated.View>
              {s.destaque && (
                <Animated.View entering={FadeInDown.delay(300).duration(500)}>
                  <Texto variante="destaque" cor="#fff" style={{ fontSize: 52, lineHeight: 60, marginTop: espaco.md, textTransform: 'capitalize' }} adjustsFontSizeToFit numberOfLines={2}>
                    {s.destaque}
                  </Texto>
                </Animated.View>
              )}
              {s.detalhe && (
                <Animated.View entering={FadeInDown.delay(500).duration(450)}>
                  <Texto variante="corpo" cor="rgba(255,255,255,0.9)" style={{ marginTop: espaco.md, fontSize: 17, lineHeight: 24 }}>
                    {s.detalhe}
                  </Texto>
                </Animated.View>
              )}
              {i === slides.length - 1 && (
                <Animated.View entering={FadeInDown.delay(700).duration(400)} style={{ marginTop: espaco.lg }}>
                  <Botao texto="Compartilhar (sem valores)" icone="share-variant" onPress={compartilhar} />
                </Animated.View>
              )}
            </View>
          </LinearGradient>
        ))}
      </ScrollView>

      {/* barrinhas de progresso no topo, estilo stories */}
      <View style={{ position: 'absolute', top: insets.top + 8, left: espaco.md, right: espaco.md, flexDirection: 'row', gap: 4 }}>
        {slides.map((_, i) => (
          <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= atual ? '#fff' : 'rgba(255,255,255,0.35)' }} />
        ))}
      </View>
      <Tocavel onPress={() => router.back()} style={{ position: 'absolute', top: insets.top + 20, right: espaco.md, padding: 8 }} accessibilityLabel="Fechar">
        <Icone nome="close" size={28} color="#fff" />
      </Tocavel>
    </View>
  );
}
