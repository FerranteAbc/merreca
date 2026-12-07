// Criptografia do banco com SQLCipher (só no APK; o Expo Go não tem SQLCipher).
// A chave é aleatória (256 bits), gerada no primeiro uso e guardada no Android Keystore
// via expo-secure-store. Ela nunca sai do aparelho e o usuário não precisa digitar nada.
import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import type { SQLiteDatabase } from 'expo-sqlite';

const NOME_CHAVE = 'chave_banco_v1';
let cifrado = false;

/** true se o banco deste aparelho está cifrado (para mostrar em Ajustes). */
export const bancoEstaCifrado = () => cifrado;

const paraHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/**
 * Precisa ser a PRIMEIRA coisa feita no banco, antes de qualquer leitura.
 * Devolve false quando o SQLCipher não está disponível (Expo Go).
 */
export async function aplicarChaveDoBanco(db: SQLiteDatabase) {
  // cipher_version não lê o arquivo do banco, então pode vir antes da chave
  const versao = await db.getFirstAsync<{ cipher_version?: string }>('PRAGMA cipher_version').catch(() => null);
  if (!versao?.cipher_version) {
    cifrado = false;
    return false;
  }

  let chave = await SecureStore.getItemAsync(NOME_CHAVE);
  if (!chave) {
    chave = paraHex(getRandomBytes(32));
    await SecureStore.setItemAsync(NOME_CHAVE, chave, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  }
  if (!/^[0-9a-f]{64}$/.test(chave)) throw new Error('Chave do banco inválida.');

  // chave em formato hexadecimal "cru": o SQLCipher usa direto, sem derivar de senha.
  // O valor vem do Keystore e foi validado acima (só 0-9a-f), então não há injeção aqui.
  await db.execAsync(`PRAGMA key = "x'${chave}'";`);

  // confere se a chave abriu o banco (erro aqui = arquivo de outra instalação)
  await db.getFirstAsync('SELECT count(*) FROM sqlite_master');
  cifrado = true;
  return true;
}
