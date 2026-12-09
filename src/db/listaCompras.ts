// Lista de compras do mercado, ligada ao limite da categoria Mercado.
import type { SQLiteDatabase } from 'expo-sqlite';
import { dataISO, mesAtual } from '../utils/formato';
import { normalizar } from '../utils/interpretar';
import { registrarLancamento } from './extras';

export type ItemLista = { id: number; nome: string; quantidade: number; preco_centavos: number | null; comprado: number };

export function listarItens(db: SQLiteDatabase) {
  return db.getAllAsync<ItemLista>('SELECT id, nome, quantidade, preco_centavos, comprado FROM lista_compras WHERE comprado < 2 ORDER BY comprado, id DESC');
}

/** "2 leite 5,90" -> 2x leite a R$ 5,90 cada. Quantidade e preço são opcionais. */
export function lerItem(texto: string): { nome: string; quantidade: number; preco: number | null } | null {
  let t = texto.trim();
  let quantidade = 1;
  const q = t.match(/^(\d{1,3})\s*x?\s+(.+)$/i);
  if (q) {
    quantidade = Math.max(1, Number(q[1]));
    t = q[2];
  }
  let preco: number | null = null;
  const p = t.match(/^(.*?)\s+(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)$/i);
  if (p && p[1].trim()) {
    preco = Math.round(Number(p[2].replace(',', '.')) * 100);
    t = p[1];
  }
  const nome = t.trim().slice(0, 40);
  return nome ? { nome, quantidade, preco } : null;
}

export async function adicionarItem(db: SQLiteDatabase, texto: string) {
  const i = lerItem(texto);
  if (!i) return null;
  // sem preço: usa o último preço que você colocou nesse item
  let preco = i.preco;
  if (preco === null) {
    const antes = await db.getAllAsync<{ nome: string; preco_centavos: number | null }>('SELECT nome, preco_centavos FROM lista_compras WHERE preco_centavos IS NOT NULL ORDER BY id DESC LIMIT 200');
    preco = antes.find((a) => normalizar(a.nome) === normalizar(i.nome))?.preco_centavos ?? null;
  }
  await db.runAsync('INSERT INTO lista_compras (nome, quantidade, preco_centavos) VALUES (?, ?, ?)', [i.nome, i.quantidade, preco]);
  return i;
}

export function marcarItem(db: SQLiteDatabase, id: number, comprado: boolean) {
  return db.runAsync('UPDATE lista_compras SET comprado = ? WHERE id = ?', [comprado ? 1 : 0, id]);
}

export function excluirItem(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM lista_compras WHERE id = ?', [id]);
}

export const totalItens = (l: ItemLista[]) => l.reduce((s, i) => s + (i.preco_centavos ?? 0) * i.quantidade, 0);

/** Limite e gasto do mês na categoria de mercado (a primeira com "mercado" no nome). */
export async function limiteDoMercado(db: SQLiteDatabase, hoje = new Date()) {
  const cats = await db.getAllAsync<{ id: number; nome: string }>("SELECT id, nome FROM categorias WHERE tipo = 'despesa' AND ativa = 1");
  const cat = cats.find((c) => /mercado|supermercado/.test(normalizar(c.nome)));
  if (!cat) return null;
  const mes = mesAtual();
  const lim = await db.getFirstAsync<{ limite_centavos: number }>('SELECT limite_centavos FROM orcamentos WHERE categoria_id = ?', [cat.id]);
  const gasto =
    (await db.getFirstAsync<{ n: number }>("SELECT COALESCE(SUM(valor_centavos), 0) AS n FROM transacoes WHERE tipo = 'despesa' AND categoria_id = ? AND substr(data, 1, 7) = ? AND data <= ?", [cat.id, mes, dataISO(hoje)]))?.n ?? 0;
  return { categoriaId: cat.id, nome: cat.nome, limite: lim?.limite_centavos ?? null, gasto };
}

/** "Paguei": lança o valor no Mercado e tira da lista o que foi comprado. */
export async function finalizarCompra(db: SQLiteDatabase, valorCentavos: number, contaId: number, categoriaId: number, hoje = new Date()) {
  if (!(valorCentavos > 0)) throw new Error('Informe o valor pago.');
  let tid = 0;
  await db.withTransactionAsync(async () => {
    const n = (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM lista_compras WHERE comprado = 1'))?.n ?? 0;
    tid = await registrarLancamento(db, { tipo: 'despesa', valorCentavos, categoriaId, contaId, data: dataISO(hoje), comentario: n ? `Mercado (${n} ${n === 1 ? 'item' : 'itens'})` : 'Mercado' });
    // guarda o histórico de preços: os comprados viram "modelo" só com preço, e saem da lista
    await db.runAsync('DELETE FROM lista_compras WHERE comprado = 1 AND preco_centavos IS NULL');
    await db.runAsync("UPDATE lista_compras SET comprado = 2 WHERE comprado = 1");
  });
  return tid;
}
