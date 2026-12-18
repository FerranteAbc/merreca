// Lembretes locais (agendados no próprio celular, sem servidor e sem custo).
import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';
import { gerarAlertas } from '../db/alertas';
import { definirAjuste, obterAjustes } from '../db/banco';
import { listarRecorrentes } from '../db/extras';
import { dataISO, formatarReais, nomeDoMes } from './formato';
import { lerTratamento, mensagemResenha, mensagemRetrospectiva } from './tratamento';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true, // no Android, sem som o aviso não aparece no topo
    shouldSetBadge: false,
  }),
});

const CANAL = 'lembretes_v2'; // v2: canal novo, privado na tela bloqueada (o Android não muda canais já criados)

export async function pedirPermissao() {
  try {
    if (Platform.OS === 'android') {
      /* eslint-disable import/namespace -- enums vêm de um export * que o plugin não enxerga */
      await Notifications.setNotificationChannelAsync(CANAL, {
        name: 'Lembretes',
        importance: Notifications.AndroidImportance.DEFAULT,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      });
      /* eslint-enable import/namespace */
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
            body: ajustes.ocultarValores === '1' ? `Sai de ${r.conta_nome}.` : `${formatarReais(r.valor_centavos)} sai de ${r.conta_nome}.`,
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

    // boletos e lembretes da Agenda: véspera e dia, às 9h (você anotou, então sempre avisa)
    const agora0 = new Date();
    const de = dataISO(agora0);
    const ate = dataISO(new Date(agora0.getFullYear(), agora0.getMonth(), agora0.getDate() + 60));
    const anotados = await db.getAllAsync<{ id: number; tipo: string; titulo: string; data: string; valor_centavos: number | null }>(
      'SELECT id, tipo, titulo, data, valor_centavos FROM agenda WHERE pago = 0 AND descartado = 0 AND data BETWEEN ? AND ? ORDER BY data LIMIT 25',
      [de, ate],
    );
    for (const l of anotados) {
      const [a, m, d] = l.data.split('-').map(Number);
      const valor = l.valor_centavos && ajustes.ocultarValores !== '1' ? ` · ${formatarReais(l.valor_centavos)}` : '';
      const marcos: [Date, string][] = [
        [new Date(a, m - 1, d - 1, 9, 0), `Amanhã: ${l.titulo}${valor}`],
        [new Date(a, m - 1, d, 9, 0), `Hoje: ${l.titulo}${valor}`],
      ];
      for (const [quando, titulo] of marcos) {
        if (quando <= agora0) continue;
        await Notifications.scheduleNotificationAsync({
          content: { title: `${l.tipo === 'boleto' ? '🧾' : '🔔'} ${titulo}`, body: l.tipo === 'boleto' ? 'Pagou? Toque e marque na Agenda.' : 'Toque para ver na Agenda.', data: { url: '/agenda' } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: quando, ...canal },
        });
      }
    }

    // lembrete do backup mensal: dia 5, às 19:07, se o último backup já terá mais de 25 dias
    {
      const agoraB = new Date();
      let quando = new Date(agoraB.getFullYear(), agoraB.getMonth(), 5, 19, 7);
      if (quando <= agoraB) quando = new Date(agoraB.getFullYear(), agoraB.getMonth() + 1, 5, 19, 7);
      const ultimo = ajustes.ultimoBackup ? new Date(ajustes.ultimoBackup + 'T12:00:00') : null;
      const temDados = ((await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM transacoes'))?.n ?? 0) >= 10;
      if (temDados && (!ultimo || quando.getTime() - ultimo.getTime() > 25 * 86_400_000)) {
        await Notifications.scheduleNotificationAsync({
          content: { title: '🔐 Hora do backup do mês', body: 'Leva 1 minuto: gere o backup cifrado e salve no Drive. Se trocar de celular, não perde nada.', data: { url: '/backup' } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: quando, ...canal },
        });
      }
    }

    // retrospectivas: a do mês no dia 1º (10h) e a do ano em 20 de dezembro (10h)
    if (ajustes.avisoRetrospectiva !== '0') {
      const agora = new Date();
      const tratamento = lerTratamento(ajustes.tratamento);
      // próximo dia 1º às 10h07 que ainda não passou (pode ser hoje): anuncia o mês anterior a ele
      const hojeDia1 = new Date(agora.getFullYear(), agora.getMonth(), 1, 10, 7);
      const proximoDia1 = hojeDia1 > agora ? hojeDia1 : new Date(agora.getFullYear(), agora.getMonth() + 1, 1, 10, 7);
      const anterior = new Date(proximoDia1.getFullYear(), proximoDia1.getMonth() - 1, 1);
      const mesQueAcaba = `${anterior.getFullYear()}-${String(anterior.getMonth() + 1).padStart(2, '0')}`;
      const m = mensagemRetrospectiva({ tratamento, nome: ajustes.nome, tipo: 'mes', rotulo: nomeDoMes(mesQueAcaba).split(' ')[0], semente: agora.getMonth() * 7 + 3 });
      await Notifications.scheduleNotificationAsync({
        content: { title: m.titulo, body: m.corpo, data: { url: `/retrospectiva?mes=${mesQueAcaba}` } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: proximoDia1, ...canal },
      });
      const anoAlvo = new Date(agora.getFullYear(), 11, 20, 10, 7) > agora ? agora.getFullYear() : agora.getFullYear() + 1;
      const a = mensagemRetrospectiva({ tratamento, nome: ajustes.nome, tipo: 'ano', rotulo: String(anoAlvo), semente: anoAlvo });
      await Notifications.scheduleNotificationAsync({
        content: { title: a.titulo, body: a.corpo, data: { url: `/retrospectiva?ano=${anoAlvo}` } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(anoAlvo, 11, 20, 10, 7), ...canal },
      });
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
  lidas: { tid: number; banco: string; descricao: string; valor: number; tipo: 'despesa' | 'renda'; conta?: string }[],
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
    const aj = await obterAjustes(db);
    const tratamento = lerTratamento(aj.tratamento);
    const um = lidas.length === 1 ? lidas[0] : null;
    const msg = um
      ? mensagemResenha({
          tratamento,
          nome: aj.nome,
          tipo: um.tipo,
          valor: ocultar ? null : formatarReais(um.valor),
          onde: um.descricao,
          conta: um.conta ?? um.banco,
          semente: um.tid,
        })
      : {
          titulo: `${tratamento === 'neutro' ? 'E aí' : `E aí, ${tratamento}`}! 🧾`,
          corpo: `Registrei ${lidas.length} lançamentos dos bancos pra você${ocultar ? '' : ` (${lidas.slice(0, 3).map((l) => `${l.descricao} ${formatarReais(l.valor)}`).join(', ')}${lidas.length > 3 ? '...' : ''})`}. Toque pra ver mais 👀`,
        };
    await Notifications.scheduleNotificationAsync({
      content: {
        title: msg.titulo,
        body: msg.corpo,
        data: { url: um ? `/transacao?id=${um.tid}` : '/notificacoes' },
        ...(Platform.OS === 'android' ? { channelId: CANAL_LANCAMENTOS } : {}),
      },
      trigger: null,
    });
  } catch {
    // aviso é só um extra: se falhar, o lançamento já foi feito
  }
}

/** Boleto que chegou ou valor alto: avisa para você lançar (ou ignorar) no Leitor. */
export async function avisarParaConfirmar(db: SQLiteDatabase, itens: { descricao: string; valor: number }[]) {
  if (!itens.length) return;
  try {
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    const ocultar = (await obterAjustes(db)).ocultarValores === '1';
    const um = itens.length === 1 ? itens[0] : null;
    const boleto = um?.descricao.startsWith('Boleto');
    if (Platform.OS === 'android') {
      /* eslint-disable import/namespace -- enums vêm de um export * que o plugin não enxerga */
      await Notifications.setNotificationChannelAsync(CANAL_LANCAMENTOS, {
        name: 'Compras lançadas',
        importance: Notifications.AndroidImportance.DEFAULT,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      });
      /* eslint-enable import/namespace */
    }
    await Notifications.scheduleNotificationAsync({
      content: {
        title: um ? (boleto ? `🧾 ${um.descricao} chegou` : '👀 Valor alto para conferir') : `🧾 ${itens.length} itens para conferir`,
        body: um
          ? `${ocultar ? '' : `${formatarReais(um.valor)} · `}${boleto ? 'Anotei na Agenda. Quando pagar, toque em Paguei.' : `${um.descricao}. Não lancei sozinho: toque para conferir.`}`
          : 'Boletos ou valores altos esperando você. Toque para ver.',
        data: { url: boleto || itens.every((x) => x.descricao.startsWith('Boleto')) ? '/agenda' : '/leitor' },
        ...(Platform.OS === 'android' ? { channelId: CANAL_LANCAMENTOS } : {}),
      },
      trigger: null,
    });
  } catch {
    // é só um aviso
  }
}

/** "Recebemos seu pagamento" do banco do cartão: avisa que a fatura teve baixa (e que não virou compra). */
export async function avisarFaturaPaga(db: SQLiteDatabase, itens: { cartao: string; cartaoId: number; valor: number }[]) {
  if (!itens.length) return;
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
    const um = itens.length === 1 ? itens[0] : null;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: um ? `💳 Fatura do ${um.cartao}: pagamento anotado` : `💳 ${itens.length} pagamentos de fatura anotados`,
        body: um
          ? `${ocultar ? 'O pagamento' : `O pagamento de ${formatarReais(um.valor)}`} abateu a fatura. Não entrou como compra ✅`
          : 'Abateram as faturas dos cartões. Não entraram como compra ✅',
        data: { url: um ? `/cartao?id=${um.cartaoId}` : '/contas' },
        ...(Platform.OS === 'android' ? { channelId: CANAL_LANCAMENTOS } : {}),
      },
      trigger: null,
    });
  } catch {
    // é só um aviso
  }
}

/** Gasto fora do normal (ex.: delivery 3x maior que o normal na semana): um aviso por item por semana. */
export async function avisarForaDoPadrao(db: SQLiteDatabase) {
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  const aj = await obterAjustes(db);
  let vistos: string[] = [];
  try {
    vistos = JSON.parse(aj.alertasPadrao ?? '[]');
  } catch {
    vistos = [];
  }
  const novos = (await gerarAlertas(db, { disfarce: false })).filter((a) => a.tipo === 'padrao' && !vistos.includes(a.id)).slice(0, 2);
  if (!novos.length) return;
  for (const a of novos) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `👀 ${a.titulo}`,
        body: aj.ocultarValores === '1' ? 'Toque para ver os detalhes.' : a.texto,
        data: { url: '/notificacoes' },
        ...(Platform.OS === 'android' ? { channelId: CANAL_LANCAMENTOS } : {}),
      },
      trigger: null,
    });
  }
  await definirAjuste(db, 'alertasPadrao', JSON.stringify([...novos.map((a) => a.id), ...vistos].slice(0, 60)));
}
