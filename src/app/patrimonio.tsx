import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EditorPatrimonio } from '../components/EditorPatrimonio';
import { GraficoLinha } from '../components/GraficoLinha';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { Botao, BotaoCirculo, Card, Icone, IconeCirculo, TituloSecao } from '../components/ui';
import {
  historicoPatrimonio,
  listarItens,
  registrarFotoDoMes,
  resumoPatrimonio,
  ROTULO_TIPO,
  type ItemPatrimonio,
  type ResumoPatrimonio,
  type TipoItem,
} from '../db/patrimonio';
import { espaco, fonte, raio, useDinheiro, useTema } from '../tema';
import { formatarData } from '../utils/formato';
import { useFocoEDados } from '../utils/recarregar';

import { comTransicao } from '../components/DepoisDaTransicao';
const mesCurto = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');

function TelaPatrimonio() {
  const db = useSQLiteContext();
  const { c, ocultarValores, setOcultarValores } = useTema();
  const dinheiro = useDinheiro();
  const insets = useSafeAreaInsets();
  const [r, setR] = useState<ResumoPatrimonio | null>(null);
  const [itens, setItens] = useState<ItemPatrimonio[]>([]);
  const [hist, setHist] = useState<{ mes: string; total_centavos: number }[]>([]);
  const [editando, setEditando] = useState<{ item?: ItemPatrimonio; tipo?: TipoItem } | null>(null);

  const carregar = useCallback(() => {
    (async () => {
      const res = await resumoPatrimonio(db);
      await registrarFotoDoMes(db, res.liquido);
      setR(res);
      setItens(await listarItens(db));
      setHist(await historicoPatrimonio(db, 12));
    })();
  }, [db]);
  useFocoEDados(carregar);

  if (!r) return <View style={{ flex: 1, backgroundColor: c.fundo }} />;

  const variacao = hist.length > 1 ? hist[hist.length - 1].total_centavos - hist[hist.length - 2].total_centavos : null;
  const sinal = (v: number) => (v < 0 ? '− ' : '');

  // linhas automáticas (vêm do próprio app)
  const automaticos = [
    { nome: 'Saldo das contas', valor: r.contas, icone: 'wallet-outline', cor: '#4F9DFF', rota: '/contas', passivo: r.contas < 0 },
    { nome: 'Caixinhas', valor: r.caixinhas, icone: 'piggy-bank-outline', cor: '#22B585', rota: '/orcamentos?aba=caixinhas', passivo: false },
    { nome: 'Quem te deve', valor: r.aReceber, icone: 'account-cash-outline', cor: '#14B8A6', rota: '/dividas', passivo: false },
    { nome: 'Faturas dos cartões', valor: r.faturas, icone: 'credit-card-outline', cor: '#F05252', rota: '/contas', passivo: true },
  ].filter((x) => x.valor !== 0);

  const grupo = (tipo: TipoItem, i0: number) => {
    const lista = itens.filter((x) => x.tipo === tipo);
    const total = tipo === 'investimento' ? r.investimentos : tipo === 'bem' ? r.bens : r.dividas;
    return (
      <View key={tipo}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <TituloSecao texto={ROTULO_TIPO[tipo]} />
          <Texto variante="forte" cor={tipo === 'divida' ? c.despesa : c.texto} style={{ marginTop: espaco.md }}>
            {tipo === 'divida' && total ? '− ' : ''}
            {dinheiro(total)}
          </Texto>
        </View>
        <Card indice={i0}>
          {lista.map((it, i) => (
            <Tocavel key={it.id} escala={0.98} onPress={() => setEditando({ item: it })} style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: c.borda }}>
              <IconeCirculo icone={it.icone} cor={it.cor} suave />
              <View style={{ flex: 1 }}>
                <Texto variante="forte" numberOfLines={1}>
                  {it.nome}
                </Texto>
                <Texto variante="legenda">
                  {it.taxa_anual ? `${String(it.taxa_anual).replace('.', ',')}% ao ano · ` : ''}atualizado {formatarData(it.atualizado_em)}
                </Texto>
              </View>
              <Texto variante="forte" cor={tipo === 'divida' ? c.despesa : c.texto}>
                {dinheiro(it.valor_centavos)}
              </Texto>
            </Tocavel>
          ))}
          <Tocavel onPress={() => setEditando({ tipo })} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderTopWidth: lista.length ? 1 : 0, borderColor: c.borda }}>
            <Icone nome="plus-circle-outline" size={22} color={c.primaria} />
            <Texto variante="forte" cor={c.primaria}>
              {tipo === 'investimento' ? 'Adicionar investimento' : tipo === 'bem' ? 'Adicionar bem (carro, imóvel...)' : 'Adicionar dívida (financiamento, empréstimo)'}
            </Texto>
          </Tocavel>
        </Card>
      </View>
    );
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.fundo }} contentContainerStyle={{ padding: espaco.md, paddingTop: insets.top + espaco.sm, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <BotaoCirculo icone="chevron-left" rotulo="Voltar" onPress={() => router.back()} />
        <BotaoCirculo icone={ocultarValores ? 'eye-off-outline' : 'eye-outline'} onPress={() => setOcultarValores(!ocultarValores)} />
      </View>
      <Animated.View entering={FadeInDown.duration(320)} style={{ marginTop: espaco.lg }}>
        <Texto variante="destaque" style={{ fontSize: 40, lineHeight: 46 }}>
          Patrimônio
        </Texto>
        <Texto variante="rotulo" style={{ marginTop: 4 }}>
          Tudo o que você tem, menos tudo o que deve
        </Texto>
      </Animated.View>

      {/* Patrimônio líquido */}
      <Animated.View entering={FadeInDown.delay(80).duration(320)} style={{ marginTop: espaco.md, borderRadius: raio.lg, overflow: 'hidden' }}>
        <LinearGradient colors={[c.primariaEscura, c.primaria]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: espaco.lg }}>
          <Texto variante="rotulo" cor="rgba(255,255,255,0.8)">
            Patrimônio líquido
          </Texto>
          <Texto variante="destaque" cor="#fff" style={{ fontSize: 36, lineHeight: 42, marginTop: 4 }} numberOfLines={1} adjustsFontSizeToFit>
            {sinal(r.liquido)}
            {dinheiro(Math.abs(r.liquido))}
          </Texto>
          {variacao !== null && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
              <Icone nome={variacao >= 0 ? 'arrow-top-right' : 'arrow-bottom-right'} size={16} color="#fff" />
              <Texto variante="rotulo" cor="#fff">
                {sinal(variacao)}
                {dinheiro(Math.abs(variacao))} desde o mês passado
              </Texto>
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: espaco.sm, marginTop: espaco.md }}>
            {[
              { rotulo: 'Você tem', valor: r.ativos },
              { rotulo: 'Você deve', valor: r.passivos },
            ].map((x) => (
              <View key={x.rotulo} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: raio.md, padding: 10 }}>
                <Texto variante="legenda" cor="rgba(255,255,255,0.8)">
                  {x.rotulo}
                </Texto>
                <Texto variante="forte" cor="#fff" numberOfLines={1} adjustsFontSizeToFit>
                  {dinheiro(x.valor)}
                </Texto>
              </View>
            ))}
          </View>
        </LinearGradient>
      </Animated.View>

      {/* Evolução */}
      <TituloSecao texto="Evolução" />
      <Card indice={1}>
        <GraficoLinha valores={hist.map((h) => h.total_centavos)} rotulos={hist.map((h) => mesCurto(h.mes))} cor={c.renda} />
        <Texto variante="legenda" style={{ marginTop: espaco.sm }}>
          O app guarda uma foto do patrimônio por mês sempre que você abre esta tela.
        </Texto>
      </Card>

      {/* Do próprio app */}
      {automaticos.length > 0 && (
        <>
          <TituloSecao texto="Calculado pelo app" />
          <Card indice={2}>
            {automaticos.map((a, i) => (
              <Tocavel key={a.nome} escala={0.98} onPress={() => router.push(a.rota as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: c.borda }}>
                <IconeCirculo icone={a.icone} cor={a.cor} suave />
                <Texto variante="forte" style={{ flex: 1 }}>
                  {a.nome}
                </Texto>
                <Texto variante="forte" cor={a.passivo ? c.despesa : c.texto}>
                  {a.passivo ? '− ' : ''}
                  {dinheiro(Math.abs(a.valor))}
                </Texto>
              </Tocavel>
            ))}
          </Card>
        </>
      )}

      {grupo('investimento', 3)}
      {r.investimentos > 0 && r.projecao12m !== r.investimentos && (
        <Animated.View entering={FadeInDown.duration(300)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: espaco.sm, padding: 12, borderRadius: raio.md, backgroundColor: c.renda + '1F' }}>
          <Icone nome="chart-timeline-variant" size={20} color={c.renda} />
          <Texto variante="rotulo" cor={c.texto} style={{ flex: 1 }}>
            Pelas taxas informadas, seus investimentos vão a <Texto variante="rotulo" cor={c.texto} style={{ fontFamily: fonte.negrito }}>{dinheiro(r.projecao12m)}</Texto> em 12 meses, sem novos aportes.
          </Texto>
        </Animated.View>
      )}
      {grupo('bem', 4)}
      {grupo('divida', 5)}

      <Botao texto="Simular investimentos" icone="calculator-variant-outline" variante="secundario" onPress={() => router.push('/simuladores')} />

      <EditorPatrimonio
        visivel={editando !== null}
        item={editando?.item}
        tipoInicial={editando?.tipo}
        onFechar={() => {
          setEditando(null);
          carregar();
        }}
      />
    </ScrollView>
  );
}

export default comTransicao(TelaPatrimonio);
