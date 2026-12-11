import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ItemTransacao } from '../components/ItemTransacao';
import { Texto } from '../components/Texto';
import { mostrarToast } from '../components/Toast';
import { BarraProgresso, Botao, Card, Icone, IconeCirculo, ModalValor, TituloSecao } from '../components/ui';
import { Tocavel } from '../components/Tocavel';
import { listarTransacoesDoEvento, type Transacao } from '../db/banco';
import { definirEventoAtivo, excluirEvento, guardarParaEvento, gastosDoEventoPorCategoria, obterEvento, situacaoDaViagem, type Evento } from '../db/eventos';
import { espaco, raio, useDinheiro, useTema } from '../tema';
import { dataISO, formatarData } from '../utils/formato';
import { useFocoEDados } from '../utils/recarregar';
import { EditorEvento } from '../components/EditorEvento';
import { avisar } from '../components/Aviso';

export default function TelaEvento() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const dinheiro = useDinheiro();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [evento, setEvento] = useState<Evento | null>(null);
  const [porCategoria, setPorCategoria] = useState<{ id: number; nome: string; icone: string; cor: string; total: number }[]>([]);
  const [lista, setLista] = useState<Transacao[]>([]);
  const [editando, setEditando] = useState(false);
  const [movendo, setMovendo] = useState<'guardar' | 'retirar' | null>(null);

  const carregar = useCallback(() => {
    (async () => {
      const e = await obterEvento(db, Number(id));
      if (!e) return router.back();
      setEvento(e);
      setPorCategoria(await gastosDoEventoPorCategoria(db, e.id));
      setLista(await listarTransacoesDoEvento(db, e.id));
    })();
  }, [db, id]);
  useFocoEDados(carregar);

  if (!evento) return <View style={{ flex: 1, backgroundColor: c.fundo }} />;
  const sit = situacaoDaViagem(evento, dataISO(new Date()));
  const dias = evento.inicio && evento.fim ? Math.round((new Date(evento.fim).getTime() - new Date(evento.inicio).getTime()) / 86_400_000) + 1 : 0;

  function excluir() {
    avisar('Excluir evento?', 'Os lançamentos continuam no app, só perdem a marcação deste evento.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          await excluirEvento(db, evento!.id);
          mostrarToast('Evento excluído');
          router.back();
        },
      },
    ]);
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.fundo }} contentContainerStyle={{ padding: espaco.md, paddingBottom: insets.bottom + 40 }}>
      <Stack.Screen options={{ title: evento.nome }} />
      <Card style={{ alignItems: 'center', paddingVertical: espaco.lg }}>
        <IconeCirculo icone={evento.icone} cor={evento.cor} tamanho={64} />
        <Texto variante="legenda" style={{ marginTop: espaco.md }}>
          Total gasto
        </Texto>
        <Texto variante="destaque" style={{ fontSize: 38, lineHeight: 44 }}>
          {dinheiro(evento.total)}
        </Texto>
        <Texto variante="rotulo" style={{ marginTop: 4 }}>
          {evento.qtd} {evento.qtd === 1 ? 'lançamento' : 'lançamentos'}
          {evento.inicio ? ` · ${formatarData(evento.inicio)}${dias > 1 ? ` a ${formatarData(evento.fim!)} (${dias} dias)` : ''}` : ''}
        </Texto>
        {dias > 1 && evento.total > 0 && (
          <Texto variante="rotulo" style={{ marginTop: 2 }}>
            Média de {dinheiro(Math.round(evento.total / dias))} por dia
          </Texto>
        )}
      </Card>

      {/* Dinheiro guardado para a viagem */}
      <Card indice={1}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <IconeCirculo icone="piggy-bank-outline" cor={evento.cor} suave tamanho={40} />
          <View style={{ flex: 1 }}>
            <Texto variante="legenda">Guardado para a viagem</Texto>
            <Texto variante="subtitulo">{dinheiro(evento.guardado)}</Texto>
          </View>
          {!!evento.orcamento_centavos && (
            <Texto variante="rotulo">{Math.min(100, Math.round((evento.guardado / evento.orcamento_centavos) * 100))}% do orçamento</Texto>
          )}
        </View>
        {!!evento.orcamento_centavos && (
          <View style={{ marginTop: espaco.sm }}>
            <BarraProgresso valor={Math.max(0, evento.guardado)} maximo={evento.orcamento_centavos} cor={evento.cor} altura={8} />
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: espaco.sm, marginTop: espaco.md }}>
          {(['guardar', 'retirar'] as const).map((op) => (
            <Tocavel
              key={op}
              vibrar
              onPress={() => setMovendo(op)}
              style={{ flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: raio.total, backgroundColor: op === 'guardar' ? c.destaque : c.cardElevado }}
            >
              <Icone nome={op === 'guardar' ? 'plus' : 'minus'} size={18} color={op === 'guardar' ? c.sobreDestaque : c.texto} />
              <Texto variante="forte" cor={op === 'guardar' ? c.sobreDestaque : c.texto}>
                {op === 'guardar' ? 'Guardar' : 'Retirar'}
              </Texto>
            </Tocavel>
          ))}
        </View>
        <Texto variante="legenda" style={{ marginTop: espaco.sm }}>
          Dica: no Assistente, escreva &quot;guardei 50 para a {evento.nome.toLowerCase()}&quot; ou &quot;uber 30 na {evento.nome.toLowerCase()}&quot;.
        </Texto>
      </Card>

      {/* Orçamento e datas da viagem */}
      {(evento.orcamento_centavos || evento.data_inicio) && (
        <Card indice={2}>
          {sit.fase === 'antes' && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: evento.orcamento_centavos ? espaco.md : 0 }}>
              <Icone nome="airplane-takeoff" size={24} color={evento.cor} />
              <Texto variante="forte" style={{ flex: 1 }}>
                {sit.faltamDias === 1 ? 'Falta 1 dia' : `Faltam ${sit.faltamDias} dias`} para {formatarData(evento.data_inicio!)}
              </Texto>
            </View>
          )}
          {sit.fase === 'durante' && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: evento.orcamento_centavos ? espaco.md : 0 }}>
              <Icone nome="map-marker-radius-outline" size={24} color={evento.cor} />
              <Texto variante="forte" style={{ flex: 1 }}>
                Acontecendo agora · {sit.diasRestantes === 1 ? 'último dia' : `${sit.diasRestantes} dias restantes`}
              </Texto>
            </View>
          )}
          {!!evento.orcamento_centavos && (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                <Texto variante="rotulo">Orçamento {dinheiro(evento.orcamento_centavos)}</Texto>
                <Texto variante="rotulo" cor={sit.restaOrcamento! < 0 ? c.despesa : c.texto}>
                  {sit.restaOrcamento! < 0 ? `${dinheiro(-sit.restaOrcamento!)} acima` : `Restam ${dinheiro(sit.restaOrcamento!)}`}
                </Texto>
              </View>
              <BarraProgresso valor={evento.total} maximo={evento.orcamento_centavos} cor={evento.total > evento.orcamento_centavos ? c.despesa : evento.cor} altura={10} />
              {sit.porDia !== null && (
                <Texto variante="rotulo" style={{ marginTop: espaco.sm }}>
                  Dá para gastar {dinheiro(sit.porDia)} por dia até a volta.
                </Texto>
              )}
            </>
          )}
        </Card>
      )}

      {porCategoria.length > 0 && (
        <>
          <TituloSecao texto="Por categoria" />
          <Card indice={1}>
            {porCategoria.map((x, i) => (
              <Animated.View key={x.id} entering={FadeInDown.delay(i * 40).duration(260)} style={{ marginTop: i ? espaco.md : 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                  <IconeCirculo icone={x.icone} cor={x.cor} suave tamanho={30} />
                  <Texto variante="forte" style={{ flex: 1 }}>
                    {x.nome}
                  </Texto>
                  <Texto variante="forte">{dinheiro(x.total)}</Texto>
                </View>
                <BarraProgresso valor={x.total} maximo={evento.total || 1} cor={x.cor} altura={6} />
              </Animated.View>
            ))}
          </Card>
        </>
      )}

      <TituloSecao texto="Lançamentos" />
      <Card indice={2}>
        {lista.length === 0 ? (
          <Texto variante="corpo" sec>
            Ao registrar um gasto, escolha este evento em &quot;Evento&quot; para ele aparecer aqui.
          </Texto>
        ) : (
          lista.map((t) => <ItemTransacao key={t.id} t={t} detalheExtra={formatarData(t.data)} />)
        )}
      </Card>

      <Botao texto="Editar nome, orçamento e datas" icone="pencil-outline" variante="secundario" onPress={() => setEditando(true)} />
      <Botao
        texto={evento.ativo ? 'Encerrar evento' : 'Reabrir evento'}
        icone={evento.ativo ? 'flag-checkered' : 'flag-outline'}
        variante="secundario"
        onPress={async () => {
          await definirEventoAtivo(db, evento.id, !evento.ativo);
          mostrarToast(evento.ativo ? 'Evento encerrado: some da lista ao registrar' : 'Evento reaberto');
          carregar();
        }}
      />
      <Botao texto="Excluir evento" icone="trash-can-outline" variante="perigo" onPress={excluir} />

      <ModalValor
        visivel={movendo !== null}
        titulo={movendo === 'guardar' ? `Guardar para ${evento.nome}` : `Retirar de ${evento.nome}`}
        textoSalvar={movendo === 'guardar' ? 'Guardar' : 'Retirar'}
        onFechar={() => setMovendo(null)}
        onSalvar={async (v) => {
          await guardarParaEvento(db, evento.id, movendo === 'retirar' ? -v : v, dataISO(new Date()));
          mostrarToast(movendo === 'guardar' ? 'Guardado para a viagem' : 'Retirado da viagem');
          setMovendo(null);
          carregar();
        }}
      />

      <EditorEvento
        visivel={editando}
        evento={evento}
        onFechar={() => {
          setEditando(false);
          carregar();
        }}
      />
    </ScrollView>
  );
}
