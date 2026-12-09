// Liga a Agenda do Merreca à agenda do celular. No Android, a agenda da sua conta Google
// sincroniza sozinha com o Google Agenda: o app grava lá e o Google leva para os outros
// aparelhos. Sem API do Google, sem login e sem servidor.
import { ExpoCalendarEvent, getCalendarPermissions, getCalendars, listEvents, requestCalendarPermissions, type ExpoCalendar } from 'expo-calendar';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';
import { anotarEventosLidos, eventosDesejados, itensDaAgenda, MARCA_MERRECA, planejarSincronizacao, type EventoGravado } from '../db/agenda';
import { definirAjuste, obterAjustes } from '../db/banco';
import { dataISO } from './formato';

export type AgendaDoCelular = { id: string; titulo: string; conta: string; google: boolean; cor?: string };

export async function temPermissaoAgenda() {
  try {
    return (await getCalendarPermissions()).granted;
  } catch {
    return false;
  }
}

export async function pedirPermissaoAgenda() {
  try {
    return (await requestCalendarPermissions()).granted;
  } catch {
    return false;
  }
}

const ehGoogle = (cal: ExpoCalendar) => /google/i.test(String(cal.source?.type ?? ''));

/** Agendas onde o app pode escrever. As da conta Google vêm primeiro (são as que sincronizam). */
export async function agendasGravaveis(): Promise<AgendaDoCelular[]> {
  const todas = await getCalendars();
  return todas
    .filter((cal) => cal.allowsModifications)
    .map((cal) => ({ id: cal.id, titulo: cal.title, conta: cal.source?.name ?? '', google: ehGoogle(cal), cor: cal.color }))
    .sort((a, b) => Number(b.google) - Number(a.google) || a.titulo.localeCompare(b.titulo));
}

function lerGravados(texto: string | undefined): Record<string, EventoGravado> {
  try {
    const v = JSON.parse(texto ?? '{}');
    return v && typeof v === 'object' ? (v as Record<string, EventoGravado>) : {};
  } catch {
    return {};
  }
}

const fusoHorario = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
  } catch {
    return 'America/Sao_Paulo';
  }
};

/** Vencimento como evento das 9h às 9h30, com aviso na véspera e na hora. */
function horario(data: string) {
  const [a, m, d] = data.split('-').map(Number);
  return { startDate: new Date(a, m - 1, d, 9, 0), endDate: new Date(a, m - 1, d, 9, 30) };
}

let sincronizando = false;

/**
 * Deixa a agenda do celular igual à do app (próximos 90 dias): cria o que falta, atualiza o que
 * mudou e apaga o que foi pago ou removido. Depois lê boletos que outras pessoas ou apps (como
 * a Muse) anotaram na sua agenda. Devolve quantos itens novos vieram da agenda.
 */
export async function sincronizarAgenda(db: SQLiteDatabase, hoje = new Date()) {
  if (Platform.OS !== 'android' || sincronizando) return 0;
  sincronizando = true;
  try {
    const aj = await obterAjustes(db);
    const escrever = aj.agendaSincronizar === '1' && !!aj.agendaCalendario;
    const ler = aj.agendaLerCelular === '1';
    if ((!escrever && !ler) || !(await temPermissaoAgenda())) return 0;

    const h = dataISO(hoje);
    const ate = dataISO(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 90));

    // 1) lê primeiro: o que entrar agora já vai junto na escrita
    let novos = 0;
    if (ler) {
      const agendas = (await getCalendars()).filter((cal) => cal.isVisible !== false);
      const inicio = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 7);
      const fim = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 90);
      const eventos = agendas.length ? await listEvents(agendas, inicio, fim) : [];
      const gravados = new Set(Object.values(lerGravados(aj.agendaEventos)).map((g) => g.id));
      novos = await anotarEventosLidos(
        db,
        eventos
          .filter((e) => !gravados.has(e.id) && !(e.notes ?? '').includes(MARCA_MERRECA))
          .map((e) => ({ id: e.id, titulo: e.title ?? '', notas: e.notes ?? '', inicio: new Date(e.startDate) })),
        hoje,
      );
    }

    // 2) escreve os vencimentos na agenda escolhida
    if (escrever) {
      const agenda = (await getCalendars()).find((cal) => cal.id === aj.agendaCalendario);
      if (!agenda) return novos; // a agenda foi removida do celular
      const desejados = eventosDesejados(await itensDaAgenda(db, h, ate), h, aj.ocultarValores === '1');
      const gravados = lerGravados(aj.agendaEventos);
      const plano = planejarSincronizacao(desejados, gravados, h);
      const alarmes = [{ relativeOffset: -1440 }, { relativeOffset: 0 }];

      for (const e of plano.criar) {
        try {
          const criado = await agenda.createEvent({ title: e.titulo, notes: e.notas, ...horario(e.data), timeZone: fusoHorario(), alarms: alarmes });
          gravados[e.chave] = { id: criado.id, assinatura: e.assinatura, data: e.data };
        } catch {
          // tenta de novo na próxima
        }
      }
      for (const { evento: e, id } of plano.atualizar) {
        try {
          const ev = await ExpoCalendarEvent.get(id);
          await ev.update({ title: e.titulo, notes: e.notas, ...horario(e.data), alarms: alarmes });
          gravados[e.chave] = { id, assinatura: e.assinatura, data: e.data };
        } catch {
          // apagado à mão na agenda: some do controle e é criado de novo na próxima
          delete gravados[e.chave];
        }
      }
      for (const { chave, id } of plano.apagar) {
        try {
          await (await ExpoCalendarEvent.get(id)).delete();
        } catch {
          // já não existia
        }
        delete gravados[chave];
      }
      for (const chave of plano.esquecer) delete gravados[chave];
      await definirAjuste(db, 'agendaEventos', JSON.stringify(gravados));
    }
    return novos;
  } catch {
    return 0;
  } finally {
    sincronizando = false;
  }
}

/** Tira da agenda do celular os lembretes futuros que o app criou (ao desligar ou apagar dados). */
export async function removerEventosDaAgenda(db: SQLiteDatabase, hoje = new Date()) {
  if (Platform.OS !== 'android') return;
  const aj = await obterAjustes(db);
  const gravados = lerGravados(aj.agendaEventos);
  if (!Object.keys(gravados).length || !(await temPermissaoAgenda())) return;
  const h = dataISO(hoje);
  for (const g of Object.values(gravados)) {
    if (g.data < h) continue;
    try {
      await (await ExpoCalendarEvent.get(g.id)).delete();
    } catch {
      // já não existia
    }
  }
  await definirAjuste(db, 'agendaEventos', '{}');
}
