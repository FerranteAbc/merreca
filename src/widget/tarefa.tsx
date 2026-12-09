// Desenha o widget com os dados do banco cifrado (roda sem abrir o app).
import { registerWidgetTaskHandler, requestWidgetUpdate, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import { Platform } from 'react-native';
import type { SQLiteDatabase } from 'expo-sqlite';
import { obterAjustes, resumoDoMes, saldoTotal } from '../db/banco';
import { abrirBancoSemTela } from '../db/semTela';
import { ACENTOS, type Acento } from '../tema';
import { formatarReais, mesAtual, nomeDoMes } from '../utils/formato';
import { WidgetSaldo, type DadosWidget } from './WidgetSaldo';

export const NOME_WIDGET = 'Saldo';

async function lerDados(db: SQLiteDatabase): Promise<DadosWidget> {
  const aj = await obterAjustes(db);
  const mes = mesAtual();
  const r = await resumoDoMes(db, mes);
  // valores escondidos se "ocultar valores" estiver ligado ou o app tiver bloqueio (o widget fica na tela inicial)
  const oculto = aj.ocultarValores === '1' || aj.bloqueio === '1';
  const v = (c: number) => (oculto ? 'R$ •••' : formatarReais(c));
  const acento = ACENTOS[aj.acento as Acento] as { escuro: { primaria: string } | null } | undefined;
  return {
    saldo: v(await saldoTotal(db)),
    entrou: v(r.renda),
    saiu: v(r.despesa),
    mes: nomeDoMes(mes).split(' ')[0],
    destaque: ((acento?.escuro?.primaria ?? '#2563EB') as `#${string}`),
    oculto,
  };
}

const vazio: DadosWidget = { saldo: 'Abra o app', entrou: '—', saiu: '—', mes: '', destaque: '#2563EB', oculto: true };

async function dadosSemTela(): Promise<DadosWidget> {
  let db: SQLiteDatabase | null = null;
  try {
    db = await abrirBancoSemTela();
    return db ? await lerDados(db) : vazio;
  } catch {
    return vazio;
  } finally {
    await db?.closeAsync().catch(() => {});
  }
}

async function tarefa(p: WidgetTaskHandlerProps) {
  if (p.widgetAction === 'WIDGET_DELETED') return;
  p.renderWidget(<WidgetSaldo d={await dadosSemTela()} />);
}

/** Chamado pelo app (com o banco já aberto) para redesenhar o widget quando os dados mudam. */
export async function atualizarWidget(db: SQLiteDatabase) {
  if (Platform.OS !== 'android') return;
  await requestWidgetUpdate({ widgetName: NOME_WIDGET, renderWidget: async () => <WidgetSaldo d={await lerDados(db)} />, widgetNotFound: () => {} }).catch(() => {});
}

export function registrarWidget() {
  if (Platform.OS === 'android') registerWidgetTaskHandler(tarefa);
}
