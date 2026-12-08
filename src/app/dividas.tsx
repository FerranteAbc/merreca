import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { mostrarToast } from '../components/Toast';
import { ValorAnimado } from '../components/ValorAnimado';
import { Botao, Card, EstadoVazio, Icone, Segmentado, Separador } from '../components/ui';
import { criarDivida, excluirDivida, listarDividas, receberDivida, type Divida } from '../db/extras';
import { espaco, fonte, raio, useDinheiro, useTema } from '../tema';
import { formatarData, textoParaCentavos } from '../utils/formato';

type Filtro = 'pendentes' | 'todas';

export default function TelaDividas() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const dinheiro = useDinheiro();
  const [lista, setLista] = useState<Divida[]>([]);
  const [filtro, setFiltro] = useState<Filtro>('pendentes');
  const [novo, setNovo] = useState(false);
  const [pessoa, setPessoa] = useState('');
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');

  const carregar = useCallback(() => {
    listarDividas(db, filtro === 'todas').then(setLista);
  }, [db, filtro]);

  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [carregar]),
  );

  // agrupa por pessoa
  const porPessoa = useMemo(() => {
    const m = new Map<string, Divida[]>();
    for (const d of lista) m.set(d.pessoa, [...(m.get(d.pessoa) ?? []), d]);
    return [...m.entries()].map(([nome, itens]) => ({
      nome,
      itens,
      pendente: itens.filter((d) => !d.recebido).reduce((s, d) => s + d.valor_centavos, 0),
    }));
  }, [lista]);
  const total = porPessoa.reduce((s, p) => s + p.pendente, 0);

  async function receber(d: Divida) {
    await receberDivida(db, d.id);
    mostrarToast(`${d.pessoa} pagou ${dinheiro(d.valor_centavos)}`);
    carregar();
  }

  function apagar(d: Divida) {
    Alert.alert('Apagar dívida?', `${d.pessoa} · ${dinheiro(d.valor_centavos)}`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: async () => {
          await excluirDivida(db, d.id);
          carregar();
        },
      },
    ]);
  }

  async function salvarNova() {
    const centavos = textoParaCentavos(valor);
    if (!pessoa.trim() || centavos === null) return;
    await criarDivida(db, { pessoa, valorCentavos: centavos, descricao });
    setNovo(false);
    setPessoa('');
    setValor('');
    setDescricao('');
    mostrarToast('Anotado');
    carregar();
  }

  const campo = { backgroundColor: c.fundo, borderRadius: raio.md, borderWidth: 1, borderColor: c.borda, paddingHorizontal: espaco.md, paddingVertical: 13, fontSize: 15, fontFamily: fonte.medio, color: c.texto, marginTop: espaco.sm } as const;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: espaco.md, paddingTop: 0, paddingBottom: 110 }}>
        <Card>
          <Texto variante="rotulo">Você tem a receber</Texto>
          <ValorAnimado centavos={total} variante="destaque" cor={c.renda} style={{ marginTop: 4 }} />
          <Texto variante="legenda" style={{ marginTop: 6, lineHeight: 17 }}>
            Quando alguém te pagar, toque em {'"'}Recebi{'"'}. Se veio de uma conta dividida, o gasto original passa a mostrar só a sua parte.
          </Texto>
        </Card>

        <View style={{ marginBottom: espaco.md }}>
          <Segmentado<Filtro>
            opcoes={[
              { valor: 'pendentes', rotulo: 'Pendentes' },
              { valor: 'todas', rotulo: 'Histórico' },
            ]}
            valor={filtro}
            onChange={setFiltro}
            fundo={c.card}
            corAtiva={c.cardElevado}
          />
        </View>

        {porPessoa.length === 0 ? (
          <EstadoVazio icone="account-cash-outline" titulo="Ninguém te deve" texto={'Divida uma conta ao lançar um gasto, ou escreva no assistente: "pizza 120 dividido com João".'} />
        ) : (
          porPessoa.map((p, i) => (
            <Animated.View key={p.nome} entering={FadeInDown.delay(i * 50).duration(300)} layout={LinearTransition.duration(250)}>
              <Card style={{ paddingVertical: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                  <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.primaria + '26', alignItems: 'center', justifyContent: 'center' }}>
                    <Texto variante="subtitulo" cor={c.primaria}>
                      {p.nome.charAt(0).toUpperCase()}
                    </Texto>
                  </View>
                  <Texto variante="subtitulo" style={{ flex: 1 }}>
                    {p.nome}
                  </Texto>
                  {p.pendente > 0 && (
                    <Texto variante="subtitulo" cor={c.renda}>
                      {dinheiro(p.pendente)}
                    </Texto>
                  )}
                </View>
                {p.itens.map((d) => (
                  <View key={d.id}>
                    <Separador />
                    <Tocavel escala={0.99} onLongPress={() => apagar(d)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, opacity: d.recebido ? 0.5 : 1 }}>
                      <View style={{ flex: 1 }}>
                        <Texto variante="forte" numberOfLines={1}>
                          {d.descricao || 'Sem descrição'}
                        </Texto>
                        <Texto variante="legenda">{formatarData(d.data)}</Texto>
                      </View>
                      <Texto variante="forte">{dinheiro(d.valor_centavos)}</Texto>
                      {d.recebido ? (
                        <Icone nome="check-circle" size={22} color={c.renda} />
                      ) : (
                        <Tocavel vibrar onPress={() => receber(d)} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: raio.total, backgroundColor: c.renda + '22' }}>
                          <Texto variante="legenda" cor={c.renda} style={{ fontFamily: fonte.negrito }}>
                            Recebi
                          </Texto>
                        </Tocavel>
                      )}
                    </Tocavel>
                  </View>
                ))}
              </Card>
            </Animated.View>
          ))
        )}
        {porPessoa.length > 0 && (
          <Texto variante="legenda" style={{ textAlign: 'center' }}>
            Segure um item para apagar
          </Texto>
        )}
      </ScrollView>

      <Tocavel
        vibrar
        onPress={() => setNovo(true)}
        style={{ position: 'absolute', right: 20, bottom: 28, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, height: 54, borderRadius: raio.total, backgroundColor: c.destaque }}
      >
        <Icone nome="plus" size={22} color={c.sobreDestaque} />
        <Texto variante="forte" cor={c.sobreDestaque}>
          Anotar
        </Texto>
      </Tocavel>

      <Modal visible={novo} transparent animationType="fade" onRequestClose={() => setNovo(false)} statusBarTranslucent>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }} onPress={() => setNovo(false)}>
          <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: raio.lg, borderTopRightRadius: raio.lg, padding: espaco.lg, paddingBottom: espaco.xl }}>
            <Texto variante="subtitulo">Alguém te deve</Texto>
            <TextInput style={campo} value={pessoa} onChangeText={setPessoa} placeholder="Quem?" placeholderTextColor={c.textoSec} autoCapitalize="words" autoFocus />
            <TextInput style={campo} value={valor} onChangeText={setValor} placeholder="Quanto? Ex.: 50,00" placeholderTextColor={c.textoSec} keyboardType="decimal-pad" />
            <TextInput style={campo} value={descricao} onChangeText={setDescricao} placeholder="Do quê? (opcional)" placeholderTextColor={c.textoSec} />
            <Botao texto="Salvar" icone="check" desativado={!pessoa.trim() || textoParaCentavos(valor) === null} onPress={salvarNova} />
          </Pressable>
        </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
