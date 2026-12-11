import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, Image, Keyboard, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, interpolateColor, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { AreaTeclado } from '../components/AreaTeclado';
import { useTecladoAberto } from '../utils/teclado';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { mostrarToast } from '../components/Toast';
import { Botao, Icone, IconeCirculo, Segmentado } from '../components/ui';
import type { TipoTransacao } from '../constants/categorias';
import {
  adicionarTransacao,
  atualizarTransacao,
  excluirTransacao,
  listarCategorias,
  listarContas,
  listarServicos,
  ultimoValorDoServico,
  obterTransacao,
  type Categoria,
  type Conta,
  type Servico,
} from '../db/banco';
import { espaco, fonte, raio, useTema } from '../tema';
import { excluirParcelas, registrarLancamento } from '../db/extras';
import { listarEventos, type Evento } from '../db/eventos';
import { escolherComprovante } from '../utils/comprovante';
import { useModo } from '../seguranca/modo';
import { dataISO, formatarData, formatarReais, textoParaCentavos } from '../utils/formato';
import { avisar } from '../components/Aviso';

/** Tamanho do ícone da categoria no topo da etapa do valor (destino da animação). */
const TAM_TOPO = 64;

type Origem = { x: number; y: number; tam: number };

/** Célula de categoria. Ao tocar, mede onde o ícone está na tela para ele "voar" até o topo. */
function CelulaCategoria({ cat, ativa, indice, onPress }: { cat: Categoria; ativa: boolean; indice: number; onPress: (origem: Origem) => void }) {
  const { c } = useTema();
  const ref = useRef<ComponentRef<typeof View>>(null);
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(indice, 16) * 22).duration(300)} style={{ width: '25%', padding: 4 }}>
      <Tocavel
        escala={0.92}
        onPress={() => ref.current?.measureInWindow((x, y, w) => onPress({ x, y, tam: w }))}
        style={{ borderRadius: 22, overflow: 'hidden', borderWidth: ativa ? 2 : 1, borderColor: ativa ? cat.cor : cat.cor + '30', backgroundColor: c.card }}
      >
        {/* cartão na cor da categoria, com o ícone grande e apagado no canto */}
        <LinearGradient colors={[cat.cor + '38', cat.cor + '08']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ alignItems: 'center', paddingTop: 12, paddingBottom: 10, paddingHorizontal: 4 }}>
          <View pointerEvents="none" style={{ position: 'absolute', right: -12, bottom: -14, transform: [{ rotate: '-16deg' }], opacity: 0.12 }}>
            <Icone nome={cat.icone} size={56} color={cat.cor} />
          </View>
          <View ref={ref} collapsable={false}>
            <IconeCirculo icone={cat.icone} cor={cat.cor} suave={!ativa} tamanho={48} />
          </View>
          <Texto variante="legenda" numberOfLines={1} cor={ativa ? cat.cor : c.texto} style={{ marginTop: 6, maxWidth: '100%', fontFamily: ativa ? fonte.negrito : fonte.medio, fontSize: 12 }}>
            {cat.nome}
          </Texto>
        </LinearGradient>
      </Tocavel>
    </Animated.View>
  );
}

/** Atalho largo para uma das categorias mais usadas. */
function AtalhoCategoria({ cat, indice, onPress }: { cat: Categoria; indice: number; onPress: (origem: Origem) => void }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  return (
    <Animated.View entering={FadeInDown.delay(indice * 50).duration(300)} style={{ flex: 1 }}>
      <Tocavel
        vibrar
        escala={0.94}
        onPress={() => ref.current?.measureInWindow((x, y, w) => onPress({ x, y, tam: w }))}
        style={{ borderRadius: 18, overflow: 'hidden', backgroundColor: cat.cor }}
      >
        <LinearGradient colors={['rgba(255,255,255,0.22)', 'rgba(0,0,0,0.12)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 10, minHeight: 78, justifyContent: 'space-between' }}>
          <View ref={ref} collapsable={false} style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' }}>
            <Icone nome={cat.icone} size={20} color="#fff" />
          </View>
          <Texto variante="legenda" cor="#fff" numberOfLines={1} style={{ fontFamily: fonte.negrito, marginTop: 6 }}>
            {cat.nome}
          </Texto>
        </LinearGradient>
      </Tocavel>
    </Animated.View>
  );
}

/** Ícone que sai da grade e desliza até o topo, crescendo, sem pulo. */
function IconeVoando({ cat, de, para, onFim }: { cat: Categoria; de: Origem; para: { x: number; y: number }; onFim: () => void }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withTiming(1, { duration: 460, easing: Easing.inOut(Easing.cubic) }));
    const t = setTimeout(onFim, 480);
    return () => clearTimeout(t);
  }, [p, onFim]);
  const estilo = useAnimatedStyle(() => {
    const t = p.get();
    const esc = de.tam / TAM_TOPO + (1 - de.tam / TAM_TOPO) * t;
    return {
      left: de.x + (para.x - de.x) * t,
      top: de.y + (para.y - de.y) * t,
      transform: [{ scale: esc }],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: TAM_TOPO, height: TAM_TOPO, transformOrigin: '0% 0%', zIndex: 10 }, estilo]}>
      <IconeCirculo icone={cat.icone} cor={cat.cor} tamanho={TAM_TOPO} />
    </Animated.View>
  );
}

/** Aplica uma tecla do teclado numérico ao valor digitado (formato "1234,56"). */
function aplicarTecla(valor: string, tecla: string): string {
  if (tecla === 'apagar') return valor.slice(0, -1);
  if (tecla === ',') return valor.includes(',') ? valor : (valor || '0') + ',';
  const [inteiro, dec] = valor.split(',');
  if (dec !== undefined) return dec.length >= 2 ? valor : valor + tecla;
  if (inteiro.length >= 8) return valor; // até R$ 99.999.999
  return inteiro === '0' ? tecla : valor + tecla;
}

/** "1234,5" -> "1.234,5" para mostrar. */
function valorNaTela(valor: string) {
  if (!valor) return '0,00';
  const [inteiro, dec] = valor.split(',');
  const comPontos = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return dec !== undefined ? `${comPontos},${dec}` : comPontos;
}

/** Teclado numérico do próprio app: sempre visível, sem esconder a tela. */
function TecladoValor({ onTecla }: { onTecla: (t: string) => void }) {
  const { c } = useTema();
  const linhas = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    [',', '0', 'apagar'],
  ];
  return (
    <View style={{ gap: 8 }}>
      {linhas.map((l) => (
        <View key={l.join()} style={{ flexDirection: 'row', gap: 8 }}>
          {l.map((t) => (
            <Tocavel
              key={t}
              escala={0.94}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onTecla(t);
              }}
              onLongPress={t === 'apagar' ? () => onTecla('limpar') : undefined}
              accessibilityLabel={t === 'apagar' ? 'Apagar' : t}
              style={{ flex: 1, height: 52, borderRadius: raio.md, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}
            >
              {t === 'apagar' ? (
                <Icone nome="backspace-outline" size={24} color={c.texto} />
              ) : (
                <Texto variante="titulo" style={{ fontSize: 24 }}>
                  {t}
                </Texto>
              )}
            </Tocavel>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Nova transação. Com ?id=123 na rota, vira edição. */
export default function TelaTransacao() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const idEdicao = id ? Number(id) : null;

  const [tipo, setTipo] = useState<TipoTransacao>('despesa');
  const [valor, setValor] = useState('');
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [maisUsadas, setMaisUsadas] = useState<Categoria[]>([]);
  const [categoriaId, setCategoriaId] = useState<number | null>(null);
  const [contas, setContas] = useState<Conta[]>([]);
  const [contaId, setContaId] = useState<number | null>(null);
  const [data, setData] = useState(new Date());
  const [mostrarCalendario, setMostrarCalendario] = useState(false);
  const [comentario, setComentario] = useState('');
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [servicoId, setServicoId] = useState<number | null>(null);
  const [parcelas, setParcelas] = useState(1);
  const [dividir, setDividir] = useState(false);
  const [nomesDivisao, setNomesDivisao] = useState('');
  const [infoParcela, setInfoParcela] = useState<{ grupo: string; num: number; total: number } | null>(null);
  const [carregado, setCarregado] = useState(!idEdicao);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [eventoId, setEventoId] = useState<number | null>(null);
  const [comprovante, setComprovante] = useState<string | null>(null);
  const [vendoFoto, setVendoFoto] = useState(false);
  // 1º escolhe a categoria; ela sobe para o topo e aparece o teclado do valor
  const [etapa, setEtapa] = useState<'categoria' | 'valor'>(idEdicao ? 'valor' : 'categoria');
  const [voo, setVoo] = useState<{ cat: Categoria; de: Origem } | null>(null);
  const [alvo, setAlvo] = useState<{ x: number; y: number } | null>(null);
  const alvoRef = useRef<ComponentRef<typeof View>>(null);
  // valor que veio pronto (edição ou último valor do serviço): a 1ª tecla substitui em vez de somar
  const [substituir, setSubstituir] = useState(!!idEdicao);
  const teclado = useTecladoAberto();
  const [digitandoValor, setDigitandoValor] = useState(false);
  const { disfarce } = useModo();
  const fimDoVoo = useCallback(() => setVoo(null), []);
  // ao tocar na descrição, espera o teclado abrir e rola até o campo, para ele não ficar escondido
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  const mostrarCampo = useCallback(() => {
    setDigitandoValor(false);
    setTimeout(() => rolagem.current?.scrollToEnd({ animated: true }), 300);
  }, []);
  const pulso = useSharedValue(1);
  const estiloValor = useAnimatedStyle(() => ({ transform: [{ scale: pulso.get() }] }));

  // fundo do cabeçalho muda de cor suavemente entre despesa (vermelho) e receita (verde)
  const corTipo = useSharedValue(0);
  useEffect(() => {
    corTipo.value = withTiming(tipo === 'renda' ? 1 : 0, { duration: 350 });
  }, [tipo, corTipo]);
  const fundoCabecalho = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(corTipo.value, [0, 1], [c.despesa, c.renda]),
  }));

  useEffect(() => {
    listarContas(db).then((cs) => {
      setContas(cs);
      setContaId((atual) => atual ?? cs[0]?.id ?? null);
    });
    if (!idEdicao) return;
    obterTransacao(db, idEdicao).then((t) => {
      if (!t) return router.back();
      const [a, m, d] = t.data.split('-').map(Number);
      setTipo(t.tipo);
      setValor((t.valor_centavos / 100).toFixed(2).replace('.', ','));
      setCategoriaId(t.categoria_id);
      setServicoId(t.servico_id);
      setContaId(t.conta_id);
      setData(new Date(a, m - 1, d));
      setComentario(t.comentario ?? '');
      setEventoId(t.evento_id);
      setComprovante(t.comprovante);
      if (t.parcela_grupo) setInfoParcela({ grupo: t.parcela_grupo, num: t.parcela_num ?? 1, total: t.parcela_total ?? 1 });
      setCarregado(true);
    });
  }, [db, idEdicao]);

  // recarrega ao voltar para a tela (ex.: depois de criar uma categoria ou um serviço novo)
  useFocusEffect(
    useCallback(() => {
      listarCategorias(db, tipo).then(async (lista) => {
        setCategorias(lista);
        // as 4 mais usadas nos últimos 60 dias
        const top = await db.getAllAsync<{ categoria_id: number }>(
          "SELECT categoria_id FROM transacoes WHERE tipo = ? AND data >= date('now', '-60 day') GROUP BY categoria_id ORDER BY COUNT(*) DESC LIMIT 4",
          [tipo],
        );
        setMaisUsadas(top.map((t) => lista.find((x) => x.id === t.categoria_id)).filter((x): x is Categoria => !!x));
      });
      listarEventos(db).then(setEventos);
      if (categoriaId !== null) listarServicos(db, categoriaId).then(setServicos);
      else setServicos([]);
    }, [db, tipo, categoriaId]),
  );

  async function escolherServico(s: Servico) {
    Haptics.selectionAsync();
    if (servicoId === s.id) return setServicoId(null); // tocar de novo desmarca
    setServicoId(s.id);
    // já preenche com o último valor pago nesse serviço (ex.: Spotify)
    if (!valor) {
      const ultimo = await ultimoValorDoServico(db, s.id);
      if (ultimo) {
        setValor((ultimo / 100).toFixed(2).replace('.', ','));
        setSubstituir(true);
      }
    }
  }

  function escolherCategoria(cat: Categoria, de: Origem) {
    Haptics.selectionAsync();
    if (cat.id !== categoriaId) setServicoId(null);
    setCategoriaId(cat.id);
    setVoo({ cat, de });
    setEtapa('valor');
  }

  function tecla(t: string) {
    if (t === 'limpar') setValor('');
    else setValor((v) => (substituir ? (t === 'apagar' ? '' : aplicarTecla('', t)) : aplicarTecla(v, t)));
    setSubstituir(false);
    pulso.set(withSequence(withTiming(1.05, { duration: 60 }), withTiming(1, { duration: 140 })));
  }

  // voltar do Android na etapa do valor volta para as categorias
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (etapa === 'valor' && !idEdicao) {
        setEtapa('categoria');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [etapa, idEdicao]);

  async function anexarFoto() {
    try {
      const uri = await escolherComprovante(disfarce);
      if (uri) setComprovante(uri);
    } catch {
      mostrarToast('Não foi possível abrir a galeria', 'erro');
    }
  }

  function trocarTipo(t: TipoTransacao) {
    if (t === tipo) return;
    setTipo(t);
    setCategoriaId(null);
    setServicoId(null);
  }

  function aoEscolherData(e: DateTimePickerEvent, escolhida?: Date) {
    setMostrarCalendario(false);
    if (e.type === 'set' && escolhida) setData(escolhida);
  }

  async function salvar() {
    const centavos = textoParaCentavos(valor);
    if (centavos === null) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      pulso.set(withSequence(withTiming(1.08, { duration: 80 }), withTiming(1, { duration: 160 })));
      return mostrarToast('Digite o valor no teclado', 'erro');
    }
    if (categoriaId === null) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return setEtapa('categoria');
    }
    if (contaId === null) return avisar('Escolha uma conta');

    const dados = { tipo, valorCentavos: centavos, categoriaId, contaId, servicoId, data: dataISO(data), comentario, eventoId, comprovante };
    const pessoas = dividir ? nomesDivisao.split(',').map((n) => n.trim()).filter(Boolean) : [];
    if (dividir && !pessoas.length) return avisar('Com quem vai dividir?', 'Escreva os nomes separados por vírgula.');
    if (idEdicao) await atualizarTransacao(db, idEdicao, dados);
    else await registrarLancamento(db, dados, { parcelas: ehCartao && tipo === 'despesa' ? parcelas : 1, dividirCom: pessoas });
    mostrarToast(
      idEdicao
        ? 'Transação atualizada'
        : parcelas > 1 && ehCartao
          ? `Compra em ${parcelas}x registrada`
          : pessoas.length
            ? `Dividido com ${pessoas.length} ${pessoas.length === 1 ? 'pessoa' : 'pessoas'}`
            : tipo === 'despesa'
              ? 'Despesa adicionada'
              : 'Receita adicionada',
    );
    router.back();
  }

  /** Cria uma cópia com a data de hoje (bom para gastos que se repetem). */
  async function duplicar() {
    const centavos = textoParaCentavos(valor);
    if (centavos === null || categoriaId === null || contaId === null) return;
    // a cópia não leva a foto: cada arquivo pertence a um lançamento só
    await adicionarTransacao(db, { tipo, valorCentavos: centavos, categoriaId, contaId, servicoId, data: dataISO(new Date()), comentario, eventoId });
    mostrarToast('Transação duplicada para hoje');
    router.back();
  }

  function excluir() {
    if (!idEdicao) return;
    const apagarTodas = infoParcela
      ? [
          {
            text: `Todas as ${infoParcela.total}`,
            style: 'destructive' as const,
            onPress: async () => {
              await excluirParcelas(db, infoParcela.grupo);
              mostrarToast('Parcelas excluídas');
              router.back();
            },
          },
        ]
      : [];
    avisar(infoParcela ? 'Excluir parcela' : 'Excluir transação', infoParcela ? 'Excluir só esta parcela ou a compra inteira?' : 'Tem certeza? Isso não pode ser desfeito.', [
      { text: 'Cancelar', style: 'cancel' },
      ...apagarTodas,
      {
        text: infoParcela ? 'Só esta' : 'Excluir',
        style: 'destructive',
        onPress: async () => {
          await excluirTransacao(db, idEdicao);
          mostrarToast('Transação excluída');
          router.back();
        },
      },
    ]);
  }

  if (!carregado) return null;

  const contaSel = contas.find((x) => x.id === contaId);
  const catSel = categorias.find((x) => x.id === categoriaId);
  const ehCartao = contaSel?.tipo === 'cartao';
  const centavosDigitados = textoParaCentavos(valor);
  const pessoasDivisao = nomesDivisao.split(',').map((n) => n.trim()).filter(Boolean);

  const hoje = new Date();
  const ontem = new Date();
  ontem.setDate(hoje.getDate() - 1);
  const ehHoje = dataISO(data) === dataISO(hoje);
  const ehOntem = dataISO(data) === dataISO(ontem);

  const chipData = (rotulo: string, ativo: boolean, onPress: () => void, icone?: string) => (
    <Tocavel
      key={rotulo}
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: raio.total,
        backgroundColor: ativo ? c.texto : c.card,
        borderWidth: 1,
        borderColor: ativo ? c.texto : c.borda,
      }}
    >
      {icone && <Icone nome={icone} size={16} color={ativo ? c.fundo : c.texto} />}
      <Texto variante="rotulo" cor={ativo ? c.fundo : c.texto} style={{ fontFamily: fonte.semi }}>
        {rotulo}
      </Texto>
    </Tocavel>
  );

  const tituloEtapa1 = tipo === 'despesa' ? 'Em que você gastou?' : 'De onde veio o dinheiro?';

  return (
    <View style={{ flex: 1, backgroundColor: c.fundo }}>
      <AreaTeclado>
        {/* Cabeçalho colorido: vermelho para despesa, verde para receita */}
        <Animated.View
          style={[
            { paddingTop: insets.top + espaco.sm, paddingHorizontal: espaco.md, paddingBottom: espaco.lg, borderBottomLeftRadius: raio.lg, borderBottomRightRadius: raio.lg },
            fundoCabecalho,
          ]}
        >
          {/* brilho e ícone grande apagado no fundo do cabeçalho */}
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderBottomLeftRadius: raio.lg, borderBottomRightRadius: raio.lg, overflow: 'hidden' }}>
            <LinearGradient colors={['rgba(255,255,255,0.18)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.18)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />
            <View style={{ position: 'absolute', right: -30, bottom: -40, transform: [{ rotate: '-18deg' }], opacity: 0.14 }}>
              <Icone nome={tipo === 'despesa' ? 'cash-minus' : 'cash-plus'} size={200} color="#fff" />
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: espaco.md }}>
            <Tocavel onPress={() => (etapa === 'valor' && !idEdicao ? setEtapa('categoria') : router.back())} hitSlop={10} style={{ padding: 4 }}>
              <Icone nome={etapa === 'valor' && !idEdicao ? 'arrow-left' : 'close'} size={26} color="#fff" />
            </Tocavel>
            <Texto variante="subtitulo" cor="#fff" style={{ flex: 1, textAlign: 'center', marginRight: 30 }}>
              {idEdicao ? 'Editar transação' : tipo === 'despesa' ? 'Nova despesa' : 'Nova receita'}
            </Texto>
          </View>

          {etapa === 'categoria' ? (
            <Animated.View key="topo-categoria" entering={FadeIn.duration(250)}>
              <Segmentado<TipoTransacao>
                opcoes={[
                  { valor: 'despesa', rotulo: 'Despesa' },
                  { valor: 'renda', rotulo: 'Receita' },
                ]}
                valor={tipo}
                onChange={trocarTipo}
                fundo="rgba(0,0,0,0.18)"
                corAtiva="rgba(255,255,255,0.25)"
                textoAtivo="#fff"
                textoInativo="rgba(255,255,255,0.75)"
              />
              <Animated.View key={tipo} entering={FadeIn.duration(300)}>
                <Texto variante="destaque" cor="#fff" style={{ fontSize: 30, lineHeight: 36, marginTop: espaco.lg }}>
                  {tituloEtapa1}
                </Texto>
              </Animated.View>
            </Animated.View>
          ) : (
            <Animated.View key="topo-valor" entering={FadeIn.duration(250)} style={{ alignItems: 'center' }}>
              <Tocavel escala={0.95} onPress={() => setEtapa('categoria')} style={{ alignItems: 'center' }} accessibilityLabel="Trocar categoria">
                <View
                  ref={alvoRef}
                  collapsable={false}
                  onLayout={() => alvoRef.current?.measureInWindow((x, y) => setAlvo({ x, y }))}
                  style={{ width: TAM_TOPO, height: TAM_TOPO, opacity: voo ? 0 : 1 }}
                >
                  {catSel && <IconeCirculo icone={catSel.icone} cor={catSel.cor} tamanho={TAM_TOPO} />}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 }}>
                  <Texto variante="forte" cor="#fff">
                    {catSel?.nome ?? 'Categoria'}
                  </Texto>
                  <Icone nome="chevron-down" size={18} color="rgba(255,255,255,0.8)" />
                </View>
              </Tocavel>
              {/* o teclado numérico só abre quando você toca no valor */}
              <Tocavel
                escala={0.97}
                onPress={() => {
                  Keyboard.dismiss();
                  setDigitandoValor(true);
                }}
                accessibilityLabel="Digitar o valor"
                style={{ alignItems: 'center' }}
              >
                <Animated.View style={[{ flexDirection: 'row', alignItems: 'baseline', marginTop: espaco.sm }, estiloValor]}>
                  <Texto variante="titulo" cor="rgba(255,255,255,0.75)" style={{ marginRight: 6 }}>
                    R$
                  </Texto>
                  <Texto variante="destaque" cor={valor ? '#fff' : 'rgba(255,255,255,0.5)'} numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 46, lineHeight: 54, letterSpacing: -1 }}>
                    {valorNaTela(valor)}
                  </Texto>
                </Animated.View>
                {!digitandoValor && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2, paddingHorizontal: 10, paddingVertical: 3, borderRadius: raio.total, backgroundColor: 'rgba(0,0,0,0.15)' }}>
                    <Icone nome="dialpad" size={14} color="#fff" />
                    <Texto variante="legenda" cor="#fff">
                      {valor ? 'Toque para alterar o valor' : 'Toque para digitar o valor'}
                    </Texto>
                  </View>
                )}
              </Tocavel>
            </Animated.View>
          )}
        </Animated.View>

        {etapa === 'categoria' ? (
          /* Etapa 1: grade de categorias */
          <Animated.View key="etapa-categoria" entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)} style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={{ padding: espaco.md - 4, paddingTop: espaco.md, paddingBottom: insets.bottom + 40 }}>
              {/* as mais usadas, em destaque */}
              {maisUsadas.length > 0 && (
                <View key={`mais-${tipo}`} style={{ paddingHorizontal: 4, marginBottom: espaco.sm }}>
                  <Texto variante="rotulo" style={{ marginBottom: 8 }}>
                    Mais usadas
                  </Texto>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {maisUsadas.map((cat, i) => (
                      <AtalhoCategoria key={cat.id} cat={cat} indice={i} onPress={(de) => escolherCategoria(cat, de)} />
                    ))}
                  </View>
                  <Texto variante="rotulo" style={{ marginTop: espaco.md, marginBottom: 4 }}>
                    Todas
                  </Texto>
                </View>
              )}
              {/* key={tipo} recria a grade para a animação de entrada rodar ao trocar Despesa/Receita */}
              <View key={tipo} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {categorias.map((cat, i) => (
                  <CelulaCategoria key={cat.id} cat={cat} indice={i} ativa={cat.id === categoriaId} onPress={(de) => escolherCategoria(cat, de)} />
                ))}
                <Animated.View entering={FadeInDown.delay(Math.min(categorias.length, 16) * 22).duration(300)} style={{ width: '25%', padding: 4 }}>
                  <Tocavel onPress={() => router.push({ pathname: '/categoria', params: { tipo } })} style={{ alignItems: 'center', borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.textoSec, paddingTop: 12, paddingBottom: 10 }}>
                    <View style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
                      <Icone nome="plus" size={26} color={c.texto} />
                    </View>
                    <Texto variante="legenda" style={{ marginTop: 6, fontSize: 12 }}>
                      Nova
                    </Texto>
                  </Tocavel>
                </Animated.View>
              </View>
            </ScrollView>
          </Animated.View>
        ) : (
          /* Etapa 2: detalhes em cima, teclado do valor embaixo */
          <Animated.View key="etapa-valor" entering={FadeInDown.delay(120).duration(380)} style={{ flex: 1 }}>
            <ScrollView ref={rolagem} style={{ flex: 1 }} contentContainerStyle={{ padding: espaco.md, paddingBottom: espaco.lg }} keyboardShouldPersistTaps="handled">
          {/* Serviços / lugares da categoria escolhida */}
          {categoriaId !== null && (
            <Animated.View key={categoriaId} style={{ marginBottom: espaco.md }}>
              <Texto variante="rotulo" style={{ marginBottom: espaco.sm }}>
                Qual serviço ou lugar? (opcional)
              </Texto>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espaco.sm }} keyboardShouldPersistTaps="handled">
                {servicos.map((s) => {
                  const ativo = s.id === servicoId;
                  return (
                    <Tocavel
                      key={s.id}
                      onPress={() => escolherServico(s)}
                      onLongPress={() => router.push({ pathname: '/servico', params: { id: String(s.id) } })}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        paddingLeft: 6,
                        paddingRight: 14,
                        paddingVertical: 6,
                        borderRadius: raio.total,
                        borderWidth: 1.5,
                        borderColor: ativo ? s.cor : c.borda,
                        backgroundColor: ativo ? s.cor + '22' : c.card,
                      }}
                    >
                      <IconeCirculo icone={s.icone} cor={s.cor} tamanho={28} />
                      <Texto variante="rotulo" cor={c.texto} style={{ fontFamily: ativo ? fonte.negrito : fonte.medio }}>
                        {s.nome}
                      </Texto>
                    </Tocavel>
                  );
                })}
                <Tocavel
                  onPress={() => router.push({ pathname: '/servico', params: { categoriaId: String(categoriaId) } })}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: raio.total,
                    borderWidth: 1.5,
                    borderStyle: 'dashed',
                    borderColor: c.textoSec,
                  }}
                >
                  <Icone nome="plus" size={16} color={c.texto} />
                  <Texto variante="rotulo" cor={c.texto} style={{ fontFamily: fonte.semi }}>
                    Outro
                  </Texto>
                </Tocavel>
              </ScrollView>
            </Animated.View>
          )}

          <Texto variante="subtitulo" style={{ marginBottom: espaco.sm }}>
            Conta
          </Texto>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espaco.sm }}>
            {contas.map((x) => {
              const ativa = x.id === contaId;
              return (
                <Tocavel
                  key={x.id}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setContaId(x.id);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: raio.total,
                    borderWidth: 1.5,
                    borderColor: ativa ? x.cor : c.borda,
                    backgroundColor: ativa ? x.cor + '1F' : c.card,
                  }}
                >
                  <IconeCirculo icone={x.icone} cor={x.cor} tamanho={26} />
                  <Texto variante="rotulo" cor={c.texto} style={{ fontFamily: ativa ? fonte.negrito : fonte.medio }}>
                    {x.nome}
                  </Texto>
                </Tocavel>
              );
            })}
          </ScrollView>

          <Texto variante="subtitulo" style={{ marginTop: espaco.lg, marginBottom: espaco.sm }}>
            Data
          </Texto>
          <View style={{ flexDirection: 'row', gap: espaco.sm, flexWrap: 'wrap' }}>
            {chipData('Hoje', ehHoje, () => setData(new Date()))}
            {chipData('Ontem', ehOntem, () => setData(ontem))}
            {chipData(ehHoje || ehOntem ? 'Outra data' : formatarData(dataISO(data)), !ehHoje && !ehOntem, () => setMostrarCalendario(true), 'calendar-month-outline')}
          </View>
          {mostrarCalendario && (
            <Animated.View entering={FadeIn}>
              <DateTimePicker value={data} mode="date" maximumDate={new Date()} onChange={aoEscolherData} />
            </Animated.View>
          )}

          {/* Evento ou viagem (opcional) */}
          <Texto variante="subtitulo" style={{ marginTop: espaco.lg, marginBottom: espaco.sm }}>
            Evento ou viagem
          </Texto>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espaco.sm }} keyboardShouldPersistTaps="handled">
            {chipData('Nenhum', eventoId === null, () => setEventoId(null))}
            {eventos
              .filter((e) => e.ativo || e.id === eventoId)
              .map((e) => {
                const ativo = e.id === eventoId;
                return (
                  <Tocavel
                    key={e.id}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setEventoId(ativo ? null : e.id);
                    }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 6, paddingRight: 14, paddingVertical: 6, borderRadius: raio.total, borderWidth: 1.5, borderColor: ativo ? e.cor : c.borda, backgroundColor: ativo ? e.cor + '22' : c.card }}
                  >
                    <IconeCirculo icone={e.icone} cor={e.cor} tamanho={28} />
                    <Texto variante="rotulo" cor={c.texto} style={{ fontFamily: ativo ? fonte.negrito : fonte.medio }}>
                      {e.nome}
                    </Texto>
                  </Tocavel>
                );
              })}
            {chipData('Novo', false, () => router.push({ pathname: '/eventos', params: { novo: '1' } }), 'plus')}
          </ScrollView>

          {/* Parcelas (só em cartão de crédito, ao criar) */}
          {ehCartao && tipo === 'despesa' && !idEdicao && (
            <Animated.View entering={FadeIn.duration(250)}>
              <Texto variante="subtitulo" style={{ marginTop: espaco.lg, marginBottom: espaco.sm }}>
                Parcelas
              </Texto>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espaco.sm }}>
                {[1, 2, 3, 4, 5, 6, 8, 10, 12, 18, 24].map((n) => chipData(n === 1 ? 'À vista' : `${n}x`, parcelas === n, () => setParcelas(n)))}
              </ScrollView>
              {parcelas > 1 && centavosDigitados !== null && (
                <Texto variante="rotulo" style={{ marginTop: espaco.sm }}>
                  {parcelas}x de {formatarReais(Math.floor(centavosDigitados / parcelas))} · uma por fatura
                </Texto>
              )}
            </Animated.View>
          )}
          {infoParcela && (
            <View style={{ marginTop: espaco.lg, padding: 12, borderRadius: raio.md, backgroundColor: c.card, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icone nome="calendar-sync-outline" size={18} color={c.primaria} />
              <Texto variante="rotulo" cor={c.texto}>
                Parcela {infoParcela.num} de {infoParcela.total}. Alterações valem só para esta parcela.
              </Texto>
            </View>
          )}

          {/* Dividir a conta (só ao criar despesa) */}
          {tipo === 'despesa' && !idEdicao && (
            <View style={{ marginTop: espaco.lg }}>
              <Tocavel
                onPress={() => {
                  Haptics.selectionAsync();
                  setDividir(!dividir);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: raio.md, backgroundColor: c.card, borderWidth: 1, borderColor: dividir ? c.primaria : c.borda }}
              >
                <Icone nome="account-multiple-outline" size={22} color={dividir ? c.primaria : c.texto} />
                <View style={{ flex: 1 }}>
                  <Texto variante="forte">Dividir a conta</Texto>
                  <Texto variante="legenda">Cada pessoa fica te devendo a parte dela</Texto>
                </View>
                <Icone nome={dividir ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'} size={22} color={dividir ? c.primaria : c.textoSec} />
              </Tocavel>
              {dividir && (
                <Animated.View entering={FadeIn.duration(250)}>
                  <TextInput
                    style={{ backgroundColor: c.card, borderRadius: raio.md, borderWidth: 1, borderColor: c.borda, paddingHorizontal: espaco.md, paddingVertical: 14, fontSize: 15, fontFamily: fonte.medio, color: c.texto, marginTop: espaco.sm }}
                    value={nomesDivisao}
                    onChangeText={setNomesDivisao}
                    placeholder="Com quem? Ex.: João, Maria"
                    onFocus={mostrarCampo}
                    placeholderTextColor={c.textoSec}
                    autoCapitalize="words"
                  />
                  {pessoasDivisao.length > 0 && centavosDigitados !== null && (
                    <Texto variante="rotulo" style={{ marginTop: espaco.sm }}>
                      {pessoasDivisao.length + 1} pessoas · cada um paga {formatarReais(Math.floor(centavosDigitados / (pessoasDivisao.length + 1)))}
                    </Texto>
                  )}
                </Animated.View>
              )}
            </View>
          )}

          <Texto variante="subtitulo" style={{ marginTop: espaco.lg, marginBottom: espaco.sm }}>
            Descrição
          </Texto>
          <TextInput
            style={{
              backgroundColor: c.card,
              borderRadius: raio.md,
              borderWidth: 1,
              borderColor: c.borda,
              paddingHorizontal: espaco.md,
              paddingVertical: 14,
              fontSize: 15,
              fontFamily: fonte.medio,
              color: c.texto,
            }}
            value={comentario}
            onChangeText={setComentario}
            placeholder="Ex.: almoço com a equipe (opcional)"
            onFocus={mostrarCampo}
            placeholderTextColor={c.textoSec}
            maxLength={120}
          />

          {/* Foto do comprovante: fica só no app */}
          <Texto variante="subtitulo" style={{ marginTop: espaco.lg, marginBottom: espaco.sm }}>
            Comprovante
          </Texto>
          {comprovante ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
              <Tocavel onPress={() => setVendoFoto(true)} accessibilityLabel="Ver comprovante">
                <Image source={{ uri: comprovante }} style={{ width: 72, height: 72, borderRadius: raio.md, backgroundColor: c.card }} />
              </Tocavel>
              <View style={{ flex: 1, gap: 6 }}>
                {chipData('Trocar foto', false, anexarFoto, 'image-edit-outline')}
                {chipData('Remover', false, () => setComprovante(null), 'close')}
              </View>
            </View>
          ) : (
            <Tocavel
              onPress={anexarFoto}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16, borderRadius: raio.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.textoSec }}
            >
              <Icone nome="paperclip" size={20} color={c.texto} />
              <Texto variante="forte">Anexar foto da nota ou recibo</Texto>
            </Tocavel>
          )}
              {idEdicao && (
                <View style={{ marginTop: espaco.sm }}>
                  <Botao texto="Duplicar para hoje" icone="content-copy" variante="secundario" onPress={duplicar} />
                  <Botao texto="Excluir transação" icone="trash-can-outline" variante="perigo" onPress={excluir} />
                </View>
              )}
            </ScrollView>

            <View style={{ paddingHorizontal: espaco.md, paddingTop: espaco.sm, paddingBottom: teclado ? espaco.sm : insets.bottom + espaco.sm, borderTopWidth: 1, borderColor: c.borda, backgroundColor: c.fundo }}>
              {/* enquanto digita a descrição, o teclado do sistema ocupa o lugar do teclado numérico */}
              {digitandoValor && !teclado && (
                <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOut.duration(150)}>
                  <TecladoValor onTecla={tecla} />
                  <Tocavel onPress={() => setDigitandoValor(false)} style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 8, paddingHorizontal: 16 }}>
                    <Icone nome="chevron-down" size={18} color={c.textoSec} />
                    <Texto variante="rotulo">Esconder teclado</Texto>
                  </Tocavel>
                </Animated.View>
              )}
              <View style={{ marginTop: digitandoValor && !teclado ? -espaco.md : -espaco.sm }}>
                <Botao texto={idEdicao ? 'Salvar alterações' : 'Adicionar'} icone="check" desativado={!centavosDigitados} onPress={salvar} />
              </View>
            </View>
          </Animated.View>
        )}
      </AreaTeclado>

      <Modal visible={vendoFoto && !!comprovante} transparent animationType="fade" onRequestClose={() => setVendoFoto(false)} statusBarTranslucent>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', padding: espaco.md }} onPress={() => setVendoFoto(false)}>
          {comprovante && <Image source={{ uri: comprovante }} style={{ width: '100%', height: '80%' }} resizeMode="contain" />}
          <Texto variante="rotulo" cor="#fff" style={{ textAlign: 'center', marginTop: espaco.md }}>
            Toque para fechar
          </Texto>
        </Pressable>
      </Modal>

      {voo && alvo && <IconeVoando key={voo.cat.id + ':' + voo.de.y} cat={voo.cat} de={voo.de} para={alvo} onFim={fimDoVoo} />}
    </View>
  );
}
