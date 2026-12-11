import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ActivityIndicator, TextInput, View } from 'react-native';
import { Texto } from '../components/Texto';
import { mostrarToast } from '../components/Toast';
import { Botao, Card, Icone, Segmentado } from '../components/ui';
import { abrirBackup, compararComCelular, gerarBackup, restaurarBackup, type ConteudoBackup } from '../db/backup';
import { definirAjuste } from '../db/banco';
import { espaco, fonte, raio, useTema } from '../tema';
import { dataISO } from '../utils/formato';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { avisar } from '../components/Aviso';

type Modo = 'exportar' | 'restaurar';

/** Cópia dos dados feita sozinha antes de restaurar: se o arquivo escolhido for velho, dá para voltar. */
const arquivoDeSeguranca = () => new File(Paths.document, 'antes-de-restaurar.mdbackup');

const dois = (n: number) => String(n).padStart(2, '0');
function quando(iso: string | null | undefined) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} às ${dois(d.getHours())}:${dois(d.getMinutes())}`;
}
const diaCurto = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');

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
  const [temSeguranca, setTemSeguranca] = useState(() => {
    try {
      return arquivoDeSeguranca().exists;
    } catch {
      return false;
    }
  });

  const forca = forcaSenha(senha);
  const corForca = forca <= 2 ? c.despesa : forca === 3 ? c.alerta : c.renda;
  const textoForca = forca <= 2 ? 'Fraca' : forca === 3 ? 'Média' : 'Forte';

  async function exportar() {
    if (senha.length < 8) return avisar('Senha curta', 'Use pelo menos 8 caracteres.');
    if (senha !== confirmacao) return avisar('As senhas não batem');
    setOcupado(true);
    try {
      const conteudo = await gerarBackup(db, senha);
      // data e hora no nome: dois backups no mesmo dia não ficam com o mesmo nome (e não dá para escolher o velho por engano)
      const agora = new Date();
      const arquivo = new File(Paths.cache, `merreca-${dataISO(agora)}-${dois(agora.getHours())}h${dois(agora.getMinutes())}.mdbackup`);
      if (arquivo.exists) arquivo.delete();
      arquivo.create();
      await arquivo.write(conteudo);
      await Sharing.shareAsync(arquivo.uri, { dialogTitle: 'Salvar backup', mimeType: 'application/octet-stream' });
      setSenha('');
      setConfirmacao('');
      await definirAjuste(db, 'ultimoBackup', dataISO(new Date()));
      mostrarToast('Backup gerado');
    } catch (e) {
      avisar('Não foi possível gerar o backup', e instanceof Error ? e.message : '');
    } finally {
      setOcupado(false);
    }
  }

  /** Troca os dados pelos do backup, guardando antes uma cópia do que está no celular. */
  async function trocarPelo(dados: ConteudoBackup, comCopia: boolean) {
    setOcupado(true);
    try {
      if (comCopia) {
        // se a cópia falhar, não restaura: nada é apagado sem ter para onde voltar
        const copia = await gerarBackup(db, senha);
        const f = arquivoDeSeguranca();
        if (f.exists) f.delete();
        f.create();
        await f.write(copia);
        setTemSeguranca(true);
      }
      await restaurarBackup(db, dados);
      setSenha('');
      avisar(
        'Backup restaurado',
        comCopia
          ? 'Feche e abra o app para ver tudo atualizado. Se faltar algo, volte aqui e toque em "Desfazer a última restauração", com a mesma senha.'
          : 'Feche e abra o app para ver tudo atualizado.',
      );
    } catch (e) {
      avisar('Erro ao restaurar', `${e instanceof Error ? e.message : ''}\n\nNada foi apagado.`);
    } finally {
      setOcupado(false);
    }
  }

  async function restaurar() {
    if (!senha) return avisar('Digite a senha do backup');
    const escolha = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: '*/*' });
    if (escolha.canceled || !escolha.assets?.[0]) return;
    setOcupado(true);
    try {
      const conteudo = await new File(escolha.assets[0].uri).text();
      const dados = await abrirBackup(conteudo, senha);
      const cmp = await compararComCelular(db, dados);
      setOcupado(false);
      const feito = quando(dados.criadoEm);
      const resumo =
        `Arquivo: ${escolha.assets[0].name}` +
        (feito ? `\nFeito em ${feito}` : '') +
        `\n${cmp.lancamentosNoBackup} lançamentos${cmp.ultimoNoBackup ? ` (o último em ${diaCurto(cmp.ultimoNoBackup)})` : ''}`;
      const aviso =
        cmp.perdidos > 0
          ? `\n\nAtenção: este celular tem ${cmp.perdidos} ${cmp.perdidos === 1 ? 'lançamento que não está' : 'lançamentos que não estão'} nesse arquivo. Talvez ele seja um backup antigo. Se restaurar, ${cmp.perdidos === 1 ? 'ele some' : 'eles somem'}, mas fica uma cópia para desfazer.`
          : '\n\nAntes de trocar, o app guarda uma cópia do que está no celular, para poder desfazer.';
      avisar(cmp.perdidos > 0 ? 'Esse backup parece mais antigo' : 'Substituir tudo?', resumo + aviso, [
        { text: 'Cancelar', style: 'cancel' },
        { text: cmp.perdidos > 0 ? 'Restaurar mesmo assim' : 'Restaurar', style: 'destructive', onPress: () => trocarPelo(dados, true) },
      ]);
    } catch (e) {
      setOcupado(false);
      avisar('Não foi possível abrir', e instanceof Error ? e.message : '');
    }
  }

  async function desfazer() {
    if (!senha) return avisar('Digite a senha', 'Use a mesma senha da restauração que você quer desfazer.');
    setOcupado(true);
    try {
      const dados = await abrirBackup(await arquivoDeSeguranca().text(), senha);
      setOcupado(false);
      const feito = quando(dados.criadoEm);
      avisar('Voltar como estava?', `Os dados voltam a ser os de antes da restauração${feito ? ` (${feito})` : ''}.`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Voltar', style: 'destructive', onPress: () => trocarPelo(dados, false) },
      ]);
    } catch (e) {
      setOcupado(false);
      avisar('Não foi possível desfazer', e instanceof Error ? e.message : '');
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
        <>
          <Botao texto="Escolher arquivo e restaurar" icone="folder-open-outline" onPress={restaurar} desativado={!senha} />
          {temSeguranca && <Botao texto="Desfazer a última restauração" icone="undo" variante="secundario" onPress={desfazer} desativado={!senha} />}
        </>
      )}

      <Texto variante="legenda" style={{ marginTop: espaco.lg, lineHeight: 17 }}>
        Dica: salve o arquivo no Google Drive ou mande para o seu e-mail. Para trocar de celular, instale o app no novo e use {'"'}Restaurar{'"'}. As fotos de comprovante e o PIN não vão no backup.
      </Texto>
    </KeyboardAwareScrollView>
  );
}
