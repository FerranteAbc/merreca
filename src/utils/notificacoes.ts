// Lembretes locais (agendados no próprio celular, sem servidor e sem custo).
import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';
import { obterAjustes } from '../db/banco';
import { listarRecorrentes } from '../db/extras';
import { formatarReais } from './formato';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true, // no Android, sem som o aviso não aparece no topo
    shouldSetBadge: false,
  }),
});

const CANAL = 'lembretes';

export async function pedirPermissao() {
  try {
    if (Platform.OS === 'android') {
      // eslint-disable-next-line import/namespace -- AndroidImportance vem de um export * que o plugin não enxerga
      await Notifications.setNotificationChannelAsync(CANAL, { name: 'Lembretes', importance: Notifications.AndroidImportance.DEFAULT });
    }
    const atual = await Notifications.getPermissionsAsync();
    if (atual.granted) return true;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/**
 * Apaga e recria todos os avisos agendados conforme os ajustes:
 * - lembrete diário às 21h para registrar os gastos
 * - véspera de cada gasto fixo e de cada vencimento de fatura (9h)
 */
export async function reagendarAvisos(db: SQLiteDatabase) {
  try {
    const permissao = await Notifications.getPermissionsAsync();
    if (!permissao.granted) return;
    const ajustes = await obterAjustes(db);
    await Notifications.cancelAllScheduledNotificationsAsync();
    const canal = Platform.OS === 'android' ? { channelId: CANAL } : {};

    if (ajustes.lembreteDiario === '1') {
      await Notifications.scheduleNotificationAsync({
        content: { title: 'Registrou seus gastos de hoje?', body: 'Leva 5 segundos: escreva "uber 27" no assistente.' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 21, minute: 0, ...canal },
      });
    }

    if (ajustes.avisoVencimentos === '1') {
      let agendados = 0;
      for (const r of await listarRecorrentes(db)) {
        if (!r.ativa || r.tipo !== 'despesa' || r.dia < 2 || agendados > 40) continue;
        await Notifications.scheduleNotificationAsync({
          content: {
            title: `Amanhã: ${r.descricao || r.servico_nome || r.categoria_nome}`,
            body: `${formatarReais(r.valor_centavos)} sai de ${r.conta_nome}.`,
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.MONTHLY, day: Math.min(r.dia - 1, 28), hour: 9, minute: 0, ...canal },
        });
        agendados++;
      }
      const cartoes = await db.getAllAsync<{ nome: string; dia_vencimento: number }>(
        "SELECT nome, dia_vencimento FROM contas WHERE tipo = 'cartao' AND ativa = 1",
      );
      for (const c of cartoes) {
        if (c.dia_vencimento < 2) continue;
        await Notifications.scheduleNotificationAsync({
          content: { title: `Fatura do ${c.nome} vence amanhã`, body: 'Abra o app para ver o valor e marcar como paga.' },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.MONTHLY, day: Math.min(c.dia_vencimento - 1, 28), hour: 9, minute: 0, ...canal },
        });
      }
    }
  } catch {
    // no Expo Go alguns recursos de notificação podem não estar disponíveis: o app segue normal
  }
}

const CANAL_LANCAMENTOS = 'lancamentos';

/**
 * Aviso no próprio celular quando compras lidas dos bancos são lançadas.
 * Na tela bloqueada o Android mostra só "Merreca" (visibilidade privada); com "ocultar valores"
 * ligado, o valor não aparece nem com o celular desbloqueado.
 */
export async function avisarLancamentosNoCelular(
  db: SQLiteDatabase,
  lidas: { tid: number; banco: string; descricao: string; valor: number; tipo: 'despesa' | 'renda' }[],
) {
  if (!lidas.length) return;
  try {
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    const ocultar = (await obterAjustes(db)).ocultarValores === '1';
    if (Platform.OS === 'android') {
      /* eslint-disable import/namespace -- enums vêm de um export * que o plugin não enxerga */
      await Notifications.setNotificationChannelAsync(CANAL_LANCAMENTOS, {
        name: 'Compras lançadas',
        importance: Notifications.AndroidImportance.DEFAULT,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      });
      /* eslint-enable import/namespace */
    }
    const valor = (v: number) => (ocultar ? '' : ` · ${formatarReais(v)}`);
    const um = lidas.length === 1 ? lidas[0] : null;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: um ? `${um.tipo === 'renda' ? 'Entrada' : 'Compra'} do ${um.banco} registrada` : `${lidas.length} lançamentos dos bancos registrados`,
        body: um ? `${um.descricao}${valor(um.valor)}` : lidas.slice(0, 4).map((l) => `${l.descricao}${valor(l.valor)}`).join('\n'),
        data: { url: um ? `/transacao?id=${um.tid}` : '/notificacoes' },
        ...(Platform.OS === 'android' ? { channelId: CANAL_LANCAMENTOS } : {}),
      },
      trigger: null,
    });
  } catch {
    // aviso é só um extra: se falhar, o lançamento já foi feito
  }
}
