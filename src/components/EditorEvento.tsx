import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { CORES_EVENTO, ICONES_EVENTO, salvarEvento, type Evento } from '../db/eventos';
import { espaco, fonte, raio, useTema } from '../tema';
import { Texto } from './Texto';
import { Tocavel } from './Tocavel';
import { mostrarToast } from './Toast';
import { Botao, IconeCirculo } from './ui';

/** Janela para criar ou renomear um evento. */
export function EditorEvento({ visivel, evento, onFechar }: { visivel: boolean; evento?: Evento | null; onFechar: (id: number | null) => void }) {
  const db = useSQLiteContext();
  const { c } = useTema();
  const [nome, setNome] = useState('');
  const [icone, setIcone] = useState(ICONES_EVENTO[0]);
  const [cor, setCor] = useState(CORES_EVENTO[0]);
  const [antes, setAntes] = useState(false);
  // preenche ao abrir
  if (visivel !== antes) {
    setAntes(visivel);
    if (visivel) {
      setNome(evento?.nome ?? '');
      setIcone(evento?.icone ?? ICONES_EVENTO[0]);
      setCor(evento?.cor ?? CORES_EVENTO[0]);
    }
  }

  async function salvar() {
    try {
      const id = await salvarEvento(db, { id: evento?.id, nome, icone, cor });
      mostrarToast(evento ? 'Evento atualizado' : 'Evento criado');
      onFechar(id);
    } catch (e) {
      mostrarToast((e as Error).message, 'erro');
    }
  }

  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={() => onFechar(null)} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }} onPress={() => onFechar(null)}>
          <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: raio.lg, borderTopRightRadius: raio.lg, padding: espaco.lg, paddingBottom: espaco.xl }}>
            <Texto variante="subtitulo">{evento ? 'Editar evento' : 'Novo evento ou viagem'}</Texto>
            <TextInput
              style={{ fontSize: 22, fontFamily: fonte.negrito, color: c.texto, borderBottomWidth: 1.5, borderColor: c.borda, paddingVertical: espaco.sm, marginTop: espaco.md }}
              value={nome}
              onChangeText={setNome}
              placeholder="Ex.: Viagem Floripa"
              placeholderTextColor={c.textoSec}
              maxLength={40}
              autoFocus
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: espaco.md }} keyboardShouldPersistTaps="handled">
              {ICONES_EVENTO.map((i) => (
                <Tocavel key={i} onPress={() => setIcone(i)} style={{ padding: 3, borderRadius: 18, borderWidth: 2, borderColor: i === icone ? c.texto : 'transparent' }}>
                  <IconeCirculo icone={i} cor={cor} suave={i !== icone} tamanho={42} />
                </Tocavel>
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
              {CORES_EVENTO.map((x) => (
                <Tocavel key={x} onPress={() => setCor(x)} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: x, borderWidth: 3, borderColor: x === cor ? c.texto : 'transparent' }} />
              ))}
            </View>
            <Botao texto={evento ? 'Salvar' : 'Criar evento'} icone="check" desativado={!nome.trim()} onPress={salvar} />
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
