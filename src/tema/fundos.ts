// Fundos (gradientes) que podem ser escolhidos para o topo da tela inicial.
// "animado" faz as cores se moverem devagar (sem pulos), e fica parado se o celular pedir menos movimento.
export type Fundo = { id: string; nome: string; cores: string[] | null; animado?: boolean };

export const FUNDOS: Fundo[] = [
  { id: 'preto', nome: 'Preto', cores: null },
  { id: 'prata', nome: 'Prata', cores: ['#B9BEC6', '#5A5F67', '#1C1D20'] },
  { id: 'aurora-viva', nome: 'Aurora viva', cores: ['#22B585', '#C6F24E', '#4F7BFF', '#9B5CFF'], animado: true },
  { id: 'lava', nome: 'Lava', cores: ['#FF3D3D', '#FF9F1C', '#7A0BC0'], animado: true },
  { id: 'mar-vivo', nome: 'Mar vivo', cores: ['#00E0FF', '#3B6FE0', '#1A1464'], animado: true },
  { id: 'arco-iris-vivo', nome: 'Arco-íris vivo', cores: ['#FF3B30', '#FF9500', '#FFCC00', '#34C759', '#00C7BE', '#007AFF', '#AF52DE'], animado: true },
  { id: 'neon-cyber', nome: 'Neon cyber', cores: ['#FF00E5', '#7B2FF7', '#00F0FF'], animado: true },
  { id: 'aurora', nome: 'Aurora', cores: ['#22B585', '#C6F24E', '#4F7BFF', '#9B5CFF'] },
  { id: 'neon', nome: 'Neon', cores: ['#C6F24E', '#22B585', '#0E6B50'] },
  { id: 'oceano', nome: 'Oceano', cores: ['#22D3EE', '#3B6FE0', '#312E81'] },
  { id: 'por-do-sol', nome: 'Pôr do sol', cores: ['#FF5F6D', '#FFA14F', '#9B5CFF'] },
  { id: 'galaxia', nome: 'Galáxia', cores: ['#7B2FF7', '#F107A3', '#2E1065'] },
  { id: 'floresta', nome: 'Floresta', cores: ['#4ADE80', '#15803D', '#052E16'] },
  { id: 'cereja', nome: 'Cereja', cores: ['#FB7185', '#BE123C', '#4C0519'] },
  { id: 'dourado', nome: 'Dourado', cores: ['#FDE68A', '#F59E0B', '#78350F'] },
  { id: 'gelo', nome: 'Gelo', cores: ['#E0F2FE', '#7DD3FC', '#1E3A8A'] },
  { id: 'lavanda', nome: 'Lavanda', cores: ['#E9D5FF', '#A78BFA', '#4C1D95'] },
  { id: 'arco-iris', nome: 'Arco-íris', cores: ['#FF5E5B', '#FFB347', '#FFE066', '#7BE495', '#5BC0EB', '#9B5DE5'] },
  { id: 'algodao-doce', nome: 'Algodão-doce', cores: ['#FBC2EB', '#A6C1EE', '#C2E9FB'] },
  { id: 'fogo-gelo', nome: 'Fogo e gelo', cores: ['#FF512F', '#DD2476', '#1FA2FF'] },
  { id: 'meia-noite', nome: 'Meia-noite', cores: ['#4B6CB7', '#182848', '#000000'] },
  { id: 'tropical', nome: 'Tropical', cores: ['#F7971E', '#FFD200', '#11998E'] },
  // exclusivos: liberados por conquistas (src/db/conquistas.ts)
  { id: 'esmeralda', nome: 'Esmeralda', cores: ['#6EE7B7', '#059669', '#022C22'] },
  { id: 'ouro-vivo', nome: 'Ouro vivo', cores: ['#FFF1A8', '#F5C542', '#B7791F', '#3D2A00'], animado: true },
  { id: 'diamante', nome: 'Diamante', cores: ['#FFFFFF', '#BAE6FD', '#A5B4FC', '#E0E7FF'], animado: true },
  { id: 'cosmos-vivo', nome: 'Cosmos', cores: ['#0F0C29', '#7B2FF7', '#F107A3', '#00F0FF'], animado: true },
  { id: 'vitoria', nome: 'Vitória', cores: ['#22B585', '#C6F24E', '#00C2FF', '#0B3D2E'], animado: true },
  { id: 'campeao', nome: 'Campeão', cores: ['#FFD700', '#FF3B30', '#7B2FF7', '#000000'], animado: true },
];

export function obterFundo(id: string): Fundo | undefined {
  return FUNDOS.find((f) => f.id === id);
}

export function coresDoFundo(id: string): string[] | null {
  return obterFundo(id)?.cores ?? null;
}
