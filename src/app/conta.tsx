import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Switch, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Texto } from '../components/Texto';
import { mostrarToast } from '../components/Toast';
import { Botao, Card, IconeCirculo, Segmentado, SeletorIconeCor } from '../components/ui';
import { PALETA } from '../constants/categorias';
import { obterConta, salvarConta } from '../db/banco';
import { espaco, fonte, raio, useTema } from '../tema';
import { formatarReais } from '../utils/formato';
import { reagendarAvisos } from '../utils/notificacoes';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { avisar } from '../components/Aviso';

const ICONES_CONTA = ['wallet', 'bank', 'credit-card', 'credit-card-outline', 'piggy-bank', 'cash', 'cellphone', 'chart-line', 'safe'];

/** "-150,00" ou "1.200,50" em centavos (aceita zero e negativo, diferente do valor de transação). */
function saldoParaCentavos(texto: string): number | null {
  const limpo = texto.trim().replace(/\s/g, '').replace(/R\$/i, '').replace(/\./g, '').replace(',', '.');
  if (limpo === '') return 0;
  if (!/^-?\d+(\.\d{0,2})?$/.test(limpo)) return null;
  return Math.round(parseFloat(limpo) * 100);
}

const paraTexto = (centavos: number) => (centavos ? (centavos / 100).toFixed(2).replace('.', ',') : '');

export default function TelaConta() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const params = useLocalSearchParams<{ id?: string; tipo?: 'conta' | 'cartao' }>();
  const id = params.id ? Number(params.id) : undefined;

  const [tipo, setTipo] = useState<'conta' | 'cartao'>(params.tipo ?? 'conta');
  const [nome, setNome] = useState('');
  const [icone, setIcone] = useState(params.tipo === 'cartao' ? 'credit-card' : ICONES_CONTA[0]);
  const [cor, setCor] = useState(PALETA[params.tipo === 'cartao' ? 7 : 6]);
  const [saldoInicial, setSaldoInicial] = useState('');
  const [saldoAtual, setSaldoAtual] = useState<number | null>(null);
  const [limite, setLimite] = useState('');
  const [fechamento, setFechamento] = useState('3');
  const [vencimento, setVencimento] = useState('10');
  const [ativa, setAtiva] = useState(true);
  const [finalCartao, setFinalCartao] = useState('');

  useEffect(() => {
    if (!id) return;
    obterConta(db, id).then((x) => {
      if (!x) return;
      setTipo(x.tipo);
      setNome(x.nome);
      setIcone(x.icone);
      setCor(x.cor);
      setSaldoInicial(paraTexto(x.saldo_inicial_centavos));
      setSaldoAtual(x.saldo_centavos);
      setLimite(paraTexto(x.limite_centavos));
      setFechamento(String(x.dia_fechamento));
      setVencimento(String(x.dia_vencimento));
      setAtiva(!!x.ativa);
      setFinalCartao(x.final_cartao ?? '');
    });
  }, [db, id]);

  function trocarTipo(t: 'conta' | 'cartao') {
    setTipo(t);
    if (!id) setIcone(t === 'cartao' ? 'credit-card' : 'wallet');
  }

  async function salvar() {
    if (!nome.trim()) return avisar('Dê um nome', tipo === 'cartao' ? 'Ex.: Nubank, Inter' : 'Ex.: Carteira, Poupança');
    const centavos = tipo === 'cartao' ? 0 : saldoParaCentavos(saldoInicial);
    if (centavos === null) return avisar('Saldo inválido', 'Digite um valor como 1.250,00');
    const lim = saldoParaCentavos(limite) ?? 0;
    const df = Number(fechamento);
    const dv = Number(vencimento);
    if (tipo === 'cartao') {
      if (!(lim > 0)) return avisar('Informe o limite do cartão');
      if (!(df >= 1 && df <= 31 && dv >= 1 && dv <= 31)) return avisar('Dias inválidos', 'Fechamento e vencimento vão de 1 a 31.');
    }
    await salvarConta(db, { id, nome, icone, cor, saldoInicial: centavos, ativa, tipo, limite: lim, diaFechamento: df || 1, diaVencimento: dv || 10, finalCartao });
    reagendarAvisos(db);
    mostrarToast(id ? 'Salvo' : tipo === 'cartao' ? 'Cartão criado' : 'Conta criada');
    router.back();
  }

  const campo = {
    backgroundColor: c.card,
    borderRadius: raio.md,
    borderWidth: 1,
    borderColor: c.borda,
    paddingHorizontal: espaco.md,
    paddingVertical: 14,
    fontSize: 17,
    fontFamily: fonte.semi,
    color: c.texto,
  } as const;

  return (
    <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: espaco.md, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: id ? 'Editar' : tipo === 'cartao' ? 'Novo cartão' : 'Nova conta' }} />

      {!id && (
        <View style={{ marginBottom: espaco.md }}>
          <Segmentado<'conta' | 'cartao'>
            opcoes={[
              { valor: 'conta', rotulo: 'Conta' },
              { valor: 'cartao', rotulo: 'Cartão de crédito' },
            ]}
            valor={tipo}
            onChange={trocarTipo}
            fundo={c.card}
            corAtiva={c.cardElevado}
          />
        </View>
      )}

      <Card style={{ alignItems: 'center', paddingVertical: espaco.lg }}>
        <Animated.View key={icone + cor} entering={FadeIn.duration(200)}>
          <IconeCirculo icone={icone} cor={cor} tamanho={76} />
        </Animated.View>
        <TextInput
          style={{ fontSize: 22, fontFamily: fonte.negrito, color: c.texto, textAlign: 'center', marginTop: espaco.md, minWidth: 200 }}
          value={nome}
          onChangeText={setNome}
          placeholder={tipo === 'cartao' ? 'Ex.: Nubank, Inter' : 'Ex.: Carteira, Poupança'}
          placeholderTextColor={c.inativo}
          maxLength={30}
          autoFocus={!id}
        />
        {saldoAtual !== null && tipo === 'conta' && (
          <Texto variante="rotulo" style={{ marginTop: 6 }}>
            Saldo atual: {formatarReais(saldoAtual)}
          </Texto>
        )}
      </Card>

      {/* final do cartão: liga as compras lidas das notificações à conta certa */}
      <Texto variante="rotulo" style={{ marginTop: espaco.sm, marginBottom: espaco.sm }}>
        Final do cartão (4 últimos números, opcional)
      </Texto>
      <TextInput
        style={campo}
        value={finalCartao}
        onChangeText={(t) => setFinalCartao(t.replace(/\D/g, '').slice(0, 4))}
        placeholder="Ex.: 1649"
        placeholderTextColor={c.textoSec}
        keyboardType="number-pad"
        maxLength={4}
      />
      <Texto variante="legenda" style={{ marginTop: 4 }}>
        Quando o banco ou a Google Carteira avisar uma compra com esse final, ela entra nesta {tipo === 'cartao' ? 'fatura' : 'conta'}. Guarde só os 4 últimos.
      </Texto>

      {tipo === 'conta' ? (
        <>
          <Texto variante="rotulo" style={{ marginTop: espaco.md, marginBottom: espaco.sm }}>
            Saldo inicial (quanto tinha antes de usar o app)
          </Texto>
          <TextInput style={campo} value={saldoInicial} onChangeText={setSaldoInicial} placeholder="R$ 0,00" placeholderTextColor={c.textoSec} keyboardType="numbers-and-punctuation" />
        </>
      ) : (
        <Animated.View entering={FadeIn.duration(250)}>
          <Texto variante="rotulo" style={{ marginTop: espaco.sm, marginBottom: espaco.sm }}>
            Limite total
          </Texto>
          <TextInput style={campo} value={limite} onChangeText={setLimite} placeholder="R$ 0,00" placeholderTextColor={c.textoSec} keyboardType="decimal-pad" />
          <View style={{ flexDirection: 'row', gap: espaco.sm, marginTop: espaco.md }}>
            <View style={{ flex: 1 }}>
              <Texto variante="rotulo" style={{ marginBottom: espaco.sm }}>
                Dia do fechamento
              </Texto>
              <TextInput style={campo} value={fechamento} onChangeText={setFechamento} keyboardType="number-pad" maxLength={2} />
            </View>
            <View style={{ flex: 1 }}>
              <Texto variante="rotulo" style={{ marginBottom: espaco.sm }}>
                Dia do vencimento
              </Texto>
              <TextInput style={campo} value={vencimento} onChangeText={setVencimento} keyboardType="number-pad" maxLength={2} />
            </View>
          </View>
          <Texto variante="legenda" style={{ marginTop: espaco.sm, lineHeight: 17 }}>
            Compras feitas no dia do fechamento ou depois entram na fatura seguinte. Esses dias aparecem no app do seu banco.
          </Texto>
        </Animated.View>
      )}

      <SeletorIconeCor icones={ICONES_CONTA} paleta={PALETA} icone={icone} cor={cor} onIcone={setIcone} onCor={setCor} />

      {id && (
        <Card style={{ flexDirection: 'row', alignItems: 'center', marginTop: espaco.md }}>
          <View style={{ flex: 1 }}>
            <Texto variante="forte">Ativa</Texto>
            <Texto variante="legenda" style={{ marginTop: 2 }}>
              Arquivada some das listas e do saldo geral.
            </Texto>
          </View>
          <Switch value={ativa} onValueChange={setAtiva} trackColor={{ true: c.primaria, false: c.borda }} thumbColor="#fff" />
        </Card>
      )}

      <Botao texto="Salvar" icone="check" onPress={salvar} />
    </KeyboardAwareScrollView>
  );
}
