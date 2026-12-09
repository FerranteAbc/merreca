import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ActivityIndicator, Alert, TextInput, View } from 'react-native';
import { Texto } from '../components/Texto';
import { mostrarToast } from '../components/Toast';
import { Botao, Card, Icone, Segmentado } from '../components/ui';
import { abrirBackup, gerarBackup, restaurarBackup } from '../db/backup';
import { definirAjuste } from '../db/banco';
import { espaco, fonte, raio, useTema } from '../tema';
import { dataISO } from '../utils/formato';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

type Modo = 'exportar' | 'restaurar';

/** Força mínima: 8+ caracteres misturando tipos. */
function forcaSenha(s: string) {
  let pontos = 0;
  if (s.length >= 8) pontos++;
  if (s.length >= 12) pontos++;
  if (/[a-z]/.test(s) && /[A-Z]/.test(s)) pontos++;
  if (/\d/.test(s)) pontos++;
  if (/[^A-Za-z0-9]/.test(s)) pontos++;
  return pontos; // 0..5
}

export default function TelaBackup() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const [modo, setModo] = useState<Modo>('exportar');
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const forca = forcaSenha(senha);
  const corForca = forca <= 2 ? c.despesa : forca === 3 ? c.alerta : c.renda;
  const textoForca = forca <= 2 ? 'Fraca' : forca === 3 ? 'Média' : 'Forte';

  async function exportar() {
    if (senha.length < 8) return Alert.alert('Senha curta', 'Use pelo menos 8 caracteres.');
    if (senha !== confirmacao) return Alert.alert('As senhas não batem');
    setOcupado(true);
    try {
      const conteudo = await gerarBackup(db, senha);
      const arquivo = new File(Paths.cache, `merreca-${dataISO(new Date())}.mdbackup`);
      if (arquivo.exists) arquivo.delete();
      arquivo.create();
      await arquivo.write(conteudo);
      await Sharing.shareAsync(arquivo.uri, { dialogTitle: 'Salvar backup', mimeType: 'application/octet-stream' });
      setSenha('');
      setConfirmacao('');
      await definirAjuste(db, 'ultimoBackup', dataISO(new Date()));
      mostrarToast('Backup gerado');
    } catch (e) {
      Alert.alert('Não foi possível gerar o backup', e instanceof Error ? e.message : '');
    } finally {
      setOcupado(false);
    }
  }

  async function restaurar() {
    if (!senha) return Alert.alert('Digite a senha do backup');
    const escolha = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: '*/*' });
    if (escolha.canceled || !escolha.assets?.[0]) return;
    setOcupado(true);
    try {
      const conteudo = await new File(escolha.assets[0].uri).text();
      const dados = await abrirBackup(conteudo, senha);
      setOcupado(false);
      Alert.alert('Substituir tudo?', 'Os dados atuais deste celular serão trocados pelos do backup.', [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Restaurar',
          style: 'destructive',
          onPress: async () => {
            setOcupado(true);
            try {
              await restaurarBackup(db, dados);
              setSenha('');
              Alert.alert('Backup restaurado', 'Feche e abra o app para ver tudo atualizado.');
            } catch (e) {
              Alert.alert('Erro ao restaurar', e instanceof Error ? e.message : '');
            } finally {
              setOcupado(false);
            }
          },
        },
      ]);
    } catch (e) {
      setOcupado(false);
      Alert.alert('Não foi possível abrir', e instanceof Error ? e.message : '');
    }
  }

  const campo = { backgroundColor: c.card, borderRadius: raio.md, borderWidth: 1, borderColor: c.borda, paddingHorizontal: espaco.md, paddingVertical: 14, fontSize: 16, fontFamily: fonte.semi, color: c.texto, marginTop: espaco.sm } as const;

  return (
    <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: espaco.md, paddingTop: 0, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Card>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Icone nome="shield-lock-outline" size={30} color={c.renda} />
          <Texto variante="rotulo" cor={c.texto} style={{ flex: 1, lineHeight: 19 }}>
            O arquivo é cifrado com AES-256-GCM e a chave sai da sua senha (scrypt). Sem a senha ninguém abre — nem você. Guarde a senha num lugar seguro.
          </Texto>
        </View>
      </Card>

      <Segmentado<Modo>
        opcoes={[
          { valor: 'exportar', rotulo: 'Fazer backup' },
          { valor: 'restaurar', rotulo: 'Restaurar' },
        ]}
        valor={modo}
        onChange={(m) => {
          setModo(m);
          setSenha('');
          setConfirmacao('');
        }}
        fundo={c.card}
        corAtiva={c.cardElevado}
      />

      <Texto variante="rotulo" style={{ marginTop: espaco.lg }}>
        {modo === 'exportar' ? 'Crie uma senha para o arquivo' : 'Senha usada ao fazer o backup'}
      </Texto>
      <TextInput style={campo} value={senha} onChangeText={setSenha} secureTextEntry placeholder="Senha" placeholderTextColor={c.textoSec} autoCapitalize="none" autoCorrect={false} />
      {modo === 'exportar' && (
        <>
          {senha.length > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
              <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.borda, overflow: 'hidden' }}>
                <View style={{ width: `${(forca / 5) * 100}%`, height: 6, backgroundColor: corForca }} />
              </View>
              <Texto variante="legenda" cor={corForca}>
                {textoForca}
              </Texto>
            </View>
          )}
          <TextInput style={campo} value={confirmacao} onChangeText={setConfirmacao} secureTextEntry placeholder="Repita a senha" placeholderTextColor={c.textoSec} autoCapitalize="none" autoCorrect={false} />
        </>
      )}

      {ocupado ? (
        <View style={{ alignItems: 'center', marginTop: espaco.xl, gap: 8 }}>
          <ActivityIndicator color={c.primaria} />
          <Texto variante="rotulo">Cifrando... pode levar alguns segundos</Texto>
        </View>
      ) : modo === 'exportar' ? (
        <Botao texto="Gerar e salvar backup" icone="lock-outline" onPress={exportar} desativado={senha.length < 8 || senha !== confirmacao} />
      ) : (
        <Botao texto="Escolher arquivo e restaurar" icone="folder-open-outline" onPress={restaurar} desativado={!senha} />
      )}

      <Texto variante="legenda" style={{ marginTop: espaco.lg, lineHeight: 17 }}>
        Dica: salve o arquivo no Google Drive ou mande para o seu e-mail. Para trocar de celular, instale o app no novo e use {'"'}Restaurar{'"'}. As fotos de comprovante e o PIN não vão no backup.
      </Texto>
    </KeyboardAwareScrollView>
  );
}
