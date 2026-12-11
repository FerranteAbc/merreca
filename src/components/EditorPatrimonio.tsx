import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { excluirItem, salvarItem, SUGESTOES, type ItemPatrimonio, type TipoItem } from '../db/patrimonio';
import { espaco, fonte, raio, useTema } from '../tema';
import { textoParaCentavos } from '../utils/formato';
import { Texto } from './Texto';
import { Tocavel } from './Tocavel';
import { mostrarToast } from './Toast';
import { Botao, IconeCirculo, Segmentado } from './ui';
import { avisar } from './Aviso';

const paraTexto = (c: number) => (c / 100).toFixed(2).replace('.', ',');

/** Janela para cadastrar ou editar um investimento, bem ou dívida. */
export function EditorPatrimonio({ visivel, item, tipoInicial, onFechar }: { visivel: boolean; item?: ItemPatrimonio | null; tipoInicial?: TipoItem; onFechar: () => void }) {
  const db = useSQLiteContext();
  const { c } = useTema();
  const [tipo, setTipo] = useState<TipoItem>('investimento');
  const [nome, setNome] = useState('');
  const [icone, setIcone] = useState(SUGESTOES.investimento[0].icone);
  const [cor, setCor] = useState(SUGESTOES.investimento[0].cor);
  const [valor, setValor] = useState('');
  const [taxa, setTaxa] = useState('');
  const [antes, setAntes] = useState(false);
  if (visivel !== antes) {
    setAntes(visivel);
    if (visivel) {
      const t = item?.tipo ?? tipoInicial ?? 'investimento';
      setTipo(t);
      setNome(item?.nome ?? '');
      setIcone(item?.icone ?? SUGESTOES[t][0].icone);
      setCor(item?.cor ?? SUGESTOES[t][0].cor);
      setValor(item ? paraTexto(item.valor_centavos) : '');
      setTaxa(item?.taxa_anual != null ? String(item.taxa_anual).replace('.', ',') : '');
    }
  }

  const centavos = valor.trim() === '' ? null : /^0+([.,]0*)?$/.test(valor.trim()) ? 0 : textoParaCentavos(valor);
  const taxaNum = taxa.trim() ? Number(taxa.replace(',', '.')) : null;

  async function salvar() {
    try {
      await salvarItem(db, { id: item?.id, nome, tipo, icone, cor, valorCentavos: centavos ?? 0, taxaAnual: taxaNum });
      mostrarToast(item ? 'Atualizado' : 'Adicionado ao patrimônio');
      onFechar();
    } catch (e) {
      mostrarToast((e as Error).message, 'erro');
    }
  }

  function excluir() {
    if (!item) return;
    avisar(`Excluir ${item.nome}?`, undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          await excluirItem(db, item.id);
          onFechar();
        },
      },
    ]);
  }

  const campo = { fontSize: 16, fontFamily: fonte.medio, color: c.texto, backgroundColor: c.fundo, borderRadius: raio.md, borderWidth: 1, borderColor: c.borda, paddingHorizontal: espaco.md, paddingVertical: 12 } as const;

  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={onFechar} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }} onPress={onFechar}>
          <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: raio.lg, borderTopRightRadius: raio.lg, padding: espaco.lg, paddingBottom: espaco.xl, maxHeight: '92%' }}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Texto variante="subtitulo" style={{ marginBottom: espaco.md }}>
                {item ? 'Editar' : 'Adicionar ao patrimônio'}
              </Texto>
              {!item && (
                <Segmentado<TipoItem>
                  opcoes={[
                    { valor: 'investimento', rotulo: 'Investimento' },
                    { valor: 'bem', rotulo: 'Bem' },
                    { valor: 'divida', rotulo: 'Dívida' },
                  ]}
                  valor={tipo}
                  onChange={(t) => {
                    setTipo(t);
                    setIcone(SUGESTOES[t][0].icone);
                    setCor(SUGESTOES[t][0].cor);
                  }}
                  fundo={c.fundo}
                  corAtiva={c.cardElevado}
                />
              )}
              {/* sugestões: um toque preenche nome, ícone e cor */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: espaco.md }} keyboardShouldPersistTaps="handled">
                {SUGESTOES[tipo].map((s) => {
                  const ativo = s.icone === icone;
                  return (
                    <Tocavel
                      key={s.nome}
                      onPress={() => {
                        setIcone(s.icone);
                        setCor(s.cor);
                        if (!nome.trim() || SUGESTOES[tipo].some((x) => x.nome === nome)) setNome(s.nome);
                      }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 5, paddingRight: 12, paddingVertical: 5, borderRadius: raio.total, borderWidth: 1.5, borderColor: ativo ? s.cor : c.borda }}
                    >
                      <IconeCirculo icone={s.icone} cor={s.cor} tamanho={26} />
                      <Texto variante="rotulo" cor={c.texto}>
                        {s.nome}
                      </Texto>
                    </Tocavel>
                  );
                })}
              </ScrollView>

              <Texto variante="rotulo" style={{ marginBottom: 6 }}>
                Nome
              </Texto>
              <TextInput style={campo} value={nome} onChangeText={setNome} placeholder="Ex.: Tesouro Selic 2029" placeholderTextColor={c.textoSec} maxLength={40} />

              <Texto variante="rotulo" style={{ marginTop: espaco.md, marginBottom: 6 }}>
                {tipo === 'divida' ? 'Quanto ainda deve (R$)' : 'Quanto vale hoje (R$)'}
              </Texto>
              <TextInput style={[campo, { fontSize: 24, fontFamily: fonte.extra }]} value={valor} onChangeText={setValor} placeholder="0,00" placeholderTextColor={c.textoSec} keyboardType="decimal-pad" />

              {tipo === 'investimento' && (
                <View>
                  <Texto variante="rotulo" style={{ marginTop: espaco.md, marginBottom: 6 }}>
                    Rende quanto ao ano? (% opcional, para a projeção)
                  </Texto>
                  <TextInput style={campo} value={taxa} onChangeText={setTaxa} placeholder="Ex.: 10,5" placeholderTextColor={c.textoSec} keyboardType="decimal-pad" maxLength={6} />
                </View>
              )}

              <Botao texto={item ? 'Salvar' : 'Adicionar'} icone="check" desativado={!nome.trim() || centavos === null || (taxaNum !== null && !Number.isFinite(taxaNum))} onPress={salvar} />
              {item && <Botao texto="Excluir" icone="trash-can-outline" variante="perigo" onPress={excluir} />}
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
