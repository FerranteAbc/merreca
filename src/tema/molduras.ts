// Molduras da foto de perfil. Todas são prêmios de conquistas (menos "nenhuma").
export type Moldura = { id: string; nome: string; cores: string[]; animado?: boolean };

export const MOLDURAS: Moldura[] = [
  { id: 'nenhuma', nome: 'Simples', cores: [] },
  { id: 'prata', nome: 'Prata', cores: ['#F4F5F7', '#9AA4B2', '#E5E7EB', '#6B7280'] },
  { id: 'cyber', nome: 'Cyber', cores: ['#00F0FF', '#4F7BFF', '#00F0FF', '#1E3A8A'] },
  { id: 'neon', nome: 'Neon', cores: ['#C6F24E', '#00F0FF', '#FF00E5', '#C6F24E'], animado: true },
  { id: 'ouro', nome: 'Ouro', cores: ['#FFF1A8', '#F5C542', '#B7791F', '#FFE27A'] },
  { id: 'aurora', nome: 'Aurora', cores: ['#22D3EE', '#22B585', '#A855F7', '#22D3EE'], animado: true },
  { id: 'fogo', nome: 'Fogo', cores: ['#FFD23F', '#FF7A1A', '#E11D48', '#FFD23F'], animado: true },
  { id: 'arco-iris', nome: 'Arco-íris', cores: ['#FF3B30', '#FF9500', '#FFCC00', '#34C759', '#007AFF', '#AF52DE', '#FF3B30'], animado: true },
];

export function obterMoldura(id: string) {
  return MOLDURAS.find((m) => m.id === id) ?? MOLDURAS[0];
}
