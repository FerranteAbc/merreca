import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Switch, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { mostrarToast } from '../components/Toast';
import { BotaoCirculo, Card, EstadoVazio, Icone, IconeCirculo, ModalValor, TituloSecao } from '../components/ui';
import { desfazerPagamento, excluirItemAgenda, itensDaAgenda, marcarFeito, pagarItemAgenda, resumoDaAgenda, type ItemAgenda } from '../db/agenda';
import { definirAjuste, obterAjustes } from '../db/banco';
import { useModo } from '../seguranca/modo';
import { espaco, fonte, raio, useDinheiro, useTema } from '../tema';
import { agendasGravaveis, pedirPermissaoAgenda, removerEventosDaAgenda, sincronizarAgenda, type AgendaDoCelular } from '../utils/agendaCelular';
import { dataISO, deslocarMes, mesAtual, nomeDoMes } from '../utils/formato';
import { avisarMudancaDeDados, useFocoEDados } from '../utils/recarregar';
import { reagendarAvisos } from '../utils/notificacoes';

import { comTransicao } from '../components/DepoisDaTransicao';
import { avisar } from '../components/Aviso';
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function diasAte(data: string, hoje: string) {
  const [a, m, d] = data.split('-').map(Number);
  const [x, y, z] = hoje.split('-').map(Number);
  return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(x, y - 1, z)) / 86_400_000);
}

function quando(data: string, hoje: string) {
  const n = diasAte(data, hoje);
  if (n === 0) return 'Hoje';
  if (n === 1) return 'Amanhã';
  if (n === -1) return 'Ontem';
  if (n < 0) return `Há ${-n} dias`;
  if (n < 7) return `Em ${n} dias`;
  const [, m, d] = data.split('-').map(Number);
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}

/** Agenda: boletos, faturas, gastos fixos e viagens num calendário, com o Google Agenda junto. */
function TelaAgenda() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const insets = useSafeAreaInsets();
  const dinheiro = useDinheiro();
  const { disfarce } = useModo();
  const hoje = dataISO(new Date());
  const [mes, setMes] = useState(mesAtual());
  const [dia, setDia] = useState<string | null>(null);
  const [itens, setItens] = useState<ItemAgenda[]>([]);
  const [atrasados, setAtrasados] = useState<ItemAgenda[]>([]);
  const [sinc, setSinc] = useState({ escrever: false, ler: false, agenda: '' as string, nomeAgenda: '' });
  const [escolhendo, setEscolhendo] = useState<AgendaDoCelular[] | null>(null);
  const [pagando, setPagando] = useState<ItemAgenda | null>(null);

  const carregar = useCallback(() => {
    (async () => {
      const [a, m] = mes.split('-').map(Number);
      const fim = dataISO(new Date(a, m, 0));
      setItens(await itensDaAgenda(db, `${mes}-01`, fim));
      // o que venceu nos últimos 60 dias e ainda não foi pago (boleto e lembrete com valor)
      const de = dataISO(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 60));
      const ontem = dataISO(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 1));
      setAtrasados((await itensDaAgenda(db, de, ontem)).filter((i) => !i.pago && i.agendaId && i.valor !== null));
      const aj = await obterAjustes(db);
      setSinc({ escrever: aj.agendaSincronizar === '1', ler: aj.agendaLerCelular === '1', agenda: aj.agendaCalendario ?? '', nomeAgenda: aj.agendaCalendarioNome ?? '' });
    })();
  }, [db, mes]);
  useFocoEDados(carregar);

  const sincronizar = useCallback(async () => {
    reagendarAvisos(db);
    if (disfarce) return;
    const novos = await sincronizarAgenda(db);
    if (novos) mostrarToast(novos === 1 ? '1 conta da sua agenda entrou aqui' : `${novos} contas da sua agenda entraram aqui`);
    if (novos) carregar();
  }, [db, disfarce, carregar]);

  // pontinhos do calendário: as cores dos itens de cada dia
  const porDia = useMemo(() => {
    const m = new Map<string, ItemAgenda[]>();
    for (const i of itens) m.set(i.data, [...(m.get(i.data) ?? []), i]);
    return m;
  }, [itens]);
  const { aPagar, pago } = resumoDaAgenda(itens);
  const lista = dia ? (porDia.get(dia) ?? []) : itens;

  // grade do mês: começa no domingo
  const [ano, mesN] = mes.split('-').map(Number);
  const primeiro = new Date(ano, mesN - 1, 1).getDay();
  const totalDias = new Date(ano, mesN, 0).getDate();
  const casas: (number | null)[] = [...Array(primeiro).fill(null), ...Array.from({ length: totalDias }, (_, k) => k + 1)];
  while (casas.length % 7) casas.push(null);

  async function pagar(i: ItemAgenda, valor?: number) {
    if (!i.agendaId) return;
    if (!valor && i.valor === null) return setPagando(i);
    try {
      const tid = await pagarItemAgenda(db, i.agendaId, valor);
      setPagando(null);
      if (tid) mostrarToast(`${i.titulo} pago. Toque no extrato para ajustar a conta`);
      avisarMudancaDeDados();
      carregar();
      sincronizar();
    } catch (e) {
      avisar('Não deu para lançar', e instanceof Error ? e.message : '');
    }
  }

  async function alternarFeito(i: ItemAgenda) {
    if (!i.agendaId) return;
    await marcarFeito(db, i.agendaId, !i.pago);
    carregar();
    sincronizar();
  }

  function abrir(i: ItemAgenda) {
    if (i.agendaId) router.push({ pathname: '/agenda-item', params: { id: String(i.agendaId) } });
    else if (i.recorrenteId) router.push({ pathname: '/recorrente', params: { id: String(i.recorrenteId) } });
    else if (i.contaId) router.push({ pathname: '/cartao', params: { id: String(i.contaId) } });
    else if (i.eventoId) router.push({ pathname: '/evento', params: { id: String(i.eventoId) } });
  }

  function opcoes(i: ItemAgenda) {
    if (!i.agendaId) return abrir(i);
    const id = i.agendaId;
    avisar(i.titulo, undefined, [
      { text: 'Cancelar', style: 'cancel' },
      ...(i.pago && i.valor !== null
        ? [
            {
              text: 'Desfazer pagamento',
              onPress: async () => {
                await desfazerPagamento(db, id);
                avisarMudancaDeDados();
                carregar();
                sincronizar();
              },
            },
          ]
        : []),
      {
        text: 'Apagar',
        style: 'destructive' as const,
        onPress: async () => {
          await excluirItemAgenda(db, id);
          carregar();
          sincronizar();
        },
      },
    ]);
  }

  // ---- Google Agenda
  async function ligarEscrita(ligar: boolean) {
    if (!ligar) {
      await removerEventosDaAgenda(db).catch(() => {});
      await definirAjuste(db, 'agendaSincronizar', '0');
      mostrarToast('Lembretes tirados da sua agenda');
      return carregar();
    }
    if (!(await pedirPermissaoAgenda())) return avisar('Sem acesso à agenda', 'Permita o acesso à agenda nas configurações do Android para sincronizar.');
    const agendas = await agendasGravaveis();
    if (!agendas.length) return avisar('Nenhuma agenda', 'Adicione sua conta Google no celular (Configurações > Contas) e tente de novo.');
    setEscolhendo(agendas);
  }

  async function escolherAgenda(a: AgendaDoCelular) {
    setEscolhendo(null);
    // trocou de agenda: tira os lembretes da antiga antes
    if (sinc.agenda && sinc.agenda !== a.id) await removerEventosDaAgenda(db).catch(() => {});
    await definirAjuste(db, 'agendaCalendario', a.id);
    await definirAjuste(db, 'agendaCalendarioNome', a.conta || a.titulo);
    await definirAjuste(db, 'agendaSincronizar', '1');
    carregar();
    await sincronizar();
    mostrarToast(a.google ? 'Pronto: seus vencimentos vão para o Google Agenda' : 'Pronto: seus vencimentos vão para a agenda do celular');
  }

  async function ligarLeitura(ligar: boolean) {
    if (ligar && !(await pedirPermissaoAgenda())) return avisar('Sem acesso à agenda', 'Permita o acesso à agenda nas configurações do Android.');
    await definirAjuste(db, 'agendaLerCelular', ligar ? '1' : '0');
    carregar();
    if (ligar) sincronizar();
  }

  const item = (i: ItemAgenda, k: number) => {
    const atrasado = !i.pago && i.data < hoje && i.tipo !== 'viagem';
    const podePagar = !!i.agendaId && !i.pago && (i.tipo === 'boleto' || i.valor !== null);
    const lembreteSimples = i.tipo === 'lembrete' && i.valor === null;
    return (
      <Animated.View key={i.chave} entering={FadeInDown.delay(Math.min(k, 8) * 35).duration(260)} layout={LinearTransition.duration(220)}>
        <Tocavel escala={0.99} onPress={() => abrir(i)} onLongPress={() => opcoes(i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: k ? 1 : 0, borderColor: c.borda, opacity: i.pago ? 0.55 : 1 }}>
          <IconeCirculo icone={i.icone} cor={i.cor} tamanho={40} suave />
          <View style={{ flex: 1 }}>
            <Texto variante="forte" numberOfLines={1} style={{ textDecorationLine: i.pago ? 'line-through' : 'none' }}>
              {i.titulo}
            </Texto>
            <Texto variante="legenda" cor={atrasado ? c.despesa : diasAte(i.data, hoje) <= 1 && !i.pago ? c.alerta : c.textoSec}>
              {i.pago ? (lembreteSimples ? 'Feito' : 'Pago') : `${quando(i.data, hoje)}${atrasado ? ' · atrasado' : ''}`}
              {i.origem === 'calendario' ? ' · da sua agenda' : i.origem === 'notificacao' ? ' · do banco' : ''}
              {i.tipo === 'fixo' && !i.pago ? ' · lança sozinho' : ''}
            </Texto>
          </View>
          {i.valor !== null && <Texto variante="forte">{dinheiro(i.valor)}</Texto>}
          {podePagar && (
            <Tocavel vibrar onPress={() => pagar(i)} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: raio.total, backgroundColor: c.renda + '22' }}>
              <Texto variante="legenda" cor={c.renda} style={{ fontFamily: fonte.negrito }}>
                Paguei
              </Texto>
            </Tocavel>
          )}
          {lembreteSimples && (
            <Tocavel vibrar onPress={() => alternarFeito(i)} hitSlop={8}>
              <Icone nome={i.pago ? 'check-circle' : 'circle-outline'} size={24} color={i.pago ? c.renda : c.textoSec} />
            </Tocavel>
          )}
          {i.pago && !lembreteSimples && <Icone nome="check-circle" size={22} color={c.renda} />}
        </Tocavel>
      </Animated.View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.fundo }}>
      <ScrollView contentContainerStyle={{ padding: espaco.md, paddingTop: insets.top + espaco.sm, paddingBottom: insets.bottom + 110 }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <BotaoCirculo icone="chevron-left" rotulo="Voltar" onPress={() => router.back()} />
          {!disfarce && <BotaoCirculo icone="sync" onPress={sincronizar} />}
        </View>
        <Animated.View entering={FadeInDown.duration(320)} style={{ marginTop: espaco.lg }}>
          <Texto variante="destaque" style={{ fontSize: 40, lineHeight: 46 }}>
            Agenda
          </Texto>
          <Texto variante="rotulo" style={{ marginTop: 4 }}>
            Boletos, faturas e fixos: nada vence de surpresa
          </Texto>
        </Animated.View>

        {/* atrasados */}
        {atrasados.length > 0 && (
          <Animated.View entering={FadeIn.duration(260)}>
            <TituloSecao texto="Ficou para trás" />
            <Card style={{ paddingVertical: 4, borderWidth: 1, borderColor: c.despesa + '55' }}>{atrasados.map(item)}</Card>
          </Animated.View>
        )}

        {/* mês */}
        <Card style={{ marginTop: espaco.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: espaco.sm }}>
            <Tocavel hitSlop={10} onPress={() => (setMes(deslocarMes(mes, -1)), setDia(null))}>
              <Icone nome="chevron-left" size={26} color={c.texto} />
            </Tocavel>
            <Texto variante="subtitulo" style={{ textTransform: 'capitalize' }}>
              {nomeDoMes(mes)}
            </Texto>
            <Tocavel hitSlop={10} onPress={() => (setMes(deslocarMes(mes, 1)), setDia(null))}>
              <Icone nome="chevron-right" size={26} color={c.texto} />
            </Tocavel>
          </View>
          <View style={{ flexDirection: 'row' }}>
            {SEMANA.map((s, k) => (
              <Texto key={k} variante="legenda" style={{ flex: 1, textAlign: 'center', marginBottom: 4 }}>
                {s}
              </Texto>
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {casas.map((d, k) => {
              if (!d) return <View key={`v${k}`} style={{ width: `${100 / 7}%`, height: 48 }} />;
              const data = `${mes}-${String(d).padStart(2, '0')}`;
              const doDia = porDia.get(data) ?? [];
              const selecionado = dia === data;
              const ehHoje = data === hoje;
              return (
                <Pressable key={data} onPress={() => setDia(selecionado ? null : data)} style={{ width: `${100 / 7}%`, height: 48, alignItems: 'center', justifyContent: 'center' }}>
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: selecionado ? c.destaque : 'transparent',
                      borderWidth: ehHoje && !selecionado ? 1.5 : 0,
                      borderColor: c.destaque,
                    }}
                  >
                    <Texto variante="forte" cor={selecionado ? c.sobreDestaque : doDia.length ? c.texto : c.textoSec} style={{ fontSize: 14 }}>
                      {d}
                    </Texto>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 2, height: 5, marginTop: 1 }}>
                    {doDia.slice(0, 3).map((x) => (
                      <View key={x.chave} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: x.pago ? c.borda : x.cor }} />
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', gap: espaco.sm, marginTop: espaco.sm }}>
            <View style={{ flex: 1, backgroundColor: c.fundo, borderRadius: raio.md, padding: 12 }}>
              <Texto variante="legenda">A pagar no mês</Texto>
              <Texto variante="subtitulo" cor={aPagar ? c.despesa : c.texto}>
                {dinheiro(aPagar)}
              </Texto>
            </View>
            <View style={{ flex: 1, backgroundColor: c.fundo, borderRadius: raio.md, padding: 12 }}>
              <Texto variante="legenda">Já pago</Texto>
              <Texto variante="subtitulo" cor={c.renda}>
                {dinheiro(pago)}
              </Texto>
            </View>
          </View>
        </Card>

        <TituloSecao texto={dia ? quando(dia, hoje) === 'Hoje' ? 'Hoje' : `Dia ${Number(dia.slice(8))}` : 'No mês'} acao={dia ? { rotulo: 'Ver o mês', onPress: () => setDia(null) } : undefined} />
        {lista.length ? (
          <Card style={{ paddingVertical: 4 }}>{lista.map(item)}</Card>
        ) : (
          <EstadoVazio icone="calendar-blank-outline" titulo={dia ? 'Nada neste dia' : 'Mês tranquilo'} texto="Anote um boleto ou lembrete no botão abaixo. Gastos fixos e faturas aparecem aqui sozinhos." />
        )}

        {/* Google Agenda */}
        {!disfarce && Platform.OS === 'android' && (
          <>
            <TituloSecao texto="Google Agenda" />
            <Card>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <IconeCirculo icone="calendar-sync" cor={c.primaria} suave />
                <View style={{ flex: 1 }}>
                  <Texto variante="forte">Mandar vencimentos para a agenda</Texto>
                  <Texto variante="legenda" style={{ lineHeight: 17 }}>
                    {sinc.escrever ? `Na agenda ${sinc.nomeAgenda}. Aviso na véspera e no dia, às 9h.` : 'Aparece no Google Agenda e em todo lugar que ele sincroniza.'}
                  </Texto>
                </View>
                <Switch value={sinc.escrever} onValueChange={ligarEscrita} trackColor={{ true: c.primaria, false: c.borda }} thumbColor="#fff" />
              </View>
              {sinc.escrever && (
                <Tocavel onPress={() => ligarEscrita(true)} style={{ alignSelf: 'flex-start', marginTop: 8, marginLeft: 52 }}>
                  <Texto variante="legenda" cor={c.primaria} style={{ fontFamily: fonte.negrito }}>
                    Trocar de agenda
                  </Texto>
                </Tocavel>
              )}
              <View style={{ height: 1, backgroundColor: c.borda, marginVertical: espaco.md }} />
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <IconeCirculo icone="calendar-search" cor={c.alerta} suave />
                <View style={{ flex: 1 }}>
                  <Texto variante="forte">Trazer boletos da agenda</Texto>
                  <Texto variante="legenda" style={{ lineHeight: 17 }}>
                    {'Eventos como "Pagar boleto Midway R$ 60" (anotados por você ou por um assistente) entram aqui.'}
                  </Texto>
                </View>
                <Switch value={sinc.ler} onValueChange={ligarLeitura} trackColor={{ true: c.primaria, false: c.borda }} thumbColor="#fff" />
              </View>
            </Card>
          </>
        )}
      </ScrollView>

      <Tocavel
        vibrar
        onPress={() => router.push({ pathname: '/agenda-item', params: { data: dia ?? (mes === hoje.slice(0, 7) ? hoje : `${mes}-01`) } })}
        style={{ position: 'absolute', right: 20, bottom: insets.bottom + 24, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, height: 54, borderRadius: raio.total, backgroundColor: c.destaque }}
      >
        <Icone nome="plus" size={22} color={c.sobreDestaque} />
        <Texto variante="forte" cor={c.sobreDestaque}>
          Anotar
        </Texto>
      </Tocavel>

      {/* escolher em qual agenda gravar */}
      <Modal visible={!!escolhendo} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setEscolhendo(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }} onPress={() => setEscolhendo(null)}>
          <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: espaco.lg, paddingBottom: insets.bottom + espaco.lg, maxHeight: '75%' }}>
            <Texto variante="titulo">Em qual agenda?</Texto>
            <Texto variante="corpo" cor={c.textoSec} style={{ marginTop: 6 }}>
              Escolha a da sua conta Google para ver no Google Agenda.
            </Texto>
            <ScrollView style={{ marginTop: espaco.md }}>
              {escolhendo?.map((a) => (
                <Tocavel key={a.id} vibrar onPress={() => escolherAgenda(a)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 12, borderTopWidth: 1, borderColor: c.borda }}>
                  <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: a.cor ?? c.primaria }} />
                  <View style={{ flex: 1 }}>
                    <Texto variante="forte" numberOfLines={1}>
                      {a.titulo}
                    </Texto>
                    <Texto variante="legenda" numberOfLines={1}>
                      {a.conta}
                      {a.google ? ' · Google' : ''}
                    </Texto>
                  </View>
                  {a.google && <Icone nome="check-decagram-outline" size={20} color={c.renda} />}
                </Tocavel>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <ModalValor visivel={!!pagando} titulo={`Quanto pagou em ${pagando?.titulo ?? ''}?`} onFechar={() => setPagando(null)} onSalvar={(v) => pagando && pagar(pagando, v)} textoSalvar="Lançar" />
    </View>
  );
}

export default comTransicao(TelaAgenda);
