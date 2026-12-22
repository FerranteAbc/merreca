# Merreca

**Em breve na Google Play. Hoje roda como APK no Android.**

> Cuidando de cada merreca. App mobile de controle de gastos feito com **segurança desde o projeto**.

![Boas-vindas do Merreca: as quatro telas de apresentação](docs/telas-abertura.png)

![Início, Extrato e Planejar do Merreca, com os valores ocultos pelo botão de olho](docs/telas-app.png)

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
| Privacidade | 100% offline: nenhum servidor, nenhuma conta, nenhuma chamada de rede. Nada sai do celular, a não ser o backup cifrado que o usuário decidir compartilhar |

Modelo de ameaças completo (STRIDE, 16 ameaças, mitigação e risco residual): **[SEGURANCA.md](SEGURANCA.md)** · Roteiro de pentest do APK: **[PENTEST.md](PENTEST.md)**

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
- **Assistente (registro por conversa):** escreva "uber 27", "mercado 154,90 no nubank", "almoço 32 ontem" ou "recebi 1500 de salário" e ele registra sozinho, descobrindo categoria, serviço, conta e data. Cada registro aparece com os botões Editar e Desfazer. Funciona sem internet (o interpretador fica em `src/utils/interpretar.ts`)
- **Perguntas:** "quanto gastei?", "quanto gastei com uber?", "onde mais gastei?", "como estou nos limites?", "gastei mais que no mês passado?" e "qual meu saldo?" são respondidas pelo próprio app, com os dados do celular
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

## Novidades da versão 1.11.2

- **Sem compra duplicada:** quando o mesmo pagamento é avisado duas vezes (o banco manda 2 avisos, ou a Carteira e o banco), entra só um lançamento. Vale para avisos com até 3 minutos de diferença, e o app fica com o nome da loja mais completo. Compras iguais em horários diferentes (metrô na ida e na volta) continuam entrando separadas.
- **Nome da loja:** "Compra", "Pagamento" ou uma data ("10/12/26") não viram mais nome de loja.
- **Ícone branco nas notificações:** o "M" do Merreca aparece branco na barra de status, como o dos bancos. Também serve de ícone monocromático no tema do Android 13+.

## Novidades da versão 1.11.1

- **Retrospectiva:**
  - corrigido o pulo de várias telas de uma vez (na primeira vez e no "Ver de novo");
  - o tempo de cada tela agora é contado à parte, e pausar segurando continua de onde parou;
  - cores mais calmas (azul-ardósia, areia, verde-musgo, lavanda, rosé) no lugar do neon;
  - ícone e etiqueta com bom contraste em fundo claro e escuro.

## Novidades da versão 1.11

- **Widget na tela inicial do Android:** mostra o saldo, o que entrou e o que saiu no mês, com um botão + para lançar.
  - Atualiza quando você sai do app e quando o leitor registra uma compra.
  - Com bloqueio ou "ocultar valores" ligado, os valores aparecem como "R$ •••".
- **Assinaturas:** acha gastos que se repetem todo mês (streaming, academia, apps) e ainda não são fixos.
  - Mostra quanto custam por ano e vira gasto fixo com um toque.
- **Gasto fora do normal:** quando uma categoria ou serviço passa do dobro da média semanal, o celular avisa (uma vez por semana para cada item). O aviso também aparece no início.
- **Desafios semanais:**
  - "Uma semana sem...", "Semana com teto", "Melhor que a semana passada" e "Tudo anotado";
  - vencer conta para as conquistas novas, com a moldura Aurora e o fundo Vitória.
- **Caixinha com foto:** coloque a foto do objetivo; ela aparece grande no cartão, com a % por cima.
- **Lembrete de backup:** o app guarda a data do último backup, avisa no dia 5 do mês se já passou de 25 dias e mostra um cartão no início.
- **Lista de compras:**
  - escreva "2 leite 5,90" e veja quanto a lista custa e quanto ainda cabe no limite do Mercado;
  - "Paguei" lança a compra;
  - o app lembra o último preço de cada item.
- **Modo casal:** gastos da casa divididos meio a meio, sem servidor.
  - Cada um manda um arquivo cifrado (AES-256-GCM, com um código que só vocês sabem), e o app mostra quem deve quanto.
  - "Acertamos" zera a conta.
- **Para você:** cartões no início com o desafio, gasto fora do normal, assinaturas e backup.

## Novidades da versão 1.10.2

- **Revisão:**
  - depois de "Sair", digitar o PIN de disfarce agora entra normalmente (antes a tela de entrar ficava por cima);
  - o modo disfarce copia também a moldura e o jeito de te chamar, para parecer igual ao app real;
  - o esqueleto das telas com cabeçalho não pula mais ao carregar.

## Novidades da versão 1.10.1

- **Transições mais lisas:**
  - telas pesadas (Quem me deve, Compras dos bancos, Viagens, Relatório, Agenda, Evolução...) mostram um esqueleto leve durante o deslize e só carregam depois que ele termina;
  - Limites, Caixinhas e Gastos fixos abertos pelos Ajustes viraram telas próprias, em vez de pular para a aba Planejar;
  - as abas escondidas ficam "congeladas" e são preparadas em segundo plano logo depois da abertura, então trocar de aba não engasga;
  - o Extrato anima só os primeiros itens.

## Novidades da versão 1.10

- **Quem me deve com contatos:** escolha a pessoa direto dos contatos do celular.
  - Com o número salvo, um toque em "Cobrar no WhatsApp" abre a conversa com a mensagem pronta (valor e o que foi).
  - Sem número, "Mandar lembrete" usa o compartilhar do Android.
  - O app guarda só o nome e o telefone de quem você escolher. A permissão de escrever nos contatos é bloqueada.
- **Retrospectiva nova, no estilo "Wrapped":**
  - histórias em cores fortes que andam sozinhas (segure para pausar, toque para pular);
  - formas grandes flutuando, título que entra palavra por palavra e números que sobem contando;
  - no fim, "Ver de novo" e compartilhar sem valores.
- **Permissões:** a tela agora inclui Contatos.

## Novidades da versão 1.9

- **Conquistas:** cuidar bem do dinheiro libera molduras para a foto, fundos e cores exclusivos.
  - São 9 conquistas, entre elas: 10 lançamentos, bloqueio ligado, 30 dias com registro, mês com nota Bom/Ótimo, 3 meses sobrando e 6 meses Ótimo.
  - A nota só conta de meses fechados, e o que foi ganho fica para sempre.
  - Quando uma conquista é ganha, o app comemora e mostra os prêmios para usar.
- **Molduras da foto:** Prata, Cyber, Ouro, além de Neon, Fogo e Arco-íris, que giram.
- **Prêmios exclusivos:**
  - fundos Esmeralda, Ouro vivo, Diamante, Cosmos e Campeão;
  - cores Esmeralda e Rubi.
- **Tela inicial nova:**
  - saldo com borda de luz girando e cartões empilhados atrás;
  - atalhos para Agenda, Cartões, Evolução e Conquistas;
  - nota do mês num anel que enche.
- **Extrato e Planejar:**
  - Extrato com resumo do mês na mesma borda viva;
  - Planejar com a Agenda em destaque;
  - ferramentas em cartões coloridos.
- **Nova despesa:** as 4 categorias mais usadas vêm em destaque, e a grade virou cartões na cor de cada categoria.
- **Permissões:** tela em Ajustes com todas as permissões, o status de cada uma e um botão para ligar.
- **Perfil:** os números de Transações, Contas e Limites abrem a tela de cada um.

## Novidades da versão 1.8.2

- **Flash no leitor:** compras do cartão de benefícios Flash (inclusive por aproximação pela Carteira do Google) entram sozinhas no cartão Flash. O crédito do benefício feito pela empresa não conta como renda.
- **Perfil:** os cartões Transações, Contas e Limites agora abrem a tela de cada um.

## Novidades da versão 1.8.1

- **Contas com a cor de cada banco:** cada conta e cartão ganhou fundo na própria cor (roxo clarinho no Nubank, vermelho no Santander...), o ícone grande e apagado no canto e a barra de limite na mesma cor.

## Novidades da versão 1.8

- **Agenda:** um calendário com tudo que vence no mês, colorido por tipo: boletos, faturas, gastos fixos, lembretes e viagens.
  - Tocar em "Paguei" lança o gasto e risca o item; segurar o item desfaz o pagamento.
  - A Agenda mostra quanto falta pagar no mês e o que ficou atrasado.
  - Lembrete no celular na véspera e no dia, às 9h.
- **Google Agenda:** os vencimentos vão para a agenda da sua conta Google pelo calendário do Android, sem login e sem API.
  - Aviso na véspera e no dia; quando você paga, o evento some da agenda.
  - O caminho inverso também funciona: eventos como "Pagar boleto Midway R$ 60", anotados por você ou por um assistente, entram no app sem repetir o que já existe.
- **Boleto do banco vai para a Agenda:** "Você tem um novo boleto" vira um item da Agenda, com o vencimento quando o aviso informa.
- **Boas-vindas nova:**
  - apresentação em histórias animadas: resumo, bancos em órbita, agenda e segurança;
  - depois, um passo de cada vez: nome, tratamento, saldo e avisos;
  - a permissão de notificações é pedida na hora, pela janela do Android;
  - "Tenho backup" restaura direto na primeira tela.
- **Sair:** só fecha a sessão; nada é apagado.
  - Você cai na tela de entrar ("Bem-vindo de volta, Pedro") e entra com digital ou PIN, se o bloqueio estiver ligado. Nome e saldo só são perguntados no primeiro acesso.
  - "Apagar todos os dados" virou uma opção separada, e as duas confirmações ganharam o visual do app.

## Novidades da versão 1.7.3

- **Lança sem abrir o app:** quando chega a notificação do banco, o serviço nativo acorda o app em segundo plano, sem abrir nenhuma tela. A compra é lançada na hora e o aviso "E aí, parceiro..." chega em seguida.
- **Boleto e valor alto:** quando um deles chega, o celular avisa ("🧾 Boleto MIDWAY chegou"). Tocar no aviso abre o Leitor para você decidir.
- **Plano B:** se o Android não deixar rodar na hora (economia de bateria), a compra continua guardada e é lançada quando você abrir o app.

## Novidades da versão 1.7.2

- **Leitor de notificações mais esperto:**
  - alertas de cotação e cripto ("ARB caiu 6,1% em 24h", "BTC está valendo R$ ...") não viram mais compra;
  - propaganda e saldo também ficam de fora;
  - só entra o que tem compra, pagamento, Pix, transferência ou cartão citado.
- **Lançamentos errados desfeitos:** os alertas de cotação lançados antes por engano são apagados sozinhos na primeira abertura.
- **Boleto:**
  - "Você tem um novo boleto · MIDWAY - R$ 60,00" vira "Boleto MIDWAY", fora do cartão;
  - ele espera no Leitor para você lançar quando pagar;
  - boleto pago entra direto.
- **Trava de valor alto:** acima de R$ 5.000, nada entra sozinho; fica no Leitor para você conferir.
- O nome do cartão ("Nubank Mastercard Gold") não aparece mais como se fosse a loja.

## Novidades da versão 1.7.1

- **Revisão geral de bugs e segurança:**
  - trava do PIN mais rígida;
  - bloqueio cobrindo todas as janelas;
  - modo disfarce sem vazar foto, PIN nem comprovantes;
  - backup forjado recusado;
  - lembretes sem valor na tela bloqueada;
  - CSV com negativos como número.
  Detalhes em [SEGURANCA.md](SEGURANCA.md).
- **Leitor de notificações mais preciso:**
  - "Pix recebido por Fulano" conta como saída;
  - "Limite disponível" não descarta mais a compra;
  - lojas com "elo"/"master" no nome não viram crédito;
  - Banco do Brasil e Mercado Pago acham a conta certa.
- **Nota mês a mês nova:** a nota aparece num círculo grande ("Sua nota em dezembro foi 26") e cada mês vira uma bolinha que dá para tocar.
- **Temas novos:**
  - fundos Arco-íris vivo e Neon cyber (animados);
  - fundos Arco-íris, Algodão-doce, Fogo e gelo, Meia-noite e Tropical;
  - cores de destaque vermelho, dourado, lavanda, coral e turquesa.

## Novidades da versão 1.7

- **Notificações com resenha:** no cadastro (e em Ajustes) você escolhe como quer ser chamado: parceiro, parceira ou pelo nome. Quando uma compra dos bancos é lançada, o celular avisa: "E aí, parceiro! 💸 Sua compra de R$ 5,90 em UBER foi registrada no cartão Nubank. Toque pra ver mais 👀". Dentro do app (sino e aviso rápido) o texto é direto: "Sua compra de R$ 5,90 em UBER foi registrada no cartão Nubank"
- **Retrospectiva do mês:** além da do ano, agora existe a de cada mês (categoria campeã, dia mais caro, favorito, quanto sobrou)
- **Avisos de retrospectiva:** no dia 1º às 10h, "Sua retrospectiva de novembro tá pronta 🎬"; em 20 de dezembro, a do ano 🎉. Também aparecem no sino. Tocar no aviso abre os slides, mesmo com o app fechado. Dá para desligar em Ajustes › Retrospectivas

## Novidades da versão 1.6.2

- **Convite para ativar a leitura:** na primeira abertura (uma vez só), uma tela explica o que é lido e leva direto para "Acesso a notificações" do Android. Ao voltar com a chave ligada, o app confirma sozinho
- **Aviso no celular:** quando compras dos bancos são lançadas, aparece uma notificação "Compra do Nubank registrada"; tocar abre o lançamento. Na tela bloqueada o conteúdo fica oculto, e com "ocultar valores" ligado o valor não aparece

## Novidades da versão 1.6.1

- **Final do cartão:** em cada conta ou cartão dá para informar os 4 últimos números. Se a notificação (do banco ou da Google Carteira) citar "final 1649" ou "•••• 1649", a compra vai para essa conta, mesmo que outro app tenha avisado
- **Repetidos mais espertos:** só um lançamento feito à mão marca a notificação como repetida, e cada um cobre uma compra só. Duas notificações iguais nunca se anulam, e metrô, ônibus, trem e bilhete nunca contam como repetidos (ida e volta no mesmo dia)
- **Google Carteira e Samsung Wallet:** a loja vem do título, e a compra vai para o cartão citado no texto (ou para o seu único cartão)
- Avisos republicados pelo app do banco em menos de 3 minutos são ignorados no próprio serviço nativo

## Novidades da versão 1.6

- **Compras dos bancos (Android):** com a permissão "Acesso a notificações", o Merreca lê os avisos de compra do Nubank, Inter, Itaú, C6, Samsung Wallet e outros, e lança sozinho com categoria, serviço e conta (crédito vai para o cartão, débito para a conta). O que parecer repetido fica para revisar. Feito com um módulo nativo próprio (`modules/leitor-notificacoes`, Kotlin): notificações de outros apps são descartadas na hora
- **Viagens no Assistente:** "uber 30 na viagem floripa" entra na viagem; "guardei 50 para a viagem" e "retirei 20 da viagem" mexem no dinheiro guardado; "quanto gastei na viagem?" responde gasto, guardado, orçamento e dias que faltam. Na tela da viagem há os botões Guardar e Retirar
- **Teclado:** a altura certa do teclado no Android (com `react-native-keyboard-controller`), então o campo do Assistente e dos formulários fica sempre visível; os formulários rolam até o campo tocado
- **Nova transação:** o teclado numérico só abre quando você toca no valor

## Novidades da versão 1.5

A aba **Planejar** virou o lugar das ferramentas: no topo ficam seis atalhos (Patrimônio, Simuladores, Viagens, Visão anual, Sua evolução e Relatório) e embaixo continua o orçamento do mês (limites, caixinhas e fixos).

- **Patrimônio:** tudo o que você tem menos tudo o que deve. Contas, cartões, caixinhas e quem te deve entram sozinhos; investimentos (com rendimento ao ano para a projeção de 12 meses), bens e dívidas você cadastra. Uma foto por mês monta o gráfico de evolução. O Assistente também responde "qual meu patrimônio?"
- **Simuladores:** juros compostos com aporte mensal, quanto guardar por mês para uma meta, financiamento Price ou SAC (com a tabela parcela por parcela) e à vista com desconto ou parcelado
- **Viagens:** orçamento e datas de ida e volta. Antes mostra quantos dias faltam; durante, quanto ainda dá para gastar por dia
- **Visão anual:** os 12 meses do ano em barras, totais, melhor e pior mês, gasto médio e as categorias que mais pesaram

## Novidades da versão 1.4

- **Central de notificações:** sino na tela inicial com contador. Avisa gasto fora do padrão (ex.: o dobro do que você gasta por semana com iFood), limite em 80% ou estourado, fatura e fixo vencendo em até 3 dias e tentativas erradas de desbloqueio
- **Calendário de gastos:** no Relatório, um mapa do mês em que os dias mais caros ficam mais fortes; tocando num dia aparece o que foi gasto
- **Sequências na nota:** em Sua evolução, quantos meses seguidos com nota boa, com sobra e dentro dos limites
- **Eventos e viagens:** marque gastos em "Viagem Floripa" e veja o total, a média por dia e o gasto por categoria do evento
- **Comprovante:** anexe a foto da nota ou do recibo ao lançamento (fica só no app, com um clipe na lista)
- **Exportar o mês:** planilha CSV (abre no Excel/Sheets) ou PDF, pelo Relatório
- **Atalhos no ícone:** segure o ícone do Merreca para "Novo gasto" ou "Assistente"
- **PIN do app e PIN de disfarce:** desbloqueio por PIN além da digital; o PIN de disfarce abre um Merreca vazio. Registro de cada desbloqueio e tentativa errada em Ajustes › PIN, disfarce e acessos
- **Perfil** com o mesmo fundo escolhido para a tela inicial

## Novidades da versão 1.3

- **Teclado não cobre mais o que você digita:** no Android o app desenha de ponta a ponta (padrão do Expo 58), então a tela não encolhia quando o teclado abria e o campo do Assistente ficava escondido. Agora o conteúdo sobe junto com o teclado no Assistente, nos formulários (conta, categoria, serviço, caixinha, fixo, backup), na tela de boas-vindas e nas janelas de pagar e ajustar fatura
- **Nova transação em duas etapas:** primeiro você escolhe a categoria; o ícone dela desliza até o topo e aparece um teclado numérico do próprio app para o valor, com os detalhes (serviço, conta, data, parcelas, dividir, descrição) logo acima. O ícone no topo leva de volta às categorias, e o botão voltar do Android também

## Novidades da versão 1.2

- **Gasto fixo lança na hora:** ao salvar um fixo cujo dia já passou, ele já aparece no extrato e na fatura, sem reabrir o app. Com o app aberto de um dia para o outro, os fixos do dia também entram sozinhos
- **Ajustar fatura:** no cartão, o botão *Ajustar* deixa o total igual ao do app do banco. A diferença vira um lançamento "Ajuste de fatura", que pode ser editado ou apagado. O valor *usados de* abre a edição do limite
- **Sua evolução:** nota de 0 a 100 (Ótimo, Bom, Atenção, Ruim) explicada em três partes: sobra do mês, comparação com a média dos 3 meses anteriores e limites respeitados. Mostra a nota mês a mês e o gráfico de entradas e saídas
- **Foto de perfil:** escolhida pelo seletor de fotos do Android, sem pedir acesso à galeria inteira; a cópia fica só na pasta privada do app
- **Mais temas:** 7 cores de destaque (Prata, Limão, Azul, Roxo, Rosa, Laranja, Menta) e 15 fundos, 3 deles animados (Aurora viva, Lava, Mar vivo). A animação para se o celular estiver com "reduzir movimento" ligado
- **Tema claro:** ícones de categoria mais fortes (antes ficavam quase transparentes)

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
      orcamentos.tsx        ← Planejar (limites, caixinhas, fixos)
      assistente.tsx        ← Assistente offline (registra e responde)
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
```

### Decisões importantes

- **Valores em centavos (inteiro).** R$ 25,90 é salvo como `2590`. Evita erros de arredondamento de `float`.
- **Consultas sempre com parâmetros (`?`)**, nunca concatenando texto, o que evita SQL injection.
- **Migrações com `PRAGMA user_version`.** Para mudar o banco no futuro, aumente `VERSAO_ATUAL` em `banco.ts` e adicione um bloco `if (versao < 2) { ... }`. Assim, quem já tem dados não perde nada.
- **Categorias ficam no banco**, então dá para criar telas de "editar categoria" depois sem mexer no código.

## Próximos passos sugeridos

- [ ] Despesas recorrentes e parceladas (aluguel, assinaturas, compras em 12x)
- [ ] Cartão de crédito com fatura e data de fechamento
- [ ] Transferência entre contas
- [ ] Gráfico de evolução mês a mês
- [ ] Notificação quando um orçamento passar de 80%
- [ ] Backup e restauração do banco
- [ ] Bloqueio com biometria (`expo-local-authentication`)
- [ ] Gerar APK com `eas build -p android --profile preview`
