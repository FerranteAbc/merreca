// Cartões "para você" da tela inicial: o que vale a pena olhar agora.
import type { SQLiteDatabase } from 'expo-sqlite';
import { formatarReais } from '../utils/formato';
import { gerarAlertas } from './alertas';
import { detectarAssinaturas } from './assinaturas';
import { obterAjustes } from './banco';
import { desafioAtual, progressoDesafio, MODELOS } from './desafios';

export type Destaque = { id: string; icone: string; cor: string; titulo: string; texto: string; rota: string };

export async function destaquesDaHome(db: SQLiteDatabase, disfarce: boolean, hoje = new Date()): Promise<Destaque[]> {
  const r: Destaque[] = [];
  const aj = await obterAjustes(db);
  const oculto = aj.ocultarValores === '1';

  // desafio da semana
  const d = await desafioAtual(db);
  if (d) {
    const p = await progressoDesafio(db, d, hoje);
    const m = MODELOS.find((x) => x.tipo === d.tipo)!;
    r.push({ id: `desafio:${d.id}`, icone: m.icone, cor: p.perdeu ? '#F05252' : m.cor, titulo: `Desafio · dia ${p.diasPassados} de 7`, texto: p.perdeu ? 'Não rolou dessa vez. Bora outro?' : m.titulo, rota: '/desafios' });
  } else {
    r.push({ id: 'desafio:novo', icone: 'flag-checkered', cor: '#22B585', titulo: 'Topa um desafio?', texto: '7 dias, uma meta pequena. Vale conquista.', rota: '/desafios' });
  }

  // gasto fora do normal
  if (!disfarce) {
    const padrao = (await gerarAlertas(db, { disfarce }, hoje)).find((a) => a.tipo === 'padrao');
    if (padrao) r.push({ id: padrao.id, icone: 'chart-timeline-variant-shimmer', cor: '#F5A524', titulo: padrao.titulo.replace('Gasto fora do padrão com ', 'Fora do normal: '), texto: oculto ? 'Toque para ver' : padrao.texto, rota: '/notificacoes' });
  }

  // assinaturas que ainda não são fixos
  const ass = await detectarAssinaturas(db, hoje);
  if (ass.length) {
    const ano = ass.reduce((s, a) => s + a.porAno, 0);
    r.push({ id: 'assinaturas', icone: 'repeat', cor: '#7B2FF7', titulo: `${ass.length} assinatura${ass.length > 1 ? 's' : ''} achada${ass.length > 1 ? 's' : ''}`, texto: oculto ? 'Toque para ver' : `${formatarReais(ano)} por ano. Vire fixo ou corte.`, rota: '/assinaturas' });
  }

  // backup: nunca feito (com dados) ou há mais de 30 dias
  const n = (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM transacoes'))?.n ?? 0;
  const dias = aj.ultimoBackup ? Math.floor((hoje.getTime() - new Date(aj.ultimoBackup + 'T12:00:00').getTime()) / 86_400_000) : null;
  if (!disfarce && n >= 20 && (dias === null || dias >= 30)) {
    r.push({ id: 'backup', icone: 'shield-refresh-outline', cor: '#4F9DFF', titulo: dias === null ? 'Faça seu primeiro backup' : `Backup: faz ${dias} dias`, texto: 'Cifrado, em 1 minuto. Trocou de celular, não perde nada.', rota: '/backup' });
  }
  return r;
}
