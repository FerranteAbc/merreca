import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { ValorAnimado } from '../components/ValorAnimado';
import { hex6, Icone, IconeCirculo, TituloSecao } from '../components/ui';
import type { ReactNode } from 'react';
import { listarContas, type Conta } from '../db/banco';
import { faturasDoCartao } from '../db/extras';
import { espaco, raio, sombraSuave, useDinheiro, useTema } from '../tema';
import { datasDaFatura, mesDaFatura } from '../utils/fatura';
import { dataISO } from '../utils/formato';
import { useFocoEDados } from '../utils/recarregar';

import { comTransicao } from '../components/DepoisDaTransicao';
type InfoCartao = { faturaAtual: number; vence: string };

function TelaContas() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const dinheiro = useDinheiro();
  const [contas, setContas] = useState<Conta[]>([]);
  const [infoCartoes, setInfoCartoes] = useState<Record<number, InfoCartao>>({});

  useFocoEDados(
    useCallback(() => {
      (async () => {
        const lista = await listarContas(db, true);
        setContas(lista);
        const info: Record<number, InfoCartao> = {};
        for (const x of lista.filter((x) => x.tipo === 'cartao')) {
          const mes = mesDaFatura(dataISO(new Date()), x.dia_fechamento, x.dia_vencimento);
          const f = (await faturasDoCartao(db, x)).find((f) => f.mes === mes);
          const venc = datasDaFatura(mes, x.dia_fechamento, x.dia_vencimento).vencimento;
          info[x.id] = { faturaAtual: f ? f.total - f.pago : 0, vence: venc.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '') };
        }
        setInfoCartoes(info);
      })();
    }, [db]),
  );

  const somenteContas = contas.filter((x) => x.tipo !== 'cartao');
  const cartoes = contas.filter((x) => x.tipo === 'cartao');
  const total = somenteContas.filter((x) => x.ativa).reduce((s, x) => s + x.saldo_centavos, 0);

  const botaoNovo = (rotulo: string, tipo: 'conta' | 'cartao') => (
    <Tocavel
      vibrar
      onPress={() => router.push({ pathname: '/conta', params: { tipo } })}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14, borderRadius: raio.md + 4, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.textoSec, marginBottom: espaco.sm }}
    >
      <Icone nome="plus" size={18} color={c.texto} />
      <Texto variante="forte">{rotulo}</Texto>
    </Tocavel>
  );

  return (
    <ScrollView contentContainerStyle={{ padding: espaco.md, paddingTop: 0, paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
      <Animated.View entering={FadeInDown.duration(300)}>
        <LinearGradient colors={[c.primaria, c.primariaEscura]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: raio.lg, padding: espaco.lg, marginBottom: espaco.sm }}>
          <Texto variante="rotulo" cor="rgba(255,255,255,0.8)">
            Saldo nas contas
          </Texto>
          <ValorAnimado centavos={total} cor="#fff" style={{ marginTop: 4 }} />
        </LinearGradient>
      </Animated.View>

      <TituloSecao texto="Contas" />
      {somenteContas.map((x, i) => (
        <Animated.View key={x.id} entering={FadeInDown.delay(60 + i * 50).duration(300)}>
          <Tocavel
            escala={0.98}
            onPress={() => router.push({ pathname: '/conta', params: { id: String(x.id) } })}
            style={{ borderRadius: raio.md + 4, marginBottom: espaco.sm, opacity: x.ativa ? 1 : 0.5, ...sombraSuave(c) }}
          >
            <FundoDaConta cor={x.cor} icone={x.icone}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
                <IconeCirculo icone={x.icone} cor={x.cor} tamanho={46} />
                <View style={{ flex: 1 }}>
                  <Texto variante="forte">{x.nome}</Texto>
                  <Texto variante="legenda">{x.ativa ? 'Saldo' : 'arquivada'}</Texto>
                </View>
                <Texto variante="subtitulo" cor={x.saldo_centavos < 0 ? c.despesa : c.texto}>
                  {dinheiro(x.saldo_centavos)}
                </Texto>
              </View>
            </FundoDaConta>
          </Tocavel>
        </Animated.View>
      ))}
      {botaoNovo('Nova conta', 'conta')}

      <TituloSecao texto="Cartões de crédito" />
      {cartoes.map((x, i) => {
        const usado = -x.saldo_centavos;
        const info = infoCartoes[x.id];
        return (
          <Animated.View key={x.id} entering={FadeInDown.delay(100 + i * 50).duration(300)}>
            <Tocavel
              escala={0.98}
              onPress={() => router.push({ pathname: '/cartao', params: { id: String(x.id) } })}
              style={{ borderRadius: raio.md + 4, marginBottom: espaco.sm, opacity: x.ativa ? 1 : 0.5, ...sombraSuave(c) }}
            >
              <FundoDaConta cor={x.cor} icone={x.icone}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
                <IconeCirculo icone={x.icone} cor={x.cor} tamanho={46} />
                <View style={{ flex: 1 }}>
                  <Texto variante="forte">{x.nome}</Texto>
                  <Texto variante="legenda" style={{ marginTop: 2 }}>
                    {info ? `Fatura atual · vence ${info.vence}` : 'Fatura atual'}
                  </Texto>
                </View>
                <Texto variante="subtitulo">{dinheiro(info?.faturaAtual ?? 0)}</Texto>
              </View>
              <View style={{ marginTop: 12 }}>
                <BarraLimite valor={usado} maximo={x.limite_centavos} cor={x.cor} />
                <Texto variante="legenda" style={{ marginTop: 6 }}>
                  Disponível {dinheiro(x.limite_centavos - usado)} de {dinheiro(x.limite_centavos)}
                </Texto>
              </View>
              </FundoDaConta>
            </Tocavel>
          </Animated.View>
        );
      })}
      {botaoNovo('Novo cartão de crédito', 'cartao')}
    </ScrollView>
  );
}

/** Fundo do cartão na cor da conta (roxo clarinho no Nubank, laranja no Itaú...), com o ícone grande e apagado no canto. */
function FundoDaConta({ cor, icone, children }: { cor: string; icone: string; children: ReactNode }) {
  const { c, escuro } = useTema();
  const h = hex6(cor);
  return (
    <View style={{ borderRadius: raio.md + 4, overflow: 'hidden', backgroundColor: c.card, borderWidth: 1, borderColor: h + (escuro ? '55' : '33') }}>
      <LinearGradient colors={[h + (escuro ? '4D' : '2E'), h + (escuro ? '1A' : '0D')]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: espaco.md }}>
        <View pointerEvents="none" style={{ position: 'absolute', right: -18, bottom: -22, transform: [{ rotate: '-18deg' }], opacity: escuro ? 0.16 : 0.1 }}>
          <Icone nome={icone} size={120} color={h} />
        </View>
        {children}
      </LinearGradient>
    </View>
  );
}

/** Barra de limite usado, com o trilho na própria cor do cartão. */
function BarraLimite({ valor, maximo, cor }: { valor: number; maximo: number; cor: string }) {
  const h = hex6(cor);
  const pct = maximo > 0 ? Math.min(Math.max(valor, 0) / maximo, 1) : 0;
  const largura = useSharedValue(0);
  useEffect(() => {
    largura.set(withTiming(pct, { duration: 800 }));
  }, [pct, largura]);
  const estilo = useAnimatedStyle(() => ({ width: `${largura.get() * 100}%` }));
  return (
    <View style={{ height: 6, backgroundColor: h + '30', borderRadius: 6, overflow: 'hidden' }}>
      <Animated.View style={[{ height: 6, borderRadius: 6, backgroundColor: h }, estilo]} />
    </View>
  );
}

export default comTransicao(TelaContas, { cabecalho: true });
