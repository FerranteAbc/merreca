# Merreca

> Cuidando de cada merreca. App mobile de controle de gastos feito com **segurança desde o projeto**.

![Abertura, carregamento e ícone do Merreca](docs/telas-abertura.png)

**Stack:** React Native · Expo SDK 58 · TypeScript · SQLite com SQLCipher · Reanimated · EAS Build

## Destaques de segurança

| Controle | Como foi feito |
|---|---|
| Dados em repouso | Banco SQLite cifrado com **SQLCipher (AES-256)**; chave aleatória de 256 bits gerada no aparelho e guardada no **Android Keystore** |
| Backup | Arquivo cifrado com **AES-256-GCM**, chave derivada da senha com **scrypt**; senha errada e arquivo adulterado são recusados |
| Acesso ao app | Desbloqueio por **biometria ou senha do aparelho**, retrava após 15 s em segundo plano |
| Vazamento pela tela | **FLAG_SECURE** opcional (bloqueia prints, gravação e miniatura nos recentes) |
| Superfície de ataque | `allowBackup=false` e permissões de microfone, armazenamento e sobreposição bloqueadas |
| Injeção | 100% das consultas SQL parametrizadas (auditado) |
| Segredos | A chave da API de IA nunca vai para o app: fica como *secret* num Cloudflare Worker |

Modelo de ameaças completo (STRIDE, 12 ameaças, mitigação e risco residual): **[SEGURANCA.md](SEGURANCA.md)** · Roteiro de pentest do backend: **[PENTEST.md](PENTEST.md)**

## Funcionalidades

Contas e cartões de crédito (fatura, fechamento, parcelas), extrato com busca, orçamentos por categoria, caixinhas de objetivos, gastos fixos automáticos com caçador de assinaturas, dividir conta ("quem me deve"), relatório em bolhas, retrospectiva do ano, lembretes locais e um assistente que registra gastos por texto ("uber 27", "tênis 600 em 3x"), funcionando 100% offline.

---

## Como rodar no celular

1. Instale o [Node.js](https://nodejs.org) (versão LTS) no PC.
2. No celular, instale o app **Expo Go** (Play Store).
3. Na pasta do projeto (o `.npmrc` já resolve o aviso de versão do React):
   ```bash
   npm install
   npx expo start
   ```
4. Escaneie o QR code com o Expo Go. PC e celular precisam estar na mesma rede Wi-Fi
   (se não conectar, use `npx expo start --tunnel`).

## Visual

- Tema **escuro por padrão** (dá pra trocar para claro ou automático em Ajustes), fonte Plus Jakarta Sans
- Menu inferior flutuante com brilho na aba ativa, botão + no centro e botão redondo do Assistente
- Animações suaves (sem efeito de mola): cartões entrando em sequência, valores que "contam", gráfico que se desenha, barras que enchem, troca de cor Despesa/Receita, avisos de confirmação e vibração leve nos toques
- Resumo inteligente no Início: média por dia, previsão do mês e maior gasto
- Bloqueio com digital/rosto/senha do celular (Ajustes → Segurança), volta a travar após 15s fora do app
- Tela de boas-vindas na primeira abertura e olho para ocultar valores

## Funcionalidades

- **Início:** saldo geral, receitas x despesas do mês, comparação com o mês anterior, gráfico de rosca por categoria, alertas de orçamento, últimas transações e saldo das contas
- **Extrato:** agrupado por dia, com busca, filtro (todas/despesas/receitas) e total do dia. Toque numa transação para editar ou excluir
- **Orçamentos:** limite mensal por categoria, com barra verde → amarela (80%) → vermelha (estourou)
- **Contas:** Carteira, banco, poupança... cada transação sai de uma conta e o saldo é calculado sozinho
- **Categorias:** criar, editar (nome, ícone, cor) e arquivar sem perder o histórico
- **Serviços e lugares** dentro das categorias (Spotify, YouTube Music, Bilhete Único, Cartão TOP, Wellhub, iFood...). Ao escolher um, o app já preenche o último valor pago. Dá para criar os seus (toque em "Outro") e editar segurando o dedo
- **Fundo da tela inicial:** Preto, Aurora, Neon, Oceano, Pôr do sol ou Galáxia (Ajustes → Aparência)
- **Sair:** volta para as boas-vindas mantendo os dados ou apagando tudo
- **Assistente (registro por conversa):** escreva "uber 27", "mercado 154,90 no nubank", "almoço 32 ontem" ou "recebi 1500 de salário" e ele registra sozinho, descobrindo categoria, serviço, conta e data. Cada registro aparece com os botões Editar e Desfazer. Funciona sem internet e sem IA (o interpretador fica em `src/utils/interpretar.ts`)
- **Perguntas:** "quanto gastei?", "onde mais gastei?", "como estou nos limites?" são respondidas pelo próprio app. Com a IA ligada, dá para perguntar qualquer coisa
- **Relatório em bolhas:** cada bolha é uma categoria (ou serviço), do tamanho do gasto. Toque numa bolha para ver o valor
- **Exportar CSV** para abrir no Excel ou Google Planilhas

## Gerar o APK (instalar como app de verdade)

O build é feito na nuvem da Expo (EAS Build), de graça. Não precisa de Android Studio.

1. Crie uma conta grátis em [expo.dev](https://expo.dev).
2. Na pasta do projeto:
   ```bash
   npx eas-cli@latest login
   npx eas-cli@latest build -p android --profile preview
   ```
   - Se perguntar para criar o projeto no EAS, responda **Y**.
   - Se perguntar sobre o *keystore* (a chave que assina o app), responda **Y** para a Expo gerar e guardar. Não perca o acesso à conta: atualizações precisam da mesma chave.
3. O build entra numa fila e leva alguns minutos. No fim aparece um **link e um QR code** para baixar o `.apk`.
4. No celular, abra o link, baixe e instale (o Android vai pedir para permitir "instalar apps desconhecidos" no navegador).

**Levar os dados do Expo Go para o APK:** são apps separados. No Expo Go, vá em Ajustes › Backup criptografado › Fazer backup. No APK, use Restaurar com o mesmo arquivo e senha.

**Atualizar o APK depois:** aumente `versionCode` em `app.json` (1 → 2...) e rode o build de novo.

### O que o APK tem a mais que o Expo Go

- Banco de dados **cifrado com SQLCipher** (chave aleatória no Android Keystore). Confira em Ajustes › Segurança
- Fora do backup automático do Android (`allowBackup: false`)
- Permissões desnecessárias bloqueadas (microfone, armazenamento externo, sobreposição de tela)
- Ícone e nome próprios na tela do celular

## Novidades da versão 0.6

- **Cartão de crédito:** limite, dias de fechamento e vencimento, faturas por mês (aberta, fechada, paga, vencida), pagar fatura a partir de uma conta, compras **parceladas** (uma parcela por fatura). O cartão não entra no saldo geral: ele aparece como fatura
- **Gastos fixos:** aluguel, academia, streaming, salário... são lançados sozinhos no dia certo (inclusive os meses em que o app ficou fechado)
- **Caçador de assinaturas:** encontra cobranças que se repetem com o mesmo valor e sugere transformar em fixo
- **Caixinhas:** objetivos com meta, prazo, guardar/retirar e previsão de quando chega lá
- **Dividir conta / Quem me deve:** "pizza 120 dividido com João e Maria". Quando alguém paga, o gasto original passa a mostrar só a sua parte
- **Lembretes locais:** às 21h para registrar o dia e na véspera de fixos e faturas (sem servidor, sem custo)
- **Retrospectiva do ano** em slides, com compartilhamento sem valores
- **Backup criptografado** (AES-256-GCM + scrypt) para trocar de celular ou guardar no Drive
- **Documentos de segurança:** `SEGURANCA.md` (modelo de ameaças) e `PENTEST.md` (roteiro para testar o backend)

### Próximos passos no APK

Widget na tela inicial e leitura das notificações do Nubank/Samsung Wallet (código nativo).

## Estrutura

```
src/
  app/                      ← cada arquivo aqui é uma tela (Expo Router)
    _layout.tsx             ← abre o banco e define a navegação principal
    boas-vindas.tsx         ← primeira abertura (nome e saldo da carteira)
    mais.tsx                ← Ajustes / perfil
    (tabs)/                 ← abas inferiores
      index.tsx             ← Início (dashboard)
      transacoes.tsx        ← Extrato
      orcamentos.tsx        ← Orçamentos
      assistente.tsx        ← Chat com a IA
    transacao.tsx           ← Nova transação / editar (?id=)
    servico.tsx             ← criar/editar serviço ou lugar
    categorias.tsx, categoria.tsx  ← lista e formulário de categorias
    contas.tsx, conta.tsx          ← lista e formulário de contas
  tema/index.tsx            ← cores claro/escuro, fontes, preferências (useTema, useDinheiro)
  components/
    ui.tsx                  ← peças visuais reutilizáveis (card, botões, chips, barra, modal...)
    Texto.tsx, Tocavel.tsx  ← texto com a fonte do tema e botão com animação de toque
    BarraAbas.tsx           ← menu inferior flutuante
    ValorAnimado.tsx, Toast.tsx
    GraficoRosca.tsx        ← gráfico de rosca em SVG
    ItemTransacao.tsx, SeletorMes.tsx, BotaoAdicionar.tsx
  constants/                ← categorias padrão, paleta, ícones, cores do tema
  db/banco.ts               ← tabelas, migrações e consultas principais
  db/extras.ts              ← cartão, parcelas, fixos, assinaturas, caixinhas, dívidas
  db/backup.ts              ← backup criptografado
  db/retrospectiva.ts       ← números do ano
  utils/fatura.ts           ← regras de fechamento/vencimento
  utils/interpretar.ts      ← entende "uber 27", "tênis 600 em 3x"...
  utils/notificacoes.ts     ← lembretes locais
  utils/formato.ts          ← R$, datas, conversão de valores
server/
  worker.js                 ← backend da IA (guarda a chave da API)
```

### Decisões importantes

- **Valores em centavos (inteiro).** R$ 25,90 é salvo como `2590`. Evita erros de arredondamento de `float`.
- **Consultas sempre com parâmetros (`?`)**, nunca concatenando texto, o que evita SQL injection.
- **Migrações com `PRAGMA user_version`.** Para mudar o banco no futuro, aumente `VERSAO_ATUAL` em `banco.ts` e adicione um bloco `if (versao < 2) { ... }`. Assim, quem já tem dados não perde nada.
- **Categorias ficam no banco**, então dá para criar telas de "editar categoria" depois sem mexer no código.

## Assistente de IA

O app **não** fala direto com a API de IA. Se a chave ficasse dentro do app, qualquer pessoa conseguiria extraí-la do APK.
O fluxo é este:

```
App  ──(resumo dos gastos + pergunta)──▶  Cloudflare Worker  ──(chave secreta)──▶  API do Claude
```

Só um **resumo dos últimos 3 meses** (totais por categoria) é enviado, nunca o extrato completo nem os comentários.

### Configurar

1. Crie uma conta em [console.anthropic.com](https://console.anthropic.com), coloque créditos e gere uma chave de API.
2. Crie uma conta grátis na [Cloudflare](https://dash.cloudflare.com).
3. Na pasta `server/`:
   ```bash
   npx wrangler login
   npx wrangler secret put ANTHROPIC_API_KEY   # cole a chave
   npx wrangler secret put APP_TOKEN           # invente um texto aleatório longo
   npx wrangler deploy
   ```
   O deploy mostra a URL (ex.: `https://app-despesas-ia.seu-usuario.workers.dev`).
4. Na raiz do projeto, copie `.env.example` para `.env` e preencha com a URL e o mesmo `APP_TOKEN`.
5. Reinicie o `npx expo start`.

> O `APP_TOKEN` também fica dentro do app, então é só uma barreira leve. Para uso pessoal resolve, mas ative um
> limite de requisições (Rate Limiting) no painel da Cloudflare e defina um limite de gasto no console da Anthropic.

## Próximos passos sugeridos

- [ ] Despesas recorrentes e parceladas (aluguel, assinaturas, compras em 12x)
- [ ] Cartão de crédito com fatura e data de fechamento
- [ ] Transferência entre contas
- [ ] Gráfico de evolução mês a mês
- [ ] Notificação quando um orçamento passar de 80%
- [ ] Backup e restauração do banco
- [ ] Bloqueio com biometria (`expo-local-authentication`)
- [ ] Gerar APK com `eas build -p android --profile preview`
