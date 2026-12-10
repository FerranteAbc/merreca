import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Share, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, FadeInDown, FadeInUp, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { Botao, Icone } from '../components/ui';
import { gerarRetrospectiva, type Retrospectiva } from '../db/retrospectiva';
import { espaco, fonte, useTema } from '../tema';
import { formatarData, formatarReais, nomeDoMes } from '../utils/formato';

const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
/** Cada história tem uma cor forte, com formas de outra cor se mexendo atrás. */
const PALETA: { fundo: string; forma: string; texto: string }[] = [
  // tons mais calmos: fundo sóbrio, forma um pouco mais clara/escura, nada de cor neon
  { fundo: '#2B2D42', forma: '#8D99AE', texto: '#FFFFFF' },
  { fundo: '#F2ECE4', forma: '#CDB8A4', texto: '#22201C' },
  { fundo: '#33506E', forma: '#9CC3DA', texto: '#FFFFFF' },
  { fundo: '#EEF2EA', forma: '#A8B89A', texto: '#1E241B' },
  { fundo: '#264653', forma: '#6FA89E', texto: '#FFFFFF' },
  { fundo: '#EDE8F3', forma: '#B6A6CE', texto: '#2A2438' },
  { fundo: '#1F2421', forma: '#7E8C6E', texto: '#F1F1EE' },
  { fundo: '#F6ECE8', forma: '#D9A5A0', texto: '#3A2A28' },
  { fundo: '#3E4A61', forma: '#C9ADA7', texto: '#FFFFFF' },
];
const DURACAO = 6500;

type Slide = {
  rotulo: string;
  titulo: string;
  destaque?: string;
  detalhe?: string;
  icone: string;
  /** número que sobe contando no lugar do destaque */
  numero?: number;
  formato?: 'reais' | 'inteiro' | 'vezes';
};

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
  s.push({ rotulo: 'Organização', titulo: 'Você registrou', destaque: `${r.registros}`, numero: r.registros, formato: 'inteiro', detalhe: r.registros === 1 ? 'movimentação' : 'movimentações no app', icone: 'notebook-check-outline' });
  const saldo = r.recebido - r.gasto;
  s.push({
    rotulo: doMes ? 'O mês todo' : 'O ano todo',
    titulo: `Entraram ${formatarReais(r.recebido)} e saíram`,
    destaque: formatarReais(r.gasto),
    numero: r.gasto,
    formato: 'reais',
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
    s.push({ rotulo: 'Seu favorito', titulo: `Você usou ${r.servicoFavorito.nome}`, destaque: `${r.servicoFavorito.vezes}x`, numero: r.servicoFavorito.vezes, formato: 'vezes', detalhe: `Total de ${formatarReais(r.servicoFavorito.total)}`, icone: 'heart-outline' });
  }
  if (r.maiorGasto) {
    s.push({ rotulo: 'Maior gasto', titulo: r.maiorGasto.descricao, destaque: formatarReais(r.maiorGasto.total), numero: r.maiorGasto.total, formato: 'reais', detalhe: `em ${formatarData(r.maiorGasto.data)}`, icone: 'trophy-outline' });
  }
  if (r.diaDaSemana) {
    s.push({ rotulo: 'Dia perigoso', titulo: 'O dia em que você mais gasta é', destaque: DIAS[r.diaDaSemana.dia], detalhe: 'Fica de olho nele 👀', icone: 'calendar-week' });
  }
  if (r.guardadoCaixinhas > 0) {
    s.push({ rotulo: 'Caixinhas', titulo: 'Você guardou', destaque: formatarReais(r.guardadoCaixinhas), numero: r.guardadoCaixinhas, formato: 'reais', detalhe: 'para os seus objetivos', icone: 'piggy-bank-outline' });
  }
  const proximo = doMes ? proximoMes(r.mes!) : `${r.ano + 1}`;
  s.push({ rotulo: proximo, titulo: `Bora fazer ${proximo} ainda melhor?`, detalhe: 'Defina limites e caixinhas na aba Planejar.', icone: 'rocket-launch-outline' });
  return s;
}

export default function TelaRetrospectiva() {
  const db = useSQLiteContext();
  const { c, nome } = useTema();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ ano?: string; mes?: string }>();
  const mes = params.mes && /^\d{4}-\d{2}$/.test(params.mes) ? params.mes : null;
  const ano = mes ? Number(mes.slice(0, 4)) : params.ano ? Number(params.ano) : new Date().getFullYear();
  const [slides, setSlides] = useState<Slide[]>([]);
  const [atual, setAtual] = useState(0);
  const [pausado, setPausado] = useState(false);
  const [dados, setDados] = useState<Retrospectiva | null>(null);
  const progresso = useSharedValue(0);

  useEffect(() => {
    gerarRetrospectiva(db, ano, mes).then((r) => {
      setDados(r);
      setSlides(montarSlides(r, nome.split(' ')[0]));
    });
  }, [db, ano, mes, nome]);

  const ir = useCallback((n: number) => setAtual((x) => Math.max(0, Math.min(slides.length - 1, x + n))), [slides.length]);

  // cada história anda sozinha; segurar pausa (como nos stories).
  // O tempo é contado aqui no JS (decorrido), e não lido da barra animada: ao trocar de
  // história a barra ainda podia estar cheia e o tempo restante dava zero, pulando várias de uma vez.
  const decorrido = useRef(0);
  useEffect(() => {
    decorrido.current = 0;
  }, [atual]);
  useEffect(() => {
    if (!slides.length) return;
    if (atual === slides.length - 1) {
      cancelAnimation(progresso);
      progresso.set(1);
      return;
    }
    if (pausado) return;
    const inicio = Date.now();
    const falta = Math.max(300, DURACAO - decorrido.current);
    progresso.set(decorrido.current / DURACAO);
    progresso.set(withTiming(1, { duration: falta, easing: Easing.linear }));
    const t = setTimeout(() => ir(1), falta);
    return () => {
      clearTimeout(t);
      cancelAnimation(progresso);
      decorrido.current = Math.min(DURACAO, decorrido.current + (Date.now() - inicio));
    };
  }, [atual, pausado, slides.length, progresso, ir]);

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
  const s = slides[atual];
  const cor = PALETA[atual % PALETA.length];
  const ultimo = atual === slides.length - 1;

  return (
    <View style={{ flex: 1, backgroundColor: cor.fundo }}>
      <StatusBar style={cor.texto === '#FFFFFF' ? 'light' : 'dark'} />
      {s && (
        <Animated.View key={atual} entering={FadeIn.duration(350)} style={{ flex: 1, backgroundColor: cor.fundo }}>
          <Formas cor={cor.forma} semente={atual} />
          <View style={{ flex: 1, justifyContent: 'center', padding: espaco.xl, paddingTop: insets.top + 60 }}>
            <Animated.View entering={ZoomIn.duration(420).easing(Easing.out(Easing.cubic))} style={{ width: 76, height: 76, borderRadius: 24, backgroundColor: cor.forma + '66', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }] }}>
              <Icone nome={s.icone} size={42} color={cor.texto} />
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(150).duration(420)}>
              <Texto variante="rotulo" cor={cor.texto} style={{ marginTop: espaco.lg, textTransform: 'uppercase', letterSpacing: 2, opacity: 0.8, fontFamily: fonte.negrito }}>
                {s.rotulo}
              </Texto>
            </Animated.View>
            {/* título entra palavra por palavra */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: espaco.sm }}>
              {s.titulo.split(' ').map((p, k) => (
                <Animated.View key={k} entering={FadeInUp.delay(250 + k * 70).duration(380)}>
                  <Texto variante="titulo" cor={cor.texto} style={{ fontSize: 30, lineHeight: 36 }}>
                    {p}{' '}
                  </Texto>
                </Animated.View>
              ))}
            </View>
            {s.destaque && (
              <Animated.View entering={FadeInDown.delay(400 + s.titulo.split(' ').length * 70).duration(500)} style={{ marginTop: espaco.md }}>
                {s.numero !== undefined ? (
                  <Contador valor={s.numero} formato={s.formato ?? 'inteiro'} cor={cor.texto} atraso={500 + s.titulo.split(' ').length * 70} />
                ) : (
                  <Texto variante="destaque" cor={cor.texto} style={{ fontSize: 58, lineHeight: 64, textTransform: 'capitalize', letterSpacing: -1.5 }} adjustsFontSizeToFit numberOfLines={2}>
                    {s.destaque}
                  </Texto>
                )}
              </Animated.View>
            )}
            {s.detalhe && (
              <Animated.View entering={FadeInDown.delay(900).duration(450)} style={{ marginTop: espaco.md, alignSelf: 'flex-start', backgroundColor: cor.forma + '55', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, transform: [{ rotate: '-1.5deg' }] }}>
                <Texto variante="corpo" cor={cor.texto} style={{ fontSize: 16, lineHeight: 22, fontFamily: fonte.semi }}>
                  {s.detalhe}
                </Texto>
              </Animated.View>
            )}
          </View>
        </Animated.View>
      )}

      {/* toque à esquerda volta, à direita avança; segurar pausa */}
      <View style={{ position: 'absolute', top: insets.top + 70, left: 0, right: 0, bottom: ultimo ? 160 : 0, flexDirection: 'row' }}>
        <Pressable style={{ flex: 1 }} onPress={() => ir(-1)} onLongPress={() => setPausado(true)} onPressOut={() => setPausado(false)} accessibilityLabel="Voltar" />
        <Pressable style={{ flex: 2 }} onPress={() => ir(1)} onLongPress={() => setPausado(true)} onPressOut={() => setPausado(false)} accessibilityLabel="Avançar" />
      </View>

      {ultimo && (
        <Animated.View entering={FadeInDown.delay(1000).duration(400)} style={{ position: 'absolute', left: espaco.lg, right: espaco.lg, bottom: insets.bottom + espaco.lg, gap: espaco.sm }}>
          <Tocavel vibrar onPress={compartilhar} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', height: 56, borderRadius: 28, backgroundColor: cor.texto }}>
            <Icone nome="share-variant" size={20} color={cor.fundo} />
            <Texto variante="subtitulo" cor={cor.fundo}>
              Compartilhar (sem valores)
            </Texto>
          </Tocavel>
          <Tocavel onPress={() => setAtual(0)} style={{ alignSelf: 'center', padding: 8 }}>
            <Texto variante="forte" cor={cor.texto}>
              Ver de novo
            </Texto>
          </Tocavel>
        </Animated.View>
      )}

      {/* barrinhas no topo: a atual enche com o tempo */}
      <View style={{ position: 'absolute', top: insets.top + 8, left: espaco.md, right: espaco.md, flexDirection: 'row', gap: 4 }}>
        {slides.map((_, i) => (
          <Barra key={i} estado={i < atual ? 'cheia' : i === atual ? 'atual' : 'vazia'} progresso={progresso} cor={cor.texto} />
        ))}
      </View>
      <Tocavel onPress={() => router.back()} style={{ position: 'absolute', top: insets.top + 20, right: espaco.md, padding: 8 }} accessibilityLabel="Fechar">
        <Icone nome="close" size={28} color={cor.texto} />
      </Tocavel>
    </View>
  );
}

function Barra({ estado, progresso, cor }: { estado: 'cheia' | 'atual' | 'vazia'; progresso: { get(): number }; cor: string }) {
  const estilo = useAnimatedStyle(() => ({ width: `${(estado === 'cheia' ? 1 : estado === 'atual' ? progresso.get() : 0) * 100}%` }));
  return (
    <View style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: cor + '40', overflow: 'hidden' }}>
      <Animated.View style={[{ height: 3, backgroundColor: cor }, estilo]} />
    </View>
  );
}

/** Número que sobe até o valor final (como no "você ouviu X minutos"). */
function Contador({ valor, formato, cor, atraso }: { valor: number; formato: 'reais' | 'inteiro' | 'vezes'; cor: string; atraso: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let passo = 0;
    let t: ReturnType<typeof setInterval> | undefined;
    const ini = setTimeout(() => {
      t = setInterval(() => {
        passo++;
        setV(Math.round(valor * (1 - Math.pow(1 - passo / 40, 3))));
        if (passo >= 40 && t) clearInterval(t);
      }, 30);
    }, atraso);
    return () => {
      clearTimeout(ini);
      if (t) clearInterval(t);
    };
  }, [valor, atraso]);
  const texto = formato === 'reais' ? formatarReais(v) : formato === 'vezes' ? `${v}x` : `${v}`;
  return (
    <Texto variante="destaque" cor={cor} style={{ fontSize: 58, lineHeight: 64, letterSpacing: -1.5 }} adjustsFontSizeToFit numberOfLines={1}>
      {texto}
    </Texto>
  );
}

/** Formas grandes que flutuam e giram atrás do texto. */
function Formas({ cor, semente }: { cor: string; semente: number }) {
  const { width, height } = useWindowDimensions();
  const reduzir = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduzir) return;
    t.set(withRepeat(withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(t);
  }, [t, reduzir]);
  const entrada = useSharedValue(0);
  useEffect(() => {
    entrada.set(withSequence(withTiming(0, { duration: 0 }), withDelay(50, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }))));
  }, [entrada, semente]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: -40 + t.get() * 60 }, { translateY: t.get() * 40 }, { rotate: `${t.get() * 50}deg` }, { scale: entrada.get() }] }));
  const b = useAnimatedStyle(() => ({ transform: [{ translateX: 30 - t.get() * 50 }, { translateY: -t.get() * 60 }, { rotate: `${-t.get() * 80}deg` }, { scale: entrada.get() }] }));
  const d = useAnimatedStyle(() => ({ transform: [{ translateY: t.get() * 30 }, { rotate: `${t.get() * 120}deg` }, { scale: entrada.get() * (0.9 + t.get() * 0.2) }] }));
  const tipo = semente % 3;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
      <Animated.View style={[{ position: 'absolute', top: height * 0.06, right: -width * 0.25, width: width * 0.8, height: width * 0.8, borderRadius: tipo === 0 ? width * 0.4 : width * 0.12, backgroundColor: cor, opacity: 0.32 }, a]} />
      <Animated.View style={[{ position: 'absolute', bottom: -width * 0.2, left: -width * 0.25, width: width * 0.7, height: width * 0.7, borderRadius: tipo === 1 ? width * 0.35 : width * 0.08, borderWidth: 18, borderColor: cor, opacity: 0.3 }, b]} />
      <Animated.View style={[{ position: 'absolute', bottom: height * 0.18, right: width * 0.08 }, d]}>
        <Icone nome="star-four-points" size={70} color={cor + "99"} />
      </Animated.View>
    </View>
  );
}
