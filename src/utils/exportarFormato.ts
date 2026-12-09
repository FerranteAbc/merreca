// Montagem do CSV e do HTML do PDF (funções puras, testadas sem o celular).
import type { Transacao } from '../db/banco';
import { formatarData, formatarReais, nomeDoMes } from './formato';

const centavosTexto = (c: number) => (c / 100).toFixed(2).replace('.', ',');

/**
 * Uma célula de CSV segura.
 * Texto que começa com = + - @ (ou tab/enter) vira fórmula no Excel/Sheets: é a "CSV injection".
 * Um apóstrofo na frente faz a planilha tratar como texto. Aspas são duplicadas.
 */
export function celulaCsv(v: string | number | null | undefined) {
  let s = v === null || v === undefined ? '' : String(v);
  // valor em reais ("-25,90") continua número; qualquer outro texto com = + - @ no começo vira texto
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(,\d+)?$/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

/** Escapa texto para dentro do HTML do PDF (descrição escrita pelo usuário não vira código). */
export function escaparHtml(s: string | null | undefined) {
  return (s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

export function gerarCsv(lista: Transacao[]) {
  const cab = ['Data', 'Tipo', 'Categoria', 'Serviço', 'Conta', 'Evento', 'Descrição', 'Valor (R$)'];
  const linhas = lista.map((t) =>
    [
      t.data,
      t.tipo === 'despesa' ? 'Despesa' : 'Receita',
      t.categoria_nome,
      t.servico_nome,
      t.conta_nome,
      t.evento_nome,
      t.comentario,
      // o valor é número formatado pelo app, mas passa pela mesma proteção
      (t.tipo === 'despesa' ? '-' : '') + centavosTexto(t.valor_centavos),
    ].map(celulaCsv).join(';'),
  );
  // BOM no começo para o Excel abrir os acentos certos; ";" é o separador do Excel em português
  return '﻿' + [cab.map(celulaCsv).join(';'), ...linhas].join('\r\n');
}

export function gerarHtml(lista: Transacao[], anoMes: string, nome: string) {
  const renda = lista.filter((t) => t.tipo === 'renda').reduce((s, t) => s + t.valor_centavos, 0);
  const despesa = lista.filter((t) => t.tipo === 'despesa').reduce((s, t) => s + t.valor_centavos, 0);
  const linhas = lista
    .map(
      (t) => `<tr>
        <td>${escaparHtml(formatarData(t.data))}</td>
        <td>${escaparHtml(t.servico_nome ?? t.categoria_nome)}${t.comentario ? `<br><small>${escaparHtml(t.comentario)}</small>` : ''}</td>
        <td>${escaparHtml(t.conta_nome)}</td>
        <td class="${t.tipo}">${t.tipo === 'despesa' ? '− ' : '+ '}${escaparHtml(formatarReais(t.valor_centavos))}</td>
      </tr>`,
    )
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{font-family:-apple-system,Roboto,sans-serif;color:#111;padding:24px}
    h1{margin:0;font-size:26px} p.sub{color:#666;margin:4px 0 20px}
    .cards{display:flex;gap:12px;margin-bottom:20px}.card{flex:1;border:1px solid #ddd;border-radius:12px;padding:12px}
    .card b{display:block;font-size:18px;margin-top:4px}
    table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;padding:8px;border-bottom:1px solid #eee;vertical-align:top}
    th{color:#666;font-weight:600}td:last-child,th:last-child{text-align:right;white-space:nowrap}
    .despesa{color:#C81E1E}.renda{color:#0E7A4E} small{color:#777}
    footer{margin-top:24px;color:#999;font-size:10px}
  </style></head><body>
    <h1>Merreca · ${escaparHtml(nomeDoMes(anoMes))}</h1>
    <p class="sub">${escaparHtml(nome)} · ${lista.length} lançamentos</p>
    <div class="cards">
      <div class="card">Entrou<b class="renda">${escaparHtml(formatarReais(renda))}</b></div>
      <div class="card">Saiu<b class="despesa">${escaparHtml(formatarReais(despesa))}</b></div>
      <div class="card">Sobrou<b>${escaparHtml((renda - despesa < 0 ? '− ' : '') + formatarReais(Math.abs(renda - despesa)))}</b></div>
    </div>
    <table><thead><tr><th>Data</th><th>O quê</th><th>Conta</th><th>Valor</th></tr></thead><tbody>${linhas}</tbody></table>
    <footer>Gerado pelo Merreca em ${escaparHtml(new Date().toLocaleString('pt-BR'))}</footer>
  </body></html>`;
}
