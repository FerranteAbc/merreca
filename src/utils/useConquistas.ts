import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { conquistasGanhas, modoTestador, premioLiberado, type Premio } from '../db/conquistas';
import { useFocoEDados } from './recarregar';

/** Conquistas ganhas + modo testador, atualizados ao voltar para a tela. */
export function useConquistas() {
  const db = useSQLiteContext();
  const [ganhas, setGanhas] = useState<Record<string, string>>({});
  const [testador, setTestador] = useState(false);
  const recarregar = useCallback(() => {
    conquistasGanhas(db).then(setGanhas);
    modoTestador(db).then(setTestador);
  }, [db]);
  useFocoEDados(recarregar);
  const liberado = useCallback((tipo: Premio['tipo'], id: string) => premioLiberado(ganhas, tipo, id, testador), [ganhas, testador]);
  return { ganhas, testador, liberado, recarregar };
}
