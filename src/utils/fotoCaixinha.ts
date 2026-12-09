// Foto do objetivo da caixinha (a praia da viagem, o celular novo...). Escolhida no seletor
// do Android, sem permissão de armazenamento, e copiada para a pasta privada do app.
import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

export async function escolherFotoCaixinha(): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', allowsEditing: true, aspect: [16, 9], quality: 0.7 });
  if (r.canceled || !r.assets?.[0]) return null;
  const destino = new File(Paths.document, `caixinha-${Date.now()}.jpg`);
  await new File(r.assets[0].uri).copy(destino);
  return destino.uri;
}

/** Só apaga fotos de caixinha criadas pelo próprio app. */
export function apagarFotoCaixinha(uri: string | null | undefined) {
  if (!uri || !uri.startsWith(Paths.document.uri) || !/\/caixinha-\d+\.jpg$/.test(uri) || uri.includes('..')) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // já não existia
  }
}
