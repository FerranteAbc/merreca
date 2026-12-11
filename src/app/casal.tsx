import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { comTransicao } from '../components/DepoisDaTransicao';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { mostrarToast } from '../components/Toast';
import { Botao, Card, EstadoVazio, Icone, TituloSecao } from '../components/ui';
import { definirAjuste } from '../db/banco';
import { calcularAcerto, compartilharTransacao, configCasal, gerarArquivoCasal, gerarCodigo, importarArquivoCasal, listarGastosCasal, marcarAcertado, removerGastoCasal, type GastoCasal } from '../db/casal';
import { espaco, fonte, raio, useDinheiro, useTema } from '../tema';
import { dataISO, formatarData } from '../utils/formato';
import { useFocoEDados } from '../utils/recarregar';
import { avisar } from '../components/Aviso';

type Recente = { id: number; data: string; valor_centavos: number; comentario: string | null; categoria: string; icone: string; cor: string };

/** Modo casal: gastos da casa divididos meio a meio, trocados por arquivo cifrado (sem servidor). */
function TelaCasal() {
  const db = useSQLiteContext();
  const { c, nome } = useTema();
  const insets = useSafeAreaInsets();
  const dinheiro = useDinheiro();
  const [gastos, setGastos] = useState<GastoCasal[]>([]);
  const [par, setPar] = useState('');
  const [codigo, setCodigo] = useState('');
  const [escolhendo, setEscolhendo] = useState<Recente[] | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(() => {
    listarGastosCasal(db).then(setGastos);
    configCasal(db).then((x) => {
      setPar(x.nome);
      setCodigo(x.codigo);
    });
  }, [db]);
  useFocoEDados(carregar);

  const acerto = calcularAcerto(gastos);
  const nomePar = par || 'seu par';

  async function salvarConfig(n: string, cod: string) {
    await definirAjuste(db, 'casalNome', n.trim().slice(0, 30));
    await definirAjuste(db, 'casalCodigo', cod.trim().toUpperCase().slice(0, 32));
  }

  async function abrirEscolha() {
    const r = await db.getAllAsync<Recente>(
      `SELECT t.id, t.data, t.valor_centavos, t.comentario, c.nome AS categoria, c.icone, c.cor FROM transacoes t JOIN categorias c ON c.id = t.categoria_id
        WHERE t.tipo = 'despesa' AND t.data >= date('now', '-60 day') AND t.id NOT IN (SELECT transacao_id FROM casal_gastos WHERE transacao_id IS NOT NULL)
        ORDER BY t.data DESC, t.id DESC LIMIT 80`,
    );
    setEscolhendo(r);
  }

  async function compartilhar(t: Recente) {
    await compartilharTransacao(db, t.id);
    setEscolhendo((l) => (l ?? []).filter((x) => x.id !== t.id));
    carregar();
  }

  async function enviar() {
    if (codigo.trim().length < 6) return avisar('Falta o código', 'Gere um código e passe para seu par (ou digite o que ele gerou). Os dois precisam usar o mesmo.');
    setOcupado(true);
    try {
      const conteudo = await gerarArquivoCasal(db, nome, codigo);
      const arq = new File(Paths.cache, `merreca-casal-${dataISO(new Date())}.merrecacasal`);
      if (arq.exists) arq.delete();
      arq.create();
      await arq.write(conteudo);
      await Sharing.shareAsync(arq.uri, { dialogTitle: `Enviar para ${nomePar}`, mimeType: 'application/octet-stream' });
      setTimeout(() => {
        try {
          if (arq.exists) arq.delete();
        } catch {
          // a pasta temporária é limpa pelo sistema
        }
      }, 60_000);
    } catch (e) {
      avisar('Não deu para gerar', e instanceof Error ? e.message : '');
    } finally {
      setOcupado(false);
    }
  }

  async function receber() {
    if (codigo.trim().length < 6) return avisar('Falta o código', 'Digite o mesmo código que seu par usou.');
    const escolha = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: '*/*' });
    if (escolha.canceled || !escolha.assets?.[0]) return;
    setOcupado(true);
    try {
      const arq = new File(escolha.assets[0].uri);
      if ((arq.size ?? 0) > 5_000_000) throw new Error('Arquivo grande demais.');
      const r = await importarArquivoCasal(db, await arq.text(), codigo);
      try {
        arq.delete();
      } catch {
        // cópia temporária
      }
      mostrarToast(r.novos ? `${r.novos} gasto${r.novos > 1 ? 's' : ''} de ${r.de || nomePar} recebido${r.novos > 1 ? 's' : ''}` : 'Tudo já estava em dia');
      carregar();
    } catch (e) {
      avisar('Não deu para ler', e instanceof Error ? e.message : '');
    } finally {
      setOcupado(false);
    }
  }

  function acertar() {
    avisar('Marcar como acertado?', 'Os gastos em aberto saem da conta. Peça para seu par apertar também (ou mande o arquivo de novo).', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Acertamos', onPress: async () => (await marcarAcertado(db), carregar(), mostrarToast('Tudo acertado 🤝')) },
    ]);
  }

  const campo = { backgroundColor: c.fundo, borderRadius: raio.md, borderWidth: 1, borderColor: c.borda, paddingHorizontal: espaco.md, paddingVertical: 12, fontSize: 15, fontFamily: fonte.medio, color: c.texto } as const;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: espaco.md, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* acerto */}
        <Card style={{ backgroundColor: acerto.saldo === 0 ? c.card : acerto.saldo > 0 ? c.renda + '16' : c.despesa + '14' }}>
          <Texto variante="legenda">Gastos da casa em aberto</Texto>
          <Texto variante="titulo">{dinheiro(acerto.total)}</Texto>
          <View style={{ flexDirection: 'row', gap: espaco.sm, marginTop: 10 }}>
            {[
              { r: 'Você pagou', v: acerto.eu },
              { r: `${nomePar.split(' ')[0]} pagou`, v: acerto.parceiro },
            ].map((x) => (
              <View key={x.r} style={{ flex: 1, backgroundColor: c.fundo, borderRadius: raio.md, padding: 10 }}>
                <Texto variante="legenda">{x.r}</Texto>
                <Texto variante="forte">{dinheiro(x.v)}</Texto>
              </View>
            ))}
          </View>
          <Texto variante="subtitulo" cor={acerto.saldo > 0 ? c.renda : acerto.saldo < 0 ? c.despesa : c.texto} style={{ marginTop: 12 }}>
            {acerto.saldo > 0 ? `${nomePar.split(' ')[0]} te deve ${dinheiro(acerto.saldo)}` : acerto.saldo < 0 ? `Você deve ${dinheiro(-acerto.saldo)} para ${nomePar.split(' ')[0]}` : 'Tudo certo entre vocês'}
          </Texto>
          {acerto.total > 0 && (
            <Tocavel vibrar onPress={acertar} style={{ alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 14, paddingVertical: 8, borderRadius: raio.total, backgroundColor: c.cardElevado }}>
              <Texto variante="rotulo" cor={c.texto} style={{ fontFamily: fonte.negrito }}>
                🤝 Acertamos
              </Texto>
            </Tocavel>
          )}
        </Card>

        {/* trocar arquivos */}
        <View style={{ flexDirection: 'row', gap: espaco.sm }}>
          <Tocavel vibrar disabled={ocupado} onPress={enviar} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: raio.lg, backgroundColor: c.destaque }}>
            <Icone nome="send-lock-outline" size={22} color={c.sobreDestaque} />
            <Texto variante="rotulo" cor={c.sobreDestaque} style={{ fontFamily: fonte.negrito }}>
              Enviar meus gastos
            </Texto>
          </Tocavel>
          <Tocavel vibrar disabled={ocupado} onPress={receber} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: raio.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.borda }}>
            <Icone nome="file-download-outline" size={22} color={c.texto} />
            <Texto variante="rotulo" cor={c.texto} style={{ fontFamily: fonte.negrito }}>
              Receber do par
            </Texto>
          </Tocavel>
        </View>

        <TituloSecao texto="Gastos da casa" acao={{ rotulo: 'Adicionar', onPress: abrirEscolha }} />
        {gastos.length === 0 ? (
          <EstadoVazio icone="home-heart" titulo="Nada dividido ainda" texto="Toque em Adicionar e escolha os gastos da casa (mercado, aluguel, luz...). Cada gasto é dividido meio a meio." />
        ) : (
          <Card style={{ paddingVertical: 4 }}>
            {gastos.map((g, k) => (
              <Animated.View key={g.uid} layout={LinearTransition.duration(200)}>
                <Tocavel
                  escala={0.99}
                  onLongPress={() =>
                    g.pagou === 'eu'
                      ? avisar('Tirar dos gastos da casa?', g.descricao, [
                          { text: 'Cancelar', style: 'cancel' },
                          { text: 'Tirar', style: 'destructive', onPress: async () => (await removerGastoCasal(db, g.uid), carregar()) },
                        ])
                      : undefined
                  }
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderTopWidth: k ? 1 : 0, borderColor: c.borda }}
                >
                  <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: g.pagou === 'eu' ? c.destaque + '33' : c.primaria + '33' }}>
                    <Texto variante="forte" cor={c.texto}>
                      {g.pagou === 'eu' ? (nome || 'E').charAt(0).toUpperCase() : (par || 'P').charAt(0).toUpperCase()}
                    </Texto>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Texto variante="forte" numberOfLines={1}>
                      {g.descricao}
                    </Texto>
                    <Texto variante="legenda">
                      {formatarData(g.data)} · {g.pagou === 'eu' ? 'você pagou' : `${nomePar.split(' ')[0]} pagou`}
                    </Texto>
                  </View>
                  <Texto variante="forte">{dinheiro(g.valor_centavos)}</Texto>
                </Tocavel>
              </Animated.View>
            ))}
          </Card>
        )}

        {/* configuração */}
        <TituloSecao texto="Combinar com seu par" />
        <Card>
          <Texto variante="rotulo">Nome do seu par</Texto>
          <TextInput style={[campo, { marginTop: 6 }]} value={par} onChangeText={setPar} onEndEditing={() => salvarConfig(par, codigo)} placeholder="Ex.: Ana" placeholderTextColor={c.textoSec} maxLength={30} />
          <Texto variante="rotulo" style={{ marginTop: espaco.md }}>
            Código secreto (o mesmo nos dois celulares)
          </Texto>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            <TextInput
              style={[campo, { flex: 1, letterSpacing: 2, fontFamily: fonte.negrito }]}
              value={codigo}
              onChangeText={(t) => setCodigo(t.toUpperCase())}
              onEndEditing={() => salvarConfig(par, codigo)}
              placeholder="Ex.: K7MQ2ZTB"
              placeholderTextColor={c.textoSec}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={32}
            />
            <Tocavel
              vibrar
              onPress={async () => {
                const novo = gerarCodigo();
                setCodigo(novo);
                await salvarConfig(par, novo);
                mostrarToast('Código gerado: passe para seu par pessoalmente');
              }}
              style={{ paddingHorizontal: 14, justifyContent: 'center', borderRadius: raio.md, backgroundColor: c.cardElevado }}
            >
              <Texto variante="rotulo" cor={c.texto} style={{ fontFamily: fonte.negrito }}>
                Gerar
              </Texto>
            </Tocavel>
          </View>
          <Texto variante="legenda" style={{ marginTop: 10, lineHeight: 17 }}>
            O arquivo vai cifrado com esse código: mesmo que alguém pegue o arquivo no WhatsApp, não consegue ler. Não mande o código junto com o arquivo.
          </Texto>
        </Card>
        <Botao texto="Como funciona" variante="secundario" icone="help-circle-outline" onPress={() => avisar('Modo casal', '1. Cada um adiciona os gastos da casa que pagou.\n2. Toque em "Enviar meus gastos" e mande o arquivo para seu par.\n3. Seu par toca em "Receber do par" e escolhe o arquivo (e faz o mesmo de volta).\n4. O app mostra quem deve quanto. Depois de acertar, toquem em "Acertamos".')} />
      </ScrollView>

      {/* escolher gastos para dividir */}
      <Modal visible={!!escolhendo} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setEscolhendo(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }} onPress={() => setEscolhendo(null)}>
          <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: espaco.lg, paddingBottom: insets.bottom + espaco.lg, maxHeight: '80%' }}>
            <Texto variante="titulo">Quais são da casa?</Texto>
            <Texto variante="legenda" style={{ marginTop: 4 }}>
              Toque para dividir meio a meio. Últimos 60 dias.
            </Texto>
            <ScrollView style={{ marginTop: espaco.md }}>
              {escolhendo?.length === 0 && <Texto variante="legenda">Nenhum gasto novo.</Texto>}
              {escolhendo?.map((t, i) => (
                <Animated.View key={t.id} entering={FadeInDown.delay(Math.min(i, 10) * 25).duration(220)}>
                  <Tocavel vibrar onPress={() => compartilhar(t)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: c.borda }}>
                    <Icone nome={t.icone} size={20} color={t.cor} />
                    <View style={{ flex: 1 }}>
                      <Texto variante="forte" numberOfLines={1}>
                        {t.comentario || t.categoria}
                      </Texto>
                      <Texto variante="legenda">{formatarData(t.data)}</Texto>
                    </View>
                    <Texto variante="forte">{dinheiro(t.valor_centavos)}</Texto>
                    <Icone nome="plus-circle-outline" size={22} color={c.primaria} />
                  </Tocavel>
                </Animated.View>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export default comTransicao(TelaCasal, { cabecalho: true });
