# Segurança do Merreca

Documento de modelagem de ameaças do app. Objetivo: mostrar quais dados existem, onde ficam, quem poderia atacá-los e o que foi feito para reduzir cada risco.

> Status: projeto pessoal, uso de um único usuário. Revisado em dezembro/2026 (versão 0.7, primeiro APK).

## 1. O que estamos protegendo

| Ativo | Onde fica | Sensibilidade |
|---|---|---|
| Transações, contas, saldos, dívidas | SQLite cifrado com SQLCipher no APK (`despesas.db`) | Alta: revela rotina, renda e hábitos |
| Chave do banco (256 bits) | Android Keystore via `expo-secure-store` | Crítica |
| Nome e preferências | Tabela `ajustes` no SQLite | Baixa |
| Arquivo de backup | Onde o usuário salvar (Drive, e-mail) | Alta, mas cifrado |
| Chave da API de IA (opcional) | Secret do Cloudflare Worker | Alta: uso indevido gera custo |
| Token do app (`APP_TOKEN`) | Dentro do app e no Worker | Média: só barreira contra uso casual |

## 2. Arquitetura e fronteiras de confiança

```
[Celular]                                   [Internet]
 App (React Native) ── SQLite local          
   │                                          
   └── HTTPS ──► Cloudflare Worker ──► API de IA (opcional, desligada por padrão)
                 (guarda a chave)
```

- **Fronteira 1:** o próprio celular. Tudo funciona offline; nenhum dado sai sem ação do usuário.
- **Fronteira 2:** app → Worker. Só existe se a IA for ligada. Vai apenas um **resumo agregado** (totais por categoria), nunca o extrato.
- **Fronteira 3:** arquivo de backup saindo do aparelho. Sai sempre cifrado.

## 3. Ameaças (STRIDE) e mitigações

| # | Ameaça | Categoria | Mitigação implementada | Risco residual |
|---|---|---|---|---|
| T1 | Alguém pega o celular desbloqueado e abre o app | Divulgação | Bloqueio por biometria/senha do aparelho (`expo-local-authentication`), retrava após 15s em segundo plano; desligar o bloqueio também exige autenticação | Baixo |
| T2 | Alguém olhando a tela por cima do ombro | Divulgação | Botão "ocultar valores" (olho) em todas as telas | Baixo |
| T3 | Backup vazado no Drive/e-mail | Divulgação | AES-256-GCM, chave derivada com scrypt (N=2¹⁵, r=8, p=1) e sal aleatório de 16 bytes; nonce aleatório de 12 bytes por backup | Depende da força da senha (há medidor) |
| T4 | Backup adulterado para injetar dados | Adulteração | GCM autentica o conteúdo: qualquer byte alterado faz a abertura falhar; na restauração só são aceitas colunas que existem no esquema e os nomes de tabela vêm de uma lista fixa no código | Baixo |
| T5 | SQL injection via texto digitado (descrição, nome, mensagem do assistente) | Adulteração | 100% das consultas usam parâmetros (`?`); nenhum texto do usuário é concatenado em SQL | Baixo |
| T6 | Extração da chave da API de dentro do APK | Divulgação / Custo | A chave nunca vai para o app: fica como *secret* no Worker | Baixo |
| T7 | Terceiros chamando o Worker e gastando a cota | Negação de serviço / Custo | Header `X-App-Token`, limite de tamanho das mensagens, recomendação de Rate Limiting na Cloudflare e limite de gasto no console da API | Médio: o token está no APK (ver melhorias) |
| T8 | *Prompt injection* fazendo a IA vazar dados | Divulgação | A IA só recebe o resumo agregado; não tem ferramentas para ler o banco nem agir | Baixo |
| T9 | Leitura do `despesas.db` em aparelho com root / backup do Android | Divulgação | No APK: banco cifrado com SQLCipher (AES-256) usando chave aleatória de 256 bits gerada no aparelho e guardada no Android Keystore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`); `allowBackup: false` tira o app do backup automático e do `adb backup` | Baixo (no Expo Go continua sem cifra) |
| T11 | Print, gravação de tela ou miniatura nos apps recentes vazando valores | Divulgação | Opção "Bloquear prints" liga o `FLAG_SECURE` do Android | Baixo |
| T12 | Permissões desnecessárias ampliando a superfície de ataque | Elevação | Permissões de microfone, armazenamento externo e sobreposição de tela bloqueadas no `app.json` | Baixo |
| T10 | Compartilhamento da retrospectiva expondo valores | Divulgação | Texto compartilhado não contém valores em reais | Baixo |

## 4. Decisões de segurança

- **Offline primeiro:** o interpretador de mensagens ("uber 27") roda no celular. Funciona sem IA, sem rede e sem custo.
- **Mínimo de dados para a IA:** se ligada, recebe totais por categoria dos últimos 3 meses, nunca descrições ou datas de transações.
- **Valores em centavos (inteiros):** evita erros de arredondamento que poderiam mascarar inconsistências.
- **Migrações versionadas (`PRAGMA user_version`):** mudanças de esquema são determinísticas e testadas.

## 5. Melhorias planejadas

1. ~~Cifrar o banco com SQLCipher~~ ✅ feito na versão 0.7 (APK).
2. ~~`FLAG_SECURE` contra prints~~ ✅ feito (opção em Ajustes).
3. **Trocar o `APP_TOKEN` fixo** por atestação do app (Play Integrity) no Worker. Mitiga T7.
4. **Pentest do Worker e do APK** seguindo `PENTEST.md`, com relatório das descobertas.
5. **Detecção de root/emulador** como aviso (não bloqueio) para o usuário.

## 6. Como verificar no APK

- **Banco cifrado:** Ajustes › Segurança mostra "Banco de dados cifrado". Para provar: com o celular em modo depuração, `adb shell run-as com.pedroferrante.merreca cat databases/despesas.db | head -c 64` deve mostrar bytes aleatórios, sem o texto `SQLite format 3`. (`run-as` só funciona em build de debug; no APK de release o próprio Android bloqueia o acesso, o que também é uma proteção.)
- **Backup do Android desligado:** `adb backup` não deve incluir os dados do app.
- **FLAG_SECURE:** com a opção ligada, o print sai preto e o app aparece em branco nos recentes.

## 7. Outras verificações

- Testes automatizados das regras (fatura, parcelas, backup com senha errada e arquivo adulterado): ver histórico do projeto.
- Busca por concatenação de SQL: `grep -rn "\${" src/db` só deve encontrar trechos fixos do próprio código (nomes de tabela da lista e filtros sem dados do usuário).
