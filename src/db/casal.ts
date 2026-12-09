// Modo casal sem servidor: cada um marca os gastos da casa no próprio celular e manda
// um arquivo para o outro (WhatsApp, Drive, Bluetooth...). O arquivo é cifrado com
// AES-256-GCM usando um código que só vocês dois sabem. O app soma quem pagou o quê
// e mostra quem deve quanto para quem acertar.
import { gcm } from '@noble/ciphers/aes.js';
import { bytesToUtf8, utf8ToBytes } from '@noble/ciphers/utils.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { getRandomBytes } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { paraBase64, deBase64 } from './backup';
import { definirAjuste, obterAjustes } from './banco';

export type GastoCasal = {
  uid: string;
  data: string;
  valor_centavos: number;
  descricao: string;
  categoria: string | null;
  pagou: 'eu' | 'parceiro';
  transacao_id: number | null;
  acertado: number;
};

const FORMATO = 'merreca-casal-1';
const PARAMS = { N: 2 ** 15, r: 8, p: 1, dkLen: 32 };

function novoUid(aleatorio: (n: number) => Uint8Array = getRandomBytes) {
  return [...aleatorio(12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function listarGastosCasal(db: SQLiteDatabase, incluirAcertados = false) {
  return db.getAllAsync<GastoCasal>(`SELECT * FROM casal_gastos ${incluirAcertados ? '' : 'WHERE acertado = 0'} ORDER BY data DESC, criado_em DESC`);
}

/** Marca um gasto seu como "da casa" (dividido meio a meio). */
export async function compartilharTransacao(db: SQLiteDatabase, transacaoId: number) {
  const t = await db.getFirstAsync<{ data: string; valor_centavos: number; comentario: string | null; categoria: string }>(
    'SELECT t.data, t.valor_centavos, t.comentario, c.nome AS categoria FROM transacoes t JOIN categorias c ON c.id = t.categoria_id WHERE t.id = ? AND t.tipo = ?',
    [transacaoId, 'despesa'],
  );
  if (!t) throw new Error('Lançamento não encontrado.');
  if (await db.getFirstAsync('SELECT uid FROM casal_gastos WHERE transacao_id = ?', [transacaoId])) return null;
  const uid = novoUid();
  await db.runAsync('INSERT INTO casal_gastos (uid, data, valor_centavos, descricao, categoria, pagou, transacao_id) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    uid, t.data, t.valor_centavos, t.comentario || t.categoria, t.categoria, 'eu', transacaoId,
  ]);
  return uid;
}

export function removerGastoCasal(db: SQLiteDatabase, uid: string) {
  return db.runAsync('DELETE FROM casal_gastos WHERE uid = ? AND acertado = 0', [uid]);
}

/** Saldo do casal: positivo = o parceiro te deve; negativo = você deve. Cada gasto é meio a meio. */
export function calcularAcerto(gastos: Pick<GastoCasal, 'valor_centavos' | 'pagou' | 'acertado'>[]) {
  let eu = 0;
  let parceiro = 0;
  for (const g of gastos) {
    if (g.acertado) continue;
    if (g.pagou === 'eu') eu += g.valor_centavos;
    else parceiro += g.valor_centavos;
  }
  return { eu, parceiro, total: eu + parceiro, saldo: Math.round((eu - parceiro) / 2) };
}

/** "Acertamos": zera tudo que estava em aberto (nos dois celulares, cada um aperta o seu). */
export function marcarAcertado(db: SQLiteDatabase) {
  return db.runAsync('UPDATE casal_gastos SET acertado = 1 WHERE acertado = 0');
}

// ---------------------------------------------------------------- arquivo

type Pacote = { formato: typeof FORMATO; de: string; gastos: { uid: string; data: string; valor: number; descricao: string; categoria: string | null; acertado: number }[] };

/** Código para os dois combinarem: 8 letras fáceis de ditar (sem 0/O, 1/I). */
export function gerarCodigo(aleatorio: (n: number) => Uint8Array = getRandomBytes) {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return [...aleatorio(8)].map((b) => letras[b % letras.length]).join('');
}

const chaveDoCodigo = (codigo: string, sal: Uint8Array) => scryptAsync(utf8ToBytes(codigo.trim().toUpperCase()), sal, PARAMS);

/** Monta o arquivo com os SEUS gastos da casa (os que você pagou). */
export async function gerarArquivoCasal(db: SQLiteDatabase, nome: string, codigo: string, aleatorio: (n: number) => Uint8Array = getRandomBytes) {
  if (codigo.trim().length < 6) throw new Error('Combine um código de pelo menos 6 letras com seu par.');
  const meus = await db.getAllAsync<GastoCasal>("SELECT * FROM casal_gastos WHERE pagou = 'eu' ORDER BY data");
  const pacote: Pacote = { formato: FORMATO, de: nome.trim().slice(0, 30), gastos: meus.map((g) => ({ uid: g.uid, data: g.data, valor: g.valor_centavos, descricao: g.descricao, categoria: g.categoria, acertado: g.acertado })) };
  const sal = aleatorio(16);
  const nonce = aleatorio(12);
  const cifrado = gcm(await chaveDoCodigo(codigo, sal), nonce).encrypt(utf8ToBytes(JSON.stringify(pacote)));
  return JSON.stringify({ formato: FORMATO, sal: paraBase64(sal), nonce: paraBase64(nonce), dados: paraBase64(cifrado) });
}

/** Lê o arquivo do seu par: os gastos dele entram como "parceiro pagou". Não duplica. */
export async function importarArquivoCasal(db: SQLiteDatabase, texto: string, codigo: string) {
  let arq: { formato?: string; sal?: string; nonce?: string; dados?: string };
  try {
    arq = JSON.parse(texto);
  } catch {
    throw new Error('Esse arquivo não é do modo casal.');
  }
  if (arq.formato !== FORMATO || !arq.sal || !arq.nonce || !arq.dados) throw new Error('Esse arquivo não é do modo casal.');
  let pacote: Pacote;
  try {
    const claro = gcm(await chaveDoCodigo(codigo, deBase64(arq.sal)), deBase64(arq.nonce)).decrypt(deBase64(arq.dados));
    pacote = JSON.parse(bytesToUtf8(claro));
  } catch {
    throw new Error('Código errado (ou arquivo corrompido).');
  }
  if (pacote.formato !== FORMATO || !Array.isArray(pacote.gastos)) throw new Error('Arquivo inválido.');
  let novos = 0;
  await db.withTransactionAsync(async () => {
    for (const g of pacote.gastos.slice(0, 5000)) {
      if (typeof g.uid !== 'string' || !/^[a-f0-9]{24}$/.test(g.uid) || !/^\d{4}-\d{2}-\d{2}$/.test(String(g.data)) || !(Number.isInteger(g.valor) && g.valor > 0)) continue;
      const ja = await db.getFirstAsync<{ pagou: string; acertado: number }>('SELECT pagou, acertado FROM casal_gastos WHERE uid = ?', [g.uid]);
      if (ja) {
        // o acerto feito do lado de lá também vale aqui
        if (g.acertado && !ja.acertado && ja.pagou === 'parceiro') await db.runAsync('UPDATE casal_gastos SET acertado = 1 WHERE uid = ?', [g.uid]);
        continue;
      }
      await db.runAsync('INSERT INTO casal_gastos (uid, data, valor_centavos, descricao, categoria, pagou, acertado) VALUES (?, ?, ?, ?, ?, ?, ?)', [
        g.uid, g.data, g.valor, String(g.descricao ?? 'Gasto').slice(0, 60), g.categoria ? String(g.categoria).slice(0, 40) : null, 'parceiro', g.acertado ? 1 : 0,
      ]);
      novos++;
    }
  });
  if (pacote.de) await definirAjuste(db, 'casalNome', pacote.de);
  return { novos, de: pacote.de };
}

export async function configCasal(db: SQLiteDatabase) {
  const a = await obterAjustes(db);
  return { nome: a.casalNome ?? '', codigo: a.casalCodigo ?? '' };
}
