// Backup criptografado: todas as tabelas viram JSON, que é cifrado com AES-256-GCM.
// A chave sai da sua senha via scrypt (lento de propósito, para dificultar força bruta).
// Sem a senha, o arquivo é inútil — e não há como recuperar se você esquecer.
import { gcm } from '@noble/ciphers/aes.js';
import { bytesToUtf8, utf8ToBytes } from '@noble/ciphers/utils.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { getRandomBytes } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

// ordem preferida na restauração (chaves estrangeiras). Tabela nova que não estiver aqui entra
// sozinha no fim: o backup sempre leva TODAS as tabelas do banco, mesmo as de versões futuras.
export const TABELAS_CONHECIDAS = [
  'categorias',
  'contas',
  'servicos',
  'eventos',
  'evento_reservas',
  'transacoes',
  'orcamentos',
  'transferencias',
  'recorrentes',
  'caixinhas',
  'caixinha_movimentos',
  'dividas',
  'patrimonio',
  'patrimonio_historico',
  'agenda',
  'pessoas',
  'lista_compras',
  'desafios',
  'casal_gastos',
  'ajustes',
] as const;

const PARAMS_SCRYPT = { N: 2 ** 15, r: 8, p: 1, dkLen: 32 };

/** Ajustes que pertencem a este celular e não vêm do backup (um backup antigo não desliga o bloqueio). */
const AJUSTES_DO_APARELHO = [
  'bloqueio',
  'bloquearPrints',
  'fotoPerfil',
  'convidouLeitor',
  'leitorAutomatico',
  'importadosBanco',
  'alertasLidos',
  // agenda do celular: os ids de eventos só valem neste aparelho
  'agendaSincronizar',
  'agendaCalendario',
  'agendaCalendarioNome',
  'agendaEventos',
  'agendaLerCelular',
  'testador',
];
const FORMATO = 'minhas-despesas-backup'; // identificador interno do formato: não mudar, senão backups antigos deixam de abrir
const VERSAO = 1;

// --- base64 simples (sem depender de atob/btoa) ---
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function paraBase64(b: Uint8Array) {
  let s = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    s += ALFABETO[(n >> 18) & 63] + ALFABETO[(n >> 12) & 63];
    s += i + 1 < b.length ? ALFABETO[(n >> 6) & 63] : '=';
    s += i + 2 < b.length ? ALFABETO[n & 63] : '=';
  }
  return s;
}
export function deBase64(s: string) {
  const limpo = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((limpo.length * 3) / 4));
  let j = 0;
  for (let i = 0; i < limpo.length; i += 4) {
    const n =
      (ALFABETO.indexOf(limpo[i]) << 18) |
      (ALFABETO.indexOf(limpo[i + 1]) << 12) |
      ((ALFABETO.indexOf(limpo[i + 2] ?? 'A') & 63) << 6) |
      (ALFABETO.indexOf(limpo[i + 3] ?? 'A') & 63);
    out[j++] = (n >> 16) & 255;
    if (limpo[i + 2] !== undefined) out[j++] = (n >> 8) & 255;
    if (limpo[i + 3] !== undefined) out[j++] = n & 255;
  }
  return out.slice(0, j);
}

/** Todas as tabelas do banco, na ordem de restauração. Nomes vêm do próprio SQLite, nunca de um arquivo. */
export async function tabelasDoBanco(db: SQLiteDatabase) {
  const existentes = (
    await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
  ).map((t) => t.name);
  const conhecidas = TABELAS_CONHECIDAS.filter((t) => existentes.includes(t));
  return [...conhecidas, ...existentes.filter((t) => !(TABELAS_CONHECIDAS as readonly string[]).includes(t))];
}

async function derivarChave(senha: string, sal: Uint8Array) {
  return scryptAsync(utf8ToBytes(senha.normalize('NFKC')), sal, PARAMS_SCRYPT);
}

/** Gera o conteúdo do arquivo de backup (texto JSON com os dados cifrados). */
export async function gerarBackup(db: SQLiteDatabase, senha: string, aleatorio: (n: number) => Uint8Array = getRandomBytes) {
  const dados: Record<string, unknown[]> = {};
  for (const t of await tabelasDoBanco(db)) dados[t] = await db.getAllAsync(`SELECT * FROM "${t}"`);
  const versaoBanco = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;

  const sal = aleatorio(16);
  const nonce = aleatorio(12);
  const chave = await derivarChave(senha, sal);
  const cifrado = gcm(chave, nonce).encrypt(utf8ToBytes(JSON.stringify({ versaoBanco, dados })));

  return JSON.stringify({
    formato: FORMATO,
    versao: VERSAO,
    kdf: { alg: 'scrypt', ...PARAMS_SCRYPT, sal: paraBase64(sal) },
    cifra: { alg: 'AES-256-GCM', nonce: paraBase64(nonce) },
    dados: paraBase64(cifrado),
    criado_em: new Date().toISOString(),
  });
}

/** Decifra e confere o arquivo. Lança erro com mensagem amigável se a senha estiver errada. */
export async function abrirBackup(conteudo: string, senha: string) {
  let arq: { formato?: string; criado_em?: string; kdf: { sal: string; N: number; r: number; p: number }; cifra: { nonce: string }; dados: string };
  try {
    arq = JSON.parse(conteudo);
  } catch {
    throw new Error('Esse arquivo não é um backup do app.');
  }
  if (arq.formato !== FORMATO) throw new Error('Esse arquivo não é um backup do app.');
  // só aceita os parâmetros que o próprio app usa: um arquivo forjado com N enorme travaria o celular
  if (arq.kdf?.N !== PARAMS_SCRYPT.N || arq.kdf?.r !== PARAMS_SCRYPT.r || arq.kdf?.p !== PARAMS_SCRYPT.p) {
    throw new Error('Esse arquivo não é um backup do app.');
  }
  const chave = await scryptAsync(utf8ToBytes(senha.normalize('NFKC')), deBase64(arq.kdf.sal), PARAMS_SCRYPT);
  try {
    // GCM confere a integridade: senha errada ou arquivo alterado = erro
    const texto = bytesToUtf8(gcm(chave, deBase64(arq.cifra.nonce)).decrypt(deBase64(arq.dados)));
    const conteudo = JSON.parse(texto) as ConteudoBackup;
    return { ...conteudo, criadoEm: typeof arq.criado_em === 'string' ? arq.criado_em : null };
  } catch {
    throw new Error('Senha incorreta ou arquivo corrompido.');
  }
}

export type ConteudoBackup = { versaoBanco: number; dados: Record<string, Record<string, unknown>[]>; criadoEm?: string | null };

const chaveLancamento = (t: Record<string, unknown>) =>
  [t.tipo, t.valor_centavos, t.data, t.categoria_id, t.conta_id, t.comentario ?? ''].join('|');

/**
 * O que o backup tem e o que se perderia ao restaurar: lançamentos deste celular que não estão no arquivo
 * (feitos depois do backup, por exemplo). Serve para avisar antes de trocar tudo.
 */
export async function compararComCelular(db: SQLiteDatabase, conteudo: ConteudoBackup) {
  const doBackup = conteudo.dados.transacoes ?? [];
  const doCelular = await db.getAllAsync<Record<string, unknown>>('SELECT tipo, valor_centavos, data, categoria_id, conta_id, comentario FROM transacoes');
  const restam = new Map<string, number>();
  for (const t of doBackup) restam.set(chaveLancamento(t), (restam.get(chaveLancamento(t)) ?? 0) + 1);
  let perdidos = 0;
  for (const t of doCelular) {
    const k = chaveLancamento(t);
    const n = restam.get(k) ?? 0;
    if (n > 0) restam.set(k, n - 1);
    else perdidos++;
  }
  const datas = doBackup.map((t) => String(t.data ?? '')).filter(Boolean).sort();
  return { lancamentosNoBackup: doBackup.length, lancamentosNoCelular: doCelular.length, ultimoNoBackup: datas.at(-1) ?? null, perdidos };
}

/** Substitui todos os dados do app pelos do backup. */
export async function restaurarBackup(db: SQLiteDatabase, conteudo: ConteudoBackup) {
  const atual = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
  if (conteudo.versaoBanco > atual) throw new Error('Esse backup é de uma versão mais nova do app. Atualize o app primeiro.');

  await db.execAsync('PRAGMA foreign_keys = OFF;');
  try {
    // ajustes deste aparelho que o arquivo não pode trocar: bloqueio, caminhos de arquivo, leitor
    const locais = await db.getAllAsync<{ chave: string; valor: string }>(
      `SELECT chave, valor FROM ajustes WHERE chave IN (${AJUSTES_DO_APARELHO.map(() => '?').join(', ')})`,
      AJUSTES_DO_APARELHO,
    );
    const tabelas = await tabelasDoBanco(db);
    await db.withTransactionAsync(async () => {
      for (const t of [...tabelas].reverse()) await db.execAsync(`DELETE FROM "${t}";`);
      for (const t of tabelas) {
        const linhas = conteudo.dados[t] ?? [];
        const colunasValidas = new Set(
          (await db.getAllAsync<{ name: string }>(`PRAGMA table_info("${t}")`)).map((c) => c.name),
        );
        for (const linha of linhas) {
          // só aceita colunas que existem (o nome da tabela vem do próprio banco, nunca do arquivo)
          // fotos de comprovante não vão no backup: um caminho vindo do arquivo nunca é aceito
          const cols = Object.keys(linha).filter((c) => colunasValidas.has(c) && !(t === 'transacoes' && c === 'comprovante') && !(t === 'caixinhas' && c === 'foto'));
          if (t === 'ajustes' && AJUSTES_DO_APARELHO.includes(String(linha.chave))) continue;
          if (!cols.length) continue;
          await db.runAsync(
            `INSERT INTO "${t}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
            cols.map((c) => linha[c] as string | number | null),
          );
        }
      }
      for (const a of locais) await db.runAsync('INSERT OR REPLACE INTO ajustes (chave, valor) VALUES (?, ?)', [a.chave, a.valor]);
    });
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON;');
  }
}
