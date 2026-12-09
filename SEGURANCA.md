# Segurança do Merreca

Documento de modelagem de ameaças do app. Objetivo: mostrar quais dados existem, onde ficam, quem poderia atacá-los e o que foi feito para reduzir cada risco.

> Status: projeto pessoal, uso de um único usuário. Revisado em dezembro/2026 (versão 1.6: leitura de notificações dos bancos).

## 1. O que estamos protegendo

| Ativo | Onde fica | Sensibilidade |
|---|---|---|
| Transações, contas, saldos, dívidas | SQLite cifrado com SQLCipher no APK (`despesas.db`) | Alta: revela rotina, renda e hábitos |
| Chave do banco (256 bits) | Android Keystore via `expo-secure-store` | Crítica |
| Nome e preferências | Tabela `ajustes` no SQLite | Baixa |
| Arquivo de backup | Onde o usuário salvar (Drive, e-mail) | Alta, mas cifrado |

## 2. Arquitetura e fronteiras de confiança

```
[Celular]
 App (React Native) ── SQLite cifrado (SQLCipher) ── chave no Android Keystore
   │
   └── (só por ação do usuário) ──► arquivo de backup cifrado ──► Drive, e-mail...
```

O app **não tem servidor nem faz chamadas de rede**: não há API, conta, login ou telemetria. O assistente roda inteiro no celular.

- **Fronteira 1:** o próprio celular. Tudo funciona offline; nenhum dado sai sem ação do usuário.
- **Fronteira 2:** arquivo de backup saindo do aparelho. Sai sempre cifrado.

## 3. Ameaças (STRIDE) e mitigações

| # | Ameaça | Categoria | Mitigação implementada | Risco residual |
|---|---|---|---|---|
| T1 | Alguém pega o celular desbloqueado e abre o app | Divulgação | Bloqueio por biometria/senha do aparelho (`expo-local-authentication`), retrava após 15s em segundo plano; desligar o bloqueio também exige autenticação | Baixo |
| T2 | Alguém olhando a tela por cima do ombro | Divulgação | Botão "ocultar valores" (olho) em todas as telas | Baixo |
| T3 | Backup vazado no Drive/e-mail | Divulgação | AES-256-GCM, chave derivada com scrypt (N=2¹⁵, r=8, p=1) e sal aleatório de 16 bytes; nonce aleatório de 12 bytes por backup | Depende da força da senha (há medidor) |
| T4 | Backup adulterado para injetar dados | Adulteração | GCM autentica o conteúdo: qualquer byte alterado faz a abertura falhar; na restauração só são aceitas colunas que existem no esquema e os nomes de tabela vêm de uma lista fixa no código | Baixo |
| T5 | SQL injection via texto digitado (descrição, nome, mensagem do assistente) | Adulteração | 100% das consultas usam parâmetros (`?`); nenhum texto do usuário é concatenado em SQL | Baixo |
| T6 | Leitura do `despesas.db` em aparelho com root / backup do Android | Divulgação | No APK: banco cifrado com SQLCipher (AES-256) usando chave aleatória de 256 bits gerada no aparelho e guardada no Android Keystore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`); `allowBackup: false` tira o app do backup automático e do `adb backup` | Baixo (no Expo Go continua sem cifra) |
| T7 | Print, gravação de tela ou miniatura nos apps recentes vazando valores | Divulgação | Opção "Bloquear prints" liga o `FLAG_SECURE` do Android | Baixo |
| T8 | Permissões desnecessárias ampliando a superfície de ataque | Elevação | Permissões de microfone, armazenamento externo e sobreposição de tela bloqueadas no `app.json` | Baixo |
| T9 | Compartilhamento da retrospectiva expondo valores | Divulgação | Texto compartilhado não contém valores em reais | Baixo |
| T10 | Foto de perfil ou de comprovante expondo a galeria ou a câmera | Divulgação | Seletor de fotos do sistema (o app só recebe a foto escolhida); permissões de câmera, microfone e armazenamento bloqueadas; cópias na pasta privada do app; fotos sem uso são apagadas na abertura | Baixo |
| T11 | Adivinhar o PIN do app (força bruta) | Elevação de privilégio | PIN guardado só como hash scrypt (N=2¹⁴) com sal no Keystore; depois de 5 erros, espera de 30 s dobrando até 15 min; cada erro entra no registro de acessos e vira alerta | Baixo |
| T12 | Coação: alguém obriga o dono a abrir o app | Divulgação | PIN de disfarce abre um segundo banco cifrado, vazio, com a mesma aparência; o registro de acessos e os PINs ficam fora dos bancos e somem no disfarce | Médio: quem conhece o app sabe que o recurso existe |
| T13 | Planilha exportada executando fórmula (CSV injection) ou HTML injetado no PDF | Adulteração | Células que começam com = + - @ ganham apóstrofo; aspas escapadas; texto do usuário escapado antes de entrar no HTML do PDF | Baixo |
| T14 | Backup adulterado apontando a foto para outro arquivo do app | Adulteração / Divulgação | Na restauração, a coluna de comprovante é sempre ignorada (fotos não vão no backup) | Baixo |
| T15 | Outro app abrindo o Merreca por link (`merreca://`) | Elevação de privilégio | Links e atalhos só abrem telas; nada é salvo sem o usuário tocar em Adicionar, e o bloqueio continua por cima | Baixo |
| T16 | Leitura de notificações expondo mensagens de outros apps | Divulgação | O serviço só aceita uma lista fixa de apps de banco/carteira e só guarda avisos com "R$"; o resto é descartado sem ser salvo. A fila fica na área privada do app (sem backup) e é apagada ao importar. A permissão pode ser desligada dentro do app ou no Android. Nada é importado no modo disfarce. O app guarda só os 4 últimos números do cartão (o número inteiro é recusado) | Médio: a permissão do Android é ampla por natureza (o sistema entrega tudo ao serviço) |

## 4. Decisões de segurança

- **Offline primeiro:** o interpretador de mensagens ("uber 27") roda no celular. As perguntas ("quanto gastei com uber?") também são respondidas no aparelho. Sem rede, sem servidor e sem custo: não existe segredo de API para vazar nem dado em trânsito para interceptar.
- **Valores em centavos (inteiros):** evita erros de arredondamento que poderiam mascarar inconsistências.
- **Migrações versionadas (`PRAGMA user_version`):** mudanças de esquema são determinísticas e testadas.
- **Segredos fora do banco:** PIN (hash), registro de acessos e trava contra força bruta ficam no `expo-secure-store`. Assim o banco de disfarce não carrega nenhuma pista do banco real.

- **Revisão da 1.7.1 (auditoria interna):**
  - PIN errado sempre conta para a trava: 5 erros e espera de 30 s que dobra até 15 min. Durante a espera nenhum PIN é conferido. A biometria zera a trava.
  - A tela de bloqueio é um `Modal` próprio e cobre qualquer outra janela aberta (folhas, seletores).
  - O PIN de disfarce precisa ter o mesmo tamanho do PIN do app. Com tamanhos diferentes, quem olha a digitação saberia qual é qual.
  - No modo disfarce a tela de Segurança não mostra os PINs, a foto de perfil é uma cópia separada, os comprovantes ficam em outra pasta e tocar numa notificação não abre nada.
  - Backup: só aceita os parâmetros scrypt do próprio app (N=2^15, r=8, p=1), o que impede um arquivo forjado de travar o celular. Ajustes do aparelho (bloqueio, foto, leitor) não são trocados pelo arquivo.
  - Lembretes de conta não mostram o valor na tela bloqueada quando "ocultar valores" está ligado.
  - "Sair e apagar" também limpa PINs, registro de acessos, trava e a fila do leitor.

- **Agenda do celular (1.8):**
  - A permissão de agenda é pedida só quando você liga a sincronização.
  - O app grava apenas na agenda que você escolher e marca os eventos que cria ("Criado pelo Merreca"). Ele só apaga eventos que ele mesmo criou, pelo id guardado no aparelho (fora do backup).
  - A leitura procura só eventos com cara de conta (boleto, fatura, vencimento...) e não guarda o resto.
  - Com "ocultar valores" ligado, o valor não vai para a agenda.
  - No modo disfarce nada é sincronizado.
  - Apagar os dados também tira da agenda os lembretes futuros.

- **Contatos (1.10):** a permissão de contatos é pedida só ao tocar no botão de contatos. O app guarda apenas o nome e o telefone da pessoa escolhida, na tabela `pessoas` (cifrada como o resto). `WRITE_CONTACTS` fica bloqueada no manifesto.

- **1.11:**
  - O widget fica na tela inicial, fora do bloqueio do app. Por isso esconde os valores sempre que o bloqueio ou "ocultar valores" estiver ligado, e nunca mostra dados do modo disfarce.
  - O arquivo do modo casal é cifrado com AES-256-GCM e chave derivada do código combinado (scrypt N=2^15).
  - Na importação, cada campo é validado (uid hexadecimal, data, valor inteiro positivo, tamanhos), com no máximo 5.000 itens e arquivo de até 5 MB.
  - O código fica só no banco cifrado e não vai junto com o arquivo.

### Riscos residuais (aceitos)

- A fila do leitor de notificações fica em `SharedPreferences` sem cifra até o app abrir. Ela guarda apenas o texto das notificações de banco, dentro da área privada do app, e é apagada ao importar.
- `FLAG_SECURE` vale para a janela principal. Algumas janelas de `Modal` no Android podem aparecer em prints mesmo com a opção ligada.
- Quem já tinha PINs de tamanhos diferentes deve recriar o PIN de disfarce.
- Lançamento em segundo plano (1.7.3): uma tarefa sem tela (Headless JS) abre o banco real com a chave do Keystore e grava as compras, sem passar pelo PIN. Ela não mostra nada além do aviso no celular, que segue as regras de privacidade (conteúdo escondido na tela bloqueada e valor oculto se "ocultar valores" estiver ligado). Mesmo com o modo disfarce aberto, esse aviso cita o banco real. Quem não quiser isso pode desligar o "lançar sozinho" no Leitor.

## 5. Melhorias planejadas

1. ~~Cifrar o banco com SQLCipher~~ ✅ feito na versão 0.7 (APK).
2. ~~`FLAG_SECURE` contra prints~~ ✅ feito (opção em Ajustes).
3. **Pentest do APK** seguindo `PENTEST.md`, com relatório das descobertas.
4. **Detecção de root/emulador** como aviso (não bloqueio) para o usuário.

## 6. Como verificar no APK

- **Banco cifrado:** Ajustes › Segurança mostra "Banco de dados cifrado". Para provar: com o celular em modo depuração, `adb shell run-as com.pedroferrante.merreca cat databases/despesas.db | head -c 64` deve mostrar bytes aleatórios, sem o texto `SQLite format 3`. (`run-as` só funciona em build de debug; no APK de release o próprio Android bloqueia o acesso, o que também é uma proteção.)
- **Backup do Android desligado:** `adb backup` não deve incluir os dados do app.
- **FLAG_SECURE:** com a opção ligada, o print sai preto e o app aparece em branco nos recentes.

## 7. Outras verificações

- Testes automatizados das regras (fatura, parcelas, backup com senha errada e arquivo adulterado): ver histórico do projeto.
- Busca por concatenação de SQL: `grep -rn "\${" src/db` só deve encontrar trechos fixos do próprio código (nomes de tabela da lista e filtros sem dados do usuário).
