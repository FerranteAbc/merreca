// Componentes visuais reutilizados em várias telas.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { espaco, fonte, raio, sombraSuave, useEstilos, useTema, type Cores } from '../tema';
import { formatarReais, textoParaCentavos } from '../utils/formato';
import { Texto } from './Texto';
import { Tocavel } from './Tocavel';

export type NomeIcone = keyof typeof MaterialCommunityIcons.glyphMap;

export function Icone({ nome, ...p }: { nome: string; size: number; color: string }) {
  return <MaterialCommunityIcons name={nome as NomeIcone} {...p} />;
}

/** Normaliza para #RRGGBB (aceita #RGB e #RRGGBBAA), para poder somar transparência no fim. */
export function hex6(cor: string) {
  const h = cor.trim();
  if (/^#[0-9a-f]{3}$/i.test(h)) return '#' + [...h.slice(1)].map((x) => x + x).join('');
  if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(h)) return h.slice(0, 7);
  return '#8A8F98';
}

/** Mistura a cor com preto (0 = igual, 1 = preto). */
export function escurecer(cor: string, quanto: number) {
  const h = hex6(cor);
  return '#' + [1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - quanto)).toString(16).padStart(2, '0')).join('');
}

/**
 * Círculo com ícone. "suave" = fundo clarinho na cor e ícone colorido (listas);
 * normal = fundo sólido e ícone branco (seleção).
 */
export function IconeCirculo({
  icone,
  cor,
  tamanho = 42,
  suave,
}: {
  icone: string;
  cor: string;
  tamanho?: number;
  suave?: boolean;
}) {
  const { escuro } = useTema();
  const base = hex6(cor);
  // No tema claro o fundo clarinho some no branco: usa fundo mais forte e ícone mais escuro.
  const fundo = suave ? base + (escuro ? '26' : '3D') : base;
  const corIcone = suave ? (escuro ? base : escurecer(base, 0.3)) : '#fff';
  return (
    <View
      style={{
        width: tamanho,
        height: tamanho,
        borderRadius: tamanho * 0.36,
        backgroundColor: fundo,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icone nome={icone} size={tamanho * 0.52} color={corIcone} />
    </View>
  );
}

/** Cartão branco/escuro com entrada suave. "indice" escalona a animação de entrada. */
export function Card({
  children,
  style,
  indice = 0,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  indice?: number;
}) {
  const e = useEstilos(estilosBase);
  return (
    <Animated.View entering={FadeInDown.delay(indice * 60).duration(320)} style={[e.card, style]}>
      {children}
    </Animated.View>
  );
}

export function TituloSecao({ texto, acao }: { texto: string; acao?: { rotulo: string; onPress: () => void } }) {
  const { c } = useTema();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: espaco.md, marginBottom: espaco.sm }}>
      <Texto variante="subtitulo">{texto}</Texto>
      {acao && (
        <Pressable hitSlop={10} onPress={acao.onPress}>
          <Texto variante="rotulo" cor={c.primaria} style={{ fontFamily: fonte.semi }}>
            {acao.rotulo}
          </Texto>
        </Pressable>
      )}
    </View>
  );
}

/** Barra que "enche" animada até o valor. */
export function BarraProgresso({
  valor,
  maximo,
  cor,
  altura = 8,
}: {
  valor: number;
  maximo: number;
  cor: string;
  altura?: number;
}) {
  const { c } = useTema();
  const pct = maximo > 0 ? Math.min(valor / maximo, 1) : 0;
  const largura = useSharedValue(0);
  useEffect(() => {
    largura.value = withTiming(pct, { duration: 800 });
  }, [pct, largura]);
  const animado = useAnimatedStyle(() => ({ width: `${largura.value * 100}%` }));
  return (
    <View style={{ height: altura, backgroundColor: c.borda, borderRadius: altura, overflow: 'hidden' }}>
      <Animated.View style={[{ height: altura, borderRadius: altura, backgroundColor: cor }, animado]} />
    </View>
  );
}

/** Verde até 80%, amarelo até 100%, vermelho acima. */
export function corDoUso(c: Cores, gasto: number, limite: number) {
  const pct = gasto / limite;
  if (pct >= 1) return c.despesa;
  if (pct >= 0.8) return c.alerta;
  return c.renda;
}

/** Controle segmentado com indicador deslizante (ex.: Despesa | Receita). */
export function Segmentado<T extends string>({
  opcoes,
  valor,
  onChange,
  corAtiva,
  fundo,
  textoAtivo,
  textoInativo,
}: {
  opcoes: { valor: T; rotulo: string }[];
  valor: T;
  onChange: (v: T) => void;
  corAtiva?: string;
  fundo?: string;
  textoAtivo?: string;
  textoInativo?: string;
}) {
  const { c } = useTema();
  const [largura, setLargura] = useState(0);
  const indice = Math.max(opcoes.findIndex((o) => o.valor === valor), 0);
  const x = useSharedValue(0);
  const larguraItem = largura / opcoes.length;

  useEffect(() => {
    x.value = withTiming(indice * larguraItem, { duration: 220 });
  }, [indice, larguraItem, x]);

  const indicador = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setLargura(e.nativeEvent.layout.width - 8)}
      style={{ flexDirection: 'row', backgroundColor: fundo ?? c.borda, borderRadius: raio.total, padding: 4 }}
    >
      {largura > 0 && (
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: 4,
              left: 4,
              bottom: 4,
              width: larguraItem,
              borderRadius: raio.total,
              backgroundColor: corAtiva ?? c.card,
            },
            indicador,
          ]}
        />
      )}
      {opcoes.map((o) => {
        const ativo = o.valor === valor;
        return (
          <Pressable
            key={o.valor}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 9 }}
            onPress={() => {
              if (!ativo) Haptics.selectionAsync();
              onChange(o.valor);
            }}
          >
            <Texto
              variante="rotulo"
              cor={ativo ? (textoAtivo ?? c.texto) : (textoInativo ?? c.textoSec)}
              style={{ fontFamily: ativo ? fonte.negrito : fonte.medio }}
            >
              {o.rotulo}
            </Texto>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chips<T extends string>({
  opcoes,
  valor,
  onChange,
}: {
  opcoes: { valor: T; rotulo: string }[];
  valor: T;
  onChange: (v: T) => void;
}) {
  const { c } = useTema();
  return (
    <View style={{ flexDirection: 'row', gap: espaco.sm, flexWrap: 'wrap' }}>
      {opcoes.map((o) => {
        const ativo = o.valor === valor;
        return (
          <Tocavel
            key={o.valor}
            onPress={() => {
              if (!ativo) Haptics.selectionAsync();
              onChange(o.valor);
            }}
            style={{
              paddingHorizontal: 16,
              paddingVertical: 8,
              borderRadius: raio.total,
              backgroundColor: ativo ? c.texto : c.card,
              borderWidth: 1,
              borderColor: ativo ? c.texto : c.borda,
            }}
          >
            <Texto variante="rotulo" cor={ativo ? c.fundo : c.texto} style={{ fontFamily: fonte.semi }}>
              {o.rotulo}
            </Texto>
          </Tocavel>
        );
      })}
    </View>
  );
}

export function Botao({
  texto,
  onPress,
  variante = 'principal',
  icone,
  desativado,
}: {
  texto: string;
  onPress: () => void;
  variante?: 'principal' | 'secundario' | 'perigo';
  icone?: string;
  desativado?: boolean;
}) {
  const { c } = useTema();
  const fundo = variante === 'principal' ? c.destaque : 'transparent';
  const corTexto = variante === 'principal' ? c.sobreDestaque : variante === 'perigo' ? c.despesa : c.texto;
  const borda = variante === 'perigo' ? c.despesa : variante === 'secundario' ? c.borda : c.destaque;
  return (
    <Tocavel
      vibrar
      disabled={desativado}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        gap: 8,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: fundo,
        borderWidth: 1.5,
        borderColor: borda,
        borderRadius: raio.total,
        paddingVertical: 16,
        marginTop: espaco.md,
        opacity: desativado ? 0.5 : 1,
      }}
    >
      {icone && <Icone nome={icone} size={20} color={corTexto} />}
      <Texto variante="subtitulo" cor={corTexto} style={{ fontSize: 16 }}>
        {texto}
      </Texto>
    </Tocavel>
  );
}

export function ItemMenu({
  icone,
  texto,
  detalhe,
  onPress,
  direita,
}: {
  icone: string;
  texto: string;
  detalhe?: string;
  onPress?: () => void;
  direita?: React.ReactNode;
}) {
  const { c } = useTema();
  return (
    <Tocavel
      escala={0.98}
      onPress={onPress}
      disabled={!onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md, paddingVertical: 14 }}
    >
      <IconeCirculo icone={icone} cor={c.primaria} tamanho={38} suave />
      <View style={{ flex: 1 }}>
        <Texto variante="forte">{texto}</Texto>
        {detalhe && <Texto variante="legenda" style={{ marginTop: 2 }}>{detalhe}</Texto>}
      </View>
      {direita ?? (onPress && <Icone nome="chevron-right" size={22} color={c.textoSec} />)}
    </Tocavel>
  );
}

export function Separador() {
  const { c } = useTema();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.borda }} />;
}

export function EstadoVazio({ icone, titulo, texto }: { icone: string; titulo: string; texto?: string }) {
  const { c } = useTema();
  return (
    <Animated.View entering={FadeIn.duration(400)} style={{ alignItems: 'center', paddingVertical: espaco.xl, paddingHorizontal: espaco.lg }}>
      <Animated.View entering={FadeIn.duration(320).delay(100)}>
        <IconeCirculo icone={icone} cor={c.primaria} tamanho={68} suave />
      </Animated.View>
      <Texto variante="subtitulo" style={{ marginTop: espaco.md, textAlign: 'center' }}>
        {titulo}
      </Texto>
      {texto && (
        <Texto variante="rotulo" style={{ marginTop: 6, textAlign: 'center', lineHeight: 19 }}>
          {texto}
        </Texto>
      )}
    </Animated.View>
  );
}

/** Grade para escolher ícone e cor (formulários de categoria e conta). */
export function SeletorIconeCor(p: {
  icones: string[];
  paleta: string[];
  icone: string;
  cor: string;
  onIcone: (i: string) => void;
  onCor: (c: string) => void;
}) {
  const { c, escuro } = useTema();
  return (
    <>
      <Texto variante="rotulo" style={{ marginTop: espaco.lg, marginBottom: espaco.sm }}>
        Cor
      </Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {p.paleta.map((cor) => (
          <Tocavel
            key={cor}
            onPress={() => {
              Haptics.selectionAsync();
              p.onCor(cor);
            }}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: cor,
              borderWidth: p.cor === cor ? 3 : 0,
              borderColor: c.texto,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {p.cor === cor && <Icone nome="check" size={16} color="#fff" />}
          </Tocavel>
        ))}
      </View>
      <Texto variante="rotulo" style={{ marginTop: espaco.lg, marginBottom: espaco.sm }}>
        Ícone
      </Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {p.icones.map((i) => (
          <Tocavel
            key={i}
            onPress={() => {
              Haptics.selectionAsync();
              p.onIcone(i);
            }}
            style={{ width: '16.66%', alignItems: 'center', marginBottom: 12 }}
          >
            <IconeCirculo icone={i} cor={p.icone === i ? p.cor : escuro ? c.inativo : c.textoSec} suave={p.icone !== i && !escuro} tamanho={44} />
          </Tocavel>
        ))}
      </View>
    </>
  );
}

/** Janela para digitar um valor em reais (ex.: limite do orçamento). */
export function ModalValor(p: {
  visivel: boolean;
  titulo: string;
  valorInicial?: number;
  onSalvar: (centavos: number) => void;
  onRemover?: () => void;
  onFechar: () => void;
  sufixo?: string;
  textoRemover?: string;
  textoSalvar?: string;
}) {
  const { c } = useTema();
  const [texto, setTexto] = useState('');
  // ao abrir, preenche com o valor atual
  const [visivelAntes, setVisivelAntes] = useState(p.visivel);
  if (p.visivel !== visivelAntes) {
    setVisivelAntes(p.visivel);
    if (p.visivel) setTexto(p.valorInicial ? (p.valorInicial / 100).toFixed(2).replace('.', ',') : '');
  }

  const centavos = textoParaCentavos(texto);
  return (
    <Modal visible={p.visivel} transparent animationType="fade" onRequestClose={p.onFechar} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }} onPress={p.onFechar}>
          <Pressable
            style={{
              backgroundColor: c.card,
              borderTopLeftRadius: raio.lg,
              borderTopRightRadius: raio.lg,
              padding: espaco.lg,
              paddingBottom: espaco.xl,
            }}
          >
            <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.borda, marginBottom: espaco.md }} />
            <Texto variante="subtitulo">{p.titulo}</Texto>
            <TextInput
              style={{
                fontSize: 36,
                fontFamily: fonte.extra,
                borderBottomWidth: 1.5,
                borderColor: c.borda,
                paddingVertical: espaco.sm,
                marginTop: espaco.md,
                color: c.texto,
              }}
              value={texto}
              onChangeText={setTexto}
              placeholder="0,00"
              placeholderTextColor={c.inativo}
              keyboardType="decimal-pad"
              autoFocus
            />
            <Texto variante="rotulo" style={{ marginTop: espaco.sm, minHeight: 18 }}>
              {centavos !== null ? `${formatarReais(centavos)}${p.sufixo === undefined ? ' por mês' : p.sufixo}` : ' '}
            </Texto>
            <Botao texto={p.textoSalvar ?? 'Salvar'} desativado={centavos === null} onPress={() => centavos !== null && p.onSalvar(centavos)} />
            {p.onRemover && <Botao texto={p.textoRemover ?? 'Remover limite'} variante="perigo" onPress={p.onRemover} />}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const estilosBase = (c: Cores) => ({
  card: {
    backgroundColor: c.card,
    borderRadius: raio.md + 4,
    padding: espaco.md,
    marginBottom: espaco.md,
    ...sombraSuave(c),
  },
});

/** Botão redondo com ícone (voltar, olho, +...). "destaque" = verde-limão. */
export function BotaoCirculo({
  icone,
  onPress,
  destaque,
  tamanho = 46,
  rotulo,
}: {
  icone: string;
  onPress: () => void;
  destaque?: boolean;
  tamanho?: number;
  rotulo?: string;
}) {
  const { c } = useTema();
  return (
    <Tocavel
      vibrar
      escala={0.9}
      accessibilityLabel={rotulo}
      onPress={onPress}
      style={{
        width: tamanho,
        height: tamanho,
        borderRadius: tamanho / 2,
        backgroundColor: destaque ? c.destaque : c.card,
        borderWidth: destaque ? 0 : 1,
        borderColor: c.borda,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icone nome={icone} size={tamanho * 0.48} color={destaque ? c.sobreDestaque : c.texto} />
    </Tocavel>
  );
}

/** Cabeçalho grande das abas: botões redondos em cima e título enorme embaixo. */
export function CabecalhoTela({
  titulo,
  esquerda,
  direita,
  topo = 0,
}: {
  titulo: string;
  esquerda?: React.ReactNode;
  direita?: React.ReactNode;
  topo?: number;
}) {
  return (
    <View style={{ paddingTop: topo + espaco.sm, marginBottom: espaco.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 46 }}>
        <View style={{ flexDirection: 'row', gap: espaco.sm }}>{esquerda}</View>
        <View style={{ flexDirection: 'row', gap: espaco.sm }}>{direita}</View>
      </View>
      <Animated.View entering={FadeInDown.duration(320)}>
        <Texto variante="destaque" style={{ fontSize: 38, marginTop: espaco.md }}>
          {titulo}
        </Texto>
      </Animated.View>
    </View>
  );
}

/** Espaço no fim das listas para o menu flutuante não cobrir o conteúdo. */
export const ESPACO_MENU = 130;
