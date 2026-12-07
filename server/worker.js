// Backend mínimo do assistente (Cloudflare Workers, plano grátis).
// Ele guarda a chave da API em segredo e repassa a pergunta para a IA.
//
// Segredos (configure com o wrangler, nunca no código):
//   npx wrangler secret put ANTHROPIC_API_KEY
//   npx wrangler secret put APP_TOKEN        (o mesmo valor de EXPO_PUBLIC_APP_TOKEN no app)

const MODELO = 'claude-haiku-5-5'; // modelo barato e rápido, suficiente para este uso
const MAX_PERGUNTA = 500;

const INSTRUCOES = `Você é um assistente de finanças pessoais dentro de um app de controle de despesas.
Responda em português do Brasil, de forma curta e prática (no máximo 3 parágrafos curtos).
Use apenas os dados do resumo abaixo para falar dos gastos do usuário; se faltar dado, diga isso.
Você não é consultor financeiro: dê orientações gerais, sem recomendar investimentos específicos.`;

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') return json({ erro: 'método não permitido' }, 405);

    // Proteção simples contra uso por terceiros. O token também vai dentro do app,
    // então não é um segredo forte: para uso pessoal está ok, mas ative também
    // um limite de requisições (Rate Limiting) no painel da Cloudflare.
    if (!env.APP_TOKEN || request.headers.get('X-App-Token') !== env.APP_TOKEN) {
      return json({ erro: 'não autorizado' }, 401);
    }

    let corpo;
    try {
      corpo = await request.json();
    } catch {
      return json({ erro: 'JSON inválido' }, 400);
    }

    const resumo = String(corpo.resumo ?? '').slice(0, 4000);
    const mensagens = Array.isArray(corpo.mensagens) ? corpo.mensagens.slice(-8) : [];
    const limpas = mensagens
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_PERGUNTA * 4) }));
    // a API exige que a conversa comece com uma mensagem do usuário
    while (limpas.length && limpas[0].role !== 'user') limpas.shift();
    if (!limpas.length) return json({ erro: 'sem pergunta' }, 400);

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODELO,
        max_tokens: 600,
        system: `${INSTRUCOES}\n\nResumo dos gastos:\n${resumo}`,
        messages: limpas,
      }),
    });

    if (!r.ok) return json({ erro: 'falha na IA' }, 502);
    const dados = await r.json();
    const texto = (dados.content ?? [])
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('\n');
    return json({ resposta: texto || 'Sem resposta.' });
  },
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
