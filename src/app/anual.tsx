import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Texto } from '../components/Texto';
import { BarraProgresso, BotaoCirculo, Card, EstadoVazio, Icone, IconeCirculo, TituloSecao } from '../components/ui';
import { visaoAnual } from '../db/evolucao';
import { espaco, fonte, raio, useDinheiro, useTema } from '../tema';
import { useFocoEDados } from '../utils/recarregar';

import { comTransicao } from '../components/DepoisDaTransicao';
type Dados = Awaited<ReturnType<typeof visaoAnual>>;

const nomeMes = (m: string, forma: 'short' | 'long' = 'short') =>
  new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).toLocaleDateString('pt-BR', { month: forma }).replace('.', '');

function TelaAnual() {
  const db = useSQLiteContext();
  const { c, ocultarValores, setOcultarValores } = useTema();
  const dinheiro = useDinheiro();
  const insets = useSafeAreaInsets();
  const anoAtual = new Date().getFullYear();
  const [ano, setAno] = useState(anoAtual);
  const [d, setD] = useState<Dados | null>(null);
  const [sel, setSel] = useState<string | null>(null);

  useFocoEDados(
    useCallback(() => {
      visaoAnual(db, ano).then(setD);
    }, [db, ano]),
  );

  const trocarAno = (delta: number) => {
    Haptics.selectionAsync();
    setAno((a) => a + delta);
    setSel(null);
  };

  const maior = d ? Math.max(1, ...d.meses.map((m) => Math.max(m.renda, m.despesa))) : 1;
  const mesSel = d?.meses.find((m) => m.mes === sel);
  const valorComSinal = (v: number) => (v < 0 ? '− ' : '') + dinheiro(Math.abs(v));

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.fundo }} contentContainerStyle={{ padding: espaco.md, paddingTop: insets.top + espaco.sm, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <BotaoCirculo icone="chevron-left" rotulo="Voltar" onPress={() => router.back()} />
        <BotaoCirculo icone={ocultarValores ? 'eye-off-outline' : 'eye-outline'} onPress={() => setOcultarValores(!ocultarValores)} />
      </View>
      <Animated.View entering={FadeInDown.duration(320)} style={{ marginTop: espaco.lg, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <View>
          <Texto variante="destaque" style={{ fontSize: 40, lineHeight: 46 }}>
            Visão anual
          </Texto>
          <Texto variante="rotulo" style={{ marginTop: 4 }}>
            O ano inteiro, mês a mês
          </Texto>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.card, borderRadius: raio.total, padding: 4 }}>
          <Pressable onPress={() => trocarAno(-1)} hitSlop={8} style={{ padding: 6 }} accessibilityLabel="Ano anterior">
            <Icone nome="chevron-left" size={20} color={c.texto} />
          </Pressable>
          <Texto variante="forte">{ano}</Texto>
          <Pressable onPress={() => ano < anoAtual && trocarAno(1)} hitSlop={8} style={{ padding: 6, opacity: ano < anoAtual ? 1 : 0.3 }} accessibilityLabel="Próximo ano">
            <Icone nome="chevron-right" size={20} color={c.texto} />
          </Pressable>
        </View>
      </Animated.View>

      {!d ? null : d.mesesComDados === 0 ? (
        <EstadoVazio icone="calendar-blank-outline" titulo={`Nada em ${ano}`} texto="Os meses aparecem aqui conforme você registra entradas e gastos." />
      ) : (
        <Animated.View key={ano} entering={FadeIn.duration(250)}>
          {/* Totais do ano */}
          <View style={{ flexDirection: 'row', gap: espaco.sm, marginTop: espaco.md }}>
            {[
              { rotulo: 'Entrou', valor: d.renda, cor: c.renda },
              { rotulo: 'Saiu', valor: d.despesa, cor: c.despesa },
              { rotulo: 'Sobrou', valor: d.renda - d.despesa, cor: d.renda - d.despesa >= 0 ? c.texto : c.despesa },
            ].map((x) => (
              <View key={x.rotulo} style={{ flex: 1, backgroundColor: c.card, borderRadius: raio.lg, padding: 12 }}>
                <Texto variante="legenda">{x.rotulo}</Texto>
                <Texto variante="forte" cor={x.cor} numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: 2 }}>
                  {valorComSinal(x.valor)}
                </Texto>
              </View>
            ))}
          </View>

          {/* Barras dos 12 meses */}
          <Card indice={1}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 150 }}>
              {d.meses.map((m) => {
                const ativo = m.mes === sel;
                return (
                  <Pressable
                    key={m.mes}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setSel(ativo ? null : m.mes);
                    }}
                    style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%', opacity: sel && !ativo ? 0.45 : 1 }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 124 }}>
                      <View style={{ width: 6, height: Math.max(2, (124 * m.renda) / maior), borderRadius: 3, backgroundColor: c.renda }} />
                      <View style={{ width: 6, height: Math.max(2, (124 * m.despesa) / maior), borderRadius: 3, backgroundColor: c.despesa }} />
                    </View>
                    <Texto variante="legenda" cor={ativo ? c.texto : c.textoSec} style={{ fontSize: 10, marginTop: 6, fontFamily: ativo ? fonte.negrito : fonte.medio }}>
                      {nomeMes(m.mes).slice(0, 3)}
                    </Texto>
                  </Pressable>
                );
              })}
            </View>
            {mesSel ? (
              <Animated.View key={mesSel.mes} entering={FadeIn.duration(200)} style={{ marginTop: espaco.md, flexDirection: 'row', justifyContent: 'space-between' }}>
                <Texto variante="forte" style={{ textTransform: 'capitalize' }}>
                  {nomeMes(mesSel.mes, 'long')}
                </Texto>
                <Texto variante="rotulo" cor={c.texto}>
                  +{dinheiro(mesSel.renda)} · −{dinheiro(mesSel.despesa)} · {valorComSinal(mesSel.renda - mesSel.despesa)}
                </Texto>
              </Animated.View>
            ) : (
              <Texto variante="legenda" style={{ marginTop: espaco.md }}>
                Toque num mês para ver os números.
              </Texto>
            )}
          </Card>

          {/* Destaques */}
          <TituloSecao texto="Destaques do ano" />
          <View style={{ gap: espaco.sm }}>
            {[
              d.melhor && { icone: 'trophy-outline', cor: c.renda, titulo: `Melhor mês: ${nomeMes(d.melhor.mes, 'long')}`, texto: `Sobrou ${valorComSinal(d.melhor.renda - d.melhor.despesa)}` },
              d.pior && { icone: 'alert-outline', cor: c.despesa, titulo: `Mês mais apertado: ${nomeMes(d.pior.mes, 'long')}`, texto: `Sobrou ${valorComSinal(d.pior.renda - d.pior.despesa)}` },
              { icone: 'calculator-variant-outline', cor: c.primaria, titulo: `Gasto médio por mês: ${dinheiro(d.mediaGasto)}`, texto: `Em ${d.mesesComDados} ${d.mesesComDados === 1 ? 'mês' : 'meses'} com movimento` },
            ]
              .filter(Boolean)
              .map((x, i) => {
                const it = x as { icone: string; cor: string; titulo: string; texto: string };
                return (
                  <Animated.View key={it.titulo} entering={FadeInDown.delay(i * 60).duration(300)} style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md, backgroundColor: c.card, borderRadius: raio.lg, padding: espaco.md }}>
                    <IconeCirculo icone={it.icone} cor={it.cor} suave />
                    <View style={{ flex: 1 }}>
                      <Texto variante="forte" style={{ textTransform: 'none' }}>
                        {it.titulo}
                      </Texto>
                      <Texto variante="legenda">{it.texto}</Texto>
                    </View>
                  </Animated.View>
                );
              })}
          </View>

          {/* Categorias do ano */}
          {d.categorias.length > 0 && (
            <>
              <TituloSecao texto="Onde mais gastou no ano" />
              <Card indice={2}>
                {d.categorias.map((x, i) => (
                  <View key={x.id} style={{ marginTop: i ? espaco.md : 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                      <IconeCirculo icone={x.icone} cor={x.cor} suave tamanho={30} />
                      <Texto variante="forte" style={{ flex: 1 }}>
                        {x.nome}
                      </Texto>
                      <Texto variante="forte">{dinheiro(x.total)}</Texto>
                    </View>
                    <BarraProgresso valor={x.total} maximo={d.despesa || 1} cor={x.cor} altura={6} />
                  </View>
                ))}
              </Card>
            </>
          )}
        </Animated.View>
      )}
    </ScrollView>
  );
}

export default comTransicao(TelaAnual);
