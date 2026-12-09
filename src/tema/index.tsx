// Sistema de tema: cores claro/escuro, fontes e preferências visuais.
import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import { definirAjuste, obterAjustes } from '../db/banco';
import { formatarReais } from '../utils/formato';

export type Cores = {
  fundo: string;
  card: string;
  cardElevado: string;
  texto: string;
  textoSec: string;
  borda: string;
  primaria: string;
  primariaEscura: string;
  sobrePrimaria: string; // texto em cima da cor primária
  destaque: string; // verde-limão dos botões principais
  sobreDestaque: string;
  despesa: string;
  renda: string;
  alerta: string;
  inativo: string;
  sombra: string;
};

export const temaClaro: Cores = {
  fundo: '#F3F5F4',
  card: '#FFFFFF',
  cardElevado: '#FFFFFF',
  texto: '#0E1A15',
  textoSec: '#66756E',
  borda: '#E4E9E6',
  primaria: '#0E7C5F',
  primariaEscura: '#095A45',
  sobrePrimaria: '#FFFFFF',
  destaque: '#C6F24E',
  sobreDestaque: '#0E1A15',
  despesa: '#E5484D',
  renda: '#12A066',
  alerta: '#F2A71B',
  inativo: '#B5C3BC',
  sombra: '#0E1A15',
};

export const temaEscuro: Cores = {
  fundo: '#09090B',
  card: '#1C1D20',
  cardElevado: '#27282C',
  texto: '#F4F5F2',
  textoSec: '#9A9CA3',
  borda: '#2C2D31',
  primaria: '#22B585',
  primariaEscura: '#0E6B50',
  sobrePrimaria: '#FFFFFF',
  destaque: '#C6F24E',
  sobreDestaque: '#0E1A15',
  despesa: '#FF6B6B',
  renda: '#3DD68C',
  alerta: '#F5B83D',
  inativo: '#3A3B40',
  sombra: '#000000',
};

type CoresAcento = Pick<Cores, 'destaque' | 'sobreDestaque' | 'primaria' | 'primariaEscura'>;

/** Cores de destaque. Prata combina com a logo; limão era o visual original. */
export const ACENTOS = {
  prata: {
    nome: 'Prata',
    escuro: { destaque: '#E8E9EC', sobreDestaque: '#0B0B0D', primaria: '#6B717B', primariaEscura: '#2B2E33' },
    claro: { destaque: '#1C1D20', sobreDestaque: '#FFFFFF', primaria: '#4B5059', primariaEscura: '#2B2E33' },
  },
  limao: { nome: 'Limão', escuro: null, claro: null },
  azul: {
    nome: 'Azul',
    escuro: { destaque: '#6EA8FF', sobreDestaque: '#06122B', primaria: '#3B7BEA', primariaEscura: '#1E3A8A' },
    claro: { destaque: '#2563EB', sobreDestaque: '#FFFFFF', primaria: '#2563EB', primariaEscura: '#1E40AF' },
  },
  roxo: {
    nome: 'Roxo',
    escuro: { destaque: '#B79CFF', sobreDestaque: '#170B33', primaria: '#8B5CF6', primariaEscura: '#4C1D95' },
    claro: { destaque: '#7C3AED', sobreDestaque: '#FFFFFF', primaria: '#7C3AED', primariaEscura: '#5B21B6' },
  },
  rosa: {
    nome: 'Rosa',
    escuro: { destaque: '#FF8CC6', sobreDestaque: '#33081F', primaria: '#EC4899', primariaEscura: '#831843' },
    claro: { destaque: '#DB2777', sobreDestaque: '#FFFFFF', primaria: '#DB2777', primariaEscura: '#9D174D' },
  },
  laranja: {
    nome: 'Laranja',
    escuro: { destaque: '#FFA552', sobreDestaque: '#2B1200', primaria: '#F97316', primariaEscura: '#9A3412' },
    claro: { destaque: '#EA580C', sobreDestaque: '#FFFFFF', primaria: '#EA580C', primariaEscura: '#9A3412' },
  },
  vermelho: {
    nome: 'Vermelho',
    escuro: { destaque: '#FF6B6B', sobreDestaque: '#2B0707', primaria: '#EF4444', primariaEscura: '#7F1D1D' },
    claro: { destaque: '#DC2626', sobreDestaque: '#FFFFFF', primaria: '#DC2626', primariaEscura: '#991B1B' },
  },
  dourado: {
    nome: 'Dourado',
    escuro: { destaque: '#F5C542', sobreDestaque: '#2A1F00', primaria: '#D4A017', primariaEscura: '#7A5B00' },
    claro: { destaque: '#B7860B', sobreDestaque: '#FFFFFF', primaria: '#B7860B', primariaEscura: '#7A5B00' },
  },
  lavanda: {
    nome: 'Lavanda',
    escuro: { destaque: '#D8B4FE', sobreDestaque: '#1E0B33', primaria: '#A78BFA', primariaEscura: '#5B21B6' },
    claro: { destaque: '#9333EA', sobreDestaque: '#FFFFFF', primaria: '#9333EA', primariaEscura: '#6B21A8' },
  },
  coral: {
    nome: 'Coral',
    escuro: { destaque: '#FF8A73', sobreDestaque: '#2E0C05', primaria: '#FB7158', primariaEscura: '#9A3412' },
    claro: { destaque: '#E85D45', sobreDestaque: '#FFFFFF', primaria: '#E85D45', primariaEscura: '#9A3412' },
  },
  turquesa: {
    nome: 'Turquesa',
    escuro: { destaque: '#40E0D0', sobreDestaque: '#002B27', primaria: '#06B6D4', primariaEscura: '#155E75' },
    claro: { destaque: '#0891B2', sobreDestaque: '#FFFFFF', primaria: '#0891B2', primariaEscura: '#155E75' },
  },
  // exclusivas (conquistas)
  esmeralda: {
    nome: 'Esmeralda',
    escuro: { destaque: '#34D399', sobreDestaque: '#022C22', primaria: '#10B981', primariaEscura: '#065F46' },
    claro: { destaque: '#059669', sobreDestaque: '#FFFFFF', primaria: '#059669', primariaEscura: '#065F46' },
  },
  rubi: {
    nome: 'Rubi',
    escuro: { destaque: '#FB7185', sobreDestaque: '#2B0510', primaria: '#E11D48', primariaEscura: '#881337' },
    claro: { destaque: '#BE123C', sobreDestaque: '#FFFFFF', primaria: '#BE123C', primariaEscura: '#881337' },
  },
  menta: {
    nome: 'Menta',
    escuro: { destaque: '#5EEAD4', sobreDestaque: '#042F2B', primaria: '#14B8A6', primariaEscura: '#115E59' },
    claro: { destaque: '#0D9488', sobreDestaque: '#FFFFFF', primaria: '#0D9488', primariaEscura: '#115E59' },
  },
} satisfies Record<string, { nome: string; escuro: CoresAcento | null; claro: CoresAcento | null }>;

export type Acento = keyof typeof ACENTOS;

function aplicarAcento(base: Cores, acento: Acento, escuro: boolean): Cores {
  const a = ACENTOS[acento] ?? ACENTOS.prata;
  const cores = escuro ? a.escuro : a.claro;
  return cores ? { ...base, ...cores } : base;
}

export const fonte = {
  regular: 'PlusJakartaSans_400Regular',
  medio: 'PlusJakartaSans_500Medium',
  semi: 'PlusJakartaSans_600SemiBold',
  negrito: 'PlusJakartaSans_700Bold',
  extra: 'PlusJakartaSans_800ExtraBold',
};

export const espaco = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
export const raio = { sm: 10, md: 16, lg: 24, total: 999 };

export type PreferenciaTema = 'sistema' | 'claro' | 'escuro';

type ContextoTema = {
  c: Cores;
  escuro: boolean;
  preferencia: PreferenciaTema;
  setPreferencia: (p: PreferenciaTema) => void;
  ocultarValores: boolean;
  setOcultarValores: (v: boolean) => void;
  nome: string;
  setNome: (n: string) => void;
  bloqueio: boolean;
  setBloqueio: (v: boolean) => void;
  fundoInicio: string;
  setFundoInicio: (id: string) => void;
  bloquearPrints: boolean;
  setBloquearPrints: (v: boolean) => void;
  acento: Acento;
  setAcento: (a: Acento) => void;
  foto: string | null;
  setFoto: (uri: string | null) => void;
  moldura: string;
  setMoldura: (id: string) => void;
  pronto: boolean;
};

const Ctx = createContext<ContextoTema | null>(null);

/** Fica dentro do SQLiteProvider: lê as preferências salvas no banco. */
export function TemaProvider({ children }: { children: React.ReactNode }) {
  const db = useSQLiteContext();
  const sistema = useColorScheme();
  const [preferencia, setPref] = useState<PreferenciaTema>('escuro'); // escuro por padrão
  const [ocultarValores, setOcultar] = useState(false);
  const [nome, setNomeEstado] = useState('');
  const [bloqueio, setBloqueioEstado] = useState(false);
  const [fundoInicio, setFundoEstado] = useState('preto');
  const [bloquearPrints, setPrintsEstado] = useState(false);
  const [acento, setAcentoEstado] = useState<Acento>('prata');
  const [foto, setFotoEstado] = useState<string | null>(null);
  const [moldura, setMolduraEstado] = useState('nenhuma');
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    obterAjustes(db).then((a) => {
      if (a.tema === 'claro' || a.tema === 'escuro' || a.tema === 'sistema') setPref(a.tema);
      setOcultar(a.ocultarValores === '1');
      setNomeEstado(a.nome ?? '');
      setBloqueioEstado(a.bloqueio === '1');
      setFundoEstado(a.fundoInicio ?? 'preto');
      setPrintsEstado(a.bloquearPrints === '1');
      if (a.acento && a.acento in ACENTOS) setAcentoEstado(a.acento as Acento);
      setFotoEstado(a.fotoPerfil || null);
      setMolduraEstado(a.moldura || 'nenhuma');
      setPronto(true);
    });
  }, [db]);

  const setPreferencia = useCallback(
    (p: PreferenciaTema) => {
      setPref(p);
      definirAjuste(db, 'tema', p);
    },
    [db],
  );
  const setOcultarValores = useCallback(
    (v: boolean) => {
      setOcultar(v);
      definirAjuste(db, 'ocultarValores', v ? '1' : '0');
    },
    [db],
  );
  const setNome = useCallback(
    (n: string) => {
      setNomeEstado(n);
      definirAjuste(db, 'nome', n);
    },
    [db],
  );

  const setBloqueio = useCallback(
    (v: boolean) => {
      setBloqueioEstado(v);
      definirAjuste(db, 'bloqueio', v ? '1' : '0');
    },
    [db],
  );

  const setFundoInicio = useCallback(
    (id: string) => {
      setFundoEstado(id);
      definirAjuste(db, 'fundoInicio', id);
    },
    [db],
  );

  const setBloquearPrints = useCallback(
    (v: boolean) => {
      setPrintsEstado(v);
      definirAjuste(db, 'bloquearPrints', v ? '1' : '0');
    },
    [db],
  );

  const setFoto = useCallback(
    (uri: string | null) => {
      setFotoEstado(uri);
      definirAjuste(db, 'fotoPerfil', uri ?? '');
    },
    [db],
  );

  const setMoldura = useCallback(
    (id: string) => {
      setMolduraEstado(id);
      definirAjuste(db, 'moldura', id);
    },
    [db],
  );

  const setAcento = useCallback(
    (v: Acento) => {
      setAcentoEstado(v);
      definirAjuste(db, 'acento', v);
    },
    [db],
  );

  const escuro = preferencia === 'sistema' ? sistema === 'dark' : preferencia === 'escuro';
  const valor = useMemo<ContextoTema>(
    () => ({
      c: aplicarAcento(escuro ? temaEscuro : temaClaro, acento, escuro),
      escuro,
      preferencia,
      setPreferencia,
      ocultarValores,
      setOcultarValores,
      nome,
      setNome,
      bloqueio,
      setBloqueio,
      fundoInicio,
      setFundoInicio,
      bloquearPrints,
      setBloquearPrints,
      acento,
      setAcento,
      foto,
      setFoto,
      moldura,
      setMoldura,
      pronto,
    }),
    [escuro, preferencia, setPreferencia, ocultarValores, setOcultarValores, nome, setNome, bloqueio, setBloqueio, fundoInicio, setFundoInicio, bloquearPrints, setBloquearPrints, acento, setAcento, foto, setFoto, moldura, setMoldura, pronto],
  );
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useTema() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useTema precisa estar dentro do TemaProvider');
  return ctx;
}

/** Cria estilos que dependem das cores do tema (recriados só quando o tema muda). */
export function useEstilos<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(criar: (c: Cores) => T): T {
  const { c } = useTema();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => StyleSheet.create(criar(c)), [c]);
}

/** Formata dinheiro respeitando a opção "ocultar valores" (o olhinho). */
export function useDinheiro() {
  const { ocultarValores } = useTema();
  return useCallback((centavos: number) => (ocultarValores ? 'R$ ••••' : formatarReais(centavos)), [ocultarValores]);
}

export function sombraSuave(c: Cores) {
  return {
    elevation: 3,
    shadowColor: c.sombra,
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  };
}
