import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { BarraProgresso, Botao, EstadoVazio, IconeCirculo } from '../components/ui';
import { EditorEvento } from '../components/EditorEvento';
import { listarEventos, type Evento } from '../db/eventos';
import { espaco, raio, useDinheiro, useTema } from '../tema';
import { dataISO, formatarData } from '../utils/formato';
import { useFocoEDados } from '../utils/recarregar';

import { comTransicao } from '../components/DepoisDaTransicao';
function TelaEventos() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const dinheiro = useDinheiro();
  const insets = useSafeAreaInsets();
  const { novo } = useLocalSearchParams<{ novo?: string }>();
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [criando, setCriando] = useState(novo === '1');

  const carregar = useCallback(() => {
    listarEventos(db).then(setEventos);
  }, [db]);
  useFocoEDados(carregar);

  const cartao = (e: Evento, i: number) => (
    <Animated.View key={e.id} entering={FadeInDown.delay(Math.min(i, 8) * 50).duration(300)}>
      <Tocavel
        escala={0.98}
        onPress={() => router.push({ pathname: '/evento', params: { id: String(e.id) } })}
        style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md, padding: espaco.md, borderRadius: raio.lg, backgroundColor: c.card, marginBottom: 10, opacity: e.ativo ? 1 : 0.7 }}
      >
        <IconeCirculo icone={e.icone} cor={e.cor} tamanho={48} />
        <View style={{ flex: 1 }}>
          <Texto variante="forte" numberOfLines={1}>
            {e.nome}
          </Texto>
          <Texto variante="legenda" style={{ marginTop: 2 }}>
            {e.data_inicio && dataISO(new Date()) < e.data_inicio
              ? `Começa em ${formatarData(e.data_inicio)}`
              : e.qtd
                ? `${e.qtd} ${e.qtd === 1 ? 'lançamento' : 'lançamentos'}${e.inicio ? ` · ${formatarData(e.inicio)}${e.fim && e.fim !== e.inicio ? ` a ${formatarData(e.fim)}` : ''}` : ''}`
                : 'Nenhum lançamento ainda'}
          </Texto>
          {!!e.orcamento_centavos && (
            <View style={{ marginTop: 6 }}>
              <BarraProgresso valor={e.total} maximo={e.orcamento_centavos} cor={e.total > e.orcamento_centavos ? c.despesa : e.cor} altura={5} />
            </View>
          )}
        </View>
        <Texto variante="forte">{dinheiro(e.total)}</Texto>
      </Tocavel>
    </Animated.View>
  );

  const ativos = eventos.filter((e) => e.ativo);
  const encerrados = eventos.filter((e) => !e.ativo);

  return (
    <View style={{ flex: 1, backgroundColor: c.fundo }}>
      <ScrollView contentContainerStyle={{ padding: espaco.md, paddingBottom: insets.bottom + 120 }}>
        {eventos.length === 0 ? (
          <EstadoVazio icone="airplane" titulo="Nenhuma viagem ainda" texto="Crie uma viagem ou evento (aniversário, reforma), defina um orçamento e as datas, e marque os gastos nele ao registrar. Aqui aparece quanto custou e quanto ainda dá para gastar por dia." />
        ) : (
          <>
            {ativos.map(cartao)}
            {encerrados.length > 0 && (
              <Texto variante="rotulo" style={{ marginTop: espaco.md, marginBottom: espaco.sm }}>
                ENCERRADOS
              </Texto>
            )}
            {encerrados.map((e, i) => cartao(e, i + ativos.length))}
          </>
        )}
      </ScrollView>
      <View style={{ position: 'absolute', left: espaco.md, right: espaco.md, bottom: insets.bottom + espaco.md }}>
        <Botao texto="Nova viagem ou evento" icone="plus" onPress={() => setCriando(true)} />
      </View>
      <EditorEvento
        visivel={criando}
        onFechar={(id) => {
          setCriando(false);
          carregar();
          // veio da tela de transação: volta para ela já com o evento criado
          if (id && novo === '1') router.back();
        }}
      />
    </View>
  );
}

export default comTransicao(TelaEventos, { cabecalho: true });
