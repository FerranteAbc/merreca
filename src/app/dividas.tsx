import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Contact, requestPermissionsAsync as pedirContatos } from 'expo-contacts';
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, Share, TextInput, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { mostrarToast } from '../components/Toast';
import { ValorAnimado } from '../components/ValorAnimado';
import { Botao, Card, EstadoVazio, Icone, Segmentado, Separador } from '../components/ui';
import { criarDivida, excluirDivida, listarDividas, mensagemDeCobranca, receberDivida, salvarTelefonePessoa, telefonesDasPessoas, type Divida } from '../db/extras';
import { espaco, fonte, raio, useDinheiro, useTema } from '../tema';
import { formatarData, textoParaCentavos } from '../utils/formato';

import { comTransicao } from '../components/DepoisDaTransicao';
import { avisar } from '../components/Aviso';
type Filtro = 'pendentes' | 'todas';

function TelaDividas() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const dinheiro = useDinheiro();
  const [lista, setLista] = useState<Divida[]>([]);
  const [filtro, setFiltro] = useState<Filtro>('pendentes');
  const [novo, setNovo] = useState(false);
  const [pessoa, setPessoa] = useState('');
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');
  const [telefone, setTelefone] = useState<string | null>(null);
  const [telefones, setTelefones] = useState<Record<string, string>>({});

  const carregar = useCallback(() => {
    listarDividas(db, filtro === 'todas').then(setLista);
    telefonesDasPessoas(db).then(setTelefones);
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
    avisar('Apagar dívida?', `${d.pessoa} · ${dinheiro(d.valor_centavos)}`, [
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

  /** Abre os contatos do celular para escolher quem te deve. */
  async function escolherContato() {
    try {
      if (!(await pedirContatos()).granted) return avisar('Sem acesso aos contatos', 'Permita o acesso aos contatos em Ajustes > Permissões do app.');
      const ct = await Contact.presentPicker();
      if (!ct) return;
      const nome = (await ct.getFullName()) || '';
      const fones = await ct.getPhones();
      if (nome) setPessoa(nome.slice(0, 40));
      setTelefone(fones.find((f) => /cel|mobile/i.test(f.label ?? ''))?.number ?? fones[0]?.number ?? null);
    } catch {
      avisar('Não deu para abrir os contatos');
    }
  }

  /** Cobra pelo WhatsApp (se tiver o número) ou pelo que a pessoa preferir. */
  async function cobrar(nome: string, pendente: number, itens: Divida[]) {
    const msg = mensagemDeCobranca(nome, dinheiro(pendente), itens.filter((d) => !d.recebido).map((d) => d.descricao ?? ''));
    const fone = telefones[nome.toLowerCase()];
    if (fone) {
      const ok = await Linking.openURL(`https://wa.me/${fone}?text=${encodeURIComponent(msg)}`).then(() => true).catch(() => false);
      if (ok) return;
    }
    Share.share({ message: msg });
  }

  async function salvarNova() {
    const centavos = textoParaCentavos(valor);
    if (!pessoa.trim() || centavos === null) return;
    await criarDivida(db, { pessoa, valorCentavos: centavos, descricao });
    await salvarTelefonePessoa(db, pessoa, telefone);
    setTelefone(null);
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
                {p.pendente > 0 && (
                  <Tocavel vibrar onPress={() => cobrar(p.nome, p.pendente, p.itens)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, marginBottom: 6, borderRadius: raio.total, backgroundColor: telefones[p.nome.toLowerCase()] ? '#25D36622' : c.fundo }}>
                    <Icone nome={telefones[p.nome.toLowerCase()] ? 'whatsapp' : 'share-variant-outline'} size={18} color={telefones[p.nome.toLowerCase()] ? '#1DA851' : c.texto} />
                    <Texto variante="legenda" cor={telefones[p.nome.toLowerCase()] ? '#1DA851' : c.texto} style={{ fontFamily: fonte.negrito }}>
                      {telefones[p.nome.toLowerCase()] ? 'Cobrar no WhatsApp' : 'Mandar lembrete'}
                    </Texto>
                  </Tocavel>
                )}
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
            <View style={{ flexDirection: 'row', gap: espaco.sm }}>
              <TextInput style={[campo, { flex: 1 }]} value={pessoa} onChangeText={(t) => (setPessoa(t), setTelefone(null))} placeholder="Quem?" placeholderTextColor={c.textoSec} autoCapitalize="words" autoFocus />
              <Tocavel vibrar onPress={escolherContato} accessibilityLabel="Escolher dos contatos" style={{ width: 54, marginTop: espaco.sm, borderRadius: raio.md, backgroundColor: c.primaria + '22', alignItems: 'center', justifyContent: 'center' }}>
                <Icone nome="account-box-outline" size={26} color={c.primaria} />
              </Tocavel>
            </View>
            {telefone && (
              <Texto variante="legenda" cor={c.renda} style={{ marginTop: -4, marginBottom: 6 }}>
                Contato com WhatsApp: dá para cobrar com um toque.
              </Texto>
            )}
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

export default comTransicao(TelaDividas, { cabecalho: true });
