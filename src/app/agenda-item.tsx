import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { mostrarToast } from '../components/Toast';
import { Botao, Segmentado } from '../components/ui';
import { excluirItemAgenda, obterItemAgenda, salvarItemAgenda } from '../db/agenda';
import { useModo } from '../seguranca/modo';
import { espaco, fonte, raio, useTema } from '../tema';
import { sincronizarAgenda } from '../utils/agendaCelular';
import { dataISO, textoParaCentavos } from '../utils/formato';
import { avisarMudancaDeDados } from '../utils/recarregar';
import { reagendarAvisos } from '../utils/notificacoes';
import { avisar } from '../components/Aviso';

type Tipo = 'boleto' | 'lembrete';

const paraTela = (iso: string) => {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
};

/** "15/12", "15/12/26", "15/12/2026" -> "2026-12-15" */
function lerData(t: string, hoje = new Date()): string | null {
  const m = t.trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/);
  if (!m) return null;
  const d = Number(m[1]);
  const mes = Number(m[2]);
  const ano = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : hoje.getFullYear();
  const dt = new Date(ano, mes - 1, d);
  if (dt.getMonth() !== mes - 1 || dt.getDate() !== d) return null;
  return dataISO(dt);
}

/** Anotar ou editar um boleto ou lembrete da Agenda. */
export default function TelaItemAgenda() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const { disfarce } = useModo();
  const p = useLocalSearchParams<{ id?: string; data?: string }>();
  const id = p.id ? Number(p.id) : undefined;
  const [tipo, setTipo] = useState<Tipo>('boleto');
  const [titulo, setTitulo] = useState('');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(paraTela(p.data && /^\d{4}-\d{2}-\d{2}$/.test(p.data) ? p.data : dataISO(new Date())));
  const [obs, setObs] = useState('');
  const [pago, setPago] = useState(false);

  useEffect(() => {
    if (!id) return;
    obterItemAgenda(db, id).then((l) => {
      if (!l) return;
      setTipo(l.tipo);
      setTitulo(l.titulo);
      setValor(l.valor_centavos ? (l.valor_centavos / 100).toFixed(2).replace('.', ',') : '');
      setData(paraTela(l.data));
      setObs(l.observacao ?? '');
      setPago(!!l.pago);
    });
  }, [db, id]);

  // atalhos de data
  const hoje = new Date();
  const atalhos = [
    { r: 'Hoje', d: hoje },
    { r: 'Amanhã', d: new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1) },
    { r: 'Dia 10', d: new Date(hoje.getFullYear(), hoje.getMonth() + (hoje.getDate() >= 10 ? 1 : 0), 10) },
    { r: 'Dia 20', d: new Date(hoje.getFullYear(), hoje.getMonth() + (hoje.getDate() >= 20 ? 1 : 0), 20) },
  ];

  const dataIso = lerData(data);
  const centavos = valor.trim() ? textoParaCentavos(valor) : null;
  const valido = !!titulo.trim() && !!dataIso && (tipo === 'lembrete' ? !valor.trim() || centavos !== null : centavos !== null);

  async function salvar() {
    if (!valido || !dataIso) return;
    try {
      await salvarItemAgenda(db, { id, tipo, titulo, data: dataIso, valorCentavos: centavos, observacao: obs });
      mostrarToast(id ? 'Atualizado' : tipo === 'boleto' ? 'Boleto anotado' : 'Lembrete anotado');
      avisarMudancaDeDados();
      reagendarAvisos(db);
      if (!disfarce) sincronizarAgenda(db).catch(() => {});
      router.back();
    } catch (e) {
      avisar('Não deu para salvar', e instanceof Error ? e.message : '');
    }
  }

  function apagar() {
    if (!id) return;
    avisar('Apagar da agenda?', titulo, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: async () => {
          await excluirItemAgenda(db, id);
          avisarMudancaDeDados();
          reagendarAvisos(db);
          if (!disfarce) sincronizarAgenda(db).catch(() => {});
          router.back();
        },
      },
    ]);
  }

  const campo = { backgroundColor: c.card, borderRadius: raio.md, borderWidth: 1, borderColor: c.borda, paddingHorizontal: espaco.md, paddingVertical: 14, fontSize: 16, fontFamily: fonte.semi, color: c.texto } as const;
  const rotulo = (t: string) => (
    <Texto variante="rotulo" style={{ marginTop: espaco.md, marginBottom: espaco.sm }}>
      {t}
    </Texto>
  );

  return (
    <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: espaco.md, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: id ? 'Editar' : 'Anotar na agenda' }} />
      <Segmentado<Tipo>
        opcoes={[
          { valor: 'boleto', rotulo: 'Boleto / conta' },
          { valor: 'lembrete', rotulo: 'Lembrete' },
        ]}
        valor={tipo}
        onChange={setTipo}
        fundo={c.card}
        corAtiva={c.cardElevado}
      />

      {rotulo(tipo === 'boleto' ? 'O que vai pagar' : 'Lembrar de')}
      <TextInput style={campo} value={titulo} onChangeText={setTitulo} placeholder={tipo === 'boleto' ? 'Ex.: Boleto MIDWAY, IPVA, Condomínio' : 'Ex.: Renovar seguro, Cancelar assinatura'} placeholderTextColor={c.textoSec} maxLength={60} autoFocus={!id} />

      <View style={{ flexDirection: 'row', gap: espaco.sm }}>
        <View style={{ flex: 1 }}>
          {rotulo(tipo === 'boleto' ? 'Valor' : 'Valor (opcional)')}
          <TextInput style={campo} value={valor} onChangeText={setValor} placeholder="R$ 0,00" placeholderTextColor={c.textoSec} keyboardType="decimal-pad" />
        </View>
        <View style={{ flex: 1 }}>
          {rotulo('Vence em')}
          <TextInput style={[campo, !dataIso && data.length >= 5 ? { borderColor: c.despesa } : null]} value={data} onChangeText={setData} placeholder="dd/mm/aaaa" placeholderTextColor={c.textoSec} keyboardType="numbers-and-punctuation" maxLength={10} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm, marginTop: espaco.sm }}>
        {atalhos.map((a) => {
          const ativo = dataIso === dataISO(a.d);
          return (
            <Tocavel key={a.r} vibrar onPress={() => setData(paraTela(dataISO(a.d)))} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: raio.total, borderWidth: 1.5, borderColor: ativo ? c.destaque : c.borda, backgroundColor: ativo ? c.destaque + '22' : c.card }}>
              <Texto variante="rotulo" cor={c.texto} style={{ fontFamily: ativo ? fonte.negrito : fonte.medio }}>
                {a.r}
              </Texto>
            </Tocavel>
          );
        })}
      </View>

      {rotulo('Observação (opcional)')}
      <TextInput style={[campo, { minHeight: 80, textAlignVertical: 'top' }]} value={obs} onChangeText={setObs} placeholder="Linha digitável, onde pagar..." placeholderTextColor={c.textoSec} maxLength={200} multiline />

      {pago && (
        <Texto variante="legenda" cor={c.renda} style={{ marginTop: espaco.md }}>
          Este item já foi pago. Para desfazer, segure ele na Agenda.
        </Texto>
      )}
      <Botao texto="Salvar" icone="check" desativado={!valido} onPress={salvar} />
      {id && <Botao texto="Apagar da agenda" icone="trash-can-outline" variante="perigo" onPress={apagar} />}
    </KeyboardAwareScrollView>
  );
}
