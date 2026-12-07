// Fundos (gradientes) que podem ser escolhidos para o topo da tela inicial.
export type IdFundo = 'preto' | 'prata' | 'aurora' | 'neon' | 'oceano' | 'por-do-sol' | 'galaxia';

export const FUNDOS: { id: IdFundo; nome: string; cores: string[] | null }[] = [
  { id: 'preto', nome: 'Preto', cores: null },
  { id: 'prata', nome: 'Prata', cores: ['#B9BEC6', '#5A5F67', '#1C1D20'] },
  { id: 'aurora', nome: 'Aurora', cores: ['#22B585', '#C6F24E', '#4F7BFF', '#9B5CFF'] },
  { id: 'neon', nome: 'Neon', cores: ['#C6F24E', '#22B585', '#0E6B50'] },
  { id: 'oceano', nome: 'Oceano', cores: ['#22D3EE', '#3B6FE0', '#312E81'] },
  { id: 'por-do-sol', nome: 'Pôr do sol', cores: ['#FF5F6D', '#FFA14F', '#9B5CFF'] },
  { id: 'galaxia', nome: 'Galáxia', cores: ['#7B2FF7', '#F107A3', '#2E1065'] },
];

export function coresDoFundo(id: string): string[] | null {
  return FUNDOS.find((f) => f.id === id)?.cores ?? null;
}
