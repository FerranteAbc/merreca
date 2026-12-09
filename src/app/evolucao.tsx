import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { Texto } from '../components/Texto';
import { BarraProgresso, BotaoCirculo, Card, EstadoVazio, Icone, TituloSecao } from '../components/ui';
import { calcularSequencias, corDaFaixa, evolucaoComNotas, ROTULO_FAIXA, type MesEvolucao, type Nota } from '../db/evolucao';
import { espaco, fonte, raio, useDinheiro, useTema } from '../tema';
import { mesAtual } from '../utils/formato';
import { useFocoEDados } from '../utils/recarregar';

import { comTransicao } from '../components/DepoisDaTransicao';
type Item = MesEvolucao & { nota: Nota };
const CirculoAnimado = Animated.createAnimatedComponent(Circle);

const mesLongo = (mes: string) => {
  const [a, m] = mes.split('-').map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });
};

const mesCurto = (mes: string) => {
  const [a, m] = mes.split('-').map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
};

/** Anel com a nota de 0 a 100. */
function AnelNota({ nota, cor }: { nota: number; cor: string }) {
  const { c } = useTema();
  const tam = 168;
  const esp = 14;
  const r = (tam - esp) / 2;
  const circ = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withTiming(nota / 100, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [nota, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - p.get()) }));
  return (
    <View style={{ width: tam, height: tam, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={tam} height={tam} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={tam / 2} cy={tam / 2} r={r} stroke={c.borda} strokeWidth={esp} fill="none" />
        <CirculoAnimado cx={tam / 2} cy={tam / 2} r={r} stroke={cor} strokeWidth={esp} fill="none" strokeLinecap="round" strokeDasharray={`${circ} ${circ}`} animatedProps={props} />
      </Svg>
      <Texto variante="destaque" style={{ fontSize: 48, lineHeight: 54 }}>
        {nota}
      </Texto>
      <Texto variante="legenda">de 100</Texto>
    </View>
  );
}

/** Linha com a nota de cada mês. */
function LinhaNotas({ itens, largura, selecionado }: { itens: Item[]; largura: number; selecionado: string }) {
  const { c } = useTema();
  const alt = 90;
  if (largura === 0) return <View style={{ height: alt }} />;
  const passo = largura / (itens.length - 1);
  const pts = itens.map((x, i) => ({ x: i * passo, y: 8 + (alt - 16) * (1 - x.nota.valor / 100), item: x }));
  const margem = 8;
  return (
    <Svg width={largura + margem * 2} height={alt} style={{ marginHorizontal: -margem }}>
      {[0, 50, 100].map((v) => (
        <Line key={v} x1={margem} x2={largura + margem} y1={8 + (alt - 16) * (1 - v / 100)} y2={8 + (alt - 16) * (1 - v / 100)} stroke={c.borda} strokeDasharray="4 6" />
      ))}
      <Polyline points={pts.map((p) => `${p.x + margem},${p.y}`).join(' ')} fill="none" stroke={c.texto} strokeWidth={2.5} strokeLinejoin="round" />
      {pts.map((p) => (
        <Circle key={p.item.mes} cx={p.x + margem} cy={p.y} r={p.item.mes === selecionado ? 6 : 4} fill={corDaFaixa(c, p.item.nota.faixa)} stroke={c.fundo} strokeWidth={2} />
      ))}
    </Svg>
  );
}

function TelaEvolucao() {
  const db = useSQLiteContext();
  const { c, ocultarValores, setOcultarValores } = useTema();
  const dinheiro = useDinheiro();
  const insets = useSafeAreaInsets();
  const [itens, setItens] = useState<Item[]>([]);
  const [sel, setSel] = useState(mesAtual());
  const [largura, setLargura] = useState(0);

  useFocoEDados(
    useCallback(() => {
      evolucaoComNotas(db, 6).then(setItens);
    }, [db]),
  );

  const atual = itens.find((x) => x.mes === sel) ?? itens[itens.length - 1];
  const maior = Math.max(1, ...itens.map((x) => Math.max(x.renda, x.despesa)));
  if (!atual)
    return (
      <View style={{ flex: 1, backgroundColor: c.fundo, paddingTop: insets.top + espaco.sm, padding: espaco.md }}>
        <BotaoCirculo icone="chevron-left" rotulo="Voltar" onPress={() => router.back()} />
        <EstadoVazio icone="chart-line" titulo="Ainda sem dados" texto="Registre entradas e gastos para ver sua nota e a evolução mês a mês." />
      </View>
    );
  const cor = corDaFaixa(c, atual.nota.faixa);
  const emAndamento = atual.mes === mesAtual();

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.fundo }} contentContainerStyle={{ padding: espaco.md, paddingTop: insets.top + espaco.sm, paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <BotaoCirculo icone="chevron-left" rotulo="Voltar" onPress={() => router.back()} />
        <BotaoCirculo icone={ocultarValores ? 'eye-off-outline' : 'eye-outline'} onPress={() => setOcultarValores(!ocultarValores)} />
      </View>

      <Animated.View entering={FadeInDown.duration(320)} style={{ marginTop: espaco.lg }}>
        <Texto variante="destaque" style={{ fontSize: 40, lineHeight: 46 }}>
          Sua evolução
        </Texto>
        <Texto variante="rotulo" style={{ marginTop: 4, textTransform: 'capitalize' }}>
          Nota de {new Date(Number(atual.mes.slice(0, 4)), Number(atual.mes.slice(5)) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
          {emAndamento ? ' · mês em andamento' : ''}
        </Texto>
      </Animated.View>

      {/* Nota do mês */}
      <Card style={{ marginTop: espaco.md, alignItems: 'center', paddingVertical: espaco.lg }}>
        <AnelNota nota={atual.nota.valor} cor={cor} />
        <View style={{ marginTop: espaco.md, paddingHorizontal: 14, paddingVertical: 6, borderRadius: raio.total, backgroundColor: cor + '22' }}>
          <Texto variante="forte" cor={cor} style={{ fontFamily: fonte.negrito }}>
            {ROTULO_FAIXA[atual.nota.faixa]}
          </Texto>
        </View>
      </Card>

      {/* Sequências: meses seguidos mantendo o bom hábito */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -espaco.md, marginBottom: espaco.sm }} contentContainerStyle={{ gap: espaco.sm, paddingHorizontal: espaco.md }}>
        {calcularSequencias(itens).map((q, i) => {
          const ativa = q.meses > 0;
          return (
            <Animated.View key={q.id} entering={FadeInDown.delay(120 + i * 70).duration(320)} style={{ width: 150, padding: espaco.md, borderRadius: raio.lg, backgroundColor: ativa ? cor + '22' : c.card, borderWidth: 1, borderColor: ativa ? cor : c.borda }}>
              <Icone nome={ativa ? 'fire' : q.icone} size={24} color={ativa ? cor : c.textoSec} />
              <Texto variante="titulo" style={{ marginTop: 6 }}>
                {q.meses >= itens.length && itens.length >= 6 ? `${q.meses}+` : q.meses} {q.meses === 1 ? 'mês' : 'meses'}
              </Texto>
              <Texto variante="legenda" style={{ marginTop: 2 }}>
                seguidos {q.titulo}
              </Texto>
            </Animated.View>
          );
        })}
      </ScrollView>

      {/* Como a nota foi calculada */}
      <Card indice={1}>
        {atual.nota.partes.map((p, i) => (
          <View key={p.titulo} style={{ marginTop: i ? espaco.md : 0 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: espaco.sm, marginBottom: 6 }}>
              <Texto variante="forte" style={{ flex: 1 }}>
                {p.titulo}
              </Texto>
              <Texto variante="forte" cor={c.textoSec}>
                {p.pontos}/{p.maximo}
              </Texto>
            </View>
            <BarraProgresso valor={p.pontos} maximo={p.maximo} cor={cor} altura={6} />
            <Texto variante="legenda" style={{ marginTop: 6 }}>
              {p.detalhe}
            </Texto>
          </View>
        ))}
      </Card>

      {/* Nota mês a mês */}
      <TituloSecao texto="Nota mês a mês" />
      <Card indice={2}>
        {/* destaque do mês escolhido */}
        {(() => {
          const i = itens.findIndex((x) => x.mes === atual.mes);
          const antes = i > 0 ? itens[i - 1].nota.valor : null;
          const dif = antes === null ? null : atual.nota.valor - antes;
          return (
            <Animated.View key={atual.mes} entering={FadeIn.duration(250)} style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
              <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: cor + '22', borderWidth: 3, borderColor: cor, alignItems: 'center', justifyContent: 'center' }}>
                <Texto variante="titulo" cor={cor}>
                  {atual.nota.valor}
                </Texto>
              </View>
              <View style={{ flex: 1 }}>
                <Texto variante="forte">
                  Sua nota em {mesLongo(atual.mes)} {emAndamento ? 'está em' : 'foi'} {atual.nota.valor}
                </Texto>
                <Texto variante="legenda" style={{ marginTop: 2 }}>
                  {ROTULO_FAIXA[atual.nota.faixa]}
                  {dif === null ? ' · primeiro mês com nota' : dif === 0 ? ' · igual ao mês anterior' : ` · ${dif > 0 ? '+' : '−'}${Math.abs(dif)} pts em relação a ${mesLongo(itens[i - 1].mes)}`}
                </Texto>
              </View>
            </Animated.View>
          );
        })()}

        {itens.length > 1 && (
          <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={{ marginTop: espaco.md }}>
            <LinhaNotas itens={itens} largura={largura} selecionado={atual.mes} />
          </View>
        )}

        {/* uma bolinha por mês: toque para ver a nota daquele mês */}
        <View style={{ flexDirection: 'row', justifyContent: itens.length > 2 ? 'space-between' : 'flex-start', gap: espaco.sm, marginTop: espaco.md }}>
          {itens.map((x) => {
            const ativo = x.mes === atual.mes;
            const k = corDaFaixa(c, x.nota.faixa);
            return (
              <Pressable
                key={x.mes}
                onPress={() => {
                  Haptics.selectionAsync();
                  setSel(x.mes);
                }}
                style={{ alignItems: 'center', gap: 4 }}
                accessibilityLabel={`Nota de ${mesLongo(x.mes)}: ${x.nota.valor}`}
              >
                <View style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: k, backgroundColor: ativo ? k : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  <Texto variante="forte" cor={ativo ? '#fff' : k} style={{ fontSize: 13 }}>
                    {x.nota.valor}
                  </Texto>
                </View>
                <Texto variante="legenda" cor={ativo ? c.texto : c.textoSec} style={{ fontSize: 11, textTransform: 'capitalize', fontFamily: ativo ? fonte.negrito : fonte.medio }}>
                  {mesCurto(x.mes)}
                </Texto>
              </Pressable>
            );
          })}
        </View>
      </Card>

      {/* Entradas x saídas */}
      <TituloSecao texto="Entrou x saiu" />
      <Card indice={3}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 160 }}>
          {itens.map((x) => {
            const ativo = x.mes === atual.mes;
            return (
              <Pressable
                key={x.mes}
                onPress={() => {
                  Haptics.selectionAsync();
                  setSel(x.mes);
                }}
                style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%', opacity: ativo ? 1 : 0.55 }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 132 }}>
                  <Animated.View entering={FadeIn.duration(400)} style={{ width: 11, height: Math.max(3, (132 * x.renda) / maior), borderRadius: 6, backgroundColor: c.renda }} />
                  <Animated.View entering={FadeIn.duration(400)} style={{ width: 11, height: Math.max(3, (132 * x.despesa) / maior), borderRadius: 6, backgroundColor: c.despesa }} />
                </View>
                <Texto variante="legenda" cor={ativo ? c.texto : c.textoSec} style={{ marginTop: 8, textTransform: 'capitalize', fontFamily: ativo ? fonte.negrito : fonte.medio }}>
                  {mesCurto(x.mes)}
                </Texto>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: espaco.sm, marginTop: espaco.md }}>
          {[
            { rotulo: 'Entrou', valor: atual.renda, cor: c.renda },
            { rotulo: 'Saiu', valor: atual.despesa, cor: c.despesa },
            { rotulo: 'Sobrou', valor: atual.renda - atual.despesa, cor: atual.renda - atual.despesa >= 0 ? c.texto : c.despesa },
          ].map((x) => (
            <View key={x.rotulo} style={{ flex: 1, backgroundColor: c.cardElevado, borderRadius: raio.md, padding: 10 }}>
              <Texto variante="legenda">{x.rotulo}</Texto>
              <Texto variante="forte" cor={x.cor} numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: 2 }}>
                {x.valor < 0 ? '− ' : ''}
                {dinheiro(Math.abs(x.valor))}
              </Texto>
            </View>
          ))}
        </View>
        <Texto variante="legenda" style={{ marginTop: espaco.sm }}>
          Toque num mês para ver a nota dele.
        </Texto>
      </Card>
    </ScrollView>
  );
}

export default comTransicao(TelaEvolucao);
