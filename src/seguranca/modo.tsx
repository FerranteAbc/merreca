// Modo disfarce: quando alguém digita o PIN de disfarce, o app troca para um segundo banco
// (também cifrado) que não tem nenhum lançamento seu. Para quem está olhando, parece o app
// normal com poucos dados. O PIN verdadeiro (ou a biometria) volta para o banco real.
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

export const NOME_BANCO_DISFARCE = 'disfarce.db';

/** Ajustes copiados do banco real para o disfarce ficar com a mesma cara (nome, cores, foto). */
export const AJUSTES_COPIADOS = ['nome', 'acento', 'fundoInicio', 'tema', 'fotoPerfil', 'bloquearPrints', 'moldura', 'tratamento'];

type Modo = {
  disfarce: boolean;
  /** ajustes a gravar no banco de disfarce ao abrir */
  ajustesDisfarce: Record<string, string>;
  entrarDisfarce: (ajustes: Record<string, string>) => void;
  sairDisfarce: () => void;
  /** true uma única vez logo depois da troca, para não pedir desbloqueio de novo */
  consumirPulo: () => boolean;
};

const Ctx = createContext<Modo | null>(null);

export function ModoProvider({ children }: { children: ReactNode }) {
  const [disfarce, setDisfarce] = useState(false);
  const [ajustesDisfarce, setAjustesDisfarce] = useState<Record<string, string>>({});
  const pular = useRef(false);

  const entrarDisfarce = useCallback((ajustes: Record<string, string>) => {
    pular.current = true;
    setAjustesDisfarce(ajustes);
    setDisfarce(true);
  }, []);
  const sairDisfarce = useCallback(() => {
    pular.current = true;
    setDisfarce(false);
  }, []);
  const consumirPulo = useCallback(() => {
    const v = pular.current;
    pular.current = false;
    return v;
  }, []);

  const valor = useMemo(
    () => ({ disfarce, ajustesDisfarce, entrarDisfarce, sairDisfarce, consumirPulo }),
    [disfarce, ajustesDisfarce, entrarDisfarce, sairDisfarce, consumirPulo],
  );
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useModo() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useModo fora do ModoProvider');
  return v;
}
