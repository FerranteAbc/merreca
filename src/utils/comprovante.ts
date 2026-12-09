// Fotos de comprovante: copiadas para uma pasta privada do app (não aparecem na galeria)
// e apagadas quando o lançamento deixa de usar a foto.
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import type { SQLiteDatabase } from 'expo-sqlite';

// o modo disfarce usa outra pasta: a limpeza de um nunca apaga as fotos do outro
const pasta = (disfarce = false) => new Directory(Paths.document, disfarce ? 'comprovantes-disfarce' : 'comprovantes');

/** Abre a galeria e devolve o endereço da cópia guardada no app, ou null se cancelar. */
export async function escolherComprovante(disfarce = false): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 0.6 });
  if (r.canceled || !r.assets?.[0]) return null;
  const dir = pasta(disfarce);
  dir.create({ idempotent: true, intermediates: true });
  const destino = new File(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`);
  await new File(r.assets[0].uri).copy(destino);
  return destino.uri;
}

/** Só aceita caminhos dentro da pasta de comprovantes do app. */
export function ehComprovanteDoApp(uri: string | null | undefined) {
  return !!uri && (uri.startsWith(pasta().uri) || uri.startsWith(pasta(true).uri)) && !uri.includes('..');
}

/**
 * Apaga fotos que nenhum lançamento usa mais (lançamento excluído, foto trocada,
 * ou foto escolhida numa transação que não foi salva). Não roda no modo disfarce,
 * porque aquele banco não conhece as fotos do banco real.
 */
export async function limparComprovantesOrfaos(db: SQLiteDatabase, disfarce = false) {
  const dir = pasta(disfarce);
  if (!dir.exists) return 0;
  const usados = new Set(
    (await db.getAllAsync<{ comprovante: string }>('SELECT comprovante FROM transacoes WHERE comprovante IS NOT NULL')).map((x) => x.comprovante),
  );
  const umaHora = Date.now() - 3_600_000;
  let n = 0;
  for (const item of dir.list()) {
    if (!(item instanceof File) || usados.has(item.uri)) continue;
    // deixa as recentes: podem ser de uma transação que ainda está sendo preenchida
    const mod = item.modificationTime ?? 0;
    if ((mod < 1e12 ? mod * 1000 : mod) > umaHora) continue; // aceita segundos ou milissegundos
    item.delete();
    n++;
  }
  return n;
}
