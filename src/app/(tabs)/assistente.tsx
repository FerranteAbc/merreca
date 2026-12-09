import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { FlatList, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Texto } from '../../components/Texto';
import { Tocavel } from '../../components/Tocavel';
import { BotaoCirculo, CabecalhoTela, Icone, IconeCirculo } from '../../components/ui';
import {
  excluirTransacao,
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
import { dataISO, deslocarMes, formatarData, formatarReais, mesAtual, nomeDoMes, textoParaCentavos } from '../../utils/formato';
import { acharEvento, ehPergunta, interpretar, normalizar } from '../../utils/interpretar';
import { useTecladoAberto } from '../../utils/teclado';
import { AreaTeclado } from '../../components/AreaTeclado';
import { resumoPatrimonio } from '../../db/patrimonio';
import { guardarParaEvento, listarEventos, obterEvento, situacaoDaViagem, type Evento } from '../../db/eventos';

/** id único para mensagens da conversa */
const novoId = (prefixo = 'm') => `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

type Mensagem =
  | { id: string; autor: 'voce' | 'ia'; texto: string }
  | { id: string; autor: 'registro'; transacao: Transacao; desfeito?: boolean; extra?: string };

// exemplos de registro preenchem a caixa de texto; perguntas são enviadas direto
const EXEMPLOS_REGISTRO = ['uber 27', 'mercado 154,90 no nubank', 'tênis 600 em 3x', 'pizza 120 dividido com João e Maria', 'recebi 1500 de salário'];
const EXEMPLOS_PERGUNTA = ['Onde mais gastei este mês?', 'Quanto gastei com uber?', 'Como estou nos limites?', 'Gastei mais que no mês passado?'];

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
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const dados = useRef<{ categorias: Categoria[]; servicos: (Servico & { tipo: 'despesa' | 'renda' })[]; contas: Conta[]; eventos: Evento[] }>({
    categorias: [],
    servicos: [],
    contas: [],
    eventos: [],
  });

  // dados usados para entender as mensagens (recarrega ao voltar para a aba)
  useFocusEffect(
    useCallback(() => {
      (async () => {
        dados.current = {
          categorias: await listarTodasCategorias(db),
          servicos: await listarTodosServicos(db),
          contas: await listarContas(db),
          eventos: await listarEventos(db),
        };
      })();
    }, [db]),
  );

  const add = (m: Mensagem) => setMensagens((atual) => [...atual, m]);
  const responder = (t: string) => add({ id: novoId('ia'), autor: 'ia', texto: t });

  /** Respostas que o app sabe dar sozinho, a partir dos dados do celular. */
  async function respostaLocal(pergunta: string): Promise<string | null> {
    const p = normalizar(pergunta);
    const r = await resumoDoMes(db, mesAtual());
    const mes = nomeDoMes(mesAtual()).split(' ')[0];

    // "quanto gastei na viagem?" / "como está a viagem floripa?"
    const evP = /viagem|evento|trip/.test(p) || dados.current.eventos.some((e) => p.includes(normalizar(e.nome))) ? acharEvento(p.replace(/\?/g, ''), dados.current.eventos) : null;
    if (evP) {
      const e = await obterEvento(db, evP.evento.id);
      if (e) {
        const partes = [`${e.nome}: gastou ${formatarReais(e.total)}`, `guardou ${formatarReais(e.guardado)}`];
        if (e.orcamento_centavos) partes.push(`orçamento de ${formatarReais(e.orcamento_centavos)} (restam ${formatarReais(Math.max(0, e.orcamento_centavos - e.total))} para gastar)`);
        const sit = situacaoDaViagem(e, dataISO(new Date()));
        if (sit.fase === 'antes') partes.push(`faltam ${sit.faltamDias} dias`);
        return partes.join(', ') + '.';
      }
    }

    if (/patrimonio|quanto tenho|meu patrimonio/.test(p)) {
      const r = await resumoPatrimonio(db);
      return `Seu patrimônio líquido é ${r.liquido < 0 ? '− ' : ''}${formatarReais(Math.abs(r.liquido))}: você tem ${formatarReais(r.ativos)} e deve ${formatarReais(r.passivos)}. Veja os detalhes em Planejar › Patrimônio.`;
    }

    // "quanto gastei com uber?" / "quanto foi no mercado?": procura serviço ou categoria citados
    if (/quanto|gastei|gasto/.test(p)) {
      const { servicos, categorias } = dados.current;
      const contem = (nome: string) => new RegExp(`(^|[^a-z0-9])${normalizar(nome).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(p);
      const serv = [...servicos].sort((a, b) => b.nome.length - a.nome.length).find((x) => contem(x.nome));
      const cat = serv ? undefined : categorias.find((x) => x.tipo === 'despesa' && contem(x.nome));
      if (serv || cat) {
        const linha = await db.getFirstAsync<{ total: number; vezes: number }>(
          `SELECT COALESCE(SUM(valor_centavos), 0) AS total, COUNT(*) AS vezes FROM transacoes
            WHERE tipo = 'despesa' AND substr(data, 1, 7) = ? AND ${serv ? 'servico_id' : 'categoria_id'} = ?`,
          [mesAtual(), (serv ?? cat)!.id],
        );
        const nome = (serv ?? cat)!.nome;
        if (!linha?.vezes) return `Nenhum gasto com ${nome} em ${mes}.`;
        return `Em ${mes} você gastou ${formatarReais(linha.total)} com ${nome}, em ${linha.vezes} ${linha.vezes === 1 ? 'lançamento' : 'lançamentos'}.`;
      }
    }
    if (/limite|orcamento/.test(p)) {
      const orc = await listarOrcamentos(db, mesAtual());
      if (!orc.length) return 'Você ainda não tem limites. Crie na aba Planejar.';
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
      return `Em ${mes} você gastou ${formatarReais(r.despesa)} e recebeu ${formatarReais(r.renda)}.` + (r.porCategoria[0] ? ` O maior gasto foi com ${r.porCategoria[0].nome}.` : '');
    }
    return null;
  }

  async function enviar(entrada = texto.trim()) {
    if (!entrada) return;
    setTexto('');
    const minha: Mensagem = { id: novoId('voce'), autor: 'voce', texto: entrada };
    setMensagens((atual) => [...atual, minha]);

    // 0) guardar dinheiro para uma viagem: "guardei 50 para a viagem", "retirei 20 da viagem floripa"
    const norm = normalizar(entrada);
    const mGuardar = norm.match(/^(guardei|reservei|separei|juntei|poupei|retirei|tirei|usei)\b/);
    if (mGuardar) {
      const ev = acharEvento(norm, dados.current.eventos);
      const mValor = norm.match(/(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/);
      const valor = mValor ? textoParaCentavos(mValor[1].includes(',') || !mValor[1].includes('.') ? mValor[1] : mValor[1].replace('.', ',')) : null;
      if (ev && valor) {
        const retirar = /^(retirei|tirei|usei)$/.test(mGuardar[1]);
        await guardarParaEvento(db, ev.evento.id, retirar ? -valor : valor, dataISO(new Date()));
        const atualizado = await obterEvento(db, ev.evento.id);
        dados.current.eventos = await listarEventos(db);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        const orc = atualizado?.orcamento_centavos;
        responder(
          `${retirar ? 'Tirei' : 'Guardei'} ${formatarReais(valor)} ${retirar ? 'da' : 'para a'} ${ev.evento.nome}. Já tem ${formatarReais(atualizado?.guardado ?? 0)} guardado` +
            (orc ? ` de ${formatarReais(orc)} do orçamento (${Math.min(100, Math.round(((atualizado?.guardado ?? 0) / orc) * 100))}%).` : '.'),
        );
        return;
      }
      if (!ev && /viagem|evento/.test(norm)) {
        responder(dados.current.eventos.some((e) => e.ativo) ? 'De qual viagem? Escreva o nome dela, como "guardei 50 para floripa".' : 'Você ainda não tem viagens. Crie uma em Planejar › Viagens.');
        return;
      }
    }

    // 1) é um registro? ("uber 27" — aceita vários, um por linha)
    if (!ehPergunta(entrada)) {
      const linhas = entrada.split(/\n|;/).map((l) => l.trim()).filter(Boolean);
      const { categorias, servicos, contas } = dados.current;
      const lancamentos = linhas.map((l) => interpretar(l, categorias, servicos, contas, new Date(), dados.current.eventos));
      if (lancamentos.some(Boolean)) {
        for (const l of lancamentos) {
          if (!l) continue;
          const { parcelas, dividirCom, ...dadosT } = l;
          const id = await registrarLancamento(db, dadosT, { parcelas, dividirCom });
          const t = await obterTransacao(db, id);
          const extra = [
            parcelas && parcelas > 1 ? `Em ${parcelas}x, uma parcela por mês` : null,
            l.eventoId ? `Na viagem: ${dados.current.eventos.find((e) => e.id === l.eventoId)?.nome}` : null,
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

    // 2) pergunta: o próprio app responde, sem internet
    const local = await respostaLocal(entrada);
    setTimeout(
      () =>
        responder(
          local ??
            'Ainda não sei responder isso. Para registrar, escreva o gasto e o valor, como "uber 27" ou "almoço 32 no nubank". Para perguntar, tente "quanto gastei com uber?", "onde mais gastei?" ou "como estou nos limites?".',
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
    <AreaTeclado>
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
          disabled={!texto.trim()}
          style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: texto.trim() ? c.destaque : c.borda, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icone nome="arrow-up" size={22} color={texto.trim() ? c.sobreDestaque : c.textoSec} />
        </Tocavel>
      </View>
    </AreaTeclado>
  );
}
