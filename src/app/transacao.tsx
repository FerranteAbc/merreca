import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn, interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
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
import { dataISO, formatarData, formatarReais, textoParaCentavos } from '../utils/formato';

/** Célula de categoria: ganha a cor da categoria quando é escolhida. */
function CelulaCategoria({ cat, ativa, indice, onPress }: { cat: Categoria; ativa: boolean; indice: number; onPress: () => void }) {
  const { c, escuro } = useTema();
  return (
    <Animated.View entering={FadeIn.delay(indice * 25).duration(320)} style={{ width: '25%', alignItems: 'center', marginBottom: espaco.md }}>
      <Tocavel onPress={onPress} style={{ alignItems: 'center' }}>
        {/* no claro, o cinza com ícone branco sumia: as não escolhidas ficam na cor da categoria, em tom suave */}
        <IconeCirculo icone={cat.icone} cor={ativa || !escuro ? cat.cor : c.inativo} suave={!ativa && !escuro} tamanho={54} />
        <Texto
          variante="legenda"
          numberOfLines={1}
          cor={ativa ? cat.cor : c.texto}
          style={{ marginTop: 6, maxWidth: 80, fontFamily: ativa ? fonte.negrito : fonte.medio }}
        >
          {cat.nome}
        </Texto>
      </Tocavel>
    </Animated.View>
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
      if (t.parcela_grupo) setInfoParcela({ grupo: t.parcela_grupo, num: t.parcela_num ?? 1, total: t.parcela_total ?? 1 });
      setCarregado(true);
    });
  }, [db, idEdicao]);

  // recarrega ao voltar para a tela (ex.: depois de criar uma categoria ou um serviço novo)
  useFocusEffect(
    useCallback(() => {
      listarCategorias(db, tipo).then(setCategorias);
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
      if (ultimo) setValor((ultimo / 100).toFixed(2).replace('.', ','));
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
      return Alert.alert('Valor inválido', 'Digite um valor como 25,90.');
    }
    if (categoriaId === null) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return Alert.alert('Escolha uma categoria');
    }
    if (contaId === null) return Alert.alert('Escolha uma conta');

    const dados = { tipo, valorCentavos: centavos, categoriaId, contaId, servicoId, data: dataISO(data), comentario };
    const pessoas = dividir ? nomesDivisao.split(',').map((n) => n.trim()).filter(Boolean) : [];
    if (dividir && !pessoas.length) return Alert.alert('Com quem vai dividir?', 'Escreva os nomes separados por vírgula.');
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
    await adicionarTransacao(db, { tipo, valorCentavos: centavos, categoriaId, contaId, servicoId, data: dataISO(new Date()), comentario });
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
    Alert.alert(infoParcela ? 'Excluir parcela' : 'Excluir transação', infoParcela ? 'Excluir só esta parcela ou a compra inteira?' : 'Tem certeza? Isso não pode ser desfeito.', [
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

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.fundo }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Cabeçalho colorido com o valor */}
      <Animated.View
        style={[
          { paddingTop: insets.top + espaco.sm, paddingHorizontal: espaco.md, paddingBottom: espaco.lg, borderBottomLeftRadius: raio.lg, borderBottomRightRadius: raio.lg },
          fundoCabecalho,
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: espaco.md }}>
          <Tocavel onPress={() => router.back()} hitSlop={10} style={{ padding: 4 }}>
            <Icone nome="close" size={26} color="#fff" />
          </Tocavel>
          <Texto variante="subtitulo" cor="#fff" style={{ flex: 1, textAlign: 'center', marginRight: 30 }}>
            {idEdicao ? 'Editar transação' : 'Nova transação'}
          </Texto>
        </View>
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
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: espaco.lg }}>
          <Texto variante="titulo" cor="rgba(255,255,255,0.75)" style={{ marginRight: 6 }}>
            R$
          </Texto>
          <TextInput
            style={{ fontSize: 46, fontFamily: fonte.extra, color: '#fff', minWidth: 150, paddingVertical: 0, letterSpacing: -1 }}
            value={valor}
            onChangeText={setValor}
            placeholder="0,00"
            placeholderTextColor="rgba(255,255,255,0.5)"
            keyboardType="decimal-pad"
            autoFocus={!idEdicao}
          />
        </View>
      </Animated.View>

      <ScrollView contentContainerStyle={{ padding: espaco.md, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: espaco.sm, marginBottom: espaco.md }}>
          <Texto variante="subtitulo">Categoria</Texto>
          <Tocavel hitSlop={8} onPress={() => router.push({ pathname: '/categoria', params: { tipo } })}>
            <Texto variante="rotulo" cor={c.primaria} style={{ fontFamily: fonte.semi }}>
              + Nova
            </Texto>
          </Tocavel>
        </View>
        {/* key={tipo} recria a grade para a animação de entrada rodar ao trocar Despesa/Receita */}
        <View key={tipo} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {categorias.map((cat, i) => (
            <CelulaCategoria
              key={cat.id}
              cat={cat}
              indice={i}
              ativa={cat.id === categoriaId}
              onPress={() => {
                Haptics.selectionAsync();
                if (cat.id !== categoriaId) setServicoId(null);
                setCategoriaId(cat.id);
              }}
            />
          ))}
        </View>

        {/* Serviços / lugares da categoria escolhida */}
        {categoriaId !== null && (
          <Animated.View key={categoriaId} entering={FadeIn.duration(250)} style={{ marginBottom: espaco.md }}>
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

        <Texto variante="subtitulo" style={{ marginTop: espaco.sm, marginBottom: espaco.sm }}>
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
          placeholderTextColor={c.textoSec}
          maxLength={120}
        />

        <View style={{ marginTop: espaco.md }}>
          <Botao texto={idEdicao ? 'Salvar alterações' : 'Adicionar'} icone="check" onPress={salvar} />
          {idEdicao && <Botao texto="Duplicar para hoje" icone="content-copy" variante="secundario" onPress={duplicar} />}
          {idEdicao && <Botao texto="Excluir transação" icone="trash-can-outline" variante="perigo" onPress={excluir} />}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
