// Central de notificações: alertas calculados na hora, a partir dos dados do celular.
// Nada é enviado para fora; só guardamos quais alertas já foram vistos.
import type { SQLiteDatabase } from 'expo-sqlite';
import { listarAcessos } from '../seguranca/pin';
import { dataISO, formatarReais, mesAtual, nomeDoMes } from '../utils/formato';
import { definirAjuste, obterAjustes } from './banco';
import { proximosVencimentos } from './extras';
import { listarImportados, pendentesNativas } from './importarNotificacoes';

export type Alerta = {
  id: string; // estável: o mesmo alerta não volta como novo
  tipo: 'padrao' | 'limite' | 'fatura' | 'fixo' | 'acesso' | 'banco' | 'retro';
  titulo: string;
  texto: string;
  icone: string;
  cor: string;
  data: string; // para ordenar (mais recente primeiro)
  rota?: string;
};

const DIA = 86_400_000;

/** Segunda-feira da semana de `d`, em AAAA-MM-DD (serve de "número da semana" no id). */
function inicioDaSemana(d: Date) {
  const x = new Date(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return dataISO(x);
}

type LinhaGasto = { id: number; nome: string; icone: string; cor: string; semana: number; antes: number };

/**
 * Gastos fora do padrão: o que foi gasto nos últimos 7 dias comparado com a média semanal
 * das 8 semanas anteriores. Alerta quando passa do dobro e a diferença é de pelo menos R$ 50.
 */
export function foraDoPadrao(linhas: LinhaGasto[], minimo = 5000) {
  return linhas
    .map((l) => ({ ...l, media: l.antes / 8 }))
    .filter((l) => l.media > 0 && l.semana >= 2 * l.media && l.semana - l.media >= minimo)
    .sort((a, b) => b.semana / b.media - a.semana / a.media);
}

async function gastosPorSemana(db: SQLiteDatabase, campo: 'servico_id' | 'categoria_id', hoje: Date) {
  const tabela = campo === 'servico_id' ? 'servicos' : 'categorias';
  const fim = dataISO(hoje);
  const ini7 = dataISO(new Date(hoje.getTime() - 6 * DIA));
  const ini63 = dataISO(new Date(hoje.getTime() - 62 * DIA));
  // campo e tabela vêm de valores fixos acima, nunca do usuário
  return db.getAllAsync<LinhaGasto>(
    `SELECT x.id, x.nome, x.icone, x.cor,
            SUM(CASE WHEN t.data BETWEEN ? AND ? THEN t.valor_centavos ELSE 0 END) AS semana,
            SUM(CASE WHEN t.data >= ? AND t.data < ? THEN t.valor_centavos ELSE 0 END) AS antes
       FROM transacoes t JOIN ${tabela} x ON x.id = t.${campo}
      WHERE t.tipo = 'despesa' AND t.parcela_grupo IS NULL AND t.recorrente_id IS NULL AND t.data BETWEEN ? AND ?
      GROUP BY x.id`,
    [ini7, fim, ini63, ini7, ini63, fim],
  );
}

export async function gerarAlertas(db: SQLiteDatabase, op: { disfarce: boolean }, hoje = new Date()): Promise<Alerta[]> {
  const lista: Alerta[] = [];
  const h = dataISO(hoje);
  const semana = inicioDaSemana(hoje);

  // 1) gasto fora do padrão (primeiro por serviço, depois por categoria)
  const servicos = foraDoPadrao(await gastosPorSemana(db, 'servico_id', hoje));
  const categorias = foraDoPadrao(await gastosPorSemana(db, 'categoria_id', hoje));
  for (const [tipo, itens] of [
    ['s', servicos],
    ['c', categorias],
  ] as const) {
    for (const l of itens.slice(0, 3)) {
      const vezes = l.semana / l.media;
      lista.push({
        id: `padrao:${tipo}:${l.id}:${semana}`,
        tipo: 'padrao',
        titulo: `Gasto fora do padrão com ${l.nome}`,
        texto: `${formatarReais(l.semana)} nos últimos 7 dias, ${vezes >= 3 ? `${Math.floor(vezes)}x` : vezes >= 2.5 ? 'quase o triplo do' : 'o dobro do'} que você costuma gastar por semana (${formatarReais(Math.round(l.media))}).`,
        icone: l.icone,
        cor: l.cor,
        data: h,
        rota: '/relatorio',
      });
    }
  }

  // 2) limites por categoria
  const mes = mesAtual();
  const limites = await db.getAllAsync<{ id: number; nome: string; icone: string; cor: string; limite: number; gasto: number }>(
    `SELECT c.id, c.nome, c.icone, c.cor, o.limite_centavos AS limite,
            COALESCE((SELECT SUM(t.valor_centavos) FROM transacoes t
                       WHERE t.categoria_id = c.id AND t.tipo = 'despesa' AND substr(t.data, 1, 7) = ? AND t.data <= ?), 0) AS gasto
       FROM orcamentos o JOIN categorias c ON c.id = o.categoria_id WHERE c.ativa = 1`,
    [mes, h],
  );
  for (const l of limites) {
    if (l.limite <= 0) continue;
    const p = l.gasto / l.limite;
    if (p >= 1)
      lista.push({
        id: `limite:${l.id}:${mes}:100`,
        tipo: 'limite',
        titulo: `Limite de ${l.nome} estourado`,
        texto: `Você gastou ${formatarReais(l.gasto)} de ${formatarReais(l.limite)} este mês (${formatarReais(l.gasto - l.limite)} acima).`,
        icone: 'alert-octagon-outline',
        cor: '#F05252',
        data: h,
        rota: '/orcamentos',
      });
    else if (p >= 0.8)
      lista.push({
        id: `limite:${l.id}:${mes}:80`,
        tipo: 'limite',
        titulo: `${Math.round(p * 100)}% do limite de ${l.nome}`,
        texto: `Restam ${formatarReais(l.limite - l.gasto)} para o resto do mês.`,
        icone: 'gauge',
        cor: '#F5A524',
        data: h,
        rota: '/orcamentos',
      });
  }

  // 3) faturas e fixos que vencem em até 3 dias
  for (const v of await proximosVencimentos(db, 3, hoje)) {
    const dias = Math.round((new Date(v.data + 'T12:00:00').getTime() - new Date(h + 'T12:00:00').getTime()) / DIA);
    lista.push({
      id: `${v.tipo}:${v.titulo}:${v.data}`,
      tipo: v.tipo,
      titulo: v.tipo === 'fatura' ? `${v.titulo} vence ${dias <= 0 ? 'hoje' : dias === 1 ? 'amanhã' : `em ${dias} dias`}` : `${v.titulo} vence ${dias === 1 ? 'amanhã' : `em ${dias} dias`}`,
      texto: `${formatarReais(v.valor)} ${v.tipo === 'fatura' ? 'em aberto' : 'de gasto fixo'}.`,
      icone: v.tipo === 'fatura' ? 'credit-card-clock-outline' : 'calendar-refresh-outline',
      cor: v.cor,
      data: v.data,
      rota: v.tipo === 'fatura' ? '/contas' : '/orcamentos',
    });
  }

  // 4) tentativas erradas de desbloqueio (escondidas no modo disfarce)
  if (!op.disfarce) {
    const limite = hoje.getTime() - 14 * DIA;
    for (const a of (await listarAcessos()).filter((x) => x.r === 'falha' && x.t >= limite)) {
      const d = new Date(a.t);
      lista.push({
        id: `acesso:${a.t}`,
        tipo: 'acesso',
        titulo: 'Tentativa errada de desbloqueio',
        texto: `${a.m === 'pin' ? 'PIN errado' : 'Digital ou rosto não reconhecido'} em ${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. Se não foi você, troque o PIN.`,
        icone: 'shield-alert-outline',
        cor: '#F05252',
        data: dataISO(d),
        rota: '/seguranca',
      });
    }
  }

  // 5) compras lidas das notificações dos bancos
  if (!op.disfarce) {
    const limite = hoje.getTime() - 7 * DIA;
    for (const i of (await listarImportados(db)).filter((x) => x.quando >= limite)) {
      lista.push({
        id: `banco:${i.tid}`,
        tipo: 'banco',
        titulo: `${i.tipo === 'renda' ? 'Entrada registrada' : 'Compra registrada'} automaticamente`,
        texto: `Sua ${i.tipo === 'renda' ? 'entrada' : 'compra'} de ${formatarReais(i.valor)} em ${i.descricao} foi registrada no ${i.conta ?? i.banco}. Toque para conferir.`,
        icone: 'bank-check',
        cor: '#22B585',
        data: dataISO(new Date(i.quando)),
        rota: `/transacao?id=${i.tid}`,
      });
    }
    const esperando = pendentesNativas().length;
    if (esperando)
      lista.push({
        id: `banco-revisar:${h}:${esperando}`,
        tipo: 'banco',
        titulo: `${esperando} ${esperando === 1 ? 'notificação de banco' : 'notificações de banco'} para revisar`,
        texto: 'Parecem repetidas ou o lançamento automático está desligado. Toque para decidir.',
        icone: 'bank-outline',
        cor: '#F5A524',
        data: h,
        rota: '/leitor',
      });
  }

  // 6) retrospectivas prontas: a do mês passado na 1ª semana, a do ano de 20/dez até o fim de janeiro
  const tem = async (prefixo: string) => ((await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM transacoes WHERE substr(data, 1, ?) = ?', [prefixo.length, prefixo]))?.n ?? 0) >= 3;
  if (hoje.getDate() <= 7) {
    const anterior = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
    const mesAnt = `${anterior.getFullYear()}-${String(anterior.getMonth() + 1).padStart(2, '0')}`;
    if (await tem(mesAnt))
      lista.push({
        id: `retro:${mesAnt}`,
        tipo: 'retro',
        titulo: `Sua retrospectiva de ${nomeDoMes(mesAnt).split(' ')[0]} tá pronta 🎬`,
        texto: 'Categoria campeã, dia mais caro, seu favorito e quanto sobrou. Toque para ver em slides.',
        icone: 'movie-open-outline',
        cor: '#9B5CFF',
        data: `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-01`,
        rota: `/retrospectiva?mes=${mesAnt}`,
      });
  }
  const anoRetro = hoje.getMonth() === 11 && hoje.getDate() >= 20 ? hoje.getFullYear() : hoje.getMonth() === 0 ? hoje.getFullYear() - 1 : null;
  if (anoRetro && (await tem(String(anoRetro))))
    lista.push({
      id: `retro:${anoRetro}`,
      tipo: 'retro',
      titulo: `Sua retrospectiva de ${anoRetro} tá pronta 🎉`,
      texto: 'O ano inteiro em slides: mês mais caro, maior gasto, seu favorito e quanto você guardou.',
      icone: 'party-popper',
      cor: '#EC4899',
      data: anoRetro === hoje.getFullYear() ? `${anoRetro}-12-20` : `${hoje.getFullYear()}-01-01`,
      rota: `/retrospectiva?ano=${anoRetro}`,
    });

  return lista.sort((a, b) => b.data.localeCompare(a.data));
}

// ---------- vistos ----------

export async function idsLidos(db: SQLiteDatabase): Promise<Set<string>> {
  try {
    const v = JSON.parse((await obterAjustes(db)).alertasLidos ?? '[]');
    return new Set(Array.isArray(v) ? (v as string[]) : []);
  } catch {
    return new Set();
  }
}

export async function marcarLidos(db: SQLiteDatabase, ids: string[]) {
  const atuais = await idsLidos(db);
  for (const id of ids) atuais.add(id);
  // guarda só os mais recentes para o ajuste não crescer para sempre
  await definirAjuste(db, 'alertasLidos', JSON.stringify([...atuais].slice(-300)));
}

export async function contarNaoLidos(db: SQLiteDatabase, op: { disfarce: boolean }) {
  const lidos = await idsLidos(db);
  return (await gerarAlertas(db, op)).filter((a) => !lidos.has(a.id)).length;
}
