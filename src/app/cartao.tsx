import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ItemTransacao } from '../components/ItemTransacao';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { mostrarToast } from '../components/Toast';
import { ValorAnimado } from '../components/ValorAnimado';
import { BarraProgresso, Botao, BotaoCirculo, Card, EstadoVazio, Icone, IconeCirculo, Separador } from '../components/ui';
import { listarContas, obterConta, type Conta } from '../db/banco';
import { ajustarFatura, faturasDoCartao, transferir, type Fatura } from '../db/extras';
import { espaco, fonte, raio, useDinheiro, useTema } from '../tema';
import { datasDaFatura, mesDaFatura, statusDaFatura, type StatusFatura } from '../utils/fatura';
import { dataISO, textoParaCentavos } from '../utils/formato';
import { useFocoEDados } from '../utils/recarregar';

const ROTULO_STATUS: Record<StatusFatura, string> = {
  aberta: 'Aberta',
  fechada: 'Fechada',
  paga: 'Paga',
  vencida: 'Vencida',
  futura: 'Próxima',
};

const nomeMes = (mes: string) => {
  const [a, m] = mes.split('-').map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '');
};
const diaMes = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');

export default function TelaCartao() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const dinheiro = useDinheiro();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [cartao, setCartao] = useState<Conta | null>(null);
  const [faturas, setFaturas] = useState<Fatura[]>([]);
  const [mesSel, setMesSel] = useState<string | null>(null);
  const [contas, setContas] = useState<Conta[]>([]);
  const [pagando, setPagando] = useState(false);
  const [valorPagamento, setValorPagamento] = useState('');
  const [contaPagamento, setContaPagamento] = useState<number | null>(null);
  const [ajustando, setAjustando] = useState(false);
  const [valorAjuste, setValorAjuste] = useState('');

  const carregar = useCallback(async () => {
    const cc = await obterConta(db, Number(id));
    if (!cc) return router.back();
    setCartao(cc);
    const fs = await faturasDoCartao(db, cc);
    setFaturas(fs);
    setMesSel((atual) => atual ?? mesDaFatura(dataISO(new Date()), cc.dia_fechamento, cc.dia_vencimento));
    const cs = (await listarContas(db)).filter((x) => x.tipo === 'conta');
    setContas(cs);
    setContaPagamento((atual) => atual ?? cs[0]?.id ?? null);
  }, [db, id]);

  useFocoEDados(
    useCallback(() => {
      carregar();
    }, [carregar]),
  );

  const fatura = useMemo(() => faturas.find((f) => f.mes === mesSel) ?? null, [faturas, mesSel]);
  if (!cartao) return null;

  const usado = -cartao.saldo_centavos;
  const disponivel = cartao.limite_centavos - usado;
  const status = fatura ? statusDaFatura(fatura.mes, cartao.dia_fechamento, cartao.dia_vencimento, fatura.total, fatura.pago) : 'aberta';
  const datas = fatura ? datasDaFatura(fatura.mes, cartao.dia_fechamento, cartao.dia_vencimento) : null;
  const falta = fatura ? Math.max(fatura.total - fatura.pago, 0) : 0;
  const corStatus = { aberta: c.primaria, fechada: c.alerta, paga: c.renda, vencida: c.despesa, futura: c.textoSec }[status];

  async function pagar() {
    const centavos = textoParaCentavos(valorPagamento);
    if (!fatura || !cartao || centavos === null || contaPagamento === null) return;
    await transferir(db, {
      de: contaPagamento,
      para: cartao.id,
      valorCentavos: centavos,
      data: dataISO(new Date()),
      fatura: fatura.mes,
      descricao: `Fatura ${cartao.nome}`,
    });
    setPagando(false);
    mostrarToast('Pagamento registrado');
    carregar();
  }

  async function confirmarAjuste() {
    const real = textoParaCentavos(valorAjuste);
    if (!fatura || !cartao || real === null) return;
    const dif = await ajustarFatura(db, cartao, fatura.mes, fatura.total, real);
    setAjustando(false);
    mostrarToast(dif === 0 ? 'A fatura já estava certa' : `Fatura ajustada (${dif > 0 ? '+' : '−'} ${dinheiro(Math.abs(dif))})`);
    carregar();
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.fundo }}>
      <ScrollView contentContainerStyle={{ padding: espaco.md, paddingTop: insets.top + espaco.sm, paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <BotaoCirculo icone="chevron-left" rotulo="Voltar" onPress={() => router.back()} />
          <BotaoCirculo icone="pencil-outline" rotulo="Editar cartão" onPress={() => router.push({ pathname: '/conta', params: { id: String(cartao.id) } })} />
        </View>

        {/* Cartão desenhado */}
        <Animated.View
          entering={FadeInDown.duration(350)}
          style={{ marginTop: espaco.md, borderRadius: raio.lg, padding: espaco.lg, backgroundColor: cartao.cor, minHeight: 170, justifyContent: 'space-between' }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Texto variante="subtitulo" cor="#fff">
              {cartao.nome}
            </Texto>
            <IconeCirculo icone="contactless-payment" cor="rgba(255,255,255,0.25)" tamanho={36} />
          </View>
          <View>
            <Texto variante="legenda" cor="rgba(255,255,255,0.85)">
              Limite disponível
            </Texto>
            <ValorAnimado centavos={disponivel} cor="#fff" style={{ fontSize: 30 }} />
            <View style={{ marginTop: 10 }}>
              <BarraProgresso valor={usado} maximo={cartao.limite_centavos} cor="#fff" altura={6} />
            </View>
            <Tocavel onPress={() => router.push({ pathname: '/conta', params: { id: String(cartao.id) } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
              <Texto variante="legenda" cor="rgba(255,255,255,0.85)">
                {dinheiro(usado)} usados de {dinheiro(cartao.limite_centavos)}
              </Texto>
              <Icone nome="pencil-outline" size={13} color="rgba(255,255,255,0.85)" />
            </Tocavel>
          </View>
        </Animated.View>

        {/* Meses das faturas */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: espaco.md, marginHorizontal: -espaco.md }} contentContainerStyle={{ paddingHorizontal: espaco.md, gap: espaco.sm }}>
          {faturas.map((f) => {
            const ativo = f.mes === mesSel;
            return (
              <Tocavel
                key={f.mes}
                onPress={() => {
                  Haptics.selectionAsync();
                  setMesSel(f.mes);
                }}
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 9,
                  borderRadius: raio.total,
                  backgroundColor: ativo ? c.texto : c.card,
                  borderWidth: 1,
                  borderColor: ativo ? c.texto : c.borda,
                }}
              >
                <Texto variante="rotulo" cor={ativo ? c.fundo : c.texto} style={{ fontFamily: fonte.semi, textTransform: 'capitalize' }}>
                  {nomeMes(f.mes)}
                </Texto>
              </Tocavel>
            );
          })}
        </ScrollView>

        {fatura && datas && (
          <Animated.View key={fatura.mes} entering={FadeIn.duration(250)}>
            <Card style={{ marginTop: espaco.md }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Texto variante="rotulo">Fatura de {nomeMes(fatura.mes)}</Texto>
                <View style={{ backgroundColor: corStatus + '22', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                  <Texto variante="legenda" cor={corStatus} style={{ fontFamily: fonte.negrito }}>
                    {ROTULO_STATUS[status]}
                  </Texto>
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                <ValorAnimado centavos={fatura.total} variante="titulo" />
                <Tocavel
                  onPress={() => {
                    setValorAjuste((fatura.total / 100).toFixed(2).replace('.', ','));
                    setAjustando(true);
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: raio.total, backgroundColor: c.cardElevado, borderWidth: 1, borderColor: c.borda }}
                >
                  <Icone nome="tune-variant" size={15} color={c.texto} />
                  <Texto variante="legenda" cor={c.texto} style={{ fontFamily: fonte.semi }}>
                    Ajustar
                  </Texto>
                </Tocavel>
              </View>
              <Texto variante="legenda" style={{ marginTop: 4 }}>
                Fecha em {diaMes(datas.fechamento)} · vence em {diaMes(datas.vencimento)}
                {fatura.pago > 0 ? ` · pago ${dinheiro(fatura.pago)}` : ''}
              </Texto>
              {falta > 0 && status !== 'futura' && (
                <Botao
                  texto={`Pagar ${dinheiro(falta)}`}
                  icone="cash-check"
                  onPress={() => {
                    setValorPagamento((falta / 100).toFixed(2).replace('.', ','));
                    setPagando(true);
                  }}
                />
              )}
            </Card>

            <Card style={{ paddingVertical: 4 }}>
              {fatura.transacoes.length === 0 ? (
                <EstadoVazio icone="credit-card-check-outline" titulo="Nenhuma compra nesta fatura" />
              ) : (
                fatura.transacoes.map((t, i) => (
                  <View key={t.id}>
                    {i > 0 && <Separador />}
                    <ItemTransacao t={t} />
                  </View>
                ))
              )}
            </Card>
          </Animated.View>
        )}
      </ScrollView>

      {/* Pagar fatura: escolhe de qual conta sai o dinheiro */}
      <Modal visible={pagando} transparent animationType="fade" onRequestClose={() => setPagando(false)} statusBarTranslucent>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }} onPress={() => setPagando(false)}>
          <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: raio.lg, borderTopRightRadius: raio.lg, padding: espaco.lg, paddingBottom: espaco.xl }}>
            <Texto variante="subtitulo">Pagar fatura</Texto>
            <TextInput
              style={{ fontSize: 32, fontFamily: fonte.extra, color: c.texto, borderBottomWidth: 1.5, borderColor: c.borda, paddingVertical: espaco.sm, marginTop: espaco.md }}
              value={valorPagamento}
              onChangeText={setValorPagamento}
              keyboardType="decimal-pad"
            />
            <Texto variante="rotulo" style={{ marginTop: espaco.md, marginBottom: espaco.sm }}>
              Sai de qual conta?
            </Texto>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
              {contas.map((x) => {
                const ativo = x.id === contaPagamento;
                return (
                  <Tocavel
                    key={x.id}
                    onPress={() => setContaPagamento(x.id)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: raio.total, borderWidth: 1.5, borderColor: ativo ? x.cor : c.borda, backgroundColor: ativo ? x.cor + '1F' : c.fundo }}
                  >
                    <IconeCirculo icone={x.icone} cor={x.cor} tamanho={24} />
                    <Texto variante="rotulo" cor={c.texto} style={{ fontFamily: ativo ? fonte.negrito : fonte.medio }}>
                      {x.nome}
                    </Texto>
                  </Tocavel>
                );
              })}
            </View>
            <Botao texto="Confirmar pagamento" icone="check" desativado={textoParaCentavos(valorPagamento) === null} onPress={pagar} />
          </Pressable>
        </Pressable>
        </KeyboardAvoidingView>
      </Modal>
      {/* Ajustar fatura: deixa o total igual ao que aparece no app do banco */}
      <Modal visible={ajustando} transparent animationType="fade" onRequestClose={() => setAjustando(false)} statusBarTranslucent>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }} onPress={() => setAjustando(false)}>
          <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: raio.lg, borderTopRightRadius: raio.lg, padding: espaco.lg, paddingBottom: espaco.xl }}>
            <Texto variante="subtitulo">Ajustar fatura{fatura ? ` de ${nomeMes(fatura.mes)}` : ''}</Texto>
            <Texto variante="legenda" style={{ marginTop: 6 }}>
              Digite o valor que aparece no app do seu banco. A diferença entra como um lançamento &quot;Ajuste de fatura&quot;, que você pode editar ou apagar depois.
            </Texto>
            <TextInput
              style={{ fontSize: 32, fontFamily: fonte.extra, color: c.texto, borderBottomWidth: 1.5, borderColor: c.borda, paddingVertical: espaco.sm, marginTop: espaco.md }}
              value={valorAjuste}
              onChangeText={setValorAjuste}
              keyboardType="decimal-pad"
              autoFocus
              selectTextOnFocus
            />
            {fatura && textoParaCentavos(valorAjuste) !== null && textoParaCentavos(valorAjuste) !== fatura.total && (
              <Texto variante="legenda" style={{ marginTop: espaco.sm }}>
                Diferença: {(textoParaCentavos(valorAjuste)! > fatura.total ? '+ ' : '− ') + dinheiro(Math.abs(textoParaCentavos(valorAjuste)! - fatura.total))}
              </Texto>
            )}
            <Botao texto="Salvar valor da fatura" icone="check" desativado={textoParaCentavos(valorAjuste) === null} onPress={confirmarAjuste} />
          </Pressable>
        </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
