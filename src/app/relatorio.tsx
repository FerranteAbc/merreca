import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SeletorMes } from '../components/SeletorMes';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { ValorAnimado } from '../components/ValorAnimado';
import { BotaoCirculo, Card, EstadoVazio, Icone, IconeCirculo, Segmentado, TituloSecao } from '../components/ui';
import { CalendarioGastos } from '../components/CalendarioGastos';
import { mostrarToast } from '../components/Toast';
import { exportarMes } from '../utils/exportar';
import { gastosPorServicoDetalhado, resumoDoMes, type GastoCategoria } from '../db/banco';
import { espaco, fonte, raio, useDinheiro, useTema } from '../tema';
import { empacotarBolhas } from '../utils/bolhas';
import { mesAtual, nomeDoMes } from '../utils/formato';
import { useFocoEDados } from '../utils/recarregar';

import { comTransicao } from '../components/DepoisDaTransicao';
type Visao = 'categorias' | 'servicos';
const ALTURA_BOLHAS = 300;

function TelaRelatorio() {
  const db = useSQLiteContext();
  const { c, ocultarValores, setOcultarValores, nome } = useTema();
  const dinheiro = useDinheiro();
  const insets = useSafeAreaInsets();
  const [anoMes, setAnoMes] = useState(mesAtual());
  const [visao, setVisao] = useState<Visao>('categorias');
  const [porCategoria, setPorCategoria] = useState<GastoCategoria[]>([]);
  const [porServico, setPorServico] = useState<GastoCategoria[]>([]);
  const [total, setTotal] = useState(0);
  const [largura, setLargura] = useState(0);
  const [selecionado, setSelecionado] = useState<number | null>(null);

  useFocoEDados(
    useCallback(() => {
      (async () => {
        const r = await resumoDoMes(db, anoMes);
        setPorCategoria(r.porCategoria);
        setTotal(r.despesa);
        setPorServico(await gastosPorServicoDetalhado(db, anoMes));
        setSelecionado(null);
      })();
    }, [db, anoMes]),
  );

  const itens = visao === 'categorias' ? porCategoria : porServico;
  const bolhas = useMemo(
    () => empacotarBolhas(itens.map((i) => i.total), largura, ALTURA_BOLHAS, 0.48),
    [itens, largura],
  );
  const itemSel = itens.find((i) => i.id === selecionado);

  async function exportar(f: 'csv' | 'pdf') {
    try {
      await exportarMes(db, anoMes, f, nome);
    } catch (e) {
      mostrarToast((e as Error).message || 'Não foi possível exportar', 'erro');
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.fundo }}
      contentContainerStyle={{ padding: espaco.md, paddingTop: insets.top + espaco.sm, paddingBottom: 60 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.sm }}>
        <BotaoCirculo icone="chevron-left" rotulo="Voltar" onPress={() => router.back()} />
        <View style={{ flex: 1 }}>
          <SeletorMes anoMes={anoMes} onChange={setAnoMes} />
        </View>
        <BotaoCirculo icone={ocultarValores ? 'eye-off-outline' : 'eye-outline'} onPress={() => setOcultarValores(!ocultarValores)} />
      </View>

      {/* Bolhas: tamanho proporcional ao gasto */}
      <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={{ height: ALTURA_BOLHAS, marginTop: espaco.md }}>
        {itens.length === 0 ? (
          <EstadoVazio icone="chart-bubble" titulo="Sem gastos neste mês" texto="As bolhas aparecem conforme você registra despesas." />
        ) : (
          bolhas.map((b, i) => {
            const item = itens[i];
            const pct = Math.round((item.total / total) * 100);
            const ativo = selecionado === null || selecionado === item.id;
            return (
              <Animated.View
                key={`${visao}-${anoMes}-${item.id}`}
                entering={FadeIn.delay(i * 45).duration(450)}
                style={{ position: 'absolute', left: b.x - b.r, top: b.y - b.r }}
              >
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setSelecionado(selecionado === item.id ? null : item.id);
                  }}
                  style={{
                    width: b.r * 2,
                    height: b.r * 2,
                    borderRadius: b.r,
                    backgroundColor: item.cor + (ativo ? '40' : '18'),
                    borderWidth: 1.5,
                    borderColor: item.cor + (ativo ? 'CC' : '40'),
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icone nome={item.icone} size={Math.max(Math.min(b.r * 0.45, 28), 14)} color={ativo ? item.cor : item.cor + '80'} />
                  {b.r > 30 && (
                    <Texto variante="rotulo" cor={ativo ? item.cor : item.cor + '80'} style={{ fontFamily: fonte.negrito, fontSize: Math.min(b.r * 0.32, 18) }}>
                      {pct}%
                    </Texto>
                  )}
                </Pressable>
              </Animated.View>
            );
          })
        )}
      </View>

      {/* Total (ou o item tocado) */}
      <Animated.View key={selecionado ?? 'total'} entering={FadeIn.duration(250)} style={{ marginTop: espaco.md }}>
        <Texto variante="rotulo">
          {itemSel ? `${itemSel.nome} em ${nomeDoMes(anoMes).split(' ')[0]}` : `Gastos no mês de ${nomeDoMes(anoMes).split(' ')[0]}`}
        </Texto>
        <ValorAnimado centavos={itemSel ? itemSel.total : total} style={{ fontSize: 36, marginTop: 2 }} />
      </Animated.View>

      <View style={{ marginTop: espaco.md, marginBottom: espaco.md }}>
        <Segmentado<Visao>
          opcoes={[
            { valor: 'categorias', rotulo: 'Categorias' },
            { valor: 'servicos', rotulo: 'Serviços' },
          ]}
          valor={visao}
          onChange={(v) => {
            setVisao(v);
            setSelecionado(null);
          }}
          fundo={c.card}
          corAtiva={c.cardElevado}
        />
      </View>

      {itens.map((item, i) => {
        const pct = Math.round((item.total / total) * 100);
        const ativo = selecionado === item.id;
        return (
          <Animated.View key={`${visao}-${item.id}`} entering={FadeInDown.delay(Math.min(i * 40, 300)).duration(300)}>
            <Tocavel
              escala={0.98}
              onPress={() => setSelecionado(ativo ? null : item.id)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: espaco.md,
                paddingVertical: 12,
                paddingHorizontal: 10,
                borderRadius: 16,
                backgroundColor: ativo ? c.card : 'transparent',
              }}
            >
              <IconeCirculo icone={item.icone} cor={item.cor} suave />
              <View style={{ flex: 1 }}>
                <Texto variante="forte" numberOfLines={1}>
                  {item.nome}
                </Texto>
                <Texto variante="legenda" style={{ marginTop: 2 }}>
                  {pct}%
                </Texto>
              </View>
              <Texto variante="forte">{dinheiro(item.total)}</Texto>
            </Tocavel>
          </Animated.View>
        );
      })}

      {/* Calendário: dia a dia do mês */}
      <TituloSecao texto="Calendário de gastos" />
      <Card>
        <CalendarioGastos anoMes={anoMes} />
      </Card>

      {/* Exportar */}
      <TituloSecao texto="Exportar o mês" />
      <View style={{ flexDirection: 'row', gap: espaco.sm }}>
        {(['csv', 'pdf'] as const).map((f) => (
          <Tocavel
            key={f}
            vibrar
            onPress={() => exportar(f)}
            style={{ flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: raio.total, backgroundColor: c.card, borderWidth: 1, borderColor: c.borda }}
          >
            <Icone nome={f === 'csv' ? 'file-delimited-outline' : 'file-pdf-box'} size={20} color={c.texto} />
            <Texto variante="forte">{f === 'csv' ? 'Planilha (CSV)' : 'PDF'}</Texto>
          </Tocavel>
        ))}
      </View>
    </ScrollView>
  );
}

export default comTransicao(TelaRelatorio);
