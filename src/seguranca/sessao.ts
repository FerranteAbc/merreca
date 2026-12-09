// "Sair" do app: fecha a sessão sem apagar nada. A tela de entrar (com digital ou PIN,
// se o bloqueio estiver ligado) aparece por cima até você entrar de novo.
import type { SQLiteDatabase } from 'expo-sqlite';
import { definirAjuste, obterAjustes } from '../db/banco';

const ouvintes = new Set<(fechada: boolean) => void>();

export async function encerrarSessao(db: SQLiteDatabase) {
  await definirAjuste(db, 'sessaoEncerrada', '1');
  for (const f of ouvintes) f(true);
}

export async function abrirSessao(db: SQLiteDatabase) {
  await definirAjuste(db, 'sessaoEncerrada', '0');
  for (const f of ouvintes) f(false);
}

export async function sessaoEncerrada(db: SQLiteDatabase) {
  return (await obterAjustes(db)).sessaoEncerrada === '1';
}

export function ouvirSessao(f: (fechada: boolean) => void) {
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
  };
}
