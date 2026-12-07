import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInUp, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Texto } from '../../components/Texto';
import { Tocavel } from '../../components/Tocavel';
import { BotaoCirculo, CabecalhoTela, Icone, IconeCirculo } from '../../components/ui';
import {
  excluirTransacao,
  gastosPorServico,
  listarContas,
  listarOrcamentos,
  listarTodasCategorias,
  listarTodosServicos,
  obterTransacao,
  resumoDoMes,
  type Categoria,
  type Conta,
  type Servico,
  type Transacao,
} from '../../db/banco';
import { excluirParcelas, registrarLancamento } from '../../db/extras';
import { espaco, fonte, raio, useDinheiro, useTema } from '../../tema';
import { deslocarMes, formatarData, formatarReais, mesAtual, nomeDoMes } from '../../utils/formato';
import { ehPergunta, interpretar, normalizar } from '../../utils/interpretar';
import { useTecladoAberto } from '../../utils/teclado';

/** id único para mensagens da conversa */
const novoId = (prefixo = 'm') => `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

type Mensagem =
  | { id: string; autor: 'voce' | 'ia'; texto: string }
  | { id: string; autor: 'registro'; transacao: Transacao; desfeito?: boolean; extra?: string };

// Endereço do seu backend (pasta server/). Fica no arquivo .env.
// NUNCA coloque a chave da API de IA aqui: tudo que está no app pode ser extraído do APK.
const URL_IA = process.env.EXPO_PUBLIC_IA_URL;
const TOKEN_APP = process.env.EXPO_PUBLIC_APP_TOKEN;

// exemplos de registro preenchem a caixa de texto; perguntas são enviadas direto
const EXEMPLOS_REGISTRO = ['uber 27', 'mercado 154,90 no nubank', 'tênis 600 em 3x', 'pizza 120 dividido com João e Maria', 'recebi 1500 de salário'];
const EXEMPLOS_PERGUNTA = ['Onde mais gastei este mês?', 'Quanto gastei?', 'Como estou nos limites?'];

function Digitando() {
  const { c } = useTema();
  return (
    <Animated.View entering={FadeIn} style={{ flexDirection: 'row', gap: 5, alignSelf: 'flex-start', backgroundColor: c.card, padding: 14, borderRadius: 18, borderBottomLeftRadius: 4 }}>
      {[0, 1, 2].map((i) => (
        <Ponto key={i} atraso={i * 150} />
      ))}
    </Animated.View>
  );
}

function Ponto({ atraso }: { atraso: number }) {
  const { c } = useTema();
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withDelay(atraso, withRepeat(withSequence(withTiming(1, { duration: 400 }), withTiming(0, { duration: 400 })), -1));
  }, [atraso, y]);
  const estilo = useAnimatedStyle(() => ({ opacity: 0.35 + y.value * 0.65 })); // pisca suave, sem pular
  return <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.textoSec }, estilo]} />;
}

/** Cartão mostrado quando um gasto é registrado pela conversa. */
function CartaoRegistro({ m, onDesfazer }: { m: Extract<Mensagem, { autor: 'registro' }>; onDesfazer: () => void }) {
  const { c } = useTema();
  const dinheiro = useDinheiro();
  const t = m.transacao;
  const despesa = t.tipo === 'despesa';
  return (
    <Animated.View
      entering={FadeInDown.duration(300)}
      style={{ alignSelf: 'flex-start', width: '88%', backgroundColor: c.card, borderRadius: 18, borderBottomLeftRadius: 4, padding: 14, opacity: m.desfeito ? 0.5 : 1 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
        <Icone nome={m.desfeito ? 'undo-variant' : 'check-circle'} size={16} color={m.desfeito ? c.textoSec : c.renda} />
        <Texto variante="legenda" cor={m.desfeito ? c.textoSec : c.renda} style={{ fontFamily: fonte.semi }}>
          {m.desfeito ? 'Registro desfeito' : despesa ? 'Despesa registrada' : 'Receita registrada'}
        </Texto>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconeCirculo icone={t.servico_icone ?? t.categoria_icone} cor={t.servico_cor ?? t.categoria_cor} suave />
        <View style={{ flex: 1 }}>
          <Texto variante="forte" numberOfLines={1} style={m.desfeito ? { textDecorationLine: 'line-through' } : undefined}>
            {t.comentario || t.servico_nome || t.categoria_nome}
          </Texto>
          <Texto variante="legenda" numberOfLines={1} style={{ marginTop: 2 }}>
            {[t.servico_nome && t.comentario ? t.servico_nome : null, t.categoria_nome, t.conta_nome, formatarData(t.data)].filter(Boolean).join(' · ')}
          </Texto>
        </View>
        <Texto variante="subtitulo" cor={despesa ? c.texto : c.renda}>
          {despesa ? '−' : '+'} {dinheiro(t.valor_centavos)}
        </Texto>
      </View>
      {!!m.extra && !m.desfeito && (
        <Texto variante="legenda" cor={c.primaria} style={{ marginTop: 10, lineHeight: 17 }}>
          {m.extra}
        </Texto>
      )}
      {!m.desfeito && (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <Tocavel
            onPress={() => router.push({ pathname: '/transacao', params: { id: String(t.id) } })}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: raio.total, backgroundColor: c.cardElevado }}
          >
            <Texto variante="rotulo" cor={c.texto} style={{ fontFamily: fonte.semi }}>
              Editar
            </Texto>
          </Tocavel>
          <Tocavel onPress={onDesfazer} style={{ flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: raio.total, backgroundColor: c.cardElevado }}>
            <Texto variante="rotulo" cor={c.despesa} style={{ fontFamily: fonte.semi }}>
              Desfazer
            </Texto>
          </Tocavel>
        </View>
      )}
    </Animated.View>
  );
}

export default function TelaAssistente() {
  const db = useSQLiteContext();
  const { c, nome } = useTema();
  const insets = useSafeAreaInsets();
  const teclado = useTecladoAberto();
  const lista = useRef<FlatList<Mensagem>>(null);
  const [texto, setTexto] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const dados = useRef<{ categorias: Categoria[]; servicos: (Servico & { tipo: 'despesa' | 'renda' })[]; contas: Conta[] }>({
    categorias: [],
    servicos: [],
    contas: [],
  });

  // dados usados para entender as mensagens (recarrega ao voltar para a aba)
  useFocusEffect(
    useCallback(() => {
      (async () => {
        dados.current = {
          categorias: await listarTodasCategorias(db),
          servicos: await listarTodosServicos(db),
          contas: await listarContas(db),
        };
      })();
    }, [db]),
  );

  const add = (m: Mensagem) => setMensagens((atual) => [...atual, m]);
  const responder = (t: string) => add({ id: novoId('ia'), autor: 'ia', texto: t });

  /** Resumo curto dos últimos 3 meses, limites e saldos. Só isso vai para a IA, não o extrato completo. */
  async function montarContexto() {
    const linhas: string[] = [];
    for (let i = 0; i < 3; i++) {
      const m = deslocarMes(mesAtual(), -i);
      const r = await resumoDoMes(db, m);
      const cats = r.porCategoria.map((x) => `${x.nome}: ${formatarReais(x.total)}`).join('; ');
      linhas.push(`${nomeDoMes(m)} — renda ${formatarReais(r.renda)}, despesas ${formatarReais(r.despesa)}` + (cats ? ` (${cats})` : ''));
    }
    const orc = await listarOrcamentos(db, mesAtual());
    if (orc.length) linhas.push('Limites deste mês: ' + orc.map((o) => `${o.nome} ${formatarReais(o.gasto_centavos)} de ${formatarReais(o.limite_centavos)}`).join('; '));
    const servicos = await gastosPorServico(db, mesAtual());
    if (servicos.length) linhas.push('Principais serviços/lugares deste mês: ' + servicos.map((x) => `${x.nome} ${formatarReais(x.total)}`).join('; '));
    const contas = await listarContas(db);
    linhas.push('Saldo das contas: ' + contas.map((x) => `${x.nome}${x.tipo === 'cartao' ? ' (cartão, valor usado)' : ''} ${formatarReais(x.saldo_centavos)}`).join('; '));
    return linhas.join('\n');
  }

  /** Respostas que o app sabe dar sozinho, sem IA. */
  async function respostaLocal(pergunta: string): Promise<string | null> {
    const p = normalizar(pergunta);
    const r = await resumoDoMes(db, mesAtual());
    if (/limite|orcamento/.test(p)) {
      const orc = await listarOrcamentos(db, mesAtual());
      if (!orc.length) return 'Você ainda não tem limites. Crie na aba Orçamentos.';
      return orc
        .map((o) => `${o.nome}: ${formatarReais(o.gasto_centavos)} de ${formatarReais(o.limite_centavos)} (${Math.round((o.gasto_centavos / o.limite_centavos) * 100)}%)`)
        .join('\n');
    }
    if (/onde|mais gastei|categoria/.test(p)) {
      if (!r.porCategoria.length) return 'Ainda não tem gastos neste mês.';
      return 'Seus maiores gastos este mês:\n' + r.porCategoria.slice(0, 3).map((x, i) => `${i + 1}. ${x.nome}: ${formatarReais(x.total)} (${Math.round((x.total / r.despesa) * 100)}%)`).join('\n');
    }
    if (/mes passado|anterior|comparar/.test(p)) {
      const a = await resumoDoMes(db, deslocarMes(mesAtual(), -1));
      if (!a.despesa) return `Este mês você gastou ${formatarReais(r.despesa)}. Não há gastos no mês passado para comparar.`;
      const v = Math.round(((r.despesa - a.despesa) / a.despesa) * 100);
      return `Este mês: ${formatarReais(r.despesa)}. Mês passado: ${formatarReais(a.despesa)}. Você está ${Math.abs(v)}% ${v >= 0 ? 'acima' : 'abaixo'}.`;
    }
    if (/saldo|tenho/.test(p)) {
      const contas = (await listarContas(db)).filter((x) => x.tipo !== 'cartao');
      return `Saldo nas contas: ${formatarReais(contas.reduce((s, x) => s + x.saldo_centavos, 0))}\n` + contas.map((x) => `${x.nome}: ${formatarReais(x.saldo_centavos)}`).join('\n');
    }
    if (/quanto|gastei|gastos|resumo/.test(p)) {
      return `Em ${nomeDoMes(mesAtual()).split(' ')[0]} você gastou ${formatarReais(r.despesa)} e recebeu ${formatarReais(r.renda)}.` + (r.porCategoria[0] ? ` O maior gasto foi com ${r.porCategoria[0].nome}.` : '');
    }
    return null;
  }

  async function perguntarIA(historico: Mensagem[]) {
    setCarregando(true);
    try {
      const conversa = historico
        .filter((m): m is Extract<Mensagem, { texto: string }> => m.autor !== 'registro')
        .slice(-8)
        .map((m) => ({ role: m.autor === 'voce' ? 'user' : 'assistant', content: m.texto }));
      const resposta = await fetch(URL_IA!, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-App-Token': TOKEN_APP ?? '' },
        body: JSON.stringify({ resumo: await montarContexto(), mensagens: conversa }),
      });
      if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
      const json = (await resposta.json()) as { resposta?: string };
      responder(json.resposta ?? 'Não consegui responder agora.');
    } catch {
      responder('Não consegui falar com o servidor da IA. Confira sua internet e o endereço no .env.');
    } finally {
      setCarregando(false);
    }
  }

  async function enviar(entrada = texto.trim()) {
    if (!entrada || carregando) return;
    setTexto('');
    const minha: Mensagem = { id: novoId('voce'), autor: 'voce', texto: entrada };
    const historico = [...mensagens, minha];
    setMensagens(historico);

    // 1) é um registro? ("uber 27" — aceita vários, um por linha)
    if (!ehPergunta(entrada)) {
      const linhas = entrada.split(/\n|;/).map((l) => l.trim()).filter(Boolean);
      const { categorias, servicos, contas } = dados.current;
      const lancamentos = linhas.map((l) => interpretar(l, categorias, servicos, contas));
      if (lancamentos.some(Boolean)) {
        for (const l of lancamentos) {
          if (!l) continue;
          const { parcelas, dividirCom, ...dadosT } = l;
          const id = await registrarLancamento(db, dadosT, { parcelas, dividirCom });
          const t = await obterTransacao(db, id);
          const extra = [
            parcelas && parcelas > 1 ? `Em ${parcelas}x, uma parcela por mês` : null,
            dividirCom?.length ? `Dividido com ${dividirCom.join(', ')}: cada um te deve ${formatarReais(Math.floor(l.valorCentavos / (dividirCom.length + 1)))}` : null,
          ]
            .filter(Boolean)
            .join('\n');
          if (t) add({ id: `reg-${t.id}`, autor: 'registro', transacao: t, extra: extra || undefined });
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        const falhas = lancamentos.filter((l) => !l).length;
        if (falhas) responder(`Não entendi ${falhas === 1 ? 'uma linha' : `${falhas} linhas`}. Tente no formato "uber 27".`);
        return;
      }
    }

    // 2) pergunta: IA se estiver configurada, senão respostas do próprio app
    if (URL_IA) return perguntarIA(historico);
    const local = await respostaLocal(entrada);
    setTimeout(
      () =>
        responder(
          local ??
            'Para registrar, escreva o gasto e o valor, como "uber 27" ou "almoço 32 no nubank". Para perguntas abertas, ligue a IA (veja o README).',
        ),
      350,
    );
  }

  async function desfazer(id: number) {
    const t = mensagens.find((m) => m.autor === 'registro' && m.transacao.id === id);
    const grupo = t && t.autor === 'registro' ? t.transacao.parcela_grupo : null;
    if (grupo) await excluirParcelas(db, grupo);
    else await excluirTransacao(db, id);
    Haptics.selectionAsync();
    setMensagens((atual) => atual.map((m) => (m.autor === 'registro' && m.transacao.id === id ? { ...m, desfeito: true } : m)));
  }

  const vazio = mensagens.length === 0;

  const chip = (t: string, pergunta: boolean, i: number) => (
    <Animated.View key={t} entering={FadeInDown.delay(150 + i * 60).duration(300)}>
      <Tocavel
        vibrar
        onPress={() => (pergunta ? enviar(t) : setTexto(t))}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.card, padding: 14, borderRadius: raio.md, borderWidth: 1, borderColor: c.borda }}
      >
        <Icone nome={pergunta ? 'help-circle-outline' : 'lightning-bolt-outline'} size={18} color={pergunta ? c.primaria : c.destaque} />
        <Texto variante="forte" style={{ flex: 1 }}>
          {t}
        </Texto>
        <Icone nome={pergunta ? 'arrow-top-right' : 'pencil-outline'} size={18} color={c.textoSec} />
      </Tocavel>
    </Animated.View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingHorizontal: espaco.md }}>
        <CabecalhoTela
          titulo={vazio ? 'Assistente' : 'Conversa'}
          topo={insets.top}
          direita={!vazio ? <BotaoCirculo icone="broom" rotulo="Nova conversa" onPress={() => setMensagens([])} /> : undefined}
        />
      </View>

      {vazio ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: espaco.md, paddingTop: 0 }} keyboardShouldPersistTaps="handled">
          <Animated.View entering={FadeInDown.duration(300)}>
            <Texto variante="subtitulo">Oi, {nome}! Me conta seus gastos que eu anoto.</Texto>
            <Texto variante="corpo" sec style={{ marginTop: 6, lineHeight: 22 }}>
              Escreva do seu jeito, um por linha se quiser. Eu descubro a categoria, o serviço, a conta e a data.
            </Texto>
          </Animated.View>
          <Texto variante="rotulo" style={{ marginTop: espaco.lg, marginBottom: espaco.sm }}>
            REGISTRAR
          </Texto>
          <View style={{ gap: espaco.sm }}>{EXEMPLOS_REGISTRO.map((t, i) => chip(t, false, i))}</View>
          <Texto variante="rotulo" style={{ marginTop: espaco.lg, marginBottom: espaco.sm }}>
            PERGUNTAR
          </Texto>
          <View style={{ gap: espaco.sm }}>{EXEMPLOS_PERGUNTA.map((t, i) => chip(t, true, i + EXEMPLOS_REGISTRO.length))}</View>
        </ScrollView>
      ) : (
        <FlatList
          ref={lista}
          data={mensagens}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: espaco.md, gap: espaco.sm }}
          onContentSizeChange={() => lista.current?.scrollToEnd({ animated: true })}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            if (item.autor === 'registro') return <CartaoRegistro m={item} onDesfazer={() => desfazer(item.transacao.id)} />;
            const voce = item.autor === 'voce';
            return (
              <Animated.View
                entering={(voce ? FadeInUp : FadeInDown).duration(300)}
                style={{
                  maxWidth: '85%',
                  alignSelf: voce ? 'flex-end' : 'flex-start',
                  backgroundColor: voce ? c.primaria : c.card,
                  padding: 13,
                  borderRadius: 18,
                  borderBottomRightRadius: voce ? 4 : 18,
                  borderBottomLeftRadius: voce ? 18 : 4,
                }}
              >
                <Texto variante="corpo" cor={voce ? '#fff' : c.texto} style={{ lineHeight: 21 }}>
                  {item.texto}
                </Texto>
              </Animated.View>
            );
          }}
          ListFooterComponent={carregando ? <Digitando /> : undefined}
        />
      )}

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: espaco.sm, padding: espaco.sm, paddingHorizontal: espaco.md, backgroundColor: c.fundo, marginBottom: teclado ? 0 : 100 }}>
        <TextInput
          style={{
            flex: 1,
            maxHeight: 120,
            backgroundColor: c.card,
            borderRadius: 22,
            paddingHorizontal: espaco.md,
            paddingVertical: 12,
            fontSize: 15,
            fontFamily: fonte.medio,
            color: c.texto,
            borderWidth: 1,
            borderColor: c.borda,
          }}
          value={texto}
          onChangeText={setTexto}
          placeholder='Ex.: "uber 27" ou uma pergunta'
          placeholderTextColor={c.textoSec}
          multiline
          maxLength={500}
        />
        <Tocavel
          vibrar
          onPress={() => enviar()}
          disabled={carregando || !texto.trim()}
          style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: texto.trim() ? c.destaque : c.borda, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icone nome="arrow-up" size={22} color={texto.trim() ? c.sobreDestaque : c.textoSec} />
        </Tocavel>
      </View>
    </KeyboardAvoidingView>
  );
}
