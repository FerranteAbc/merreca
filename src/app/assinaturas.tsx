import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { comTransicao } from '../components/DepoisDaTransicao';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { mostrarToast } from '../components/Toast';
import { BotaoCirculo, Card, EstadoVazio, Icone, IconeCirculo } from '../components/ui';
import { detectarAssinaturas, ignorarAssinatura, type Assinatura } from '../db/assinaturas';
import { listarContas } from '../db/banco';
import { salvarRecorrente } from '../db/extras';
import { espaco, fonte, raio, useDinheiro, useTema } from '../tema';
import { avisarMudancaDeDados, useFocoEDados } from '../utils/recarregar';

/** Gastos que se repetem todo mês e ainda não são fixos: vira fixo com um toque. */
function TelaAssinaturas() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const insets = useSafeAreaInsets();
  const dinheiro = useDinheiro();
  const [lista, setLista] = useState<Assinatura[] | null>(null);

  useFocoEDados(
    useCallback(() => {
      detectarAssinaturas(db).then(setLista);
    }, [db]),
  );

  const porAno = (lista ?? []).reduce((s, a) => s + a.porAno, 0);

  async function virarFixo(a: Assinatura) {
    const contas = await listarContas(db);
    const conta = a.contaId ?? contas[0]?.id;
    if (!conta) return;
    // se já pagou este mês, não lança de novo agora
    const mes = new Date().toISOString().slice(0, 7);
    const jaPago = !!(await db.getFirstAsync(
      "SELECT 1 FROM transacoes WHERE tipo = 'despesa' AND substr(data, 1, 7) = ? AND valor_centavos BETWEEN ? AND ? AND (servico_id = ? OR comentario = ?)",
      [mes, Math.round(a.valorMedio * 0.85), Math.round(a.valorMedio * 1.15), a.servicoId ?? -1, a.nome],
    ));
    await salvarRecorrente(db, { tipo: 'despesa', valorCentavos: a.valorMedio, categoriaId: a.categoriaId, servicoId: a.servicoId, contaId: conta, dia: a.dia, descricao: a.nome, ativa: true, jaPagoEsteMes: jaPago });
    mostrarToast(`${a.nome} virou gasto fixo`);
    avisarMudancaDeDados();
    setLista((l) => (l ?? []).filter((x) => x.chave !== a.chave));
  }

  async function ignorar(a: Assinatura) {
    await ignorarAssinatura(db, a.chave);
    setLista((l) => (l ?? []).filter((x) => x.chave !== a.chave));
  }

  return (
    <ScrollView contentContainerStyle={{ padding: espaco.md, paddingTop: insets.top + espaco.sm, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
      <BotaoCirculo icone="chevron-left" rotulo="Voltar" onPress={() => router.back()} />
      <Texto variante="destaque" style={{ fontSize: 34, marginTop: espaco.lg }}>
        Assinaturas
      </Texto>
      <Texto variante="rotulo" style={{ marginTop: 4 }}>
        O que se repete todo mês e ainda não está nos gastos fixos
      </Texto>

      {lista && lista.length > 0 && (
        <Card style={{ marginTop: espaco.md, backgroundColor: c.despesa + '14' }}>
          <Texto variante="legenda">Juntas, custam por ano</Texto>
          <Texto variante="titulo" cor={c.despesa} style={{ marginTop: 2 }}>
            {dinheiro(porAno)}
          </Texto>
          <Texto variante="legenda" style={{ marginTop: 4 }}>
            Vale olhar se todas ainda fazem sentido.
          </Texto>
        </Card>
      )}

      {lista && lista.length === 0 && (
        <EstadoVazio icone="repeat-off" titulo="Nada repetido por aqui" texto="Quando um gasto aparecer em 3 meses com valor parecido (streaming, academia, app...), ele vem para cá." />
      )}

      {lista?.map((a, i) => (
        <Animated.View key={a.chave} entering={FadeInDown.delay(i * 50).duration(280)} layout={LinearTransition.duration(220)}>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconeCirculo icone="repeat" cor={c.primaria} suave tamanho={44} />
              <View style={{ flex: 1 }}>
                <Texto variante="forte" numberOfLines={1}>
                  {a.nome}
                </Texto>
                <Texto variante="legenda">
                  {a.meses} meses seguidos · por volta do dia {a.dia}
                </Texto>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Texto variante="forte">{dinheiro(a.valorMedio)}</Texto>
                <Texto variante="legenda" cor={c.despesa}>
                  {dinheiro(a.porAno)}/ano
                </Texto>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <Tocavel vibrar onPress={() => virarFixo(a)} style={{ flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: raio.total, backgroundColor: c.destaque }}>
                <Icone nome="calendar-refresh-outline" size={16} color={c.sobreDestaque} />
                <Texto variante="rotulo" cor={c.sobreDestaque} style={{ fontFamily: fonte.negrito }}>
                  Virar gasto fixo
                </Texto>
              </Tocavel>
              <Tocavel onPress={() => ignorar(a)} style={{ paddingHorizontal: 16, justifyContent: 'center', borderRadius: raio.total, backgroundColor: c.cardElevado }}>
                <Texto variante="rotulo" cor={c.texto} style={{ fontFamily: fonte.negrito }}>
                  Não é
                </Texto>
              </Tocavel>
            </View>
          </Card>
        </Animated.View>
      ))}
    </ScrollView>
  );
}

export default comTransicao(TelaAssinaturas);
