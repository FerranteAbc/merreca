import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ItemTransacao } from '../components/ItemTransacao';
import { Texto } from '../components/Texto';
import { mostrarToast } from '../components/Toast';
import { BarraProgresso, Botao, Card, Icone, IconeCirculo, TituloSecao } from '../components/ui';
import { listarTransacoesDoEvento, type Transacao } from '../db/banco';
import { definirEventoAtivo, excluirEvento, gastosDoEventoPorCategoria, obterEvento, situacaoDaViagem, type Evento } from '../db/eventos';
import { espaco, useDinheiro, useTema } from '../tema';
import { dataISO, formatarData } from '../utils/formato';
import { useFocoEDados } from '../utils/recarregar';
import { EditorEvento } from '../components/EditorEvento';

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
    Alert.alert('Excluir evento?', 'Os lançamentos continuam no app, só perdem a marcação deste evento.', [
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

      {/* Orçamento e datas da viagem */}
      {(evento.orcamento_centavos || evento.data_inicio) && (
        <Card indice={1}>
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
