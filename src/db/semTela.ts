// Abre o banco cifrado fora das telas (tarefas em segundo plano e widget).
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { NOME_BANCO, VERSAO_ATUAL } from './banco';
import { aplicarChaveDoBanco } from './cifra';

/** Devolve o banco pronto, ou null se ainda não existe / está numa versão antiga (o app migra ao abrir). */
export async function abrirBancoSemTela(): Promise<SQLiteDatabase | null> {
  const db = await openDatabaseAsync(NOME_BANCO, { useNewConnection: true });
  try {
    await aplicarChaveDoBanco(db);
    const v = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if ((v?.user_version ?? 0) !== VERSAO_ATUAL) {
      await db.closeAsync();
      return null;
    }
    await db.execAsync('PRAGMA foreign_keys = ON;');
    return db;
  } catch (e) {
    await db.closeAsync().catch(() => {});
    throw e;
  }
}
