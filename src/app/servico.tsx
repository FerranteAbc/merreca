import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, Switch, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Texto } from '../components/Texto';
import { mostrarToast } from '../components/Toast';
import { Botao, Card, IconeCirculo, SeletorIconeCor } from '../components/ui';
import { ICONES_DISPONIVEIS, PALETA } from '../constants/categorias';
import { obterCategoria, obterServico, salvarServico } from '../db/banco';
import { espaco, fonte, useTema } from '../tema';
import { AreaTeclado } from '../components/AreaTeclado';

// ícones extras que fazem sentido para serviços e lugares
const ICONES_SERVICO = [
  'music-circle', 'play-circle', 'movie-open', 'television-play', 'cloud-outline', 'gamepad-variant',
  'card-account-details-outline', 'card-bulleted-outline', 'car-side', 'taxi', 'subway-variant', 'gas-station',
  'dumbbell', 'pill', 'lightning-bolt', 'water', 'moped', 'hamburger', 'coffee', 'store-outline',
  'shopping-outline', 'package-variant-closed', 'school-outline', 'book-open-variant', 'paw', 'scissors-cutting',
  ...ICONES_DISPONIVEIS,
].filter((v, i, a) => a.indexOf(v) === i);

/** Criar (?categoriaId=3) ou editar (?id=7) um serviço/lugar, ex.: "Spotify", "Padaria do Zé". */
export default function TelaServico() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const params = useLocalSearchParams<{ id?: string; categoriaId?: string }>();
  const id = params.id ? Number(params.id) : undefined;

  const [categoriaId, setCategoriaId] = useState(params.categoriaId ? Number(params.categoriaId) : 0);
  const [nomeCategoria, setNomeCategoria] = useState('');
  const [nome, setNome] = useState('');
  const [icone, setIcone] = useState('store-outline');
  const [cor, setCor] = useState(PALETA[5]);
  const [ativa, setAtiva] = useState(true);

  useEffect(() => {
    if (!id) return;
    obterServico(db, id).then((s) => {
      if (!s) return;
      setCategoriaId(s.categoria_id);
      setNome(s.nome);
      setIcone(s.icone);
      setCor(s.cor);
      setAtiva(!!s.ativa);
    });
  }, [db, id]);

  useEffect(() => {
    if (categoriaId) obterCategoria(db, categoriaId).then((x) => setNomeCategoria(x?.nome ?? ''));
  }, [db, categoriaId]);

  async function salvar() {
    if (!nome.trim()) return Alert.alert('Dê um nome', 'Ex.: Spotify, Padaria do bairro, Uber');
    if (!categoriaId) return;
    await salvarServico(db, { id, nome, icone, cor, categoriaId, ativa });
    mostrarToast(id ? 'Serviço atualizado' : `${nome.trim()} adicionado`);
    router.back();
  }

  return (
    <AreaTeclado>
      <ScrollView contentContainerStyle={{ padding: espaco.md, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: id ? 'Editar serviço' : 'Novo serviço' }} />

        <Card style={{ alignItems: 'center', paddingVertical: espaco.lg }}>
          <Animated.View key={icone + cor} entering={FadeIn.duration(200)}>
            <IconeCirculo icone={icone} cor={cor} tamanho={76} />
          </Animated.View>
          <TextInput
            style={{ fontSize: 22, fontFamily: fonte.negrito, color: c.texto, textAlign: 'center', marginTop: espaco.md, minWidth: 200 }}
            value={nome}
            onChangeText={setNome}
            placeholder="Ex.: Spotify, Padaria"
            placeholderTextColor={c.inativo}
            maxLength={30}
            autoFocus={!id}
          />
          {!!nomeCategoria && (
            <Texto variante="rotulo" style={{ marginTop: 6 }}>
              em {nomeCategoria}
            </Texto>
          )}
        </Card>

        <SeletorIconeCor icones={ICONES_SERVICO} paleta={PALETA} icone={icone} cor={cor} onIcone={setIcone} onCor={setCor} />

        {id && (
          <Card style={{ flexDirection: 'row', alignItems: 'center', marginTop: espaco.md }}>
            <View style={{ flex: 1 }}>
              <Texto variante="forte">Mostrar na lista</Texto>
              <Texto variante="legenda" style={{ marginTop: 2 }}>
                Desligado, ele some das opções, mas o histórico continua.
              </Texto>
            </View>
            <Switch value={ativa} onValueChange={setAtiva} trackColor={{ true: c.primaria, false: c.borda }} thumbColor="#fff" />
          </Card>
        )}

        <Botao texto="Salvar" icone="check" onPress={salvar} />
      </ScrollView>
    </AreaTeclado>
  );
}
