// Foto de perfil: escolhida na galeria pelo seletor do Android (não pede permissão de
// armazenamento) e copiada para a pasta privada do app. Nunca sai do celular.
import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

/** Abre a galeria e devolve o endereço da cópia salva no app, ou null se a pessoa cancelar. */
export async function escolherFotoPerfil(atual: string | null): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', allowsEditing: true, aspect: [1, 1], quality: 0.7 });
  if (r.canceled || !r.assets?.[0]) return null;
  // nome novo a cada troca para a imagem não ficar presa no cache
  const destino = new File(Paths.document, `perfil-${Date.now()}.jpg`);
  await new File(r.assets[0].uri).copy(destino);
  apagarFotoPerfil(atual);
  return destino.uri;
}

export function apagarFotoPerfil(uri: string | null) {
  if (!uri || !ehFotoDoApp(uri)) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // se o arquivo já não existe, não há o que apagar
  }
}

/** Cópia da foto para o banco de disfarce (arquivo separado). Devolve o endereço ou null. */
export async function copiarFotoParaDisfarce(uri?: string | null): Promise<string | null> {
  if (!uri) return null;
  try {
    const destino = new File(Paths.document, 'perfil-disfarce.jpg');
    if (destino.exists) destino.delete();
    await new File(uri).copy(destino);
    return destino.uri;
  } catch {
    return null;
  }
}

/** Só apaga arquivos de foto de perfil criados pelo próprio app (nunca um caminho qualquer). */
function ehFotoDoApp(uri: string) {
  const base = Paths.document.uri;
  return uri.startsWith(base) && /\/perfil-[\w-]+\.jpg$/.test(uri) && !uri.includes('..');
}
