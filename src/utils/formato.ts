// Valores são guardados em CENTAVOS (inteiro) para evitar erro de arredondamento
// com ponto flutuante (ex.: 0.1 + 0.2 !== 0.3).

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatarReais(centavos: number): string {
  return moeda.format(centavos / 100);
}

/** Converte o que o usuário digitou ("12,50", "1.234,9", "15") em centavos. Retorna null se inválido. */
export function textoParaCentavos(texto: string): number | null {
  const limpo = texto.trim().replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(limpo)) return null;
  const valor = Math.round(parseFloat(limpo) * 100);
  return valor > 0 ? valor : null;
}

/** Data local no formato AAAA-MM-DD (é assim que fica salva no banco). */
export function dataISO(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function formatarData(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

/** "2026-12" → "dezembro de 2026" */
export function nomeDoMes(anoMes: string): string {
  const [a, m] = anoMes.split('-').map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

export function mesAtual(): string {
  return dataISO(new Date()).slice(0, 7);
}

export function deslocarMes(anoMes: string, delta: number): string {
  const [a, m] = anoMes.split('-').map(Number);
  return dataISO(new Date(a, m - 1 + delta, 1)).slice(0, 7);
}
