// PIN do app, PIN de disfarce e registro de tentativas de desbloqueio.
//
// Tudo fica no expo-secure-store (Android Keystore), fora do banco de dados. Assim:
// - o PIN nunca é guardado em texto: só o hash scrypt com sal aleatório;
// - o registro de acessos continua existindo mesmo no modo disfarce (que usa outro banco);
// - quem abrir o banco de disfarce não encontra nenhum sinal do PIN verdadeiro.
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

export type TipoPin = 'app' | 'disfarce';
export type ResultadoPin = 'app' | 'disfarce' | null;

export type Acesso = {
  t: number; // quando (ms)
  r: 'ok' | 'falha';
  m: 'biometria' | 'pin' | 'disfarce' | 'bloqueio-biometria';
};

const CHAVE_PIN: Record<TipoPin, string> = { app: 'pin_app_v1', disfarce: 'pin_disfarce_v1' };
const CHAVE_ACESSOS = 'acessos_v1';
const CHAVE_TRAVA = 'pin_trava_v1';
const MAX_ACESSOS = 40;
const OPCOES = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

// custo do scrypt: alto o bastante para atrasar força bruta, baixo para não travar o desbloqueio
const PARAMS = { N: 2 ** 14, r: 8, p: 1, dkLen: 32 };

type Guardado = { sal: string; hash: string; tam: number };

export const pinValido = (pin: string) => /^\d{4,6}$/.test(pin);

async function derivar(pin: string, sal: Uint8Array) {
  return scryptAsync(utf8ToBytes(pin), sal, PARAMS);
}

/** Comparação em tempo constante (não para no primeiro byte diferente). */
function iguais(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

async function lerPin(tipo: TipoPin): Promise<Guardado | null> {
  const v = await SecureStore.getItemAsync(CHAVE_PIN[tipo]);
  if (!v) return null;
  try {
    return JSON.parse(v) as Guardado;
  } catch {
    return null;
  }
}

export async function temPin(tipo: TipoPin) {
  return (await lerPin(tipo)) !== null;
}

/** Tamanhos dos PINs cadastrados (a tela de bloqueio testa quando o digitado chega num deles). */
export async function tamanhosDePin(): Promise<number[]> {
  const t = [await lerPin('app'), await lerPin('disfarce')].filter(Boolean).map((g) => g!.tam);
  return [...new Set(t)];
}

export async function definirPin(tipo: TipoPin, pin: string) {
  if (!pinValido(pin)) throw new Error('O PIN precisa ter de 4 a 6 números.');
  const outro = await lerPin(tipo === 'app' ? 'disfarce' : 'app');
  // os dois PINs têm o mesmo tamanho: cada tentativa é conferida uma vez só, e toda tentativa errada conta
  if (tipo === 'disfarce' && outro && outro.tam !== pin.length) throw new Error(`O PIN de disfarce precisa ter ${outro.tam} números, como o PIN do app.`);
  if (tipo === 'app' && outro && outro.tam !== pin.length) await SecureStore.deleteItemAsync(CHAVE_PIN.disfarce);
  if (outro && iguais(await derivar(pin, hexToBytes(outro.sal)), hexToBytes(outro.hash))) {
    throw new Error('O PIN de disfarce precisa ser diferente do PIN do app.');
  }
  const sal = getRandomBytes(16);
  const hash = await derivar(pin, sal);
  const g: Guardado = { sal: bytesToHex(sal), hash: bytesToHex(hash), tam: pin.length };
  await SecureStore.setItemAsync(CHAVE_PIN[tipo], JSON.stringify(g), OPCOES);
}

export async function removerPin(tipo: TipoPin) {
  await SecureStore.deleteItemAsync(CHAVE_PIN[tipo]);
  // sem PIN do app não existe disfarce
  if (tipo === 'app') await SecureStore.deleteItemAsync(CHAVE_PIN.disfarce);
}

/** Confere o PIN digitado. Devolve qual PIN bateu, ou null. */
export async function conferirPin(pin: string): Promise<ResultadoPin> {
  // a espera vale aqui também, não só na tela
  if ((await esperaRestante()) > 0) return null;
  for (const tipo of ['app', 'disfarce'] as const) {
    const g = await lerPin(tipo);
    if (!g || g.tam !== pin.length) continue;
    if (iguais(await derivar(pin, hexToBytes(g.sal)), hexToBytes(g.hash))) return tipo;
  }
  return null;
}

// ---------- trava contra força bruta ----------

type Trava = { falhas: number; ate: number };

async function lerTrava(): Promise<Trava> {
  try {
    return JSON.parse((await SecureStore.getItemAsync(CHAVE_TRAVA)) ?? '') as Trava;
  } catch {
    return { falhas: 0, ate: 0 };
  }
}

/** Milissegundos que ainda faltam de espera (0 = pode tentar). */
export async function esperaRestante() {
  return Math.max(0, (await lerTrava()).ate - Date.now());
}

/** Depois de 5 erros seguidos: 30 s de espera, dobrando a cada erro, até 15 min. */
export async function registrarErroDePin() {
  const t = await lerTrava();
  const falhas = t.falhas + 1;
  const ate = falhas >= 5 ? Date.now() + Math.min(30_000 * 2 ** (falhas - 5), 15 * 60_000) : 0;
  await SecureStore.setItemAsync(CHAVE_TRAVA, JSON.stringify({ falhas, ate }), OPCOES);
  return ate ? ate - Date.now() : 0;
}

export async function zerarTrava() {
  await SecureStore.deleteItemAsync(CHAVE_TRAVA);
}

// ---------- registro de acessos ----------

export async function listarAcessos(): Promise<Acesso[]> {
  try {
    const v = JSON.parse((await SecureStore.getItemAsync(CHAVE_ACESSOS)) ?? '[]');
    return Array.isArray(v) ? (v as Acesso[]) : [];
  } catch {
    return [];
  }
}

export async function registrarAcesso(r: Acesso['r'], m: Acesso['m']) {
  const lista = await listarAcessos();
  lista.unshift({ t: Date.now(), r, m });
  await SecureStore.setItemAsync(CHAVE_ACESSOS, JSON.stringify(lista.slice(0, MAX_ACESSOS)), OPCOES);
}

export async function limparAcessos() {
  await SecureStore.deleteItemAsync(CHAVE_ACESSOS);
}
