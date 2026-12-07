// Avisa as telas abertas que os dados mudaram "por fora" (ex.: um gasto fixo lançado
// automaticamente com o app aberto), para elas recarregarem sem precisar reabrir o app.
import { useFocusEffect } from 'expo-router';
import { useEffect } from 'react';

const ouvintes = new Set<() => void>();

export function avisarMudancaDeDados() {
  for (const f of ouvintes) f();
}

/** Igual ao useFocusEffect, mas também roda de novo quando avisarMudancaDeDados() é chamado. */
export function useFocoEDados(carregar: () => void) {
  useFocusEffect(carregar);
  useEffect(() => {
    ouvintes.add(carregar);
    return () => {
      ouvintes.delete(carregar);
    };
  }, [carregar]);
}
