import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, Switch, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Texto } from '../components/Texto';
import { mostrarToast } from '../components/Toast';
import { Tocavel } from '../components/Tocavel';
import { Botao, Card, Icone, IconeCirculo, SeletorIconeCor } from '../components/ui';
import { ICONES_DISPONIVEIS, PALETA, type TipoTransacao } from '../constants/categorias';
import { listarServicos, obterCategoria, salvarCategoria, type Servico } from '../db/banco';
import { espaco, fonte, raio, useTema } from '../tema';
import { AreaTeclado } from '../components/AreaTeclado';

/** Criar (?tipo=despesa) ou editar (?id=3) uma categoria. */
export default function TelaCategoria() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const params = useLocalSearchParams<{ id?: string; tipo?: TipoTransacao }>();
  const id = params.id ? Number(params.id) : undefined;

  const [tipo, setTipo] = useState<TipoTransacao>(params.tipo ?? 'despesa');
  const [nome, setNome] = useState('');
  const [icone, setIcone] = useState(ICONES_DISPONIVEIS[0]);
  const [cor, setCor] = useState(PALETA[0]);
  const [ativa, setAtiva] = useState(true);
  const [servicos, setServicos] = useState<Servico[]>([]);

  useFocusEffect(
    useCallback(() => {
      if (id) listarServicos(db, id, true).then(setServicos);
    }, [db, id]),
  );

  useEffect(() => {
    if (!id) return;
    obterCategoria(db, id).then((x) => {
      if (!x) return;
      setTipo(x.tipo);
      setNome(x.nome);
      setIcone(x.icone);
      setCor(x.cor);
      setAtiva(!!x.ativa);
    });
  }, [db, id]);

  async function salvar() {
    if (!nome.trim()) return Alert.alert('Dê um nome para a categoria');
    await salvarCategoria(db, { id, nome, icone, cor, tipo, ativa });
    mostrarToast(id ? 'Categoria atualizada' : 'Categoria criada');
    router.back();
  }

  return (
    <AreaTeclado>
      <ScrollView contentContainerStyle={{ padding: espaco.md, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: id ? 'Editar categoria' : `Nova categoria de ${tipo === 'despesa' ? 'despesa' : 'receita'}` }} />

        <Card style={{ alignItems: 'center', paddingVertical: espaco.lg }}>
          {/* key muda a cada troca para o ícone "saltar" de novo */}
          <Animated.View key={icone + cor} entering={FadeIn.duration(320)}>
            <IconeCirculo icone={icone} cor={cor} tamanho={76} />
          </Animated.View>
          <TextInput
            style={{ fontSize: 22, fontFamily: fonte.negrito, color: c.texto, textAlign: 'center', marginTop: espaco.md, minWidth: 200 }}
            value={nome}
            onChangeText={setNome}
            placeholder="Nome da categoria"
            placeholderTextColor={c.inativo}
            maxLength={30}
            autoFocus={!id}
          />
        </Card>

        <SeletorIconeCor icones={ICONES_DISPONIVEIS} paleta={PALETA} icone={icone} cor={cor} onIcone={setIcone} onCor={setCor} />

        {id && (
          <>
            <Texto variante="rotulo" style={{ marginTop: espaco.lg, marginBottom: espaco.sm }}>
              Serviços e lugares ({servicos.length}) · toque para editar
            </Texto>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
              {servicos.map((s) => (
                <Tocavel
                  key={s.id}
                  onPress={() => router.push({ pathname: '/servico', params: { id: String(s.id) } })}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingLeft: 5,
                    paddingRight: 12,
                    paddingVertical: 5,
                    borderRadius: raio.total,
                    backgroundColor: c.card,
                    opacity: s.ativa ? 1 : 0.45,
                  }}
                >
                  <IconeCirculo icone={s.icone} cor={s.cor} tamanho={24} />
                  <Texto variante="legenda" cor={c.texto} style={{ fontFamily: fonte.semi }}>
                    {s.nome}
                  </Texto>
                </Tocavel>
              ))}
              <Tocavel
                onPress={() => router.push({ pathname: '/servico', params: { categoriaId: String(id) } })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: raio.total, borderWidth: 1, borderStyle: 'dashed', borderColor: c.textoSec }}
              >
                <Icone nome="plus" size={14} color={c.texto} />
                <Texto variante="legenda" cor={c.texto} style={{ fontFamily: fonte.semi }}>
                  Novo
                </Texto>
              </Tocavel>
            </View>
          </>
        )}

        {id && (
          <Card style={{ flexDirection: 'row', alignItems: 'center', marginTop: espaco.md }}>
            <View style={{ flex: 1 }}>
              <Texto variante="forte">Categoria ativa</Texto>
              <Texto variante="legenda" style={{ marginTop: 2 }}>
                Arquivada some da lista, mas o histórico continua.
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
