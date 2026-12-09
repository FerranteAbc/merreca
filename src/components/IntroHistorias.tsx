// Apresentação do app em "histórias": barras no topo que enchem sozinhas, toque para pular
// ou voltar, desenho animado em cima e frase grande embaixo.
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { espaco, fonte, raio } from '../tema';
import { Logo } from './Logo';
import { Texto } from './Texto';
import { Tocavel } from './Tocavel';
import { Icone } from './ui';

const CARD = '#121214';
const BORDA = '#26272B';
const SEC = '#9A9CA3';
const DURACAO = 5200;

const CaminhoAnimado = Animated.createAnimatedComponent(Path);

type Historia = { titulo: string; visual: (destaque: string) => ReactNode };

const HISTORIAS: Historia[] = [
  { titulo: 'Suas finanças\nem um só lugar', visual: (d) => <VisualResumo destaque={d} /> },
  { titulo: 'Seus bancos lançam\nsozinhos, com\nsegurança', visual: (d) => <VisualOrbita destaque={d} /> },
  { titulo: 'Nada vence\nde surpresa', visual: (d) => <VisualAgenda destaque={d} /> },
  { titulo: 'Seu dinheiro,\nsó seu', visual: (d) => <VisualCofre destaque={d} /> },
];

export function IntroHistorias({ destaque, onComecar, onJaTenho }: { destaque: string; onComecar: () => void; onJaTenho: () => void }) {
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const progresso = useSharedValue(0);

  // cada história enche a sua barra e passa para a próxima; na última, volta para a primeira
  useEffect(() => {
    progresso.set(0);
    progresso.set(withTiming(1, { duration: DURACAO, easing: Easing.linear }));
    const t = setTimeout(() => setI((x) => (x + 1) % HISTORIAS.length), DURACAO);
    return () => {
      clearTimeout(t);
      cancelAnimation(progresso);
    };
  }, [i, progresso]);

  const h = HISTORIAS[i];
  return (
    <View style={{ flex: 1, backgroundColor: '#000', paddingTop: insets.top + espaco.sm, paddingBottom: insets.bottom + espaco.md }}>
      <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: espaco.md }}>
        {HISTORIAS.map((_, k) => (
          <Barra key={k} estado={k < i ? 'cheia' : k === i ? 'atual' : 'vazia'} progresso={progresso} cor={destaque} />
        ))}
      </View>

      {/* toque na metade esquerda volta, na direita avança */}
      <View style={{ flex: 1 }}>
        <View key={i} style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: espaco.lg }}>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{h.visual(destaque)}</View>
          <Animated.View entering={FadeInDown.delay(120).duration(420).easing(Easing.out(Easing.cubic))}>
            <Texto cor="#fff" style={{ fontFamily: fonte.medio, fontSize: 42, lineHeight: 48, letterSpacing: -1.2 }}>
              {h.titulo}
            </Texto>
          </Animated.View>
        </View>
        <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row' }}>
          <Pressable style={{ flex: 1 }} onPress={() => setI((x) => Math.max(0, x - 1))} accessibilityLabel="Voltar" />
          <Pressable style={{ flex: 1 }} onPress={() => setI((x) => (x + 1) % HISTORIAS.length)} accessibilityLabel="Avançar" />
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: espaco.sm, paddingHorizontal: espaco.md, marginTop: espaco.lg }}>
        <Tocavel vibrar onPress={onJaTenho} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', height: 60, borderRadius: raio.total, borderWidth: 1, borderColor: BORDA, backgroundColor: CARD }}>
          <Texto variante="subtitulo" cor="#fff">
            Tenho backup
          </Texto>
        </Tocavel>
        <Tocavel vibrar onPress={onComecar} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', height: 60, borderRadius: raio.total, backgroundColor: '#F5F5F5' }}>
          <Texto variante="subtitulo" cor="#000">
            Começar
          </Texto>
        </Tocavel>
      </View>
    </View>
  );
}

function Barra({ estado, progresso, cor }: { estado: 'cheia' | 'atual' | 'vazia'; progresso: { get(): number }; cor: string }) {
  const estilo = useAnimatedStyle(() => ({ width: `${(estado === 'cheia' ? 1 : estado === 'atual' ? progresso.get() : 0) * 100}%` }));
  return (
    <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: '#2A2B2F', overflow: 'hidden' }}>
      <Animated.View style={[{ height: 4, borderRadius: 2, backgroundColor: cor }, estilo]} />
    </View>
  );
}

// ------------------------------------------------------------------ desenhos

/** Conta de 0 até `ate` em ~1 s (número subindo). */
function useContador(ate: number, atraso = 200) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let passo = 0;
    let t: ReturnType<typeof setInterval> | undefined;
    const inicio = setTimeout(() => {
      t = setInterval(() => {
        passo++;
        const x = 1 - Math.pow(1 - passo / 30, 3);
        setV(Math.round(ate * x));
        if (passo >= 30 && t) clearInterval(t);
      }, 33);
    }, atraso);
    return () => {
      clearTimeout(inicio);
      if (t) clearInterval(t);
    };
  }, [ate, atraso]);
  return v;
}

const reais = (centavos: number) => `R$ ${(centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Cartao({ children, atraso, largura, altura = 190 }: { children: ReactNode; atraso: number; largura: number; altura?: number }) {
  return (
    <Animated.View
      entering={FadeInUp.delay(atraso).duration(480).easing(Easing.out(Easing.cubic))}
      style={{ width: largura, height: altura, backgroundColor: CARD, borderRadius: 26, borderWidth: 1, borderColor: BORDA, padding: 16, justifyContent: 'space-between' }}
    >
      {children}
    </Animated.View>
  );
}

function LinhaDesenhada({ cor, tracejada, atraso, d }: { cor: string; tracejada?: boolean; atraso: number; d: string }) {
  const desenho = useSharedValue(1);
  useEffect(() => {
    desenho.set(withDelay(atraso, withTiming(0, { duration: 1100, easing: Easing.out(Easing.cubic) })));
  }, [desenho, atraso]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: desenho.get() * 300 }));
  return tracejada ? (
    <Path d={d} stroke={SEC} strokeWidth={1.5} strokeDasharray="4 5" fill="none" opacity={0.7} />
  ) : (
    <CaminhoAnimado d={d} stroke={cor} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeDasharray="300" animatedProps={props} />
  );
}

function VisualResumo({ destaque }: { destaque: string }) {
  const { width } = useWindowDimensions();
  const l = Math.min(170, (width - espaco.lg * 2 - 12) / 2);
  const saldo = useContador(482_090, 300);
  const gastos = useContador(213_450, 500);
  const nota = useContador(82, 700);
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Cartao atraso={0} largura={l}>
          <View style={{ flexDirection: 'row' }}>
            {['bank-outline', 'credit-card-outline', 'wallet-outline'].map((ic, k) => (
              <View key={ic} style={{ width: 38, height: 38, borderRadius: 19, marginLeft: k ? -10 : 0, borderWidth: 2, borderColor: CARD, backgroundColor: ['#7C4DFF', '#22B585', '#F58A24'][k], alignItems: 'center', justifyContent: 'center' }}>
                <Icone nome={ic} size={18} color="#fff" />
              </View>
            ))}
          </View>
          <View>
            <Texto variante="legenda" cor={SEC}>
              Saldo em contas
            </Texto>
            <Texto variante="subtitulo" cor="#fff" style={{ fontSize: 19 }}>
              {reais(saldo)}
            </Texto>
            <Texto variante="legenda" cor={SEC}>
              3 contas e 1 cartão
            </Texto>
          </View>
        </Cartao>
        <Cartao atraso={150} largura={l}>
          <View>
            <Texto variante="legenda" cor={SEC}>
              Gastos em dezembro
            </Texto>
            <Texto variante="subtitulo" cor="#fff" style={{ fontSize: 19 }}>
              {reais(gastos)}
            </Texto>
          </View>
          <Svg width={l - 32} height={70} viewBox="0 0 140 70">
            <LinhaDesenhada cor={destaque} atraso={0} d="M0,62 C10,58 18,40 30,40 C42,40 46,52 60,48 C74,44 76,14 92,12 C106,10 110,30 124,26 C132,24 136,22 140,22" tracejada />
            <LinhaDesenhada cor={destaque} atraso={450} d="M0,66 C14,60 20,30 40,22 C56,16 62,34 76,34 C92,34 100,18 116,18 C126,18 134,20 140,20" />
          </Svg>
        </Cartao>
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Cartao atraso={300} largura={l} altura={150}>
          <View style={{ width: 56, height: 56, borderRadius: 28, borderWidth: 6, borderColor: destaque, alignItems: 'center', justifyContent: 'center' }}>
            <Texto variante="subtitulo" cor="#fff">
              {nota}
            </Texto>
          </View>
          <View>
            <Texto variante="legenda" cor={SEC}>
              Nota do mês
            </Texto>
            <Texto variante="forte" cor="#fff">
              Mandou bem 🏆
            </Texto>
          </View>
        </Cartao>
        <Cartao atraso={450} largura={l} altura={150}>
          <Icone nome="robot-happy-outline" size={30} color={destaque} />
          <View>
            <Texto variante="legenda" cor={SEC}>
              Assistente
            </Texto>
            <Texto variante="forte" cor="#fff">
              {'"uber 27" e pronto'}
            </Texto>
          </View>
        </Cartao>
      </View>
    </View>
  );
}

/** Ícones girando em órbitas em volta da logo, como bancos e carteiras conectados. */
function VisualOrbita({ destaque }: { destaque: string }) {
  const { width } = useWindowDimensions();
  const tam = Math.min(width - 24, 360);
  const giro = useSharedValue(0);
  useEffect(() => {
    giro.set(withRepeat(withTiming(1, { duration: 40_000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(giro);
  }, [giro]);
  const dentro = useAnimatedStyle(() => ({ transform: [{ rotate: `${giro.get() * 360}deg` }] }));
  const fora = useAnimatedStyle(() => ({ transform: [{ rotate: `${-giro.get() * 240}deg` }] }));
  // os ícones giram junto com o anel; o contra-giro mantém eles de pé
  const deEpe1 = useAnimatedStyle(() => ({ transform: [{ rotate: `${-giro.get() * 360}deg` }] }));
  const deEpe2 = useAnimatedStyle(() => ({ transform: [{ rotate: `${giro.get() * 240}deg` }] }));

  const anel = (raioAnel: number, itens: { ic: string; cor: string; apagado?: boolean }[], estilo: object, dePe: object, tamIcone: number, atraso: number) => (
    <Animated.View style={[{ position: 'absolute', width: raioAnel * 2, height: raioAnel * 2, borderRadius: raioAnel, borderWidth: 1, borderColor: '#1E1F23' }, estilo]}>
      {itens.map((x, k) => {
        const ang = (k / itens.length) * Math.PI * 2;
        return (
          <Animated.View
            key={x.ic}
            entering={FadeIn.delay(atraso + k * 90).duration(380)}
            style={{ position: 'absolute', left: raioAnel + Math.cos(ang) * raioAnel - tamIcone / 2, top: raioAnel + Math.sin(ang) * raioAnel - tamIcone / 2 }}
          >
            <Animated.View style={[{ width: tamIcone, height: tamIcone, borderRadius: tamIcone / 2, backgroundColor: x.cor, opacity: x.apagado ? 0.35 : 1, alignItems: 'center', justifyContent: 'center' }, dePe]}>
              <Icone nome={x.ic} size={tamIcone * 0.46} color="#fff" />
            </Animated.View>
          </Animated.View>
        );
      })}
    </Animated.View>
  );

  return (
    <View style={{ width: tam, height: tam, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', width: tam, height: tam, borderRadius: tam / 2, borderWidth: 1, borderColor: '#141518' }} />
      {anel(
        tam * 0.44,
        [
          { ic: 'bank-outline', cor: '#1E3A8A', apagado: true },
          { ic: 'piggy-bank-outline', cor: '#14532D', apagado: true },
          { ic: 'cash-multiple', cor: '#3F3F46', apagado: true },
          { ic: 'chart-line', cor: '#713F12', apagado: true },
          { ic: 'bus', cor: '#0C4A6E', apagado: true },
          { ic: 'cart-outline', cor: '#4C1D95', apagado: true },
          { ic: 'gas-station-outline', cor: '#7F1D1D', apagado: true },
        ],
        fora,
        deEpe2,
        52,
        350,
      )}
      {anel(
        tam * 0.27,
        [
          { ic: 'credit-card-outline', cor: '#7C3AED' },
          { ic: 'bank', cor: '#EA580C' },
          { ic: 'contactless-payment', cor: '#0EA5E9' },
          { ic: 'wallet-outline', cor: '#16A34A' },
          { ic: 'qrcode', cor: '#DC2626' },
          { ic: 'barcode', cor: '#CA8A04' },
        ],
        dentro,
        deEpe1,
        60,
        0,
      )}
      <Animated.View entering={FadeIn.duration(500)} style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: '#0B0B0D', borderWidth: 1.5, borderColor: destaque, alignItems: 'center', justifyContent: 'center' }}>
        <Logo tamanho={58} />
      </Animated.View>
    </View>
  );
}

function VisualAgenda({ destaque }: { destaque: string }) {
  const dias = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  const marcados: Record<number, string> = { 5: '#F5A524', 10: '#9B5CFF', 15: '#F05252', 20: '#4F9DFF', 27: '#22B585' };
  return (
    <View style={{ width: 320, gap: 12 }}>
      <Animated.View entering={FadeInUp.duration(450)} style={{ backgroundColor: CARD, borderRadius: 26, borderWidth: 1, borderColor: BORDA, padding: 16 }}>
        <Texto variante="forte" cor="#fff" style={{ marginBottom: 10 }}>
          Dezembro
        </Texto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {dias.map((d, k) => (
            <Texto key={`c${k}`} variante="legenda" cor={SEC} style={{ width: `${100 / 7}%`, textAlign: 'center' }}>
              {d}
            </Texto>
          ))}
          {Array.from({ length: 31 }, (_, k) => k + 1).map((dia) => (
            <Animated.View key={dia} entering={FadeIn.delay(dia * 18).duration(240)} style={{ width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 4 }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: marcados[dia] ? marcados[dia] + '33' : 'transparent' }}>
                <Texto variante="legenda" cor={marcados[dia] ? '#fff' : '#6B6D74'} style={{ fontFamily: marcados[dia] ? fonte.negrito : fonte.medio }}>
                  {dia}
                </Texto>
              </View>
            </Animated.View>
          ))}
        </View>
      </Animated.View>
      {[
        { ic: 'barcode', t: 'Boleto MIDWAY', d: 'vence dia 15 · R$ 60,00', cor: '#F05252' },
        { ic: 'calendar-sync', t: 'No seu Google Agenda', d: 'aviso na véspera e no dia', cor: destaque },
      ].map((x, k) => (
        <Animated.View key={x.t} entering={FadeInDown.delay(700 + k * 200).duration(400)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: CARD, borderRadius: 20, borderWidth: 1, borderColor: BORDA, padding: 12 }}>
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: x.cor + '26', alignItems: 'center', justifyContent: 'center' }}>
            <Icone nome={x.ic} size={22} color={x.cor} />
          </View>
          <View style={{ flex: 1 }}>
            <Texto variante="forte" cor="#fff">
              {x.t}
            </Texto>
            <Texto variante="legenda" cor={SEC}>
              {x.d}
            </Texto>
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

function VisualCofre({ destaque }: { destaque: string }) {
  const pulso = useSharedValue(0);
  useEffect(() => {
    pulso.set(withRepeat(withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(pulso);
  }, [pulso]);
  const anel1 = useAnimatedStyle(() => ({ transform: [{ scale: 1 + pulso.get() * 0.1 }], opacity: 0.55 - pulso.get() * 0.35 }));
  const anel2 = useAnimatedStyle(() => ({ transform: [{ scale: 1.25 + pulso.get() * 0.12 }], opacity: 0.3 - pulso.get() * 0.2 }));
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ alignItems: 'center', justifyContent: 'center', width: 260, height: 260 }}>
        <Animated.View style={[anel2, { position: 'absolute', width: 190, height: 190, borderRadius: 95, borderWidth: 1.5, borderColor: destaque }]} />
        <Animated.View style={[anel1, { position: 'absolute', width: 190, height: 190, borderRadius: 95, borderWidth: 2, borderColor: destaque }]} />
        <Animated.View entering={FadeIn.duration(420)} style={{ width: 150, height: 150, borderRadius: 75, backgroundColor: destaque + '1F', alignItems: 'center', justifyContent: 'center' }}>
          <Icone nome="shield-lock-outline" size={70} color={destaque} />
        </Animated.View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 8, maxWidth: 320 }}>
        {['Sem servidor', 'Banco cifrado', 'PIN e digital', 'Modo disfarce'].map((t, k) => (
          <Animated.View key={t} entering={FadeInDown.delay(300 + k * 120).duration(320)} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: raio.total, backgroundColor: CARD, borderWidth: 1, borderColor: BORDA }}>
            <Texto variante="legenda" cor="#fff" style={{ fontFamily: fonte.negrito }}>
              {t}
            </Texto>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}
