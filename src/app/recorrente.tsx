import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, Switch, TextInput, View } from 'react-native';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { mostrarToast } from '../components/Toast';
import { Botao, Card, IconeCirculo, Segmentado } from '../components/ui';
import type { TipoTransacao } from '../constants/categorias';
import { listarCategorias, listarContas, listarServicos, type Categoria, type Conta, type Servico } from '../db/banco';
import { excluirRecorrente, gerarRecorrentes, obterRecorrente, salvarRecorrente } from '../db/extras';
import { espaco, fonte, raio, useTema } from '../tema';
import { reagendarAvisos } from '../utils/notificacoes';
import { textoParaCentavos } from '../utils/formato';
import { AreaTeclado } from '../components/AreaTeclado';

/** Criar/editar um gasto (ou receita) fixo mensal. Aceita valores pré-preenchidos do caçador de assinaturas. */
export default function TelaRecorrente() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const p = useLocalSearchParams<{ id?: string; nome?: string; valor?: string; categoriaId?: string; servicoId?: string; contaId?: string; dia?: string }>();
  const id = p.id ? Number(p.id) : undefined;

  const [tipo, setTipo] = useState<TipoTransacao>('despesa');
  const [valor, setValor] = useState(p.valor ? (Number(p.valor) / 100).toFixed(2).replace('.', ',') : '');
  const [descricao, setDescricao] = useState(p.nome ?? '');
  const [categoriaId, setCategoriaId] = useState<number | null>(p.categoriaId ? Number(p.categoriaId) : null);
  const [servicoId, setServicoId] = useState<number | null>(p.servicoId ? Number(p.servicoId) : null);
  const [contaId, setContaId] = useState<number | null>(p.contaId ? Number(p.contaId) : null);
  const [dia, setDia] = useState(p.dia ?? String(new Date().getDate()));
  const [ativa, setAtiva] = useState(true);
  // vindo do caçador, o gasto deste mês normalmente já foi lançado
  const [jaPago, setJaPago] = useState(!!p.nome);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [contas, setContas] = useState<Conta[]>([]);

  useEffect(() => {
    listarContas(db).then((cs) => {
      setContas(cs);
      setContaId((atual) => atual ?? cs[0]?.id ?? null);
    });
    if (!id) return;
    obterRecorrente(db, id).then((r) => {
      if (!r) return;
      setTipo(r.tipo);
      setValor((r.valor_centavos / 100).toFixed(2).replace('.', ','));
      setDescricao(r.descricao ?? '');
      setCategoriaId(r.categoria_id);
      setServicoId(r.servico_id);
      setContaId(r.conta_id);
      setDia(String(r.dia));
      setAtiva(!!r.ativa);
    });
  }, [db, id]);

  useEffect(() => {
    listarCategorias(db, tipo).then(setCategorias);
  }, [db, tipo]);

  useEffect(() => {
    if (categoriaId) listarServicos(db, categoriaId).then(setServicos);
  }, [db, categoriaId]);
  const servicosVisiveis = categoriaId ? servicos.filter((s) => s.categoria_id === categoriaId) : [];

  async function salvar() {
    const centavos = textoParaCentavos(valor);
    const d = Number(dia);
    if (centavos === null) return Alert.alert('Valor inválido', 'Digite um valor como 1.500,00');
    if (categoriaId === null || contaId === null) return Alert.alert('Escolha a categoria e a conta');
    if (!(d >= 1 && d <= 31)) return Alert.alert('Dia inválido', 'Use um dia de 1 a 31.');
    await salvarRecorrente(db, { id, tipo, valorCentavos: centavos, categoriaId, servicoId, contaId, dia: d, descricao, ativa, jaPagoEsteMes: jaPago });
    // lança na hora o que já venceu (antes só acontecia ao reabrir o app)
    const lancados = await gerarRecorrentes(db);
    reagendarAvisos(db);
    mostrarToast(lancados > 0 ? `Gasto fixo salvo e ${lancados === 1 ? 'lançado' : `${lancados} lançamentos feitos`}` : id ? 'Gasto fixo atualizado' : 'Gasto fixo criado');
    router.back();
  }

  function apagar() {
    if (!id) return;
    Alert.alert('Apagar gasto fixo?', 'Os lançamentos já feitos continuam no extrato.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: async () => {
          await excluirRecorrente(db, id);
          reagendarAvisos(db);
          router.back();
        },
      },
    ]);
  }

  const campo = { backgroundColor: c.card, borderRadius: raio.md, borderWidth: 1, borderColor: c.borda, paddingHorizontal: espaco.md, paddingVertical: 14, fontSize: 16, fontFamily: fonte.semi, color: c.texto } as const;
  const chip = (key: string | number, ativo: boolean, cor: string, icone: string, rotulo: string, onPress: () => void) => (
    <Tocavel
      key={key}
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 6, paddingRight: 12, paddingVertical: 6, borderRadius: raio.total, borderWidth: 1.5, borderColor: ativo ? cor : c.borda, backgroundColor: ativo ? cor + '22' : c.card }}
    >
      <IconeCirculo icone={icone} cor={cor} tamanho={26} />
      <Texto variante="rotulo" cor={c.texto} style={{ fontFamily: ativo ? fonte.negrito : fonte.medio }}>
        {rotulo}
      </Texto>
    </Tocavel>
  );

  return (
    <AreaTeclado>
      <ScrollView contentContainerStyle={{ padding: espaco.md, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: id ? 'Editar fixo' : 'Novo gasto fixo' }} />

        <Segmentado<TipoTransacao>
          opcoes={[
            { valor: 'despesa', rotulo: 'Despesa fixa' },
            { valor: 'renda', rotulo: 'Receita fixa' },
          ]}
          valor={tipo}
          onChange={(t) => {
            setTipo(t);
            setCategoriaId(null);
            setServicoId(null);
          }}
          fundo={c.card}
          corAtiva={c.cardElevado}
        />

        <View style={{ flexDirection: 'row', gap: espaco.sm, marginTop: espaco.md }}>
          <View style={{ flex: 2 }}>
            <Texto variante="rotulo" style={{ marginBottom: espaco.sm }}>
              Valor por mês
            </Texto>
            <TextInput style={campo} value={valor} onChangeText={setValor} placeholder="R$ 0,00" placeholderTextColor={c.textoSec} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Texto variante="rotulo" style={{ marginBottom: espaco.sm }}>
              Todo dia
            </Texto>
            <TextInput style={campo} value={dia} onChangeText={setDia} keyboardType="number-pad" maxLength={2} />
          </View>
        </View>

        <Texto variante="rotulo" style={{ marginTop: espaco.md, marginBottom: espaco.sm }}>
          Descrição
        </Texto>
        <TextInput style={campo} value={descricao} onChangeText={setDescricao} placeholder="Ex.: Aluguel, Academia, Salário" placeholderTextColor={c.textoSec} maxLength={40} />

        <Texto variante="rotulo" style={{ marginTop: espaco.md, marginBottom: espaco.sm }}>
          Categoria
        </Texto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
          {categorias.map((x) => chip(x.id, x.id === categoriaId, x.cor, x.icone, x.nome, () => {
            setCategoriaId(x.id);
            setServicoId(null);
          }))}
        </View>

        {servicosVisiveis.length > 0 && (
          <>
            <Texto variante="rotulo" style={{ marginTop: espaco.md, marginBottom: espaco.sm }}>
              Serviço (opcional)
            </Texto>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
              {servicosVisiveis.map((s) => chip(s.id, s.id === servicoId, s.cor, s.icone, s.nome, () => setServicoId(s.id === servicoId ? null : s.id)))}
            </View>
          </>
        )}

        <Texto variante="rotulo" style={{ marginTop: espaco.md, marginBottom: espaco.sm }}>
          Conta
        </Texto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
          {contas.map((x) => chip(x.id, x.id === contaId, x.cor, x.icone, x.nome, () => setContaId(x.id)))}
        </View>

        <Card style={{ marginTop: espaco.lg }}>
          {!id && (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: espaco.sm }}>
              <View style={{ flex: 1 }}>
                <Texto variante="forte">Já lancei este mês</Texto>
                <Texto variante="legenda">Começa a lançar sozinho a partir do mês que vem</Texto>
              </View>
              <Switch value={jaPago} onValueChange={setJaPago} trackColor={{ true: c.primaria, false: c.borda }} thumbColor="#fff" />
            </View>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Texto variante="forte">Ativo</Texto>
              <Texto variante="legenda">Desligue para pausar sem apagar</Texto>
            </View>
            <Switch value={ativa} onValueChange={setAtiva} trackColor={{ true: c.primaria, false: c.borda }} thumbColor="#fff" />
          </View>
        </Card>

        <Botao texto="Salvar" icone="check" onPress={salvar} />
        {id && <Botao texto="Apagar gasto fixo" icone="trash-can-outline" variante="perigo" onPress={apagar} />}
      </ScrollView>
    </AreaTeclado>
  );
}
