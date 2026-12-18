// Lança as compras dos bancos sem abrir o app. O serviço nativo que lê as notificações
// (modules/leitor-notificacoes) acorda este código assim que um aviso de banco chega.
// Não abre nenhuma tela e não passa pelo PIN: só grava no banco cifrado deste aparelho.
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { AppRegistry } from 'react-native';
import { definirAjuste, NOME_BANCO, obterAjustes, VERSAO_ATUAL } from './db/banco';
import { aplicarChaveDoBanco } from './db/cifra';
import { importarPendentes, montarSugestoes, pendentesNativas } from './db/importarNotificacoes';
import { avisarLancamentosNoCelular, avisarParaConfirmar, reagendarAvisos, avisarFaturaPaga } from './utils/notificacoes';
import { avisarMudancaDeDados } from './utils/recarregar';
import { atualizarWidget } from './widget/tarefa';

export const TAREFA_IMPORTAR = 'MerrecaImportar';

async function importarEmSegundoPlano() {
  let db: SQLiteDatabase | null = null;
  try {
    db = await openDatabaseAsync(NOME_BANCO, { useNewConnection: true });
    await aplicarChaveDoBanco(db);
    // banco de uma versão anterior: as migrações rodam quando o app abrir
    const v = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if ((v?.user_version ?? 0) !== VERSAO_ATUAL) return;
    await db.execAsync('PRAGMA foreign_keys = ON;');

    const { feitos: lidas, boletos, faturas } = await importarPendentes(db);
    if (faturas.length) await avisarFaturaPaga(db, faturas);
    if (lidas.length) await avisarLancamentosNoCelular(db, lidas);
    if (boletos.length) {
      await avisarParaConfirmar(db, boletos.map((b) => ({ descricao: b.titulo, valor: b.valor })));
      await reagendarAvisos(db); // lembrete na véspera do vencimento
    }
    if (lidas.length || boletos.length || faturas.length) {
      avisarMudancaDeDados(); // se o app estiver aberto, as telas se atualizam
      await atualizarWidget(db);
    }

    // valor alto: avisa uma vez para você decidir no Leitor
    const { sugestoes } = await montarSugestoes(db, pendentesNativas());
    const jaAvisadas = new Set<string>(JSON.parse((await obterAjustes(db)).avisadasConfirmar ?? '[]') as string[]);
    const novas = sugestoes.filter((s) => s.confirmar && !jaAvisadas.has(s.notificacao.id));
    if (novas.length) {
      await avisarParaConfirmar(db, novas.map((s) => ({ descricao: s.comentario || 'Lançamento', valor: s.valorCentavos })));
      const ids = [...novas.map((s) => s.notificacao.id), ...jaAvisadas].slice(0, 100);
      await definirAjuste(db, 'avisadasConfirmar', JSON.stringify(ids));
    }
  } catch {
    // sem problema: a fila continua guardada e é lançada quando o app abrir
  } finally {
    await db?.closeAsync().catch(() => {});
  }
}

AppRegistry.registerHeadlessTask(TAREFA_IMPORTAR, () => importarEmSegundoPlano);
