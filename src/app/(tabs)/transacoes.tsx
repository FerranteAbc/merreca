import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, TextInput, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { ItemTransacao } from '../../components/ItemTransacao';
import { SeletorMes } from '../../components/SeletorMes';
import { BordaViva } from '../../components/BordaViva';
import { Texto } from '../../components/Texto';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BotaoCirculo, CabecalhoTela, Chips, ESPACO_MENU, EstadoVazio, Icone, Separador } from '../../components/ui';
import { listarTransacoesDoMes, type Transacao } from '../../db/banco';
import { espaco, fonte, raio, sombraSuave, useDinheiro, useTema } from '../../tema';
import { dataISO, mesAtual } from '../../utils/formato';
import { useFocoEDados } from '../../utils/recarregar';

type Filtro = 'todas' | 'despesa' | 'renda';

function tituloDoDia(iso: string) {
  const hoje = new Date();
  const ontem = new Date(hoje);
  ontem.setDate(hoje.getDate() - 1);
  if (iso === dataISO(hoje)) return 'Hoje';
  if (iso === dataISO(ontem)) return 'Ontem';
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'short' });
}

export default function TelaExtrato() {
  const db = useSQLiteContext();
  const { c, ocultarValores, setOcultarValores } = useTema();
  const insets = useSafeAreaInsets();
  const dinheiro = useDinheiro();
  const [anoMes, setAnoMes] = useState(mesAtual());
  const [itens, setItens] = useState<Transacao[]>([]);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [busca, setBusca] = useState('');

  useFocoEDados(
    useCallback(() => {
      listarTransacoesDoMes(db, anoMes).then(setItens);
    }, [db, anoMes]),
  );

  // Filtra e agrupa por dia
  const { dias, totalRenda, totalDespesa } = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const filtrados = itens.filter(
      (t) =>
        (filtro === 'todas' || t.tipo === filtro) &&
        (!termo ||
          t.categoria_nome.toLowerCase().includes(termo) ||
          (t.servico_nome ?? '').toLowerCase().includes(termo) ||
          (t.comentario ?? '').toLowerCase().includes(termo) ||
          (t.conta_nome ?? '').toLowerCase().includes(termo)),
    );
    const porDia = new Map<string, Transacao[]>();
    for (const t of filtrados) porDia.set(t.data, [...(porDia.get(t.data) ?? []), t]);
    return {
      dias: [...porDia.entries()].map(([dia, lista]) => ({
        dia,
        lista,
        saldo: lista.reduce((s, t) => s + (t.tipo === 'renda' ? t.valor_centavos : -t.valor_centavos), 0),
      })),
      totalRenda: filtrados.filter((t) => t.tipo === 'renda').reduce((s, t) => s + t.valor_centavos, 0),
      totalDespesa: filtrados.filter((t) => t.tipo === 'despesa').reduce((s, t) => s + t.valor_centavos, 0),
    };
  }, [itens, filtro, busca]);

  return (
    <FlatList
      data={dias}
      keyExtractor={(d) => d.dia}
      contentContainerStyle={{ padding: espaco.md, paddingTop: 0, paddingBottom: ESPACO_MENU }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={
        <View style={{ marginBottom: espaco.sm }}>
          <CabecalhoTela
            titulo="Extrato"
            topo={insets.top}
            esquerda={<BotaoCirculo icone={ocultarValores ? 'eye-off-outline' : 'eye-outline'} onPress={() => setOcultarValores(!ocultarValores)} />}
            direita={<BotaoCirculo icone="plus" destaque rotulo="Adicionar" onPress={() => router.push('/transacao')} />}
          />
          <SeletorMes anoMes={anoMes} onChange={setAnoMes} />
          {/* resumo do mês com borda viva e cartões empilhados atrás */}
          <View style={{ paddingBottom: 14, marginBottom: espaco.md }}>
            <View pointerEvents="none" style={{ position: 'absolute', left: 20, right: 20, bottom: 0, height: 50, borderRadius: raio.lg, backgroundColor: c.destaque, opacity: 0.18 }} />
            <View pointerEvents="none" style={{ position: 'absolute', left: 10, right: 10, bottom: 7, height: 50, borderRadius: raio.lg, backgroundColor: c.destaque, opacity: 0.3 }} />
            <BordaViva cores={[c.destaque, 'transparent', 'transparent', c.primaria, 'transparent', 'transparent', c.destaque]} raio={raio.lg + 2} fundo={c.card} style={sombraSuave(c)}>
              <View style={{ padding: espaco.md }}>
                <Texto variante="legenda">Saldo do mês</Texto>
                <Texto variante="titulo" cor={totalRenda - totalDespesa >= 0 ? c.renda : c.despesa} style={{ fontSize: 30, marginTop: 2 }}>
                  {totalRenda - totalDespesa >= 0 ? '+' : ''}
                  {dinheiro(totalRenda - totalDespesa)}
                </Texto>
                {/* barra: quanto do que entrou já saiu */}
                <View style={{ height: 8, borderRadius: 4, backgroundColor: c.renda + '33', overflow: 'hidden', marginTop: espaco.sm, flexDirection: 'row' }}>
                  <View style={{ width: `${totalRenda + totalDespesa > 0 ? Math.min(100, (totalDespesa / Math.max(totalRenda, totalDespesa)) * 100) : 0}%`, backgroundColor: c.despesa, borderRadius: 4 }} />
                </View>
                <View style={{ flexDirection: 'row', gap: espaco.sm, marginTop: espaco.sm }}>
                  {[
                    { r: 'Entrou', v: totalRenda, cor: c.renda, i: 'arrow-bottom-left' },
                    { r: 'Saiu', v: totalDespesa, cor: c.despesa, i: 'arrow-top-right' },
                  ].map((x) => (
                    <View key={x.r} style={{ flex: 1, backgroundColor: x.cor + '18', borderRadius: raio.md, padding: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Icone nome={x.i} size={14} color={x.cor} />
                        <Texto variante="legenda" cor={x.cor}>
                          {x.r}
                        </Texto>
                      </View>
                      <Texto variante="forte" cor={x.cor} style={{ marginTop: 2 }}>
                        {dinheiro(x.v)}
                      </Texto>
                    </View>
                  ))}
                </View>
              </View>
            </BordaViva>
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: espaco.sm,
              backgroundColor: 'transparent',
              borderWidth: 1,
              borderColor: c.borda,
              borderRadius: raio.total,
              paddingHorizontal: 18,
              marginBottom: espaco.md,
            }}
          >
            <Icone nome="magnify" size={20} color={c.textoSec} />
            <TextInput
              style={{ flex: 1, paddingVertical: 14, color: c.texto, fontFamily: fonte.medio, fontSize: 14 }}
              value={busca}
              onChangeText={setBusca}
              placeholder="Buscar: Spotify, mercado, Nubank..."
              placeholderTextColor={c.textoSec}
            />
            {!!busca && <Icone nome="close-circle" size={18} color={c.textoSec} />}
          </View>
          <Chips<Filtro>
            opcoes={[
              { valor: 'todas', rotulo: 'Todas' },
              { valor: 'despesa', rotulo: 'Despesas' },
              { valor: 'renda', rotulo: 'Receitas' },
            ]}
            valor={filtro}
            onChange={setFiltro}
          />
        </View>
      }
      renderItem={({ item, index }) => (
        <Animated.View
          entering={index < 6 ? FadeInDown.delay(index * 40).duration(260) : undefined}
          layout={LinearTransition.duration(320)}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: espaco.md, marginBottom: 6, paddingHorizontal: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: item.saldo >= 0 ? c.renda : c.destaque }} />
              <Texto variante="rotulo" style={{ textTransform: 'capitalize', fontFamily: fonte.semi }}>
                {tituloDoDia(item.dia)}
              </Texto>
            </View>
            <Texto variante="legenda" cor={item.saldo >= 0 ? c.renda : c.textoSec}>
              {item.saldo >= 0 ? '+' : ''}
              {dinheiro(item.saldo)}
            </Texto>
          </View>
          <View style={{ backgroundColor: c.card, borderRadius: raio.md + 4, paddingHorizontal: espaco.md, ...sombraSuave(c) }}>
            {item.lista.map((t, i) => (
              <View key={t.id}>
                {i > 0 && <Separador />}
                <ItemTransacao t={t} />
              </View>
            ))}
          </View>
        </Animated.View>
      )}
      ListEmptyComponent={
        <EstadoVazio
          icone={busca ? 'text-search' : 'receipt-text-outline'}
          titulo={busca ? 'Nada encontrado' : 'Nenhuma transação neste mês'}
          texto={busca ? 'Tente outra palavra.' : 'Use o botão + para registrar.'}
        />
      }
    />
  );
}
