// Exporta os lançamentos de um mês como planilha (CSV) ou PDF, para guardar ou mandar.
// O arquivo é gerado na pasta temporária do app e só sai do celular se você compartilhar.
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase } from 'expo-sqlite';
import { listarTransacoesDoMes } from '../db/banco';
import { gerarCsv, gerarHtml } from './exportarFormato';

/** O app de destino pode ainda estar lendo o arquivo: apaga a cópia temporária um minuto depois. */
function apagarDepois(f: File) {
  setTimeout(() => {
    try {
      if (f.exists) f.delete();
    } catch {
      // se não der, a pasta temporária é limpa pelo sistema
    }
  }, 60_000);
}

export async function exportarMes(db: SQLiteDatabase, anoMes: string, formato: 'csv' | 'pdf', nome: string) {
  const lista = (await listarTransacoesDoMes(db, anoMes)).sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id);
  if (!lista.length) throw new Error('Nenhum lançamento neste mês.');
  if (formato === 'csv') {
    const arquivo = new File(Paths.cache, `merreca-${anoMes}.csv`);
    if (arquivo.exists) arquivo.delete();
    arquivo.create();
    await arquivo.write(gerarCsv(lista));
    try {
      await Sharing.shareAsync(arquivo.uri, { dialogTitle: 'Exportar planilha', mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' });
    } finally {
      apagarDepois(arquivo);
    }
  } else {
    const { uri } = await Print.printToFileAsync({ html: gerarHtml(lista, anoMes, nome) });
    const destino = new File(Paths.cache, `merreca-${anoMes}.pdf`);
    if (destino.exists) destino.delete();
    await new File(uri).move(destino);
    try {
      await Sharing.shareAsync(destino.uri, { dialogTitle: 'Exportar PDF', mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
    } finally {
      apagarDepois(destino);
    }
  }
}
