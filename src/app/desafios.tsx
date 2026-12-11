import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AnelNota } from '../components/AnelNota';
import { comTransicao } from '../components/DepoisDaTransicao';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { mostrarToast } from '../components/Toast';
import { BotaoCirculo, Card, Icone, IconeCirculo, ModalValor, TituloSecao } from '../components/ui';
import { avaliarDesafios, comecarDesafio, desafioAtual, desistirDesafio, historicoDesafios, MODELOS, progressoDesafio, type Desafio, type Progresso, type TipoDesafio } from '../db/desafios';
import { espaco, fonte, raio, useDinheiro, useTema } from '../tema';
import { formatarData } from '../utils/formato';
import { useFocoEDados } from '../utils/recarregar';
import { avisar } from '../components/Aviso';

type Cat = { id: number; nome: string; icone: string; cor: string; total: number };

/** Desafios semanais: 7 dias para cumprir uma meta pequena. */
function TelaDesafios() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const insets = useSafeAreaInsets();
  const dinheiro = useDinheiro();
  const [atual, setAtual] = useState<{ d: Desafio; p: Progresso } | null>(null);
  const [historico, setHistorico] = useState<Desafio[]>([]);
  const [cats, setCats] = useState<Cat[]>([]);
  const [escolhendo, setEscolhendo] = useState<TipoDesafio | null>(null);
  const [mediaSemana, setMediaSemana] = useState(0);
  const [nomeCategoria, setNomeCategoria] = useState('');

  const carregar = useCallback(() => {
    (async () => {
      const acabou = await avaliarDesafios(db);
      if (acabou[0]) mostrarToast(acabou[0].status === 'ganhou' ? 'Desafio vencido! 🏆' : 'Esse desafio não rolou. Bora outro?');
      const d = await desafioAtual(db);
      setAtual(d ? { d, p: await progressoDesafio(db, d) } : null);
      if (d?.tipo === 'sem-categoria') setNomeCategoria((await db.getFirstAsync<{ nome: string }>('SELECT nome FROM categorias WHERE id = ?', [Number(d.alvo)]))?.nome ?? '');
      setHistorico(await historicoDesafios(db));
      // categorias onde você mais gastou nos últimos 30 dias (boas candidatas a "semana sem")
      setCats(
        await db.getAllAsync<Cat>(
          `SELECT c.id, c.nome, c.icone, c.cor, SUM(t.valor_centavos) AS total FROM transacoes t JOIN categorias c ON c.id = t.categoria_id
            WHERE t.tipo = 'despesa' AND t.recorrente_id IS NULL AND t.data >= date('now', '-30 day') GROUP BY c.id ORDER BY total DESC LIMIT 8`,
        ),
      );
      const m = await db.getFirstAsync<{ n: number }>(
        "SELECT COALESCE(SUM(valor_centavos), 0) / 4 AS n FROM transacoes WHERE tipo = 'despesa' AND recorrente_id IS NULL AND parcela_grupo IS NULL AND data >= date('now', '-28 day')",
      );
      setMediaSemana(m?.n ?? 0);
    })();
  }, [db]);
  useFocoEDados(carregar);

  async function comecar(tipo: TipoDesafio, alvo: string | null) {
    try {
      await comecarDesafio(db, tipo, alvo);
      setEscolhendo(null);
      mostrarToast('Valendo! 7 dias a partir de hoje 💪');
      carregar();
    } catch (e) {
      avisar('Não deu', e instanceof Error ? e.message : '');
    }
  }

  function escolher(tipo: TipoDesafio) {
    if (tipo === 'menos-que-passada' || tipo === 'registro') return comecar(tipo, null);
    setEscolhendo(tipo);
  }

  const modelo = (t: TipoDesafio) => MODELOS.find((m) => m.tipo === t)!;
  const nomeAlvo = (d: Desafio) => (d.tipo === 'sem-categoria' ? nomeCategoria || 'a categoria' : d.tipo === 'teto' ? dinheiro(Number(d.alvo)) : '');

  return (
    <ScrollView contentContainerStyle={{ padding: espaco.md, paddingTop: insets.top + espaco.sm, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
      <BotaoCirculo icone="chevron-left" rotulo="Voltar" onPress={() => router.back()} />
      <Texto variante="destaque" style={{ fontSize: 34, marginTop: espaco.lg }}>
        Desafios
      </Texto>
      <Texto variante="rotulo" style={{ marginTop: 4 }}>
        7 dias, uma meta pequena. Vencer dá conquistas e prêmios.
      </Texto>

      {atual && (
        <Animated.View entering={ZoomIn.duration(350)}>
          <Card style={{ marginTop: espaco.md, borderWidth: 2, borderColor: modelo(atual.d.tipo).cor }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <AnelNota valor={Math.round((atual.p.diasPassados / 7) * 100)} cor={atual.p.perdeu ? c.despesa : modelo(atual.d.tipo).cor} trilho={c.borda} tamanho={70} />
              <View style={{ flex: 1 }}>
                <Texto variante="legenda">Desafio da semana · dia {atual.p.diasPassados} de 7</Texto>
                <Texto variante="subtitulo">
                  {atual.d.tipo === 'sem-categoria' ? `Semana sem ${nomeAlvo(atual.d)}` : atual.d.tipo === 'teto' ? `Gastar até ${nomeAlvo(atual.d)}` : modelo(atual.d.tipo).titulo}
                </Texto>
                <Texto variante="legenda" cor={atual.p.perdeu ? c.despesa : c.textoSec} style={{ marginTop: 2 }}>
                  {atual.d.tipo === 'teto'
                    ? `${dinheiro(atual.p.atual)} de ${dinheiro(atual.p.meta)}`
                    : atual.d.tipo === 'menos-que-passada'
                      ? `${dinheiro(atual.p.atual)} até agora · semana passada: ${dinheiro(atual.p.meta)}`
                      : atual.d.tipo === 'registro'
                        ? `${atual.p.atual} de 5 dias com registro`
                        : atual.p.texto}
                </Texto>
              </View>
            </View>
            <Texto variante="legenda" style={{ marginTop: 10 }}>
              Termina em {formatarData(atual.d.fim)}.
            </Texto>
            <Tocavel
              onPress={() =>
                avisar('Desistir do desafio?', 'Ele não conta como vencido.', [
                  { text: 'Continuar', style: 'cancel' },
                  { text: 'Desistir', style: 'destructive', onPress: async () => (await desistirDesafio(db, atual.d.id), carregar()) },
                ])
              }
              style={{ alignSelf: 'flex-start', marginTop: 8 }}
            >
              <Texto variante="legenda" cor={c.despesa} style={{ fontFamily: fonte.negrito }}>
                Desistir
              </Texto>
            </Tocavel>
          </Card>
        </Animated.View>
      )}

      {!atual && (
        <>
          <TituloSecao texto="Escolha o desafio" />
          {MODELOS.map((m, i) => (
            <Animated.View key={m.tipo} entering={FadeInDown.delay(i * 60).duration(280)}>
              <Tocavel vibrar escala={0.98} onPress={() => escolher(m.tipo)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: c.card, borderRadius: raio.lg, padding: espaco.md, marginBottom: espaco.sm, borderWidth: 1, borderColor: m.cor + '40' }}>
                <IconeCirculo icone={m.icone} cor={m.cor} tamanho={46} />
                <View style={{ flex: 1 }}>
                  <Texto variante="forte">{m.titulo}</Texto>
                  <Texto variante="legenda" style={{ lineHeight: 17 }}>
                    {m.texto}
                  </Texto>
                </View>
                <Icone nome="chevron-right" size={22} color={c.textoSec} />
              </Tocavel>
            </Animated.View>
          ))}
        </>
      )}

      {escolhendo === 'sem-categoria' && (
        <Card>
          <Texto variante="forte">Uma semana sem qual?</Texto>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            {cats.map((x) => (
              <Tocavel key={x.id} vibrar onPress={() => comecar('sem-categoria', String(x.id))} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: raio.total, backgroundColor: x.cor + '22' }}>
                <Icone nome={x.icone} size={16} color={x.cor} />
                <Texto variante="rotulo" cor={c.texto}>
                  {x.nome}
                </Texto>
              </Tocavel>
            ))}
            {cats.length === 0 && <Texto variante="legenda">Registre alguns gastos primeiro.</Texto>}
          </View>
        </Card>
      )}
      <ModalValor
        visivel={escolhendo === 'teto'}
        titulo={mediaSemana ? `Teto da semana (você costuma gastar ${dinheiro(mediaSemana)})` : 'Teto da semana'}
        textoSalvar="Começar"
        onSalvar={(v) => comecar('teto', String(v))}
        onFechar={() => setEscolhendo(null)}
      />

      {historico.length > 0 && (
        <>
          <TituloSecao texto="Histórico" />
          <Card style={{ paddingVertical: 4 }}>
            {historico.map((d, k) => (
              <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: k ? 1 : 0, borderColor: c.borda }}>
                <Icone nome={d.status === 'ganhou' ? 'trophy' : d.status === 'perdeu' ? 'close-circle-outline' : 'flag-off-outline'} size={20} color={d.status === 'ganhou' ? '#F5C542' : c.textoSec} />
                <Texto variante="forte" style={{ flex: 1 }} numberOfLines={1}>
                  {modelo(d.tipo).titulo}
                </Texto>
                <Texto variante="legenda">{formatarData(d.inicio)}</Texto>
              </View>
            ))}
          </Card>
        </>
      )}
    </ScrollView>
  );
}

export default comTransicao(TelaDesafios);
