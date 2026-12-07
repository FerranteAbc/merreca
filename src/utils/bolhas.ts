// Empacota círculos (bolhas) num retângulo sem sobreposição.
// Algoritmo simples de "física": todas as bolhas são puxadas para o centro e
// empurradas para longe umas das outras até se acomodarem.

export type Bolha = { x: number; y: number; r: number };

export function empacotarBolhas(valores: number[], largura: number, altura: number, ocupacao = 0.5): Bolha[] {
  if (!valores.length || largura <= 0) return [];
  const total = valores.reduce((s, v) => s + v, 0) || 1;

  // área de cada bolha proporcional ao valor; soma das áreas = ocupacao da caixa
  const areaTotal = largura * altura * ocupacao;
  const raioMin = 16;
  const raios = valores.map((v) => Math.max(Math.sqrt(((v / total) * areaTotal) / Math.PI), raioMin));

  // posição inicial em espiral (determinística: sempre o mesmo desenho)
  const cx = largura / 2;
  const cy = altura / 2;
  const b: Bolha[] = raios.map((r, i) => {
    const ang = i * 2.4; // ângulo áureo
    const dist = i === 0 ? 0 : 18 * Math.sqrt(i) * 3;
    return { x: cx + Math.cos(ang) * dist, y: cy + Math.sin(ang) * dist, r };
  });

  const espaco = 4;
  for (let passo = 0; passo < 300; passo++) {
    // atração ao centro
    for (const p of b) {
      p.x += (cx - p.x) * 0.02;
      p.y += (cy - p.y) * 0.02;
    }
    // separa bolhas sobrepostas
    for (let i = 0; i < b.length; i++) {
      for (let j = i + 1; j < b.length; j++) {
        const dx = b[j].x - b[i].x;
        const dy = b[j].y - b[i].y;
        const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
        const min = b[i].r + b[j].r + espaco;
        if (d < min) {
          const empurrao = (min - d) / 2;
          const ux = dx / d;
          const uy = dy / d;
          // a menor se mexe mais que a maior
          const pi = b[j].r / (b[i].r + b[j].r);
          const pj = 1 - pi;
          b[i].x -= ux * empurrao * pi * 2;
          b[i].y -= uy * empurrao * pi * 2;
          b[j].x += ux * empurrao * pj * 2;
          b[j].y += uy * empurrao * pj * 2;
        }
      }
    }
    // mantém dentro da caixa
    for (const p of b) {
      p.x = Math.min(Math.max(p.x, p.r), largura - p.r);
      p.y = Math.min(Math.max(p.y, p.r), altura - p.r);
    }
  }
  return b;
}
