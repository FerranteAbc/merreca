export type TipoTransacao = 'despesa' | 'renda';

export type CategoriaPadrao = {
  nome: string;
  icone: string; // nome do ícone do MaterialCommunityIcons
  cor: string;
  tipo: TipoTransacao;
};

// Paleta usada nas categorias e contas
export const PALETA = [
  '#E8684A', '#F6A623', '#F2C94C', '#6FCF97', '#27AE60', '#2D9CDB',
  '#3B6FE0', '#9B51E0', '#E056A0', '#8D6E63', '#607D8B', '#5E9E85',
];

// Ícones que podem ser escolhidos ao criar uma categoria ou conta
export const ICONES_DISPONIVEIS = [
  'basket', 'cart', 'silverware-fork-knife', 'home', 'bus', 'car', 'gas-station',
  'file-document-outline', 'bank', 'heart-pulse', 'pill', 'school', 'gamepad-variant',
  'television-play', 'cellphone', 'wifi', 'tshirt-crew', 'dumbbell', 'paw', 'airplane',
  'gift-outline', 'beer', 'coffee', 'tools', 'briefcase', 'laptop', 'storefront-outline',
  'chart-line', 'cash', 'wallet', 'credit-card', 'piggy-bank', 'help-circle-outline',
];

// Categorias criadas na primeira vez que o app abre.
export const CATEGORIAS_PADRAO: CategoriaPadrao[] = [
  { nome: 'Mercado', icone: 'basket', cor: '#27AE60', tipo: 'despesa' },
  { nome: 'Compras', icone: 'cart', cor: '#E056A0', tipo: 'despesa' },
  { nome: 'Restaurantes', icone: 'silverware-fork-knife', cor: '#E8684A', tipo: 'despesa' },
  { nome: 'Casa', icone: 'home', cor: '#8D6E63', tipo: 'despesa' },
  { nome: 'Transporte', icone: 'bus', cor: '#2D9CDB', tipo: 'despesa' },
  { nome: 'Contas', icone: 'file-document-outline', cor: '#F6A623', tipo: 'despesa' },
  { nome: 'Créditos', icone: 'bank', cor: '#607D8B', tipo: 'despesa' },
  { nome: 'Saúde', icone: 'heart-pulse', cor: '#EB5757', tipo: 'despesa' },
  { nome: 'Educação', icone: 'school', cor: '#3B6FE0', tipo: 'despesa' },
  { nome: 'Lazer', icone: 'gamepad-variant', cor: '#9B51E0', tipo: 'despesa' },
  { nome: 'Assinaturas', icone: 'television-play', cor: '#F2C94C', tipo: 'despesa' },
  { nome: 'Outros', icone: 'help-circle-outline', cor: '#9DB3AA', tipo: 'despesa' },

  { nome: 'Salário', icone: 'briefcase', cor: '#27AE60', tipo: 'renda' },
  { nome: 'Freelance', icone: 'laptop', cor: '#2D9CDB', tipo: 'renda' },
  { nome: 'Vendas', icone: 'storefront-outline', cor: '#F6A623', tipo: 'renda' },
  { nome: 'Investimentos', icone: 'chart-line', cor: '#9B51E0', tipo: 'renda' },
  { nome: 'Presente', icone: 'gift-outline', cor: '#E056A0', tipo: 'renda' },
  { nome: 'Outros', icone: 'help-circle-outline', cor: '#9DB3AA', tipo: 'renda' },
];

export const CONTAS_PADRAO = [
  { nome: 'Carteira', icone: 'wallet', cor: '#F6A623' },
  { nome: 'Conta bancária', icone: 'bank', cor: '#3B6FE0' },
];

// Serviços e lugares mais usados, agrupados pelo nome da categoria padrão.
// Ícones genéricos (não usamos logotipos oficiais das marcas).
export const SERVICOS_PADRAO: Record<string, { nome: string; icone: string; cor: string }[]> = {
  Assinaturas: [
    { nome: 'Spotify', icone: 'music-circle', cor: '#1DB954' },
    { nome: 'YouTube Music', icone: 'play-circle', cor: '#FF3B30' },
    { nome: 'YouTube Premium', icone: 'play-box', cor: '#FF3B30' },
    { nome: 'Netflix', icone: 'movie-open', cor: '#E50914' },
    { nome: 'Prime Video', icone: 'filmstrip', cor: '#1A98FF' },
    { nome: 'Disney+', icone: 'castle', cor: '#1F3FB5' },
    { nome: 'Max', icone: 'television-classic', cor: '#5B2EE5' },
    { nome: 'Globoplay', icone: 'television-play', cor: '#FB4F14' },
    { nome: 'Apple Music', icone: 'music-note', cor: '#FA2D48' },
    { nome: 'Deezer', icone: 'equalizer', cor: '#A238FF' },
    { nome: 'iCloud', icone: 'cloud-outline', cor: '#3B8FF3' },
    { nome: 'Google One', icone: 'cloud-check-outline', cor: '#34A853' },
    { nome: 'Xbox Game Pass', icone: 'microsoft-xbox-controller', cor: '#107C10' },
    { nome: 'PlayStation Plus', icone: 'gamepad-variant', cor: '#0070D1' },
  ],
  Transporte: [
    { nome: 'Bilhete Único', icone: 'card-account-details-outline', cor: '#E8684A' },
    { nome: 'Cartão TOP', icone: 'card-bulleted-outline', cor: '#2D9CDB' },
    { nome: 'Uber', icone: 'car-side', cor: '#607D8B' },
    { nome: '99', icone: 'taxi', cor: '#F2C94C' },
    { nome: 'Metrô / Trem', icone: 'subway-variant', cor: '#3B6FE0' },
    { nome: 'Ônibus', icone: 'bus', cor: '#27AE60' },
    { nome: 'Combustível', icone: 'gas-station', cor: '#F6A623' },
    { nome: 'Estacionamento', icone: 'parking', cor: '#9B51E0' },
    { nome: 'Pedágio', icone: 'boom-gate-outline', cor: '#8D6E63' },
  ],
  Saúde: [
    { nome: 'Wellhub (Gympass)', icone: 'dumbbell', cor: '#E8684A' },
    { nome: 'Academia', icone: 'weight-lifter', cor: '#27AE60' },
    { nome: 'Farmácia', icone: 'pill', cor: '#EB5757' },
    { nome: 'Plano de saúde', icone: 'hospital-box-outline', cor: '#2D9CDB' },
    { nome: 'Consulta', icone: 'stethoscope', cor: '#9B51E0' },
  ],
  Contas: [
    { nome: 'Luz', icone: 'lightning-bolt', cor: '#F2C94C' },
    { nome: 'Água', icone: 'water', cor: '#2D9CDB' },
    { nome: 'Internet', icone: 'wifi', cor: '#3B6FE0' },
    { nome: 'Celular', icone: 'cellphone', cor: '#9B51E0' },
    { nome: 'Gás', icone: 'fire', cor: '#E8684A' },
  ],
  Casa: [
    { nome: 'Aluguel', icone: 'home-city-outline', cor: '#8D6E63' },
    { nome: 'Condomínio', icone: 'office-building-outline', cor: '#607D8B' },
    { nome: 'IPTU', icone: 'file-certificate-outline', cor: '#F6A623' },
    { nome: 'Manutenção', icone: 'tools', cor: '#E8684A' },
  ],
  Restaurantes: [
    { nome: 'iFood', icone: 'moped', cor: '#EA1D2C' },
    { nome: 'Rappi', icone: 'bike-fast', cor: '#FF6A4D' },
    { nome: 'Padaria', icone: 'baguette', cor: '#C8956A' },
    { nome: 'Lanchonete', icone: 'hamburger', cor: '#F6A623' },
    { nome: 'Café', icone: 'coffee', cor: '#8D6E63' },
  ],
  Mercado: [
    { nome: 'Supermercado', icone: 'cart-outline', cor: '#27AE60' },
    { nome: 'Atacado', icone: 'warehouse', cor: '#F6A623' },
    { nome: 'Feira', icone: 'fruit-cherries', cor: '#E8684A' },
    { nome: 'Açougue', icone: 'food-steak', cor: '#EB5757' },
  ],
  Compras: [
    { nome: 'Mercado Livre', icone: 'handshake-outline', cor: '#F2C94C' },
    { nome: 'Shopee', icone: 'shopping-outline', cor: '#EE4D2D' },
    { nome: 'Amazon', icone: 'package-variant-closed', cor: '#FF9900' },
    { nome: 'Shein', icone: 'tshirt-crew-outline', cor: '#222222' },
    { nome: 'Roupas', icone: 'hanger', cor: '#E056A0' },
    { nome: 'Eletrônicos', icone: 'laptop', cor: '#3B6FE0' },
  ],
  Lazer: [
    { nome: 'Cinema', icone: 'popcorn', cor: '#E8684A' },
    { nome: 'Shows e eventos', icone: 'ticket-confirmation-outline', cor: '#9B51E0' },
    { nome: 'Jogos', icone: 'controller-classic-outline', cor: '#2D9CDB' },
    { nome: 'Bar', icone: 'glass-mug-variant', cor: '#F6A623' },
    { nome: 'Viagem', icone: 'airplane', cor: '#27AE60' },
  ],
  Educação: [
    { nome: 'Faculdade', icone: 'school-outline', cor: '#3B6FE0' },
    { nome: 'Cursos', icone: 'certificate-outline', cor: '#27AE60' },
    { nome: 'Livros', icone: 'book-open-variant', cor: '#8D6E63' },
    { nome: 'Certificações', icone: 'shield-check-outline', cor: '#9B51E0' },
  ],
  Créditos: [
    { nome: 'Fatura do cartão', icone: 'credit-card-outline', cor: '#9B51E0' },
    { nome: 'Empréstimo', icone: 'bank-transfer', cor: '#607D8B' },
  ],
};
