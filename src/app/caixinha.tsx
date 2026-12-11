import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Image, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { mostrarToast } from '../components/Toast';
import { Botao, Card, Icone, IconeCirculo, SeletorIconeCor } from '../components/ui';
import { PALETA } from '../constants/categorias';
import { definirFotoCaixinha, excluirCaixinha, obterCaixinha, salvarCaixinha } from '../db/extras';
import { apagarFotoCaixinha, escolherFotoCaixinha } from '../utils/fotoCaixinha';
import { espaco, fonte, raio, useTema } from '../tema';
import { deslocarMes, mesAtual, nomeDoMes, textoParaCentavos } from '../utils/formato';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { avisar } from '../components/Aviso';

const ICONES_CAIXINHA = ['piggy-bank-outline', 'airplane', 'beach', 'car', 'home-heart', 'laptop', 'cellphone', 'school-outline', 'shield-check-outline', 'gift-outline', 'ring', 'baby-carriage', 'bike', 'gamepad-variant', 'camera', 'paw'];

/** Criar ou editar uma caixinha (objetivo). */
export default function TelaCaixinha() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ? Number(params.id) : undefined;

  const [nome, setNome] = useState('');
  const [meta, setMeta] = useState('');
  const [prazo, setPrazo] = useState<string | null>(null);
  const [icone, setIcone] = useState(ICONES_CAIXINHA[0]);
  const [cor, setCor] = useState(PALETA[4]);
  const [foto, setFoto] = useState<string | null>(null);
  const [fotoOriginal, setFotoOriginal] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    obterCaixinha(db, id).then((cx) => {
      if (!cx) return;
      setNome(cx.nome);
      setMeta((cx.meta_centavos / 100).toFixed(2).replace('.', ','));
      setPrazo(cx.prazo);
      setIcone(cx.icone);
      setCor(cx.cor);
      setFoto(cx.foto);
      setFotoOriginal(cx.foto);
    });
  }, [db, id]);

  async function salvar() {
    const centavos = textoParaCentavos(meta);
    if (!nome.trim()) return avisar('Dê um nome', 'Ex.: Viagem, Reserva de emergência');
    if (centavos === null) return avisar('Qual a meta?', 'Digite um valor como 3.000,00');
    const salvo = await salvarCaixinha(db, { id, nome, icone, cor, meta: centavos, prazo });
    await definirFotoCaixinha(db, salvo, foto);
    if (fotoOriginal && fotoOriginal !== foto) apagarFotoCaixinha(fotoOriginal);
    mostrarToast(id ? 'Caixinha atualizada' : 'Caixinha criada');
    router.back();
  }

  function apagar() {
    if (!id) return;
    avisar('Apagar caixinha?', 'O histórico de depósitos dela também some.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: async () => {
          await excluirCaixinha(db, id);
          apagarFotoCaixinha(fotoOriginal);
          router.back();
        },
      },
    ]);
  }

  // prazos sugeridos: 3, 6, 12, 18, 24 meses
  const opcoesPrazo = [null, 3, 6, 12, 18, 24].map((m) => (m === null ? null : deslocarMes(mesAtual(), m)));

  return (
    <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: espaco.md, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: id ? 'Editar caixinha' : 'Nova caixinha' }} />

      {/* foto do objetivo: aparece grande no cartão da caixinha */}
      <Tocavel
        onPress={async () => {
          const nova = await escolherFotoCaixinha();
          if (!nova) return;
          if (foto && foto !== fotoOriginal) apagarFotoCaixinha(foto);
          setFoto(nova);
        }}
        style={{ height: 150, borderRadius: raio.lg, overflow: 'hidden', marginBottom: espaco.md, backgroundColor: cor + '22', borderWidth: foto ? 0 : 1.5, borderStyle: 'dashed', borderColor: cor, alignItems: 'center', justifyContent: 'center' }}
      >
        {foto ? (
          <>
            <Image source={{ uri: foto }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" />
            <View style={{ position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', gap: 8 }}>
              <View style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: raio.total, backgroundColor: 'rgba(0,0,0,0.55)' }}>
                <Texto variante="legenda" cor="#fff" style={{ fontFamily: fonte.negrito }}>
                  Trocar foto
                </Texto>
              </View>
              <Tocavel
                onPress={() => {
                  if (foto !== fotoOriginal) apagarFotoCaixinha(foto);
                  setFoto(null);
                }}
                style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: raio.total, backgroundColor: 'rgba(0,0,0,0.55)' }}
              >
                <Texto variante="legenda" cor="#fff" style={{ fontFamily: fonte.negrito }}>
                  Tirar
                </Texto>
              </Tocavel>
            </View>
          </>
        ) : (
          <>
            <Icone nome="image-plus" size={32} color={cor} />
            <Texto variante="legenda" cor={cor} style={{ marginTop: 6, fontFamily: fonte.negrito }}>
              Foto do objetivo (opcional)
            </Texto>
          </>
        )}
      </Tocavel>

      <Card style={{ alignItems: 'center', paddingVertical: espaco.lg }}>
        <Animated.View key={icone + cor} entering={FadeIn.duration(200)}>
          <IconeCirculo icone={icone} cor={cor} tamanho={76} />
        </Animated.View>
        <TextInput
          style={{ fontSize: 22, fontFamily: fonte.negrito, color: c.texto, textAlign: 'center', marginTop: espaco.md, minWidth: 200 }}
          value={nome}
          onChangeText={setNome}
          placeholder="Ex.: Viagem para o Nordeste"
          placeholderTextColor={c.inativo}
          maxLength={30}
          autoFocus={!id}
        />
      </Card>

      <Texto variante="rotulo" style={{ marginBottom: espaco.sm }}>
        Meta
      </Texto>
      <TextInput
        style={{ backgroundColor: c.card, borderRadius: raio.md, borderWidth: 1, borderColor: c.borda, paddingHorizontal: espaco.md, paddingVertical: 14, fontSize: 20, fontFamily: fonte.negrito, color: c.texto }}
        value={meta}
        onChangeText={setMeta}
        placeholder="R$ 0,00"
        placeholderTextColor={c.textoSec}
        keyboardType="decimal-pad"
      />

      <Texto variante="rotulo" style={{ marginTop: espaco.lg, marginBottom: espaco.sm }}>
        Prazo (opcional)
      </Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
        {opcoesPrazo.map((p) => {
          const ativo = p === prazo;
          return (
            <Tocavel
              key={p ?? 'sem'}
              onPress={() => setPrazo(p)}
              style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: raio.total, backgroundColor: ativo ? c.texto : c.card, borderWidth: 1, borderColor: ativo ? c.texto : c.borda }}
            >
              <Texto variante="rotulo" cor={ativo ? c.fundo : c.texto} style={{ fontFamily: fonte.semi, textTransform: 'capitalize' }}>
                {p ? nomeDoMes(p) : 'Sem prazo'}
              </Texto>
            </Tocavel>
          );
        })}
      </View>

      <SeletorIconeCor icones={ICONES_CAIXINHA} paleta={PALETA} icone={icone} cor={cor} onIcone={setIcone} onCor={setCor} />

      <Botao texto="Salvar" icone="check" onPress={salvar} />
      {id && <Botao texto="Apagar caixinha" icone="trash-can-outline" variante="perigo" onPress={apagar} />}
    </KeyboardAwareScrollView>
  );
}
