# Plan: Onda 1 — Agenda que funciona (MVP + piloto)

**Source PRD**: `.claude/prds/barchop-saas.prd.md`
**Selected Milestone**: 1 — Onda 1 — Agenda que funciona (MVP + piloto)
**Complexity**: Large

## RETOMAR AQUI (2026-12-24 — entrar pelo Instagram com código do e-mail, Dependabot zerado, no ar) — vale mais que as seções abaixo

**Estado:**
- **`main` = merge deste PR de docs** (antes `1b91c70e`, #512). Nenhum PR aberto, nem do Dependabot.
- **Produção:** API, web e Caddy no `1b91c70e`, com deploy do dono em 24/12. **Nada pede deploy.** Conferidos de fora: site, `www`, painel, API e certificados (até 05/03/2027).
- **CI todo verde** na `main`, inclusive "Dependências com falha conhecida": check vermelho em PR agora é problema novo.
- Branches do dia apagados com ok (`entrar-por-codigo-api`, `entrar-por-codigo-web`, `mysql2-sem-falha-conhecida`, `testes-sem-matchmedia`).

**Feito em 24/12:**
- **Entrar pelo Instagram, #508 (API) e #509 (web), ADR-0016.** O Instagram não diz quem é a pessoa, e o Google recusa navegador embutido. Lá dentro, o popup de finalizar pede o e-mail e um código de 6 números, sem senha; na primeira vez cria a conta com o nome e o telefone já digitados, e número com histórico confirma por SMS. "Continuar sem entrar" segue. A sessão do cliente passou de 7 para 90 dias, para todos. **O dono testou no celular, pelo Instagram, e funcionou.**
- **#507 (redesenho do Entrar do cliente, de 22/12)** subiu no mesmo deploy.
- **#510:** override `mysql2@<3.25.0` no `package.json` da raiz (GHSA-f763-mv98-7rv9).
- **Dependabot:** #497 (Fastify com correções de segurança, Next, Stripe, pg-boss, Expo), #469 (imagem do Caddy), #472 (`motion` 15.0.3) e #512 (ferramentas de desenvolvimento, no lugar do #492). O #511 é nosso: os testes do site partem do computador também no `jsdom` 31.3, que passou a ter `matchMedia`.

**Lições:**
- **O Safari apaga o localStorage após 7 dias de uso sem visita:** a marca de sessão some e o cookie fica. O `retomarSessao.ts` pergunta à API uma vez; quem tocou em Sair continua fora.
- **`docker compose up -d caddy` pode responder `Running` e não trocar nada.** Conferir o `CREATED` em `docker compose ps caddy`. Em 24/12 foi preciso `docker compose build caddy`, validar o Caddyfile e `docker compose up -d --no-deps --force-recreate caddy`.
- **pg-boss novo pode migrar as próprias tabelas ao subir a API** (12.43: schema 48 para 49). Ver `pgboss.schema` no `package.json` do pacote antes de atualizar.
- **PRs do Dependabot dividem o lockfile:** depois de cada merge os outros são refeitos, e um pode fechar e voltar com outro número (#492 virou #512).

**Pendente:**
1. **Próximo da fila: Relatórios, marco 3, PRs 2 a 4** (ver 18/12; plano `relatorios-completos.plan.md`).
2. Instagram: o dono não disse se reabriu o link depois de fechar e apareceu logado, nem em qual aparelho testou.
3. VM: apagar a imagem de reserva em alguns dias, se estiver tudo bem: `docker image rm barchop-caddy:anterior`.
4. Branches antigos, apagar só com ok e depois de conferir um por um: `assunto-do-codigo-do-google`, `docs-retomar-12-12` (só local), `docs-retomar-22-12`, `expo-58` e seis `dependabot/*`. O `midia-instagram` estava **não mergeado** em 12/12: não apagar.
5. Dono, de 22/12: desativar no Google Cloud o secret que deu erro (conferir antes que não é o em uso) e acompanhar o saldo da Comtele.
6. Banco de dev `gr_barber` está muitas migrations atrás (a API dá 500): falta `migrate deploy`.
7. De 21/12, sem confirmação do dono: "Continuar como…" sem o retângulo branco no escuro (#499), assunto do e-mail do código (#500) e tirar bloqueio pela agenda em produção.
8. Continuam valendo os pendentes de 17/12 e 16/12 abaixo.

## RETOMAR AQUI (2026-12-22 — cliente das barbearias: popup, SMS e login com Google, no ar) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `123e8ba9`, #505). Nenhum PR nosso aberto; os do Dependabot (#469, #472, #492, #497) seguem sem olhar.
- **Produção:** API e web até o #505. **Nada pede deploy.** O #500, que estava pendente em 21/12, foi junto.
- **SMS ligado** (Comtele, rota 17 = Premium, R$ 0,12 por SMS, teto de 100 por dia) e **Google do cliente ligado**. O dono confirmou os dois em produção: entrou com conta Google real; criou conta com um número que já tinha histórico, o SMS chegou e o histórico apareceu.
- **CI:** "Tipos, lint e testes" verde na `main` depois do #505. "Dependências com falha conhecida" segue VERMELHO por `mysql2@3.24.4` (via `prisma@7.10.1`, corrigido em >=3.25.0); o `plist@3.1.1` do `apps/mobile` só avisa.
- Branches dos #501 a #505 apagados com ok. Ainda existem, já na `main`: `assunto-do-codigo-do-google` (remoto e local) e `docs-retomar-12-12` (local). Apagar só com ok.

**Feito em 22/12** (canvas `a07a62dc`, página `cliente`, aprovado antes do código):
- **#501 popup (web):** confirmar sem login abre "Entre pra cuidar do seu horário": Google, "Entrar ou criar conta" e "Continuar sem entrar" em negrito, como link. Fechar no X não marca nada. O barbeiro escolhido e o e-mail digitado não se perdem mais na ida ao login.
- **#502 (API) e #503 (web), SMS (ADR-0014):** quem cria conta com número que já tem cadastro sem conta confirma um código por SMS, e o cadastro vira a conta dela, com horários e plano. Número que já tem conta: manda entrar. Telefone fixo, ou cadastro com outro e-mail anotado pela barbearia: pede ajuda à barbearia. Quem acabou de agendar e cria a conta na tela de sucesso não recebe SMS.
- **#504 (API, com migração) e #505 (web), Google do cliente (ADR-0015):** por redirect, com volta única em `/auth/google/cliente/retorno`, porque o Google não aceita curinga de subdomínio. Na primeira vez falta só o telefone, que segue a regra do SMS. Só Gmail e Workspace; outro e-mail vai pro código por e-mail. No navegador embutido do Instagram e do Facebook, uma orientação no lugar do botão.
- **Decisões do dono:** fornecedor de SMS = Comtele; verificação da Meta (WhatsApp) em standby, não propor até ele retomar.

**Lições:**
- **O Caddyfile só vale depois de `docker compose restart caddy`:** o `git pull` troca o arquivo, e o container segue no antigo. Validar antes (roteiro no `infra/README.md`).
- **`docker compose restart` não relê o `api.env`:** usar `docker compose up -d --force-recreate --no-deps api`.
- **O Google do painel usa só o Client ID; o do cliente pede também o `GOOGLE_CLIENT_SECRET`** e o endereço de retorno cadastrado. O painel funcionar não prova o secret.
- **Testar um secret do Google sem gravar:** POST em `oauth2.googleapis.com/token` com código inventado. `invalid_grant` = secret certo; `invalid_client` = errado.
- **O botão liga no build do web** (`NEXT_PUBLIC_GOOGLE_CLIENT_ID`): o web subiu antes de a API ter o secret, e o cliente via "não está disponível".

**Pendente:**
1. Abrir o link de uma barbearia pelo Instagram, num celular: deve aparecer a orientação, não o botão do Google. Só foi visto simulado.
2. Dono: desativar no Google Cloud o secret que deu erro, se ainda estiver ativo (conferir antes que não é o em uso), e acompanhar o saldo da Comtele. Sem saldo, o SMS para e a tela volta a mandar pedir ajuda à barbearia.
3. PR do `mysql2` (`pnpm.overrides` ou subir o `prisma`), se o dono der ok: destrava o CI de dependências.
4. A migração `20261222120000_google_do_cliente` está em produção e no banco de teste; falta no banco de dev (`migrate deploy`).
5. De 21/12, sem confirmação do dono: botão "Continuar como…" do painel sem o retângulo branco no escuro (#499) e o assunto novo do e-mail do código (#500).
6. Se pedirem: "Google ligado" em Configurações › Perfil.
7. Continuam valendo os passos de 21/12 (bloqueios), 18/12 (Relatórios, marco 3, PRs 2 a 4) e os pendentes de 17/12 e 16/12 abaixo.

## RETOMAR AQUI (2026-12-21 noite — login com Google no painel, no ar) — histórico

**Estado:**
- **`main` = `76cce88f`** (#500). Nenhum PR nosso aberto; os do Dependabot (#469, #472, #492, #497) seguem sem olhar.
- **Produção:** API e web até o #499 (o dono fez o deploy da API com o #496 e do web com o #498 e o #499). Como a API saiu da `main`, levou junto o #490 de Relatórios, que estava sem deploy confirmado.
- **PEDE DEPLOY: #500, API ANTES do web.** O schema recusa campo desconhecido (`removeAdditional: false`): web novo com API velha dá 400 no pedido do código do Google. Sem migração.
- **#500 mergeado sem esperar o CI**, a pedido do dono. "Tipos, lint e testes" ainda não tinha terminado; conferir em `gh pr checks 500`.
- **CI "Dependências com falha conhecida" VERMELHO** em todo PR desde 21/12: `mysql2@3.24.4` (GHSA-f763-mv98-7rv9, alto, corrigido em >=3.25.0), vem por `prisma@7.10.1`. O BarChop é Postgres, risco real quase zero. Conserto proposto: `pnpm.overrides` `"mysql2": ">=3.25.0"` no `package.json` da raiz, ou subir o `prisma`. Esperando o ok do dono. Também avisa `plist@3.1.1` no `apps/mobile` (não derruba).
- Branches `login-com-google-api`, `login-com-google-web` e `login-com-google-fundo-do-botao` apagados com ok. **`assunto-do-codigo-do-google` (#500, mergeado) ainda existe**, remoto e local: apagar só com ok.
- `.claude/plans/login-com-google.plan.md` está no disco, fora do git.

**Feito em 21/12 — login com Google no painel** (dono, profissional e recepção; o cliente fica pra depois). Canvas aprovado (`a07a62dc`, página `google`). Decisões em `memory/login-com-google.md`.
- **#496 API:** coluna `barbeiro.google_sub` (migração à mão), `lib/google.ts` (`jose`, `aud` = `GOOGLE_CLIENT_ID`), `POST /auth/google`, `/auth/google/vincular` (senha ou código do e-mail) e `/auth/signup/google`. Vínculo automático só com Gmail ou Workspace (`hd` = domínio do e-mail); outros domínios confirmam uma vez. Convite pendente é aceito pelo Google (fora do Gmail, com o código). "Criar com Google" num e-mail que já tem conta entra nela (`aviso: "ja_tinha_conta"`). Sem `GOOGLE_CLIENT_ID`: 503 `google_indisponivel`.
- **#498 web:** botão do Google (GIS em popup, nunca redirect, porque o cookie só nasce com `Origin` do painel) em Entrar, Cadastro e Convite; "Não achamos conta" oferece criar a barbearia; tela "Confirme que é você"; aviso único no Hoje; política de privacidade; CSP report-only com os endereços do Google. Sem `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, nada aparece.
- **#499:** retângulo branco em volta do botão "Continuar como…" no escuro. Conserto: `color-scheme: light` no `.lugarDoBotao`.
- **#500:** `POST /auth/codigo` aceita `motivo: "google"`; o e-mail diz "Seu código para entrar com o Google no BarChop", e não "redefinir a senha".
- **Google Cloud configurado pelo dono:** cliente OAuth "Aplicativo da Web", origens `https://painel.barchop.com.br`, `http://localhost:3000` e `http://localhost`, sem URI de redirecionamento. O mesmo Client ID em `GOOGLE_CLIENT_ID` (`infra/api.env`) e `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (`infra/.env`, vai embutido no build do web). Funcionou em produção.

**Lições:**
- **`gh pr merge --auto` mergeia na hora:** o repo não exige checks. Esperar o CI com `gh pr checks N --watch` e mergear com `gh pr merge N --merge`.
- **Campo novo no corpo de uma rota pede a API no ar antes do web** (`removeAdditional: false`).
- **iframe claro em página escura ganha fundo opaco:** o `color-scheme` do pai (dark) diferente do da página do iframe (light) pinta o fundo. Pôr `color-scheme: light` em volta.
- **O botão personalizado do Google ("Continuar como…") só aparece com o Client ID real e uma sessão Google aberta.** Com ID falso não dá pra ver.
- **`NEXT_PUBLIC_*` entra no build:** ler `process.env.NEXT_PUBLIC_...` por extenso, dentro do render; mudar o valor pede `docker compose build web`.

**Ao retomar:**
1. Deploy do #500: API primeiro (`docker compose up -d --force-recreate api`), depois `docker compose build web && docker compose up -d web`. Conferir: conta fora do Gmail pede o código e o e-mail chega com o assunto novo.
2. Conferir o resultado do "Tipos, lint e testes" do #500 (mergeado sem CI).
3. PR do `mysql2` (override ou `prisma`), se o dono der ok: destrava o CI de dependências.
4. Conferir no escuro, logado no Gmail, que o botão "Continuar como…" ficou sem o retângulo branco (#499 no ar, ainda não conferido pelo dono).
5. Depois, se pedirem: login com Google do cliente (conta por barbearia, telefone obrigatório) e "Google ligado" em Configurações › Perfil.
6. Continuam valendo os passos de 21/12 (bloqueios), 18/12 (Relatórios, marco 3, PRs 2 a 4) e os pendentes de 17/12 e 16/12 abaixo.

## RETOMAR AQUI (2026-12-21 — tirar um bloqueio pela agenda, e o da equipe toda, no ar) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `feac8198`, #494). Nenhum PR nosso aberto; os do Dependabot (#469, #472, #492, #493) seguem sem olhar.
- **Produção:** web até o #494 (deploy feito pelo dono em 21/12; como sai da `main`, leva junto o #489 de Relatórios, que estava pendente). API: o deploy do #490 de 18/12 não foi confirmado.
- **PEDE DEPLOY: API (#490)**, se ainda não foi. Sem migração. Deixar o "Recreate" terminar (ver 18/12).
- Branch `tirar-bloqueio-pela-agenda` apagado (remoto e local) com ok do dono.

**Feito em 21/12 — tirar um bloqueio pela agenda (#494, só web).** Queixa do dono: o barbeiro bloqueava um horário pela Agenda e não conseguia mais tirar — o bloqueio era só desenho, e o único "Remover" ficava em Mais › Folgas. Canvas aprovado (página "bloqueios", celular e computador; plano `tirar-bloqueio-pela-agenda.plan.md`, que cobre a primeira parte).
- **Parte 1:** na grade e na lista, o bloqueio vira botão e abre a `FolhaDoBloqueio` (quando, quem, "Remover bloqueio"; vários dias → aviso e "Remover os N dias"; sobe de baixo no celular, janela no meio no computador). Depois de remover, aviso verde no topo e a agenda recarrega. A API (`DELETE /bloqueios/:id`) já funcionava.
- **Parte 2, bloqueio na equipe toda:** na semana e nos 3 dias, quando a coluna do dia junta mais de uma pessoa (Todos, ou 2 de 3 marcados), o bloqueio de cada uma não aparecia. Agora sobe pro cabeçalho do dia como pílula (`BloqueioDoDia` em `grade.ts`, `PilulasDoDia` na `GradeDeTempo`): 2 no computador, 1 no celular; o resto abre a `FolhaDosBloqueiosDoDia`. Filtro numa pessoa só: segue no corpo, sem repetir.

**Lições:**
- **A grade não espera a ocupação** (7 pedidos na semana, chega depois dos bloqueios). Sem o expediente a coluna não tem dono; por isso a `Agenda` passa `soDe` (= `sozinhoNaLista`), senão o bloqueio de agenda de uma pessoa nascia no cabeçalho e descia pro corpo.
- **A página da Agenda é uma grade de duas linhas** (topo e agenda): um aviso como terceiro filho fica espremido e some. Ele vai dentro do topo.
- **Cabeçalho mais alto estica o dia vizinho:** `align-content: start` no `.diaDoCabecalho`.
- **Chrome do devtools não desce de 500px com `resize_page`:** usar `emulate` com `390x844x2,mobile,touch`.
- **`node_modules` velho depois do Prisma 7:** `pnpm install --frozen-lockfile`, `pnpm --filter @barchop/database generate` e um teste da API pra migrar o banco de teste antes do `conferencia-visual.ts`.

**Ao retomar:**
1. Conferir em produção, logado como dono: tocar num bloqueio na Agenda e remover; semana com Todos mostra o bloqueio de cada um no cabeçalho.
2. Deploy da API (#490), se não foi; conferir `/painel/relatorios`.
3. Não visto do #494: semana no celular (7 colunas estreitas: a pílula mostra só o cadeado e reticências) e o tema claro no computador. A vista Mês continua sem bloqueio (nem busca): fica pra depois, se pedirem.
4. Continuam valendo os passos de 18/12 (Relatórios, marco 3, PRs 2 a 4) e os pendentes de 17/12 e 16/12 abaixo.

## RETOMAR AQUI (2026-12-18 — Relatórios: marcos 1 e 2 prontos, marco 3 começado) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `4ea44566`, #490). Nenhum PR nosso aberto; os do Dependabot (#469 a #473) seguem sem olhar.
- **Produção:** API até o #488 e web até o #487, com o deploy feito pelo dono em 18/12. O deploy do web do #489 não foi confirmado.
- **PEDE DEPLOY: web (#489) + API (#490).** Sem migração. No `docker compose up -d`, deixar o "Recreate" terminar: um Ctrl+C no meio deixou a API em 502 em 18/12 (saída: `docker rm -f <id>` + `docker compose up -d api`).
- Branch `relatorios-completos-api` (#490, mergeada) ainda no GitHub: apagar só com ok do dono.

**Feito em 18/12 — Relatórios (Onda 2, marco 4).** PRD `.claude/prds/relatorios.prd.md` (#485). Básicos (recurso `relatorios`, Essencial e Completo) e completos (`relatoriosCompletos`, só Completo); dono vê tudo, profissional só o dele, recepção e Grátis não veem. Tela `/painel/relatorios`, com o período (Hoje, Esta semana, Este mês, Mês passado, De/Até; até 366 dias).
- **Marco 1, dinheiro** (plano `relatorios-dinheiro.plan.md`): #486 API (`/relatorios/faturamento` e `/relatorios/caixa`, mesma conta do Caixa) e #487 tela (faturamento por forma e por profissional, histórico do caixa). NO AR.
- **Marco 2, agenda e cliente** (plano `relatorios-agenda-e-clientes.plan.md`): #488 API (`/relatorios/atendimentos` e `/relatorios/clientes`) NO AR; #489 tela (atendimentos e faltas com "sem marcar"; clientes novos × recorrentes; quem sumiu há mais de 30 dias, com WhatsApp) mergeada, pede deploy do web.
- **Marco 3, completos** (plano `relatorios-completos.plan.md`, 4 PRs, decisões 1-8 confirmadas): #490 = PR 1, API de `/relatorios/comparacao` (período × anterior: mês inteiro → mês anterior, senão os mesmos dias antes), `/relatorios/servicos` (concluídos, preço no agendamento, "pelo plano") e `/relatorios/planos` (ativos, novos, cancelados, mensalidades, usos). Mergeado, pede deploy da API.

**Lições:**
- **Teste com planos de assinatura direto no banco:** plano da casa exige `fixoPorAtendimentoCentavos`; forma da assinatura é `no_balcao` ou `online`; uma assinatura viva por plano e cliente; recebimento no balcão exige `recebidoPorId`.
- **Prettier não é usado no repo** (arquivos antigos também acusam diferença): validar com tsc e eslint.

**Ao retomar:**
1. Deploy do web (#489) e da API (#490); conferir `/painel/relatorios` logado como dono.
2. Marco 3, PR 2 (Task 4 do plano): tela dos completos — comparação no topo (com a variação), faixa Serviços mais vendidos · Planos de assinatura e, no Essencial, a linha "fazem parte do plano Completo" com "Ver os planos" só pro dono.
3. Marco 3, PR 3 (API da ocupação: jornada de hoje menos pausas e bloqueios, mapa dia × hora; a comparação ganha a ocupação) e PR 4 (tela da ocupação + tirar o "(em breve)" de Relatórios na tabela de preços e nas Faturas; o WhatsApp continua "(em breve)").
4. Continuam valendo os pendentes de 17/12 e 16/12 abaixo.

## RETOMAR AQUI (2026-12-17 — Google Ads com aviso de cookies e dia por ordem de chegada no ar) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `197ad045`, #482). **Produção = `f1f2990c`** (#481): o dono fez o deploy da API e do web em 17/12. Conferido por curl (`GET /barbearias/jesus-barber/agenda-cheia` devolve `porChegada`). A migração `20261217120000_dia_por_chegada` já foi aplicada. Nada pede deploy (#482 e este PR são só docs).
- **PRs abertos: só os do Dependabot** #469 (caddy), #470 (grupo produção), #471 (grupo desenvolvimento), #472 (motion 15) e #473 (expo 59). Nenhum olhado ainda.
- Branches desta frente apagadas no merge.

**Feito em 17/12:**
- **Google Ads** (#476, #477, #478): tag do Google Ads só depois do aviso de cookies (LGPD), conversão "Cadastro concluído", CSP ajustada, imagens da PMax subidas (qualidade "Bom").
- **Dia por ordem de chegada** — PRD `.claude/prds/ordem-de-chegada.prd.md`, COMPLETO (#482). O dono marca um dia (semana fixa ou data especial) em que a barbearia abre, mas o link não agenda; o painel encaixa livre.
  - **#479, regra:** coluna `por_chegada` nas duas tabelas de horário (CHECK: só dia aberto e com horas). Só o cliente do link perde o dia (`paraCliente` obrigatório); recusa própria `dia_por_ordem_de_chegada` (marcar, remarcar, "qualquer um"). Data especial vence a semana. Salvar o horário devolve `marcadosPeloLink`. Agenda cheia ignora dias por chegada. Plano: `ordem-de-chegada-regra.plan.md`.
  - **#480, painel:** caixa "Ordem de chegada" na semana e nas datas especiais de Configurações › Horários, com aviso de quantos agendamentos do link já caem nesses dias. Plano: `ordem-de-chegada-painel.plan.md`.
  - **#481, página pública:** aviso "Atendimento por ordem de chegada." + contato quando o link não oferece nada por causa desses dias (também na janela mista); "ordem de chegada" embaixo do horário na semana; próximos horários citam o dia (item sem link); no calendário e na faixa, o dia é tocável, azul tracejado, com recado do horário e legenda. `/agenda-cheia` → `{ cheia, porChegada }`; `/disponibilidade/mes` ganha `porChegada`; cliente novo `diasDoMes`. Plano: `ordem-de-chegada-pagina.plan.md`.
  - Validação com barbearia descartada pelo dono: não sugerir de novo.

**Lições:**
- **`next dev` com worker `0xC0000142`** (static paths worker) dá 500 só nas rotas `[slug]`: é falha do Windows ao abrir o processo; reiniciar o `next dev` resolve.
- **Sem limite de dias (`janelaDias` nulo) não há aviso** de agenda cheia nem de ordem de chegada. Na conferência visual, pôr `janelaDias` pra ver o aviso.
- **Seletor de estado novo num dia do calendário** precisa excluir `[aria-current="date"]` e `:hover`, senão ganha do amarelo do escolhido.

**Ao retomar:**
1. Google Ads: esperar a 1ª conversão "Cadastro concluído" (até 48 h após cadastro vindo de anúncio); dono confirmar que os avisos de CSP sumiram do console; vídeo da PMax (roteiro oferecido); decidir se troca a data VIGENCIA dos termos/privacidade.
2. Olhar os PRs do Dependabot, um por vez (#469 a #473). O expo 59 é major: separado, e depois `expo install --check`.
3. Conferir logado em produção: Configurações › Horários com a caixa "Ordem de chegada"; a tela Faturas, as mensagens do Confirmar senha (pendentes de 12/12) e o interruptor dos próximos horários.
4. Continuam valendo os pendentes de 16/12 abaixo (agenda cheia em produção, ícone da aba, volume do Postgres 18, "Já paguei" mais à vista).

## RETOMAR AQUI (2026-12-16 — próximos horários nos cards viram opção, desligada por padrão) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `aa9aec6`, #474). **Produção = `aa9aec6`**: o dono fez o deploy da API e do web em 16/12 (sem migração). Conferido por curl. Nada pede deploy.
- **PRs abertos: só os do Dependabot** #469 (caddy), #470 (grupo produção), #471 (grupo desenvolvimento), #472 (motion 15) e #473 (expo 59). Nenhum foi olhado ainda.
- Branches: `main`, `origin/docs-retomar-12-12` (mergeada no #468, apagar só com autorização), `origin/expo-58` (mergeado), `origin/midia-instagram` (NÃO mergeado, não tocar) e as `origin/dependabot/*` (as dos PRs acima e outras de PRs já mergeados ou fechados).

**Feito em 16/12:**
- **Faturas com o Pix pago ainda no teste** (`7a00f9d`, direto na `main` com autorização do dono, só teste). A dúvida: depois de pagar o Pix no teste grátis, a tela seguia oferecendo os planos, mesmo durante a conferência? Não segue:
  - o "Já paguei" grava a assinatura `ativa` com `forma = pix` e o período começando no fim do teste;
  - a confirmação do Suporte não mexe nela;
  - a tela cai no `PlanoNoPix`, com "Aguardando conferência" e depois "Pago".
  - Faltava teste de tela pros dois estados com o teste ainda correndo; agora tem (`faturas-pix.test.tsx`).
  - Se aparecer em produção, o provável é o dono ter pago no banco sem tocar "Já paguei". Conferir a `pagamento_pix` da barbearia.
- **#474, próximos horários nos cards dos serviços: opção da Aparência, desligada por padrão**, inclusive nas barbearias que já existiam:
  - Campo `mostrarProximosHorarios` no JSON `aparencia`. O `normalizarAparencia` desliga quando falta: sem migração.
  - O dono liga em Configurações › Aparência › aba Serviços ("Mostrar os próximos horários"). Salva na hora, como o layout dos serviços (`PUT /barbearias/me/aparencia/proximos-horarios`, `salvarNaHora` compartilhado), e leva junto o rascunho pendente.
  - Desligado, `GET /barbearias/:slug/proximos-horarios` responde `{ servicos: [] }` sem calcular a agenda. Some na página da barbearia e na escolha de serviços do agendamento.
  - O schema do rascunho aceita o campo sem exigir: o painel aberto antes do deploy seguiu salvando.
  - Testes da API que leem os próximos horários ligam antes, pelo `ligarProximosHorarios` (`apps/api/tests/helpers/agenda.ts`); no web, `falso.barbeiro.salvarProximosHorarios(true)`.

**Lições:**
- **O ajv do Fastify converte tipos no corpo:** `null` e `0` viram `false`, `1` vira `true`. Teste de 400 em campo booleano usa o que não converte (`"sim"`, objeto, campo ausente).
- **`gh pr create --body "..."` no PowerShell quebra** com aspas no texto. Usar `--body-file`.

**Ao retomar:**
1. Olhar os PRs do Dependabot, um por vez (#469 a #473). O expo 59 é major: separado, e depois `expo install --check`.
2. Conferir logado em produção: a tela Faturas, as mensagens do Confirmar senha (pendentes de 12/12) e o interruptor dos próximos horários.
3. Continuam valendo:
   - questões abertas da agenda cheia, e o marco 3 conferido em produção;
   - ícone da aba, só se alguém reclamar;
   - limpeza do volume do Postgres 18 (já passou de 03/12);
   - ideia, sem pedido do dono: deixar o "Já paguei" do Pix mais à vista, ou avisar quem sai com o QR aberto sem tocar nele.

## RETOMAR AQUI (2026-12-12 — termos e privacidade na versão final, confirmar senha no cadastro, preços em dia) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `292d57c`, #467). **Produção = `292d57c`**: o dono fez o deploy do web depois de cada um dos três PRs do dia (sem migração, API sem mudança). Conferido por curl. Nada pede deploy.
- **Nenhum PR aberto.** Branches: `main`, `origin/expo-58` (mergeado), `origin/midia-instagram` (NÃO mergeado, não tocar) e 15 `origin/dependabot/*` de PRs já mergeados ou fechados (apagar só com autorização).

**Feito em 12/12:**
- **#465, Termos de uso e Política de privacidade na versão final**, vigentes desde 12/12/2026:
  - Sem revisão de advogado: o dono assume o texto. Saiu o aviso "Texto em revisão jurídica".
  - Termos: o que é de quem, limites da responsabilidade (teto de 12 meses, ressalva do CDC), encerramento (cobranças vivas acabam antes de apagar), lei aplicável e foro.
  - Privacidade: bases legais (art. 7), dados fora do Brasil (Resend e Stripe nos EUA, art. 33, IX; Cloudflare só DNS), cookies (só de sessão, até 7 dias, sem rastreador), prazos (auditoria 2 anos, cópias de segurança até 30 dias), segurança (incidente avisado aos afetados e à ANPD, art. 48), direitos (resposta em 15 dias, reclamação à ANPD).
  - O foro vem de `NEXT_PUBLIC_VENDEDOR_FORO` (build arg obrigatório no compose, como os outros `NEXT_PUBLIC_VENDEDOR_*`). O valor fica só no `infra/.env` da VM, nunca no repositório público.
  - Novidade no painel com a data de vigência.
- **#466, Confirmar senha** abaixo de Senha no cadastro do dono (`/painel/cadastro`). "Repita a senha" quando vazio, "As senhas não conferem" quando diferente; senha curta mostra só o erro da senha. Só na tela: a API não muda.
- **#467, preços:** Caixa (Essencial e Completo) e planos de assinatura para os clientes (Completo) saíram do "em breve", no site (`TabelaDePrecos`) e na tela Faturas. Só Relatórios e WhatsApp continuam "em breve". A lista "Só no Completo" das Faturas mostrava o Caixa, que o Essencial também tem; agora mostra só o que é exclusivo.

**Lições:**
- **Variável obrigatória nova no compose trava todo `docker compose` na VM**, até o deploy só da API, enquanto não estiver no `infra/.env`. Acrescentar a linha **antes** do `git pull`.
- **Texto legal promete o que o código faz.** Se mudar no código algum prazo (resposta em 15 dias, auditoria 2 anos, cópias até 30 dias) ou a Cloudflare deixar de ser só DNS, mudar o texto e a `VIGENCIA` (`apps/web/src/site/controlador.ts`) junto.
- **Teste por regex no `textContent` de uma lista concatena os itens** e passa por acidente. Conferir item por item (`getAllByRole("listitem")`).

**Ao retomar:**
1. Conferir logado a tela Faturas e as mensagens do Confirmar senha em produção (o curl só viu as páginas públicas).
2. Continuam valendo os itens de 28/11 e 27/11 (abaixo):
   - `trocar-senha-suporte` (opcional);
   - questões abertas da agenda cheia;
   - ícone da aba, só se alguém reclamar;
   - cópia do backup fora da VM (PC de casa);
   - limpeza do volume do Postgres 18 (já passou de 03/12).

## RETOMAR AQUI (2026-12-10 — Dependabot zerado, CI verde, log do caddy sem token) — histórico

**Estado:**
- **`main` = merge do PR de docs #461** (antes `87e5c9a`, #460). **Produção = `87e5c9a`**: API, web e migrar pelo dono em 10/12 (sem migração), e o caddy recriado depois. Conferido por curl e no log. Nada pede deploy.
- **Nenhum PR aberto.** Branches: `main`, `origin/expo-58` (mergeado) e `origin/midia-instagram` (NÃO mergeado, não tocar).

**Feito em 10/12:**
- **#456, CI da main verde de novo.** Três motivos, um commit cada:
  - `cross-spawn@7.0.6` (1 crítico e 2 altos, só de Windows) chegava na produção por `@prisma/client > prisma > @prisma/dev > foreground-child`. Override `cross-spawn@<7.1.2` → `^7.1.2` no `package.json`; sai quando o prisma subir sozinho.
  - Três arquivos de teste com agendamento "no futuro" fixo em 08/12/2026 viraram bomba em 09/12: `servicos-do-agendamento.test.ts` (api-client, agora com `hoje` na semente do dublê), `mudar-horario.test.tsx` e `detalhe-do-agendamento-no-celular.test.tsx` (web, agora com `vi.useFakeTimers({ toFake: ["Date"] })`).
- **Dependabot, um por vez:**
  - #432 caddy (digest do builder);
  - #455 grupo produção (Next 16.5, pg-boss 12.41, rate-limit 11.3, aws-sdk, jwt, expo 58.1);
  - #457 grupo desenvolvimento (substituiu o #454);
  - #436 dotenv 18 (tirou preload e `.env.vault`, que não usamos);
  - #435 jest-dom 8 (exige vitest 5);
  - #437 eslint 10;
  - #451 o Dependabot fechou (node em dia).
- **#458:** `@eslint/js` 10. O recomendado novo liga o `no-useless-assignment`: 2 valores iniciais nunca lidos (`apps/api/tests/global-setup.ts` e `apps/web/src/site/cena/podeTer3D.ts`).
- **#459:** patches do Expo pedidos pelo `expo install --check` (expo 58.1.2, react-native 0.88.2, expo-status-bar 58.0.6). Saiu o `ws@7` do mobile: a auditoria não acusa mais nada alto nem crítico.
- **#460, segurança:** o log de acesso do caddy gravava o token do lembrete inteiro. O `request>uri` já saía com `***`, mas o Next devolve o caminho reescrito no `X-Middleware-Rewrite` e no `X-Nextjs-Rewritten-Path` da resposta. Agora o `log_sem_token` apaga os dois (`delete`, porque o valor de cabeçalho é lista). Conferido na VM: 0 linhas com os cabeçalhos.

**Lições:**
- **Datas fixas "no futuro" em teste viram bomba.** Relógio parado (`useFakeTimers` só no `Date`) ou `hoje` na semente do dublê.
- **O CI não roda `next build`.** Minor do Next: buildar local antes do merge.
- **Dependabot sem conflito não refaz o PR sozinho.** Pra o CI rodar em cima da main nova: comentar `@dependabot rebase`. Com conflito ele refaz, ou fecha e abre outro.
- **Deploy do caddy:**
  - O `Caddyfile` é montado como arquivo único. Depois do `git pull` o contêiner segue vendo o arquivo velho: `caddy reload` não basta, precisa de `up -d --force-recreate caddy`.
  - `docker compose run caddy ...` sem `--no-deps` recria a API e o web junto.
- **`gh` no PC do trabalho:** a conta ativa voltou sozinha pra `Gustavo-FAC` e o push deu 403. `gh auth switch -u Gustavo-Falci`.

**Ao retomar:**
1. Nada em andamento. Continuam valendo os itens de 28/11 e 27/11 (abaixo):
   - `trocar-senha-suporte` (opcional);
   - questões abertas da agenda cheia;
   - ícone da aba, só se alguém reclamar;
   - cópia do backup fora da VM (PC de casa);
   - limpeza do volume do Postgres 18 (já passou de 03/12).

## RETOMAR AQUI (2026-11-28 — login do suporte consertado, #449 no ar) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `3cd3b42`, #449). **Produção = main `3cd3b42`** (deploy do web pelo dono em 28/11, conferido: funcionou). Nada pede deploy.
- **#449, login do suporte:** o dono entrava por `suporte.barchop.com.br`. A tela abria, o login respondia 200, a fila voltava 401 e a tela mandava de volta pro login.
  - Causa: `suporte` é nome reservado, e o `decidirRota` (`apps/web/src/tenant/rota.ts`) deixava todo subdomínio reservado ou fora do formato servir o app inteiro. A API aceita a origem (`*.barchop.com.br` em `ORIGENS_PERMITIDAS`), mas só grava o cookie do painel e do suporte vindo de `URL_DO_PAINEL`. O login saía sem `set-cookie`.
  - Agora: `suporte.` → `painel.<site>/painel/suporte` (308); caminho `/painel/...` de qualquer subdomínio que não é barbearia → host do painel (308); o resto → site na raiz, com caminho e query (307, porque um desses nomes pode ganhar página própria).
  - Pista pra próxima vez: o `access-control-allow-origin` da resposta mostra de que origem o navegador chamou. Login 401 = credenciais; login 200 e fila 401 = cookie/origem.
- **Senha do suporte trocada na VM (28/11)**, antes de se achar a causa (não era a senha). Não existe comando pra isso, só o `criar-suporte`: a troca foi à mão, com o hash scrypt gerado por `node -e` no contêiner `api` e o `update operador_suporte set senha_hash = …, senha_alterada_em = now()` pelo `psql` com `-v`. A senha nova está com o dono.
- **Dependabot aberto:** #432 (caddy), #434 (grupo produção), #435 (`@testing-library/jest-dom` 8), #436 (`dotenv` 18), #437 (`eslint` 10).
- **Branches:** `main`, os do Dependabot, `origin/expo-58` (mergeado) e `origin/midia-instagram` (NÃO mergeado, não tocar). O `suporte-pelo-host-do-painel` foi apagado com o ok do dono.

**Ao retomar:**
1. O suporte se entra por **`https://painel.barchop.com.br/painel/suporte/entrar`** (o `suporte.` agora redireciona pra lá).
2. Opcional: um comando `trocar-senha-suporte`, irmão do `criar-suporte`, pra não depender do bloco à mão (oferecido, sem resposta do dono).
3. Continuam valendo os itens de 27/11 (abaixo): questões abertas da agenda cheia, ícone da aba só se alguém reclamar, e os de 26/11 (cópia do backup fora da VM no PC de casa, limpeza do volume do Postgres 18 por volta de 03/12, Dependabot um por vez: #434 e #432 primeiro).

## RETOMAR AQUI (2026-11-27, fim do dia — agenda cheia, gaveta dos serviços e ícone da aba no ar) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `8d22526`, #447). **Produção = main `8d22526`** (deploy do dono em 27/11, conferido). Nada pede deploy.
- **Aviso de agenda cheia, completo e no ar** (PRD `.claude/prds/agenda-cheia.prd.md`, COMPLETE):
  - #442, marco 1: `GET /barbearias/:slug/agenda-cheia` e o aviso na página pública ("Todos os horários estão reservados…", com WhatsApp, senão telefone, senão só a frase).
  - #443, marco 2: sininho + e-mail pro dono quando a barbearia lota (1 por lotação, no máximo 1 por dia; conferência na fila depois de cada mudança de agendamento).
  - #444, marco 3: o mesmo pro profissional cuja agenda lota. Se a barbearia inteira lota na mesma conferência, o dono que atende recebe só o aviso da barbearia. Migrações aplicadas pelo dono.
  - #445: PRD marcado COMPLETE.
- **#446, gaveta dos serviços (página pública):** categoria com 6 ou mais serviços mostra 4 e guarda o resto atrás de "Ver mais N serviços" / "Ver menos" (com 5, mostra os 5). Vale nas seções, nas abas e na lista sem categoria; cada categoria abre sozinha. Limite fixo, sem configuração na Aparência. Plano `.claude/plans/gaveta-dos-servicos.plan.md`. Dono testou: ok. A semente do `conferencia-visual.ts` agora tem 7 serviços em Cabelo.
- **#447, ícone da aba:**
  - Bug que estava em produção: no host da barbearia (`jesus-barber.barchop.com.br`) o `proxy.ts` reescrevia `/icon.svg` e `/apple-icon.png` pra `/[slug]/…` → 404, e a aba mostrava o globo. Agora os dois ficam fora do `matcher`, como o `favicon.ico`.
  - Com logo, `metadataDaBarbearia` usa a logo como ícone da aba e da tela inicial do celular; sem logo (ou com a API fora), vale o `app/icon.svg` da BarChop. O ícone do metadata do segmento sobrescreve o ícone de arquivo da raiz (conferido no HTML). O painel segue com o ícone da BarChop.
  - Conferido em produção: `/icon.svg` 200 no host da barbearia; a Jesus Barber mostra a logo dela (webp do bucket).
- **Dependabot aberto:** #432 (caddy), #434 (grupo produção), #435 (`@testing-library/jest-dom` 8), #436 (`dotenv` 18), #437 (`eslint` 10).
- **Branches:** `main`, os do Dependabot, `origin/expo-58` (mergeado) e `origin/midia-instagram` (NÃO mergeado, não tocar).
- **Nesta máquina (PC do trabalho):** `barchop/apps/web/AGENTS.md` aparece modificado sempre que o `next dev` sobe (ele reescreve o arquivo); não entra em commit.

**Ao retomar:**
1. **Agenda cheia, questões abertas:** a lotação "parada" (o dono fecha um dia ou entra uma folga, sem agendamento mudar) não avisa hoje — decidir depois de ver em uso; validar com a Jesus Barber a regra do dono que atende; opcional, conferir em produção lotando a agenda de um profissional (sininho + e-mail dele, dono sem nada).
2. **Ícone da aba, só se alguém reclamar:** a logo da Jesus Barber é webp, e o iPhone pode não aceitar webp no ícone da Tela de Início (gerar PNG); logo larga ("livre") fica pequena e a "redonda" não sai recortada na aba (ícone gerado, quadrado, recortado pelo formato).
3. Continuam valendo os itens de 26/11, fim do dia (abaixo): cópia do backup fora da VM no PC de casa, limpeza do volume do Postgres 18 por volta de 03/12, Dependabot um por vez.

## RETOMAR AQUI (2026-11-26, fim do dia — Postgres 19 no ar, app fora do superusuário, bucket de backup pronto) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `869ac31`, #440). **Produção = API do #429 + web da main 38df1b3** (deploy do dono e conferido no celular em 26/11), **no Postgres 19.0** e conectando como `barchop_app`. Nada pede deploy.
- **#438, mergeado e no ar: Postgres 18 → 19.0** (substitui o #423 do Dependabot, fechado com comentário).
  - `infra/compose.yaml`: `postgres:19` no volume novo `banco-19`. A imagem 19 se recusa a subir com os dados do 18 no volume, e num volume novo sobe vazia: cada versão maior tem o seu volume, e os dados passam por dump e restauração. `infra/backup/Dockerfile` e o CI também no 19.
  - `infra/banco/contar-linhas.sql` (novo) e o roteiro "Trocar a versão maior do Postgres" no `infra/README.md`, ensaiados aqui com o compose de verdade (ida, volta pro 18 e ida de novo).
  - Na VM, o dono rodou o roteiro pelo branch, antes do merge: dump de 202 KB, 50 tabelas, contagem igual, `migrar` sem pendência, `/health` 200, backup ok no 19; painel e `jesus-barber.barchop.com.br` conferidos.
  - O volume `barchop_banco` (18) continua no disco como volta.
- **#439, mergeado: o CI roda a suíte da API como `barchop_app`** (passo "Papel da aplicação": roda o `infra/banco/papel-da-aplicacao.sql` no banco de teste vazio). 142 arquivos verdes. Se algo passar a depender de superusuário, quebra no CI.
- **SEC-010 fechado na VM:** o dono aplicou o papel e preencheu `APP_DB_USER`/`APP_DB_PASSWORD`; `pg_stat_activity` mostra a API como `barchop_app`; painel e Jesus Barber conferidos. O `.env` da VM é anterior ao `.env.example` atual e não tinha as linhas `APP_DB_*`: variável nova se acrescenta no fim, conferindo antes com `grep -n NOME .env | cut -d= -f1`.
- **Cópia do backup fora da VM: parte da OCI pronta**, falta ligar.
  - Bucket `barchop-backups` (privado, versionamento, ciclo de vida de 30 dias pros objetos e pras versões antigas) no compartimento raiz, região `sa-saopaulo-1`.
  - Política raiz que deixa o Object Storage apagar pelo ciclo de vida (sem ela as regras eram recusadas).
  - Grupo `barchop-backup-escritor` com o usuário de backup; política que só deixa criar, listar e ler objetos nesse bucket (sem apagar); chave secreta do cliente gerada.
  - A política dá `OBJECT_READ` além do que o README diz (o `rclone` consulta o arquivo antes de gravar). Se o teste passar sem ele, tirar; se ficar, atualizar o README.
- **Chaves guardadas fora da VM (dono, 26/11):** a chave de acesso e o segredo da chave secreta do cliente da OCI, e a `CHAVE_DE_CIFRA` do `api.env` (sem ela, as chaves de pagamento e os CPFs de um backup restaurado não abrem). Sem gerenciador de senhas, por escolha do dono. A senha do `barchop_app` não precisa ser guardada: se perder, o superusuário troca com `ALTER ROLE barchop_app PASSWORD '...'` e o `.env` é atualizado.
- **Dependabot abriu:** #432 (caddy), #434 (grupo produção: `@aws-sdk/client-s3`, `@fastify/rate-limit`, `pg-boss`), #435 (`@testing-library/jest-dom` 8), #436 (`dotenv` 18), #437 (`eslint` 10).
- **Branches:** `main`, os do Dependabot, `origin/expo-58` (mergeado) e `origin/midia-instagram` (NÃO mergeado, não tocar).
- **Nesta máquina (PC do trabalho):** o banco de dev é o Postgres 17 nativo do Windows (serviço `postgresql-x64-17`, porta 5432), não o contêiner `barchop-postgres` (18, parado).

**Ao retomar:**
1. **No PC de casa, ligar a cópia do backup fora da VM** (a chave privada não nasce no PC do trabalho): par do `age` (`age-keygen`; a privada em pelo menos dois lugares fora da VM, um deles um pendrive, nunca na VM); acrescentar no fim do `.env` da VM as `BACKUP_*` (a chave de acesso e o segredo lidos sem aparecer na tela); `docker compose up -d backup` e `docker compose run --rm -e BACKUP_UMA_VEZ=1 backup` até "cópia fora da VM ok"; ensaiar a restauração no PC. Roteiro em `infra/README.md`, "Cópia fora da VM, cifrada".
2. Por volta de 03/12, se estável: `docker volume rm barchop_banco` e apagar os arquivos da troca em `~/` na VM (roteiro do README, "Limpeza"). Depois disso não volta pro 18.
3. Dependabot, um por vez: #434 e #432 primeiro (menores); #436, #435 e #437 são majors (sessão própria cada).
4. Opcional: backup do disco inteiro da VM pela OCI (política de backup do boot volume), conferindo a cota grátis antes.
5. Continuam valendo os itens 4 e 5 de 26/11 (abaixo).

## RETOMAR AQUI (2026-11-26 — Expo 58 e React 19.3 na main; web pede deploy) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `902c1b0`, #431). **Produção = API do #429 (Prisma 7, deploy do dono em 25/11, conferido por curl) + web da main de 24/11**, no Node 26. **O web pede deploy** (#431); a API não muda.
- **#431, mergeado: Expo 57 → 58.** Substitui o #412 do Dependabot, que só subia o `expo` e deixava o React fora do par exigido. O #412 foi fechado com comentário. Plano: `.claude/plans/expo-58.plan.md`.
  - Mobile: `expo` 58.0.26, `expo-status-bar` 58.0.5, `react` 19.3.0, `react-native` 0.88.1, `@types/react` ~19.3.3; `app.json` ganhou o plugin `expo-status-bar`.
  - Web: `react`/`react-dom` 19.3.0 e tipos ~19.3 (um React só no monorepo).
  - Lock: `@expo/dom-webview` 57 → 58.0.2 (peer opcional que ficava preso no lock antigo).
  - `dependabot.yml`: comentário do `ignore` atualizado para o SDK 58, com o lembrete de conferir com `npx expo export`.
  - Conferido local: `expo install --check`; `expo export` de android e ios; o renderer do RN 0.88.1 é o 19.3.0; tsc do mobile e do web, eslint, os 2097 testes do web e `next build`. No Chrome, com o build de produção: home, login, Hoje (cancelar atualiza os números), página pública e console limpo. CI verde.
- **Postgres 19:** o Dependabot fechou sozinho o #424 (`infra/backup`) em 25/11 ("postgres is up-to-date"), mas `infra/backup/Dockerfile` continua `FROM postgres:18`. Só o #423 (`infra/compose.yaml`) segue aberto. Na migração, os dois sobem juntos, à mão se preciso: o `pg_dump` do backup tem de ser de versão ≥ à do servidor.
- **Branches:** `main`, os do Dependabot (`postgres-19` do #423; `expo-58.0.26` e `prisma-7.10.1` dos PRs fechados, que o Dependabot apaga sozinho), `origin/expo-58` (mergeado) e `origin/midia-instagram` (NÃO mergeado, não tocar).

**Ao retomar:**
1. Dono: deploy só do web e conferir no celular a home e o painel Hoje.
2. #423 (Postgres 19), em sessão própria, com plano de dump/restore ou `pg_upgrade` e o dono na VM; o backup sobe junto (ver acima).
3. Pequeno: o comentário de `apps/api/scripts/conferencia-visual.ts` ainda manda gravar o token no localStorage. A sessão agora é cookie httpOnly: entrar pelo formulário. Corrigir num PR qualquer.
4. O npm marca o Prisma 8 (RC) como `latest`: não subir antes de sair estável. O override do `effect` continua até o Prisma corrigir.
5. Continuam valendo os itens 3 de 23/11 e de 21/11.

## RETOMAR AQUI (2026-11-25 — Prisma 7 na main; API e migrar pedem deploy) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `5df35a8`, #429). **Produção = API do #425 + web da main de 24/11** (#427, #418), no Node 26. O dono fez o deploy do web e conferiu no celular em 25/11: a home não tem mais a faixa clara e o número do Hoje troca subindo.
- **#429, mergeado: Prisma 5.22 → 7.10.1.** Substitui o #411 do Dependabot, que só subia a CLI e quebrava o CI. O #411 foi fechado com comentário.
  - O cliente é gerado em `packages/database/src/generated/`, fora do git. Quem gera: o CI (`pnpm --filter @barchop/database build`), a imagem (`prisma generate`) e, ao trocar de máquina, `pnpm --filter @barchop/database generate`.
  - A URL do banco mora no `packages/database/prisma.config.ts` (lê `process.env`; o `.env` entra pelo `dotenv/config`).
  - Sem motor Rust: o cliente fala com o Postgres pelo `@prisma/adapter-pg`, com espera por conexão de 5 s.
  - Os erros do banco chegam num formato novo e são lidos por `apps/api/src/lib/erro-do-banco.ts` (SQLSTATE e índice em `meta.driverAdapterError`). Mantidos: 409 `horario_ocupado` (23P01), 400 pro id fora de UUID (P2007), retry de deadlock (40P01, P2034) e 409 `identificador_repetido` do Pix (o P2002 não traz mais `meta.target`).
  - O `package.json` da raiz tem um override `@prisma/config>effect ^3.22.1`: todo Prisma 7.x fixa o `effect` 3.20.0 (GHSA-7589-6fvf-x4pw, alto) e a auditoria do CI derrubava. Tirar quando o Prisma corrigir.
  - Conferido local: imagens `api` e `migrar` montadas; `migrar` deu "No pending migrations to apply"; a `api` respondeu `/health` 200, uma rota com consulta ao banco respondeu 404 e o healthcheck ficou `healthy`.
- **Abertos:** #412 expo 57 → 58 (sessão própria); #423/#424 Postgres 18 → 19 (sessão própria, com o dono na VM; ver 23/11).
- **Branches:** `main`, os do Dependabot (`expo-58.0.26`, `postgres-19` e o `prisma-7.10.1` do #411 fechado, que o Dependabot apaga sozinho) e `origin/midia-instagram` (NÃO mergeado, não tocar).

**Ao retomar:**
1. Dono: deploy da API com o `migrar` (sem migração nova; o web não muda). Depois, conferir com curl que a API responde em produção.
2. #412 (expo 58), em sessão própria.
3. #423/#424 (Postgres 19): sessão própria, com plano de migração dos dados e o dono na VM.
4. O npm já marca o Prisma 8 (RC) como `latest`: não subir antes de sair estável.
5. Continuam valendo os itens 3 de 23/11 e de 21/11.

**Nesta máquina:** em 25/11 o disco C: encheu e derrubou o Docker no meio do build (o dono liberou ~27 GB). Docker Desktop e o `barchop-postgres` ficaram ligados.

## RETOMAR AQUI (2026-11-24 — faixa clara do topo no celular, vitest 5 e motion 14 na main; web pede deploy) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `7f529d6`, #418). **Produção = API do #425 + web do #421**, no Node 26.13.1. **O web pede deploy** (#427 e #418); a API não muda.
- **#427, mergeado:** no celular, rolar um pouco a home mostrava uma faixa clara embaixo do topo antes de a névoa chegar. O topo preso tem `100svh`; o Chrome do Android esconde a barra ao rolar e a tela vai a `100lvh`. Com `data-vivo`, o `.fundo` desce `100lvh - 100svh` e o topo corta só na horizontal (`overflow-x: clip`). O canvas da cadeira é transparente, e as seções de baixo entram com `--escuro` já em zero (0,72 vs. 0,75). Só em `TopoDaHome.module.css`.
- **#410, mergeado:** vitest 4 → 5. Só testes; CI verde depois do rebase, sem aviso de deprecação.
- **#418, mergeado:** `motion` 13.5.1 → 14.14.0. A 14.0 só tirou APIs internas; as que o web usa (`m`, `LazyMotion`, `domAnimation`/`domMax`, `AnimatePresence`, `MotionConfig`, `MotionGlobalConfig`) não mudaram. A 14.7 mexeu na posição do que sai no `popLayout`, que só o `Estatistica.tsx` (números do Hoje) usa.
- **Abertos:** #411 prisma 5 → 7 e #412 expo 57 → 58 (sessões próprias); #423/#424 Postgres 18 → 19 (sessão própria, com o dono na VM; ver 23/11).
- **Branches:** só `main`, os 4 do Dependabot dos PRs abertos e `origin/midia-instagram` (NÃO mergeado, não tocar).

**Ao retomar:**
1. Dono: deploy do web e conferir no celular de verdade: (a) rolar um pouco a home, sem faixa clara embaixo; (b) no painel, cancelar um agendamento e ver o número do Hoje trocar subindo, sem pular.
2. #411 (prisma 7) e #412 (expo 58), cada um em sessão própria.
3. #423/#424 (Postgres 19): sessão própria, com plano de migração dos dados e o dono na VM.
4. Continuam valendo os itens 3 de 23/11 e de 21/11.

**Nesta máquina:** `pnpm install` já rodou com vitest 5 e motion 14. O Docker Desktop estava parado em 24/11 (sem banco local): subir antes de testar a API ou rodar a conferência visual.

## RETOMAR AQUI (2026-11-23 — stripe 23.2 e client-s3 no ar; sobram 4 majors do Dependabot e o Postgres 19) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `06190a6`, #425). **Produção = API do #425 + web do #421**, no Node 26.13.1. O dono fez o deploy da API em 23/11. Nada pede deploy.
- **Conferido pelo dono em produção (23/11):** o Node 26 e a função de mudar os serviços de um agendamento (#420/#421), tudo certo.
- **Feito pelo dono na VM (até 23/11):** `docker rmi` das imagens `:node22`, `docker compose up -d --force-recreate backup` e a cópia da `CHAVE_DE_CIFRA` fora da VM.
- **#425 (Dependabot, grupo produção), mergeado:**
  - `stripe` 23.1.0 → 23.2.0. A versão da API passa de `2026-09-30.endive` para `2026-11-18.endive`. Nenhum `new Stripe(...)` fixa `apiVersion` (`provedores/stripe.ts`, `cobranca.ts` e `scripts/criar-precos-no-stripe.ts`), então vale a da biblioteca. Dentro da mesma família a Stripe só acrescenta. O formato dos eventos do webhook segue a versão do endpoint, não a da biblioteca.
  - `@aws-sdk/client-s3` 3.1172.0 → 3.1173.0: só endpoints e outros serviços.
  - Neste PR de docs, o comentário de `src/lib/provedores/stripe.ts` passa a dizer a versão nova. As respostas gravadas nos testes (`tests/lib/respostas-da-stripe/`) ficam na `2026-09-30.endive`.
- **Abertos, sem análise:**
  - #410 vitest 4 → 5 (só testes, o mais simples); #418 `motion` 13 → 14 (animações do web); #411 prisma 5 → 7 (cliente e migrations: sessão própria); #412 expo 57 → 58 (amarra o React exato, ver o `ignore` no `dependabot.yml`: sessão própria).
  - **Novos: #423 e #424, `postgres` 18 → 19** (`infra/` e `infra/backup/`). É major do banco: a imagem 19 não lê o diretório de dados da 18. Precisa de dump/restore ou `pg_upgrade` na VM, com o dono. Sessão própria, o de maior risco. O `pg_dump` do backup tem de ser de versão ≥ à do servidor: os dois sobem juntos.
- **Branches:** só `main`, os 6 do Dependabot dos PRs abertos e `origin/midia-instagram` (NÃO mergeado, não tocar).

**Ao retomar:**
1. Dependabot, um por vez: #410, #418, depois #411 e #412.
2. #423/#424 (Postgres 19): sessão própria, com plano de migração dos dados e o dono na VM.
3. Continuam valendo do RETOMAR AQUI de 21/11 (mais abaixo): um DELETE de teste no painel; os itens que pedem tela (canvas antes) ou decisão do dono (TOTP do suporte, confirmação do e-mail novo, CSP valendo, token fora do corpo do login); os só do dono fora do código (GitHub, Cloudflare, OCI; a `CHAVE_DE_CIFRA` já está copiada); e os de 19/11.

**Nesta máquina:** o `node_modules` local ainda tem o `stripe` 23.1 e o `client-s3` 3.1172: rodar `pnpm install` (em `barchop/`) antes de testar a API. O resto do "Nesta máquina" de 22/11 continua valendo.

## RETOMAR AQUI (2026-11-22, noite — mudar os serviços de um agendamento no ar; sobram 5 PRs do Dependabot) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `587b1d6`, #421). **Produção = código do #421**, no Node 26.13.1: o dono fez o deploy da API e do web em 22/11 e disse que está tudo funcionando (não testou em produção). Nada pede deploy.
- **Feature nova: mudar os serviços de um agendamento** (pedido do dono, 22/11). Canvas aprovado (página "servicos" do canvas do Claude Design), plano em `.claude/plans/mudar-servicos-do-agendamento.plan.md`, dois PRs com TDD:
  - #420 (API):
    - `GET /agendamentos/:id/servicos/previa` e `PUT /agendamentos/:id/servicos`. O corpo do PUT é a lista final; o que fica mantém preço e duração congelados.
    - Cabe: o fim anda. Não cabe: 409 `sem_tempo` com a prévia, ou, com `aceitaSemTempo`, o fim estica até o próximo compromisso e vira encaixe.
    - E-mail pro cliente ("Os serviços do seu horário mudaram") e, quando quem mudou não é quem atende, pro barbeiro do atendimento.
    - A conta mora em `@barchop/scheduling` (`limiteDepois`, `duracaoDaMudanca`, `fimDaMudanca`).
    - Sem migration: `periodo` é coluna gerada, e a EXCLUDE vale no UPDATE.
  - #421 (web):
    - Linha "Mudar serviços" no detalhe e a tela `telas/painel/ServicosDoAgendamento.tsx`, com a barra pela prévia e a confirmação na `Folha` (o "tem certeza?" quando vira encaixe).
    - Volta pro detalhe com `?servicos=salvos&avisado=1`.
  - Diferenças do canvas, ditas no PR: a barra de baixo é um cartão flutuante, e a linha do detalhe fica sem cartão.
  - O `ErroDaApi` guarda só `erro` e `mensagem`: no `sem_tempo`, a tela pede a prévia de novo.
- **Abertos, sem análise:**
  - #417 grupo produção: `stripe` 23.1.0 → 23.2.0 (minor; pede deploy da API).
  - Major: #410 vitest 4 → 5 (só testes, o mais simples); #418 `motion` 13 → 14 (animações do web); #411 prisma 5 → 7 (cliente e migrations, o mais arriscado: sessão própria); #412 expo 57 → 58 (amarra o React exato, ver o `ignore` no `dependabot.yml`: sessão própria).
- **Branches:** só `main`, os 5 do Dependabot dos PRs abertos e `origin/midia-instagram` (NÃO mergeado, não tocar). Os da feature foram apagados com o ok do dono.

**Ao retomar:**
1. Dependabot, um por vez: #417 (minor), #410, #418, depois #411 e #412.
2. Dono, na VM, quando quiser: `docker rmi barchop-api:node22 barchop-web:node22 barchop-migrar:node22`.
3. Continuam valendo do RETOMAR AQUI de 21/11 (mais abaixo): um DELETE de teste no painel; `docker compose up -d --force-recreate backup` na VM; os itens que pedem tela (canvas antes) ou decisão do dono (TOTP do suporte, confirmação do e-mail novo, CSP valendo, token fora do corpo do login); os só do dono fora do código (GitHub, Cloudflare, OCI, VM — a cópia da `CHAVE_DE_CIFRA` fora da VM é urgente); e os de 19/11.

**Nesta máquina:**
- O repo NÃO usa Prettier: não rodar `prettier --write` (reformata o arquivo inteiro).
- Conferência no navegador: `pnpm --filter @barchop/api exec tsx scripts/conferencia-visual.ts` (TRUNCA o banco `_test`) + `pnpm --filter web dev`, e entrar pelo login do painel com `gustavo@exemplo.com` / `senha-forte-123`. A sessão é cookie, não mais localStorage, então o "token do dono" que o script imprime não serve pro navegador.
- O `next dev` reescreve o `apps/web/AGENTS.md`: devolver antes de commitar.
- O resto do "Nesta máquina" de 22/11 (abaixo) continua valendo.

## RETOMAR AQUI (2026-11-22 — Node 26 no ar; sobram 5 PRs do Dependabot) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `e848d10`, #416). **Produção = Node 26.13.1** (api, web e migrar), código do `6b3cd99` (#384). Nada pede deploy.
- **Node 22 → 26, concluído em 22/11** (quatro PRs, um por vez, cada um conferido antes do próximo):
  - #414: os dois Dockerfiles instalam o pnpm com `npm install -g pnpm@9.0.0` (a do `packageManager`), não mais com o `corepack`, que o Node parou de trazer no 25. O README do setup também. Deploy ainda no Node 22, junto com o #408 (`@aws-sdk/client-s3`), que estava pendente: painel salvando e upload de imagem conferidos pelo dono.
  - #415: CI no Node 26 (os dois jobs). No `apps/web/vitest.config.mts`, `execArgv: ["--no-experimental-webstorage"]`: o Node 25+ tem um `localStorage` global que cobre o do jsdom, e sem a flag 1119 dos 2080 testes do web falham no 26. Com ela passam no 26 e no 24.
  - #384 (Dependabot): só a troca do `FROM` para `node:26-bookworm-slim`. Antes do deploy, as imagens do Node 22 viraram `barchop-api:node22`, `barchop-web:node22` e `barchop-migrar:node22` na VM. Conferido: `node -v` = v26.13.1 na api e no web, api healthy, migrar `Exited (0)`, health 200 de fora, painel salvando e upload de imagem.
  - #416: `@types/node` `^26.6.6` nos cinco pacotes (api, web, api-client, formato, scheduling). Os dois testes que montam multipart (`tests/routers/areas-decididas.test.ts` e `tests/routers/imagens.test.ts`) copiam o `Buffer` pra um `Uint8Array` antes do `Blob`. **O `ignore` da major do `@types/node` no `dependabot.yml` ficou**, só com o comentário pro 26: sem ele, o `@types/node` 27 chegaria em abril de 2027 com a produção ainda no 26. A próxima major sobe à mão, com a próxima troca de Node.
- **Abertos, sem análise:**
  - #417 grupo produção: `stripe` 23.1.0 → 23.2.0 (minor; pede deploy da API).
  - Major: #410 vitest 4 → 5 (só testes, o mais simples); #418 `motion` 13 → 14 (animações do web); #411 prisma 5 → 7 (cliente e migrations, o mais arriscado: sessão própria); #412 expo 57 → 58 (amarra o React exato, ver o `ignore` no `dependabot.yml`: sessão própria).
- **Branches:** só `main`, os 5 do Dependabot dos PRs abertos e `origin/midia-instagram` (NÃO mergeado, não tocar). Os mergeados foram apagados.
- **`.gitignore` da raiz** ignora `.turbo/`: um cache do turbo rodado da raiz em 21/11 (análise do #390) ficava aparecendo como pendente.

**Ao retomar:**
1. Dono, na VM, quando quiser: `docker rmi barchop-api:node22 barchop-web:node22 barchop-migrar:node22` (as imagens de volta pro Node 22, que não fazem mais falta).
2. Dependabot, um por vez: #417 (minor), #410, #418, depois #411 e #412.
3. Continuam valendo do RETOMAR AQUI de 21/11 (mais abaixo): um DELETE de teste no painel; `docker compose up -d --force-recreate backup` na VM; os itens que pedem tela (canvas antes) ou decisão do dono (TOTP do suporte, confirmação do e-mail novo, CSP valendo, token fora do corpo do login); os só do dono fora do código (GitHub, Cloudflare, OCI, VM — a cópia da `CHAVE_DE_CIFRA` fora da VM é urgente); e os de 19/11.

**Nesta máquina:** testar no Node 26 sem instalar: `npx -y node@26 ../../node_modules/vitest/vitest.mjs run` (de dentro do app). Docker não está instalado aqui: o build das imagens só se confere na VM. O `apps/mobile/node_modules/.bin/tsc` velho ainda quebra o `pnpm type-check` local do mobile (não no CI); os outros pacotes: `pnpm exec turbo run type-check --filter='!@barchop/mobile'`.

## RETOMAR AQUI (2026-11-21, fim — sobram 3 majors do Dependabot e o Node 26) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `0d78a49`, #408). **Produção = código do `7797ace` (#400)**. Só o #408 pede deploy (da API), sem urgência.
- **Depois do #407, o Dependabot abriu #408 a #412** (a fila liberou vaga):
  - #409 grupo desenvolvimento: `@types/node` 22.20.5 (o ignore do #406 funcionou: veio o 22, não o 26) e `@testing-library/user-event` 14.6.13. No lock, `next`, `sharp`, `stripe`, `vite` e `vitest` só mudaram de chave (o peer `@types/node`), mesma versão. Sem deploy.
  - #408 grupo produção: `@aws-sdk/client-s3` 3.1172.0 (+ `bowser` 2.15.1). Novidades só de replicação do S3, que o BarChop não usa; o uso é `apps/api/src/lib/armazenamento.ts` (upload pra OCI, `endpoint` + `forcePathStyle`). **Deploy da API NÃO feito**: vai no próximo (`docker compose build api && docker compose up -d api`, sem migration); depois, enviar uma imagem no painel.
- **Abertos, sem análise, todos major:**
  - #410 vitest 4 → 5: só testes; o mais simples.
  - #411 prisma 5 → 7: duas majors de uma vez, cliente e migrations. O mais arriscado: sessão própria.
  - #412 expo 57 → 58: amarra as versões exatas de React (ver o `ignore` no `dependabot.yml`); React sobe à mão com o mobile e o web. Sessão própria.
  - #384 Node 26: em espera (passos no RETOMAR AQUI de 21/11).
- **Branches:** só `main`, os 4 do Dependabot dos PRs abertos e `origin/midia-instagram` (NÃO mergeado, não tocar). Os mergeados foram apagados.

**Ao retomar (fim de 21/11):**
1. #410, depois #411 e #412, um por vez.
2. Deploy da API do #408 quando houver o próximo deploy, e o teste de imagem.
3. O resto continua como abaixo (de 21/11, noite, e de 21/11).

## RETOMAR AQUI (2026-11-21, noite — fila do Dependabot vazia; Node 26 em espera) — histórico

**Estado:**
- **`main` = merge do PR de docs #407** (antes `99bbfb1`, #406). **Produção = código do `7797ace` (#400)**: o que entrou depois não pede deploy (só ferramentas de desenvolvimento, config do Dependabot e docs).
- **Dependabot, fim da fila (21/11, noite), um por vez:**
  - #401 turbo 2.11.13 (grupo desenvolvimento): só scripts da raiz; Dockerfiles e CI não usam o turbo.
  - #402 jsdom 31: só testes do web (2080 passam no CI e aqui). O jsdom 31 pede Node `^22.22.2 || ^24.15.0 || >=26`.
  - #403 tsup 9 (esbuild 0.28.2): o `dist/` da API saiu byte a byte igual ao do tsup 8 nos 4 arquivos (`server`, `criar-suporte`, `titular`, `criar-precos-no-stripe`). O próximo deploy da API usa o tsup novo sem mudar o código que roda.
  - #404 `@types/node` 26: **fechado**. Produção roda no Node 22 e os tipos acompanham o Node que roda; o `tsc` da API ainda quebrava (`Buffer<ArrayBufferLike>` não é `BlobPart` em `tests/routers/areas-decididas.test.ts:113` e `tests/routers/imagens.test.ts:20`).
  - #406: `.github/dependabot.yml` ignora a major do `@types/node` até a troca de Node. Minor e patch do 22 seguem no grupo.
- **Aberto:** só o #384 (Node 26), em espera (passos abaixo, no RETOMAR AQUI de 21/11).

**Ao retomar:**
1. Os itens 1, 2, 5, 6 e 7 do RETOMAR AQUI de 21/11 (logo abaixo) continuam valendo: teste de PUT/PATCH/DELETE/imagem no navegador, backup recriado, telas que pedem canvas, itens só do dono.
2. Node 26 (item 3 de 21/11), quando o dono quiser. Somar ao plano: tirar o `ignore` do `@types/node` no `dependabot.yml`, subir `@types/node` pra 26 nos 5 pacotes e, nos 2 testes acima, copiar o `Buffer` pra um `Uint8Array` antes de montar o `Blob`.

**Nesta máquina:** Node atualizado 24.13.1 → 24.22.3 (`winget upgrade --id OpenJS.NodeJS.24`), por causa do jsdom 31. Terminal aberto antes disso ainda pode ver o Node velho.

## RETOMAR AQUI (2026-11-21 — segurança e Dependabot no ar; Node 26 em espera) — histórico

**Estado:**
- **`main` = merge do PR de docs #405** (antes `7797ace`, #400). **Produção = `main`**: o que pede deploy foi pro ar e foi conferido de fora.
- **Segurança, completa e no ar (21/11):** deploy dos #369 a #379 e da pilha que faltava: #381 CI, #392 infra, #393 CSP em modo relatório, #394 sessão por cookie na API, #395 sessão por cookie no web. Conferido: health 200 com HSTS e CSP, migrations aplicadas, `security.txt`, login no navegador.
- **Dependabot, um PR por vez (21/11):**
  - CI e infra: #382, #383 e #386 (actions do CI), #385 (Caddy, sem deploy: imagem arm64 idêntica).
  - Desenvolvimento, sem deploy: #388 (grupo desenvolvimento), #389 (type-provider 5, só tipos), #390 (TypeScript 6).
  - API: #398 (`methods` do CORS) e #391 (`@fastify/cors` 11), com deploy da API. Preflight de PUT, PATCH e DELETE conferido de fora.
  - Grupo produção #400 (`@aws-sdk/client-s3`, `@fastify/multipart`, `pg-boss` 12.38, `stripe` 23.1, `lenis`), com deploy da API e do web. Backup antes (`barchop-20261121T201454Z-antes-400.dump`); esquema do pg-boss foi para a versão 46, só acrescentando coisas; API healthy, site e painel 200.
  - React fora do Dependabot: #396 e #399 fazem o Dependabot ignorar toda atualização de `react`, `react-dom` e `react-native`, porque o Expo 57 pede versões exatas (react 19.2.3, react-native 0.86.3). O Dependabot fechou sozinho o #387 e o #397, que traziam React. React sobe à mão, ao trocar de SDK do Expo.
- **#384 (Node 22 → 26 nas imagens), em espera por decisão do dono.** Não mergear como veio:
  - a imagem `node:26-bookworm-slim` não traz o `corepack` (o Node parou de distribuir no 25), e os dois Dockerfiles fazem `corepack enable`. O build quebraria na VM;
  - o CI verde não prova nada aqui: ele não monta imagem e roda no Node 22.
- **#384 conferido aqui no Node 26.13.1:** pnpm 9.0.0 instalado pelo npm, install, tipos, eslint, testes da API (1779) e dos pacotes, build da API e `next build` passam.
- **Testes do web no Node 26:** falham porque o Node 25+ tem um `localStorage` global que, sem `--localstorage-file`, cobre o do jsdom. Com `NODE_OPTIONS=--no-experimental-webstorage` passam. O SSR do web não é afetado: todo uso passa por `typeof window`.
- **Abertos, sem análise:** #401 turbo (grupo desenvolvimento), #402 jsdom 31, #403 tsup 9, #404 `@types/node` 26 (acompanha a decisão do Node).

**Ao retomar:**
1. Dono testa no navegador: editar e salvar no painel (PUT e PATCH), um DELETE de teste, enviar uma imagem (o multipart e o S3 subiram de versão no #400).
2. Opcional na VM: `docker compose up -d --force-recreate backup`, pra o contêiner do backup usar a imagem nova.
3. Node 26, quando o dono quiser:
   1. PR próprio, ainda no Node 22, trocando `corepack enable && corepack prepare pnpm@9.0.0 --activate` por `npm install -g pnpm@9.0.0` nos dois Dockerfiles. Deploy e conferência sozinho.
   2. Depois o Dependabot rebaseia o #384, que vira só a troca de imagem. Não empurrar commit no branch do Dependabot.
   3. Decidir se o CI vai pro Node 26 junto. Se for, o web precisa do `--no-experimental-webstorage` nos testes.
   4. Antes do deploy: montar as imagens na VM com tag de teste, fora do `docker compose build`, e marcar as atuais como `:node22` pra voltar.
   5. O Node 22 recebe correções até abril de 2027: sem pressa.
4. PRs #401 a #404 do Dependabot: analisar um por vez.
5. Itens que pedem tela (canvas antes) ou decisão do dono: login do suporte com TOTP, confirmação do e-mail novo, CSP valendo de verdade, tirar o token do corpo do login.
6. Só o dono, fora do código:
   - GitHub: alertas do Dependabot, secret scanning, `main` exigindo os 2 checks;
   - Cloudflare: CAA, DMARC;
   - OCI: bucket do backup cifrado e chave age;
   - VM: papel `barchop_app` no banco, e cópia da `CHAVE_DE_CIFRA` fora da VM (urgente).
7. Como em 19/11: conferir com cartão (adiado), Search Console, Pix de verdade da `jesus-barber`, home (contador ~12/12), 24/11 sandbox do Asaas.

**Nesta máquina:** `apps/mobile/node_modules/.bin/tsc` é sobra de antes do TS 6 e quebra `pnpm type-check` aqui (não no CI). Resolve apagando `apps/mobile/node_modules/.bin` ou com `pnpm install --force`.

## RETOMAR AQUI (2026-11-20 — correções de segurança #369 a #379 mergeadas, deploy pendente) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `ec514d4`, #379). **Produção = `main` até o #367**: os #369 a #379 estão mergeados e **ainda não foram pro ar**.
- Trabalho do outro PC (#356 a #368) conferido contra a pilha `seguranca-*`: um conflito em `routers/equipe.ts` (resolvido em `lib/convite.ts`), o teto de recusas aplicado também ao Pix da diferença e as migrations da pilha renomeadas pra depois das de 18/11.
- **Mergeados em 20/11** (11 PRs, um por vez, cada um validado sozinho: tipos, eslint, suítes da API, web e api-client, build da API e `next build`):
  - #369 dependências (Next 16.4.6, Fastify 5.12.8, `@fastify/jwt` 10);
  - #370 limites por conta no banco;
  - #371 cabeçalhos de segurança no web e na API, `security.txt`;
  - #372 horário pelo link em conta com senha;
  - #373 scrypt, `JWT_SECRET` e chave dos códigos;
  - #374 contato de cliente com conta, histórico por papel, convite pendente;
  - #375 e-mails;
  - #376 Pix e Stripe;
  - #377 suporte;
  - #378 LGPD (faxina dos códigos, CPF cifrado, comandos do titular);
  - #379 imagens.
- **Pilha que falta** (5 branches locais, empilhados sobre a `main`, nada enviado): `seguranca-ci`, `seguranca-infra`, `seguranca-csp`, `seguranca-sessao-api`, `seguranca-sessao-web`. Um PR por vez, nessa ordem.

**Deploy dos #369 a #379 (só o dono), nesta ordem:**
1. Na VM, antes de tudo: `JWT_SECRET` com 32 caracteres ou mais (`awk -F= '/^JWT_SECRET=/{print length($2)}' infra/api.env`). Com menos, a API não sobe.
2. `migrate deploy` com as 3 migrations novas, que só acrescentam: `20261120120000_contador_de_limite`, `20261120130000_auditoria`, `20261120140000_cpf_cifrado`.
3. API e web **juntas** (o #372 precisa das duas).
4. Caddyfile mudou (#371): validar e recarregar o Caddy.
5. Esperado depois: a sessão do suporte cai pra 2h; chave secreta da Stripe (`sk_live_`) deixa de ser aceita em conexão nova; o link dos avisos do suporte só aponta pros sites do BarChop; HSTS com `includeSubDomains` vale pra todo `*.barchop.com.br`.
6. Conferir de fora: health 200, cabeçalhos de segurança em `curl -I` do site e da API, `/.well-known/security.txt`.

**Ao retomar:**
1. Deploy acima (dono) e conferência.
2. Pilha restante: PR 12 `seguranca-ci` em diante, um por vez. Antes do 15 (`seguranca-sessao-api`): conferir `URL_DO_PAINEL` (https) e `URL_DAS_BARBEARIAS` (https com `{slug}`) no `infra/api.env`, senão a API não sobe. O 16 (`seguranca-sessao-web`) vai depois do 15 no ar; todo mundo entra de novo uma vez.
3. Itens que pedem tela (canvas antes) ou decisão do dono: login do suporte, troca de e-mail do cliente, fluxo do Pix depois de uma recusa, CSP completa, texto da política de privacidade.
4. Só o dono, fora do código: GitHub (alertas do Dependabot, secret scanning, proteção da `main`), Cloudflare (CAA, DMARC), OCI (bucket de backup), cópia da `CHAVE_DE_CIFRA`.
5. Como em 19/11: conferir com cartão (adiado), Search Console, Pix de verdade da `jesus-barber`, home (contador ~12/12), 24/11 sandbox do Asaas.

## RETOMAR AQUI (2026-11-19 — Preços e Termos com cartão e Pix, no ar) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `4df7241`, #367). **Produção = `main` até o #367**, deploy do dono em 19/11.
- **#367 — Preços e Termos dizem cartão ou Pix** (item 2 de 18/11, feito):
  - pagamento no cartão pela Stripe ou por Pix, com o QR gerado no painel;
  - no cartão o plano renova sozinho; no Pix cada período é um Pix novo, com aviso 5 dias antes do fim;
  - "Se a cobrança no cartão falhar, a Stripe tenta de novo";
  - assinar no teste: no cartão a 1ª cobrança vem no fim do teste; no Pix o período pago começa no fim do teste;
  - Preços: "Aceita Pix ou boleto?" responde "Pix, sim (…) Boleto ainda não."; "Preciso de cartão para testar?" diz que o plano pago é no cartão ou no Pix;
  - Termos: o "Já paguei" vale na hora e o suporte confere; se o Pix não for encontrado, a assinatura volta ao que era antes; a barbearia vai pro Grátis quando o período do Pix acaba sem Pix novo;
  - vigência dos Termos mantida em 31/10/2026, como no #365.
  - Conferido de fora em 19/11: `/precos` e `/termos` com o texto novo, sem "só cartão".

**Ao retomar:**
1. **Conferir com cartão** (o 1 de 18/11, logo abaixo): **adiado pelo dono em 19/11**. Ainda vale: as migrations `20261118120000_profissional_aguardando` e `20261118180000_pix_liberados` só se confirmam abrindo Equipe e Faturas logado como dono.
2. **Checklist do plano do profissional novo:** fechar o item do cartão depois do passo 1.
3. **Como em 18/11 (item 4):**
   - Search Console (só o dono);
   - pilha `seguranca-*` (PC de casa; conferir conflito com os #360 a #367);
   - Pix de verdade da `jesus-barber` e da `barbearia-teste`;
   - home (contador ~12/12);
   - lista de 06/11 (24/11: sandbox do Asaas).
4. **Sem o dono:** o próximo item da Onda 1 (agenda), pelo plano abaixo.

## RETOMAR AQUI (2026-11-18 — profissional novo no plano pago, completo e no ar) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `7770cd9`, #365). **Produção = `main` até o #365**, deploy do dono em 18/11.
- **Frente "profissional novo no meio do período pago"** (`.claude/plans/profissional-novo-pago.plan.md`) **completa**, PRs #360 a #365. Resolve o item 4 de 17/11 ("PR 5, proporcional ao começar?"): é proporcional e cobra na hora. Regra do dono (18/11):
  - **cartão:** a Stripe cobra na hora os dias que faltam; se o cartão recusa, a inclusão não acontece;
  - **Pix:** quem passa das vagas pagas fica "aguardando pagamento" até o "Já paguei" do Pix da diferença; a recusa do Suporte, ou o "Ainda não paguei", devolve a pessoa a aguardar;
  - **tirar alguém** não devolve nem dá crédito: a próxima cobrança vem com um a menos.
- **Os PRs:**
  - **#360:** base e migration `20261118120000_profissional_aguardando`.
  - **#361:** cartão.
  - **#362:** Pix da diferença, migration `20261118180000_pix_liberados`.
  - **#363 (4a):**
    - Equipe: custo da vaga antes do botão ("Enviar convite e cobrar R$ X"), recusa com "Atualizar cartão", faixa e filtro "Aguardam pagamento", "Desistir";
    - página `/painel/equipe/pix`.
  - **#364 (4b):**
    - Faturas: "Diferença · N profissional(is)" na fatura do cartão; Pix da diferença no topo; tipo no histórico do Pix;
    - Suporte: chip "Pix · Diferença", linha "Libera N" e a recusa da diferença.
  - **#365:** Termos, Preços, Faturas e `llms.txt` com a regra.
  - Canvas aprovado: https://claude.ai/artifact/A2RuFZRsfYDYCNBhnbUo8m.
- **Conferido de fora em 18/11:**
  - `/llms.txt` e `/precos` com o texto novo;
  - as rotas novas da API (`/equipe/previa-da-inclusao`, `/barbearias/me/assinatura/pix/diferenca`, `DELETE /equipe/:id/aguardando`) respondem 401, e uma rota inexistente responde 404;
  - `painel.barchop.com.br/painel/equipe/pix` responde 200.
  - **Não conferido:** as migrations (precisa de login) e a cobrança de verdade.

**Ao retomar:**
1. **Conferir com cartão** (barbearia de teste, plano pago no cartão):
   - convidar um profissional: o botão diz "Enviar convite e cobrar R$ X", e a cobrança sai nesse valor;
   - Faturas mostra a fatura como "Diferença · 1 profissional";
   - com um cartão recusado: o aviso "O banco recusou…" aparece, e a equipe não muda.
   - No Pix: o convidado fica "Aguardando pagamento", o Pix da diferença aparece em Faturas e na Equipe, e na fila do Suporte como "Pix · Diferença".
   - Se a Equipe ou Faturas não abrirem, as migrations não rodaram.
2. **Preços e Termos ainda dizem "só cartão"**:
   - Preços: a pergunta "Aceita Pix ou boleto?" responde "só cartão de crédito";
   - Termos: "O pagamento é no cartão de crédito, pela Stripe";
   - mas o Pix do BarChop está ligado em produção desde 14/11, e Faturas já fala do Pix.
   - Corrigir os dois textos (com teste); a regra do profissional novo já cita o Pix.
3. **Checklist do plano do profissional novo:** fechar o item do cartão depois do passo 1.
4. **Como em 17/11:**
   - Search Console (só o dono);
   - pilha `seguranca-*` (PC de casa; agora também conferir conflito com os #360 a #365);
   - Pix de verdade da `jesus-barber` e da `barbearia-teste`;
   - home (contador ~12/12);
   - lista de 06/11 (24/11: sandbox do Asaas).

**Gotchas de 18/11:**
- O teste "duas pessoas, no plural" (`profissional-novo.test.tsx`) passou do 1 s do `findBy` uma vez, com 28 arquivos de teste rodando juntos; sozinho passa. Se voltar a falhar, é carga, não bug: a tela espera a equipe e depois a cotação.
- O teste do "Vale" na fila do Suporte dependia da data de hoje (o período do dublê cruza o ano perto de dezembro); corrigido no #364 pra aceitar o ano.
- A semente `equipe` do dublê **substitui** a equipe padrão, que tem o dono logado: sem ele o painel não monta (tela vazia). Pra somar alguém, `falso.estado.equipe!.push(...)` antes do `render`.
- O hook GateGuard bloqueia o primeiro Write/Edit de cada arquivo até dizer quem importa, a API afetada e o pedido do dono; depois é só repetir a chamada.

## RETOMAR AQUI (2026-11-17 — www redireciona pra raiz e canonical no site e nas barbearias, no ar) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `de935d6`, #358). **Produção = `main` até o #358**, deploy do dono em 17/11, conferido.
- **Auditoria de indexação (17/11):** o Googlebot já rastreava tudo — `robots.txt` libera o site e fecha só `/painel` e `/lembrete/`, o sitemap lista as 5 páginas, todas 200 sem `noindex`, `http` → `https` com 308. O que atrapalhava eram as cópias:
  - `www.barchop.com.br` respondia **200** com o site inteiro;
  - nenhuma página tinha canonical;
  - `gr.barchop.com.br` (nome que não passa no formato de slug) mostra a home do site.
- **#356 — `www` → raiz e canonical:**
  - `src/tenant/rota.ts`: no `www`, o que seguiria pro site vira 308 pra raiz com caminho e query; painel e slug antigo vindos do `www` vão direto pro destino, num salto só. Sem mudança no Caddy (só o comentário do `Caddyfile`).
  - `alternates.canonical` relativo nas 5 páginas (`/`, `/precos`, `/gratis`, `/termos`, `/privacidade`); o `metadataBase` do layout do site completa. Teste garante que a lista é a mesma do sitemap.
  - Conferido em produção: `www/precos?x=1` → 308 `https://barchop.com.br/precos?x=1`; `www/painel` → 308 `https://painel.barchop.com.br/painel`; as 5 páginas e `gr.barchop.com.br` com canonical em `https://barchop.com.br/...`.
  - Ficou de fora: `www/robots.txt`, `www/sitemap.xml` e `/_next/*` (fora do matcher do proxy) seguem 200 no `www`, não são cópia de página; ADRs 0002 e 0006 ainda falam do site "no www" (registro da época).
- **#358 — canonical nas páginas das barbearias:**
  - `canonicalDaBarbearia` em `src/tenant/endereco.ts` (pura): `https://<slug>.barchop.com.br` + o caminho, sem o slug na frente e sem a query. Sem canonical no link do lembrete (noindex, token no caminho) e sem `NEXT_PUBLIC_URL_DO_SITE`.
  - O `generateMetadata` de `app/(publico)/[slug]/layout.tsx` lê o caminho pedido no cabeçalho `x-barchop-caminho` do proxy e junta o canonical ao título da barbearia; não depende da API.
  - Conferido em produção: `jesus-barber.../agendar?x=1` → canonical `.../agendar`; `jesus-barber.../jesus-barber/planos` → `.../planos`; raiz da `jesus-barber` e da `barbearia-teste` apontando pra si.
- **Decidido não fazer:** redirect de `gr.` e dos outros nomes fora do formato de slug (menos de 3 letras, reservados, mais de um nível) pra raiz. Eles caem na home do site pelo DNS curinga, mas já levam canonical pra `https://barchop.com.br/...` desde o #356 e ninguém os linka. Nome válido que não existe já dá 404.
- **Pilha `seguranca-*` de 15/11 segue só no PC de casa:** este PC (trabalho) não tem os 14 branches nem a memória `auditoria-seguranca-15-11`. Ela parte da `main` `46c4a4d`; a `main` andou com docs (#355, #357), o #356 (`rota.ts` e páginas do site) e o #358 (`endereco.ts` e o layout de `[slug]`) — conferir conflito ao subir.

**Ao retomar:**
1. **Google Search Console (só o dono):** verificar o domínio (registro TXT na Cloudflare), enviar `https://barchop.com.br/sitemap.xml` e, dias depois, olhar o relatório "Páginas" pra saber o que foi indexado.
2. **Pilha de segurança** (no PC de casa): os passos do item 1 de 15/11, abaixo.
3. **Pix de verdade da `jesus-barber`** e **`barbearia-teste`**: o dono ainda não disse como ficaram (itens 2 e 3 de 15/11, abaixo).
4. **PR 5** (proporcional ao começar?), **home** (contador ~12/12) e a lista de 06/11 (**24/11**: sandbox do Asaas): como em 15/11.

**Gotchas de 17/11:**
- Neste PC os testes da home não carregavam (`Failed to resolve import "lenis"`): o `node_modules` estava atrás do lockfile. `pnpm install --frozen-lockfile` na raiz do monorepo resolve sem mexer no lockfile.
- A busca do Claude Code não é o Google: `site:barchop.com.br` vazio lá não diz nada sobre a indexação. Quem diz é o Search Console.
- O repositório não tem CI rodando nos PRs (`statusCheckRollup` vazio): o CI vem na pilha de segurança.

## RETOMAR AQUI (2026-11-15, noite — correções da auditoria de segurança prontas, nada enviado) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `46c4a4d`, #354). **Produção = `main` até o #353**, sem mudança desde a manhã de 15/11.
- **Auditoria de segurança do sistema** feita em 15/11 e, a pedido do dono, as correções escritas no mesmo dia.
  - Estão em **14 branches locais empilhados** `seguranca-*`, a partir da `main` `46c4a4d`; a ponta, `seguranca-csp`, contém tudo (28 commits). **Nada foi enviado ao GitHub**: os branches só existem na máquina do dono.
  - Ordem da pilha: `seguranca-dependencias` → `-limites` → `-cabecalhos` → `-telefone-do-cliente` → `-senhas-e-segredos` → `-contas` → `-emails` → `-pagamentos` → `-suporte` → `-lgpd` → `-imagens` → `-ci` → `-infra` → `-csp`.
  - Validado na ponta: API 1704 testes, web 2027, `tsc` do monorepo, `eslint` de `apps` e `packages`, build da API e `next build`. Os branches do meio só tiveram testes dirigidos.
  - **O detalhe não fica neste repositório, que é público:** os achados, o que cada branch resolve e o que ficou pendente estão na memória do Claude Code (`auditoria-seguranca-15-11`) e no relatório local do dono. Ao subir os PRs, os títulos e as descrições passam a ser públicos: mergear e publicar em seguida, sem deixar correção parada à vista.
- **Trazem mudança de infra e de operação**, com passo a passo no `barchop/infra/README.md` desses branches: três migrations novas, CI e Dependabot (`.github/`), imagens Docker presas por digest, backup cifrado fora da VM, papel do banco sem superusuário, comando `node dist/titular.js` pros pedidos de titulares (LGPD), registros de DNS a criar.
- **Não validado** (sem Docker na máquina de desenvolvimento e sem push): o workflow do GitHub Actions, a montagem das imagens, o envio do backup pro bucket, o `compose.yaml` e o Caddyfile no Docker.

**Ao retomar:**
1. **Pilha de segurança:** o dono decide quando subir. Um PR por vez, na ordem acima (`gh pr create`, `gh pr merge N --merge`, depois `gh pr edit <próximo> --base main`).
   - **Antes de publicar na VM:** o `JWT_SECRET` precisa ter 32 caracteres ou mais, senão a API não sobe; rodar `docker compose config`; montar e validar o Caddy antes do `up` (`docker compose build caddy && docker compose run --rm caddy caddy validate --config /etc/caddy/Caddyfile`).
   - **Só o dono faz, fora do código:** no GitHub, ligar os alertas do Dependabot e a varredura de segredos e proteger a `main` exigindo os jobs do CI; na Cloudflare, os registros de CAA e o DMARC; na OCI, o bucket privado de backup e o par de chaves; na VM, o roteiro do papel do banco e a cópia da `CHAVE_DE_CIFRA` fora dela.
   - **Ficou pra depois, por pedir tela (canvas antes) ou decisão:** segundo fator no Suporte, confirmação do e-mail novo na troca de e-mail, sessão por cookie no lugar do token no navegador, a política de script passar de relatório a valer, o texto da política de privacidade.
2. **Pix de verdade da `jesus-barber`** (prazo era 15/11, 14:43 UTC): o dono ainda não disse se pagou.
   - Se pagou: no extrato, conferir o valor e o identificador (fecha o (d)); depois "Achei o Pix" no Suporte.
   - Se não: perguntar se ela segue paga (nova data) ou cai.
3. **`barbearia-teste`:** o período termina 16/11, 13:18 UTC, sem Stripe. Se precisar seguir paga, mudar a data por SQL (gotchas de 14/11, abaixo).
4. **PR 5**, a diferença de profissional no meio do período: confirmar com o dono se é **proporcional** ao começar. Canvas antes.
5. **Home:** reler o contador por volta de 12/12.
6. Os da lista de 06/11: testes reais opcionais, onda D, G3, a primeira conta real da InfinitePay, o standby do marco 4 e do Asaas. **24/11:** olhar no sandbox do Asaas se o cartão guardado cobrou sozinho. A página de Preços ainda diz "só cartão".

**Gotchas de 15/11 (noite):**
- A suíte completa da API leva uns 10 minutos e a do web 1; rodar as duas inteiras antes de dar um branch por pronto — um teste de outra tela quebrou e só a suíte inteira mostrou.
- Script temporário que lê o banco de teste carrega o `apps/api/.env.test` com `dotenv`: o `--env-file` do Node tropeça no BOM do arquivo, e o Prisma cai sozinho no `.env` de desenvolvimento.
- O `pnpm audit` puro acusa falha alta só nas ferramentas do Expo (`apps/mobile`, não publicado): no CI quem decide é `scripts/auditar-dependencias.mjs`.

## RETOMAR AQUI (2026-11-15 — llms.txt, slug home e 404 de verdade no ar) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `fdbce42`, #353). Nada aberto; só `main`, local e remota (`home-sobras` e `pagina-nao-encontrada` apagadas com autorização).
- **Produção = `main` até o #353**, deploys do dono em 15/11, conferidos.
- **`criar-precos` rodado pelo dono na VM** (modo real): os 4 preços "já está certo"; o Portal "sem descida" foi renomeado pra "mais de 2 profissionais" (`bpc_1URCCv2Lldv3THCmy92C3kbo`). Nada mais a fazer na Stripe pelo #349.
- **#352 — sobras da home:**
  - `/llms.txt` (`src/site/llms.ts` + `app/llms.txt/route.ts`): páginas, planos e preços lidos de `planos.ts`; 200 em utf-8 no site e no www, 404 no host da barbearia. Lighthouse: llms-txt ok.
  - slug `home` reservado (`packages/formato/src/slug.ts`), depois de conferir o banco de produção (0 linhas nas três tabelas). `/home` não vai mais pra `home.barchop.com.br`.
- **#353 — página não encontrada com 404 de verdade** (canvas "Página não encontrada", aprovado pelo dono em 15/11):
  - antes, endereço reservado (`/blog`, `/home`, `/wp-login.php`) e barbearia que não existe respondiam **200** (soft 404): o layout de `/[slug]` nunca chamava `notFound()`;
  - `procurarBarbearia` (`src/fluxo/slugAtual.ts`) separa `nao_existe` (não pode ser slug, ou a API diz 404) de `sem_resposta` (API fora, lenta ou com erro: segue 200 e a tela explica). Só o primeiro vira `notFound()`;
  - `app/not-found.tsx` com três versões, escolhidas pelos cabeçalhos do proxy (`src/tenant/naoEncontrado.ts`): **site** (cabeçalho e rodapé de sempre), **barbearia** (tema do aparelho, "Conheça o BarChop" no pé), **painel** (sem links do site, "Voltar ao painel");
  - aba sem `<title>` próprio: fica "BarChop" (o `<title>` no not-found disputava com o do layout raiz).
  - Conferido em produção: 404 em `/blog`, `/home`, `/wp-login.php`, barbearia inexistente (`/` e `/agendar`), `/painel/agendaa`, todas com `noindex`; 200 em `/`, `/precos`, `/llms.txt`, `jesus-barber`, `/painel/entrar`; `www/<slug>` segue com 308 pro host da barbearia.
- **Testes:** web 2006, `tsc` e `eslint` limpos.

**Ao retomar:**
1. **Pix de verdade da `jesus-barber`** (prazo era 15/11, 14:43 UTC): o dono ainda não disse se pagou.
   - Se pagou: no extrato, conferir o valor e o identificador (fecha o (d)); depois "Achei o Pix" no Suporte.
   - Se não: perguntar se ela segue paga (nova data) ou cai.
2. **`barbearia-teste`:** o período termina 16/11, 13:18 UTC, sem Stripe. Se precisar seguir paga, mudar a data por SQL (gotchas de 14/11, abaixo).
3. **PR 5**, a diferença de profissional no meio do período: confirmar com o dono se é **proporcional** ao começar. Canvas antes.
4. **Home:** reler o contador por volta de 12/12. A volta ao topo vista uma vez em www (14/11) não se repetiu; o dono navega com "reduzir movimento", então nunca vê o Lenis. Só investigar se ele relatar.
5. Os da lista de 06/11: testes reais opcionais, onda D, G3, a primeira conta real da InfinitePay, o standby do marco 4 e do Asaas.
   - **24/11:** olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.
   - A página de Preços ainda diz "só cartão": rever quando o Pix for oferecido na venda.

**Gotchas de 15/11:**
- **Conferir como em produção, local:** `NEXT_PUBLIC_URL_DO_SITE=https://barchop.com.br NEXT_PUBLIC_API_URL=https://api.barchop.com.br npx next build`, copiar `public` e `.next/static` pro `.next/standalone/apps/web/`, `PORT=3100 … node server.js` e `curl -H "Host: <host>"`. O build falha com `EBUSY` se o servidor anterior ainda estiver de pé: derrubar antes (`netstat -ano | grep ":3100 "` + `taskkill //PID n //T //F`).
- No navegador, o localhost não lê a API de produção: a página de uma barbearia que existe mostra "Não foi possível abrir esta página". O status certo se confere por curl.
- O `extraHttpHeaders` com `Host` do DevTools quebra a navegação (`ERR_INVALID_ARGUMENT`): no localhost a versão sai pelo caminho (`/nao-existe-xyz`, `/painel/…`).
- `not-found.tsx` não exporta `metadata`; um `<title>` dentro dele concorre com o do layout raiz.

## RETOMAR AQUI (2026-11-14, noite — Essencial até 2 e home igual ao protótipo no ar) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `19bd84b`, #350). Nada aberto; só `main`, local e remota (`essencial-ate-2` e `home-botoes-do-prototipo` apagadas com autorização).
- **Produção = `main` até o #350**, deploys do dono em 14/11, conferidos.
- **#349 — Essencial vai até 2 profissionais** (era 3): `limiteDeProfissionais: 2` em `packages/formato/src/planos.ts`; Faturas e o nome do Portal "sem descida" leem de lá. Preço igual, sem preço novo na Stripe; o Portal não tinha máximo de quantidade (conferido pelo dono). Ninguém assinava o Essencial. Rodar `criar-precos` só renomearia o Portal (opcional).
  - Completo com 1 profissional: paga a base (R$ 54,90); a quantidade segue a equipe por `sincronizarQuantidade`; no Pix, paga por período.
- **#350 — home igual ao protótipo** (`barchop/barchop-prototipo/`, desenho aprovado; plano `.claude/plans/home-igual-ao-prototipo.plan.md`), num PR só a pedido do dono:
  - botões com o rótulo que sobe (`LinkDeAcao rotuloQueSobe`, cópia `aria-hidden`);
  - cabeçalho sem barra: pílula "O problema / Como funciona / Começar" com a seção ativa, "Entrar" + "Criar barbearia"; tema pela linha de 36 px, como o `nav.js`;
  - topo: status pela hora de Brasília (`statusDoTopo`, no cliente; acabou o "14:40" fixo), agenda na geometria do `grade.js`, cantos e "Pular →" da abertura, luz/poça/poeira quentes e imagens paradas refeitas do protótipo (`pnpm foto-da-cadeira`, que agora grava em `public/assets/home`);
  - seções nas medidas do protótipo (miolo 1180, títulos 64/40, papel liso);
  - rolagem: Lenis 1.3.26 com o freio da roda e a barra fina, por `import()` depois do `load`; desligado no toque e com "reduzir movimento".
  - Decisões do dono: seções a mais ficam no estilo; textos do topo ficam os atuais; **rodapé fica o `RodapeDoSite` padrão**.
  - Conferido em www depois do deploy: versão nova no ar, abertura solta a página, freio da roda, celular 390 sem vazar pro lado, console limpo.
- **Testes do #350:** web 1981, `tsc`, `eslint` e `next build` limpos.

**Ao retomar:**
1. **O Pix de verdade é o da `jesus-barber`, antes de 15/11, 14:43 UTC** (11:43 de Brasília).
   - No extrato, conferir o valor e o identificador (fecha o (d): o que o extrato de quem recebe mostra).
   - Depois, "Achei o Pix" no Suporte.
2. **`barbearia-teste`:** o período termina 16/11, 13:18 UTC, sem Stripe. Se ela precisar seguir paga, mudar a data por SQL (gotchas de 14/11, abaixo).
3. **PR 5**, a diferença de profissional no meio do período: confirmar com o dono se é **proporcional** ao começar. Canvas antes.
4. **Home, sobras:** `llms.txt`; reservar o slug `home` (`packages/formato/src/slug.ts`) depois de conferir o banco; reler o contador por volta de 12/12.
   - Na conferência em www, a página voltou ao topo uma vez; não se repetiu em três tentativas. Se o dono vir de novo, olhar o Lenis com o topo preso.
5. Os da lista de 06/11: testes reais opcionais, onda D, G3, a primeira conta real da InfinitePay, o standby do marco 4 e do Asaas.
   - **24/11:** olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

**Gotchas de 14/11 (noite):**
- **O navegador do dono tem "reduzir movimento" ligado** (Windows › Efeitos de animação): ele vê a home parada, sem abertura nem Lenis. Pra ver animada: ligar os efeitos ou DevTools › Rendering.
- **Rolar por script com o Lenis ligado:** `scrollTo` nativo briga com o alvo do Lenis e a página pode voltar; conferir com `WheelEvent` ou `lenis.scrollTo`.
- **Comparar com o protótipo:** copiar `barchop/barchop-prototipo` pro scratchpad e `npx vite --port 5174`; `?hora=14:20` fixa o status; aba em segundo plano congela o `requestAnimationFrame` (trazer pra frente).

## RETOMAR AQUI (2026-11-14 — Pix do BarChop ligado em produção e testado) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `aed1b56`, #347). Nada aberto; só `main`, local e remota (branches de 13/11 e 14/11 apagadas com autorização).
- **Produção = `main` até o #347**, deploy do dono em 14/11, conferido por curl: `/health` 200; `/barbearias/me/assinatura/pix` e `/suporte/pix` pedem login (401 sem token).
- **14/11, conferido com o dono na VM:**
  - migration `20261113220000_pix_avisado_em` aplicada (14/11, 02:05 UTC);
  - as `PIX_*` **não estavam** no `infra/api.env`: o dono preencheu as quatro (segredo por `openssl rand -hex 32`, na VM, fora do chat) e recriou a API (`docker compose up -d api`; `restart` não relê o `env_file`). Conferido por `printenv` mascarado. **O Pix está ligado pra todas as barbearias.**
- **Teste em produção, na `barbearia-teste`, sem pagar:**
  - ela estava "ativa / completo / cartão" **sem Stripe** (gravada à mão): Faturas escondia o Pix. Foi pro Grátis por SQL pro teste e voltou depois a ativa/completo/mensal/cartão, **período até 16/11, 13:18 UTC** (o mesmo de antes);
  - "Já paguei" → Suporte "Não achei" → Faturas mostra a resposta, o sino traz "Pix não encontrado", o e-mail chega. **Ok ponta a ponta.**
  - O banco recusava o QR com "indisponibilidade temporária": a `PIX_CHAVE` era celular sem `+55` (o banco lê 11 dígitos como CPF), depois `55…` sem o `+`. Corrigida pra `+55DDDNUMERO`, o banco leu o QR. CRC conferido.
- **#346 (docs):** plano do Pix ganhou "Depois (sem data) — Pix confirmado sozinho" (pergunta do dono: o QR estático não avisa ninguém; fica manual enquanto o volume for pequeno; futuro: cobrança pelo Asaas, QR dinâmico e webhook) e o risco do formato da chave.
- **#347:** `avisarDaChaveDoPix` (`apps/api/src/lib/pix.ts`, chamado no `app.ts`): ao subir, `warn` com a chave mascarada se a `PIX_CHAVE` for `55` + 11 dígitos sem `+`, 11 dígitos que não são CPF, ou tiver pontuação. `infra/api.env.example` com o formato da chave.
- **Testes ao fim do dia:** API 1589, api-client 260, web 1968.

**Ao retomar:**
1. **O Pix de verdade é o da `jesus-barber`, antes de 15/11, 14:43 UTC** (11:43 de Brasília).
   - No extrato, conferir o valor e o identificador (fecha o (d): o que o extrato de quem recebe mostra).
   - Depois, "Achei o Pix" no Suporte.
2. **`barbearia-teste`:** o período termina 16/11, 13:18 UTC, sem Stripe. Se ela precisar seguir paga, mudar a data por SQL.
3. **PR 5**, a diferença de profissional no meio do período: confirmar com o dono se é **proporcional** ao começar. Canvas antes.
4. **Home nova, pendências pequenas:** status real no lugar do "14:40" fixo (`apps/web/src/site/TopoDaHome.tsx`); `llms.txt`; reservar o slug `home` (`packages/formato/src/slug.ts`) depois de conferir o banco; reler o contador por volta de 12/12.
5. Os da lista de 06/11: testes reais opcionais, onda D, G3, a primeira conta real da InfinitePay, o standby do marco 4 e do Asaas.
   - **24/11:** olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

**Gotchas de 14/11:**
- **Conferir variáveis sem mostrar o valor:** `docker compose exec api printenv | grep '^PIX_' | sed -E 's/^([A-Z_]+)=$/\1 = VAZIA/; s/^([A-Z_]+)=.+$/\1 = preenchida/'`.
- **SQL na VM:** `docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -c "…"'`, aspas simples do SQL como `'\''`.
- **Assinatura sem Stripe** (`stripe_subscription_id` nulo) pode mudar por SQL sem risco; **com Stripe, nunca**: o webhook regrava, e o cartão segue cobrando. Cancelar na Stripe.

## RETOMAR AQUI (2026-11-13, noite — Pix PRs 3 e 4 no ar, falta testar) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `b817d99`, #344). Nada aberto.
- **Produção = `main` até o #344**, deploy do dono em 13/11, à noite:
  - **conferido por curl:** `/health` 200; as rotas do Pix pedem login (401 sem token); o perfil da `jesus-barber` responde 200;
  - **não conferido** (precisa de login): se a migration `20261113220000_pix_avisado_em` entrou e se as `PIX_*` estão ligadas. O teste de 14/11 mostra.
- **13/11, noite: Pix do BarChop, PRs 3 e 4** (plano `.claude/plans/pix-do-barchop.plan.md`, com "Feito" e os desvios de cada um):
  - **#343, PR 3: o Suporte confere o Pix.**
    - **Fila:** Pedidos mostra os Pix antes das trocas de link, e a aba conta os abertos.
    - **Cartão de cada Pix:**
      - valor e identificador, pra procurar no extrato;
      - plano, período e dono;
      - "Antes": pra onde a recusa volta. Vem do campo novo `antes` de `GET /suporte/pix`.
    - **Decisão:** "Achei o Pix" confirma; "Não achei" pede uma resposta, que já vem sugerida.
    - **Anual:** o período leva o ano, no Suporte e em Faturas (`pontasDoPeriodo`).
  - **#344, PR 4: avisos e vencimento**, só na API.
    - **Trabalho diário `pix-do-barchop`**, às 8h de São Paulo:
      - **aviso de renovar:** no sino e por e-mail, no dia que Faturas promete (fim − 5 dias, em dias de São Paulo), uma vez só (`avisado_em`);
      - **vencido:** a assinatura vai pro Grátis, sem apagar a forma nem o fim.
    - **Suporte:** confirmar avisa o dono no sino. Recusar avisa no sino ("A resposta está em Faturas") e por e-mail, com a resposta inteira.
- **QR de exemplo:** o dono escaneou no banco dele e o app respondeu "chave não encontrada". Ou seja, o BR Code foi lido certo.
- **Testes ao fim do dia:** API 1583, api-client 260, web 1968.

**Ao retomar (14/11):**
1. **O dono testa o Pix em produção, sem pagar nada**, na `barbearia-teste`:
   1. **Faturas → Pix:** o QR e o nome do recebedor aparecem.
      - Se o Pix ficar "Em breve", as `PIX_*` não foram lidas: conferir o `api.env` e reiniciar a API.
      - Se der erro ao abrir, a migration não entrou: rodar `migrate deploy`.
      - Se aparecer que a assinatura está no cartão, a `barbearia-teste` paga pela Stripe e o Pix fica bloqueado de propósito: usar um cadastro novo de teste.
   2. **Escanear o QR no banco, sem confirmar:** o banco mostra o nome e o valor antes de pagar. Um Pix pra mesma conta pode ser recusado pelo banco.
   3. **"Já paguei" → Suporte "Não achei":**
      - Faturas mostra a resposta;
      - o sino traz "Pix não encontrado";
      - o e-mail chega ao dono.
2. **O Pix de verdade é o da `jesus-barber`, antes de 15/11, 14:43 UTC.**
   - No extrato, conferir o valor e o identificador. Isso fecha o (d), o que o extrato de quem recebe mostra.
   - Depois, "Achei o Pix" no Suporte.
3. **PR 5**, a diferença de profissional no meio do período: confirmar com o dono se é **proporcional** ao começar. Canvas antes.
4. **Home nova, pendências pequenas** (conferidas em 13/11: nenhuma feita):
   - status real no lugar do "14:40" fixo (`apps/web/src/site/TopoDaHome.tsx`);
   - `llms.txt`;
   - reservar o slug `home` em `packages/formato/src/slug.ts`, depois de conferir no banco que nenhuma barbearia o usa;
   - reler o contador por volta de 12/12.
5. As "41 branches locais antigas" eram do outro computador: nesta máquina só existe a `main`.
6. Os da lista de 06/11: testes reais opcionais, onda D, G3, a primeira conta real da InfinitePay, o standby do marco 4 e do Asaas.
   - **24/11:** olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

**Ambiente local (13/11):**
- **Cliente do Prisma velho:** se o tsc acusar campo que não existe (ex. `contagemDoSite`), rodar `pnpm --filter @barchop/database exec prisma generate`.
- **Conferir o Pix local:**
  1. Subir a semente com `PIX_*` de exemplo (`PIX_CHAVE=pix@exemplo.com`…) e `SENHA_DO_SUPORTE` gerada no scratchpad.
  2. Fazer o "Já paguei" por curl com o token do dono.
  3. Pôr o token do suporte no navegador com `evaluate_script` + `sourcePath`, num script do scratchpad, sem imprimir o token.
- **`Notificacao.texto` é `VarChar(500)`:** um texto montado com a entrada de alguém precisa caber nisso.

## RETOMAR AQUI (2026-11-13, fim do dia — home nova completa, marcos 4 a 6 no ar) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `2b4e444`, #341). Nada aberto. No GitHub só existe a `main`.
- **Produção = `main` até o #340**, deploy do dono conferido em 13/11. Os #341 e este são só docs.
- **PRD da home nova COMPLETO** (`.claude/prds/home-nova.prd.md`, marcos 1 a 6):
  - **Marco 4, #338:** seções no estilo novo.
  - **Marco 5, #339:** abertura da navalha (plano `.claude/plans/home-nova-abertura.plan.md`):
    - toca só na 1ª visita da sessão;
    - pulável por botão, tecla, roda do mouse e toque;
    - fica de fora com reduzir movimento, com hash na URL ou ao voltar pelo histórico.
  - **Marco 6, #340 + #341:** medido e no ar (plano `.claude/plans/home-nova-medido.plan.md`):
    - as fontes do site (Clash e Inter) perderam o `preload`: elas disputavam a 4G com a imagem da cadeira;
    - o celular ganhou a `cadeira-celular-960`.
- **Resultado em produção:**
  - LCP com limitação real **2,21 s** (era ~2,97 s), CLS 0, acessibilidade 96–100;
  - telas baixas, reduzir movimento e o crédito da cadeira conferidos.
- **Decisão do dono (13/11):** a meta de LCP vale no Lighthouse com `--throttling-method=devtools`, mediana de 5.
  - O simulado (Lantern/PageSpeed) fica só como referência: 2,82 s em produção.
  - Ele soma o JS do React/Next antes da 1ª pintura; até `/privacidade`, só texto, dá 3,2 s nele.
- **Contador (aba Números):**
  - 12/11: 4 visitas da home;
  - 13/11: 40, das quais cerca de 25 são medições do marco 6;
  - **0 cadastros**.
- **Como medir:** `npx -y lighthouse@12 URL --form-factor=mobile --throttling-method=devtools --output=json --output-path=...`. O `lighthouse_audit` do MCP não roda a categoria de desempenho.

**Ao retomar (só quando o dono pedir):**
1. **Pix do BarChop, URGENTE:** o teste da `jesus-barber` acaba em **15/11, 14:43 UTC**, e o dono não quer estender. Falta:
   - PR 3 (Suporte confere o Pix);
   - PR 4 (avisos e vencimento);
   - preencher as `PIX_*` em produção;
   - o Pix de R$ 1,00 de teste, que também fecha o (d), o que o extrato de quem recebe mostra.

   Depois, PR 5 (confirmar com o dono a diferença **proporcional** ao começar). Plano: `.claude/plans/pix-do-barchop.plan.md`; contexto no RETOMAR AQUI de 09/11, abaixo.
2. **Home nova, pendências pequenas** (sem PRD aberto):
   - reler o contador com 30 dias de home nova (~12/12);
   - status real em vez do exemplo fixo "14:40" (pergunta aberta no PRD);
   - `llms.txt`, a única auditoria do Lighthouse que falha;
   - reservar o slug `home` só depois de conferir no banco que nenhuma barbearia o usa;
   - se o LCP simulado do PageSpeed importar um dia (busca/SEO): fazer o topo pintar antes do JS do Next, uma reforma grande.
3. **41 branches locais antigas** nesta máquina (`onda-0`, `onda-1*`, `painel-v2-*`, `docs-*`, `stripe-na-cobranca`…): apagar só com autorização.
4. Os da lista de 06/11: testes reais opcionais em produção, onda D (marketing), G3, a primeira conta real da InfinitePay, o standby do marco 4 e do Asaas.
   - **24/11:** olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

**Ambiente local:**
- Build de produção local:
  - `NEXT_PUBLIC_URL_DO_SITE=http://localhost:3100 pnpm exec next build`;
  - copiar `public` e `.next/static` pra `.next/standalone/apps/web/`;
  - `PORT=3100 HOSTNAME=localhost node server.js`.

  O HTML pré-renderizado da home (`.next/standalone/apps/web/.next/server/app/index.html`) dá pra editar pra testar variantes sem rebuild, reiniciando o servidor (ele guarda a página em memória).
- Servidor do Next em segundo plano: TaskStop não mata o Node. Liberar a porta com `taskkill` pelo PID do `netstat -ano` (no Windows em português, o estado é "OUVINDO").
- "Reduzir movimento": o Chrome do MCP chrome-devtools às vezes vem com a preferência ligada, às vezes não. Conferir com `matchMedia` antes de concluir algo.
- Branches antigas só se apagam com autorização do dono.

## RETOMAR AQUI (2026-11-12, noite — home nova com a cadeira 3D no ar) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `588babd`, #337). Nada aberto.
- **Produção = `main` até o #337**, deploy do dono conferido em 12/11, à noite:
  - home com a imagem da cadeira e o 3D (`/assets/home/*` 200, `cadeira.glb` 372 kB);
  - console da home limpo;
  - `POST /site/visita` 204: a contagem de visitas funciona.
- **12/11, noite, home nova, marco 3 = #334** (plano `.claude/plans/home-nova-cadeira-viva.plan.md`, PRD com o marco 3 `complete`):
  - cadeira 3D (three.js) por cima da imagem parada; o topo fica preso, a rolagem gira e aproxima a cadeira e a dissolve na névoa até "Soa familiar?";
  - o cabeçalho clareia com a névoa, some ao descer e volta ao subir;
  - fica só a imagem com reduzir movimento, sem WebGL2, economia de dados, aparelho fraco ou 2G; quadros lentos ou contexto perdido devolvem a imagem.
  - Peso: 163 kB (three) + 372 kB (glb), só depois do `load`; JS inicial +1,7 kB.
  - LCP no celular: 1,2 s com cache; **2,98 s com cache frio**, por fontes e JS que já estavam no caminho (medir no marco 5).
  - Fonte: o protótipo `Documents/barchop-prototipo` não existe mais; o 3D veio do template "Pente Fino" (`Downloads/arquivos`), calibrado pela imagem parada.
- **Consertos de produção achados no deploy:**
  - **#335:** `barchop.com.br/home/*` virava 308 pra `home.barchop.com.br` (404), porque o proxy do tenant lia "home" como slug. A cadeira estava sem imagem em produção desde o #332. Os arquivos foram pra `public/assets/home/` (`assets` é reservado), o matcher deixa `assets/` de fora, e um teste confere que toda pasta de `public/` fica fora do proxy.
  - **#336:** o `infra/web.Dockerfile` não copiava o `public/` pra imagem. Junto, o `LinkDoSite` passou a usar `<a>` comum nos links pro `/painel`: o `<Link>` do Next pré-carregava por fetch, seguia o 308 pro `painel.` e o navegador barrava (CORS).
  - **#337:** `ORIGENS_PERMITIDAS` sem o domínio raiz (o coringa `*.` não cobre `barchop.com.br`) barrava o `POST /site/visita` da home. O dono corrigiu o `infra/api.env` da VM; os exemplos e um teste foram pro repo. **Visitas do #330 até 12/11 à noite não foram contadas**: a linha de base começa agora.
- **Lição:** conferir a web local como em produção: build com `NEXT_PUBLIC_URL_DO_SITE=https://barchop.com.br`, `Host: barchop.com.br` no curl, e o `.next/standalone/apps/web/server.js` com `public/` copiado (não há Docker nesta máquina).

**Ao retomar (só quando o dono pedir):**
1. **Pix do BarChop, urgente pelo prazo:** o teste da `jesus-barber` acaba em **15/11, 14:43 UTC**, e o dono não quer estender. Falta:
   - PR 3 (Suporte confere o Pix);
   - PR 4 (avisos e vencimento);
   - preencher as `PIX_*` em produção;
   - o Pix de R$ 1,00 de teste, que também fecha o (d), o que o extrato de quem recebe mostra.

   Depois, PR 5 (confirmar com o dono a diferença **proporcional** ao começar).
2. **Home nova, marco 4:** a abertura da navalha, só na 1ª visita da sessão. Plano via `ecc:plan`, esperar aprovação. Depois, o marco 5, medido em produção (inclui o LCP frio de 2,98 s).

   Em aberto:
   - status real em vez do exemplo fixo "14:40";
   - `llms.txt`, única auditoria do Lighthouse que falhou;
   - reservar o slug `home` só depois de conferir no banco que nenhuma barbearia o usa.
3. Branches já mergeadas que esperam autorização pra apagar: `home-nova-cadeira-viva`, `home-arquivos-fora-do-tenant`, `site-publico-e-links-do-painel`, `origens-com-o-site`, `pix-do-barchop-faturas` (e esta de docs).
4. Os da lista de 06/11: testes reais opcionais em produção, onda D (marketing), G3, a primeira conta real da InfinitePay, o standby do marco 4 e do Asaas.
   - **24/11:** olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

**Ambiente local:**
- O navegador desta máquina tem "reduzir movimento" ligado (Windows › Efeitos de animação desligado): a home fica só com a imagem. Pra ver o 3D, ligar a opção ou emular `prefers-reduced-motion: no-preference` no DevTools.
- Servidor do Next em segundo plano: TaskStop não mata o Node. Liberar a porta com `taskkill` pelo PID do `netstat -ano` (no Windows em português, o estado é "OUVINDO").
- Branches antigas só se apagam com autorização do dono.

## RETOMAR AQUI (2026-11-12, fim do dia — logo nova e home nova, marcos 1 e 2) — histórico

**Estado:**
- **`main` = merge deste PR de docs** (antes `6bd3b3c`, #332). Nada aberto.
- **Produção:** não conferida desde 09/11 (`caf74c6`). O deploy dos merges abaixo é com o dono.
  - A migration nova é a `20261112160000_contagem_do_site` (só acrescenta), do #330: rodar `prisma migrate deploy`, senão o contador de visitas da home falha.
- **10/11, Pix do BarChop, PR 2 = #327 mergeado:** Faturas com Pix (pagar, aguardando, renovar, vencido).
  - Respostas do dono:
    - (a) Pix de renovação com outro plano, ciclo ou profissionais **vale na hora**;
    - (b) **não estender o teste da `jesus-barber`** (acaba **15/11, 14:43 UTC**): PRs 2–4 no ar e o Pix de R$ 1,00 de teste antes disso.
  - Detalhes no `pix-do-barchop.plan.md`.
- **12/11, logo "Navalha em B"** (escolhida no canvas "Logos do BarChop", variação C, lâmina aberta 11°):
  - #328: `pnpm marca` gera `app/icon.svg`, `apple-icon.png` e os ícones do Expo, e põe a `MarcaDoBarChop` nas telas de entrada;
  - #329: ícone no cabeçalho e no rodapé do site.
- **12/11, home nova** (PRD `.claude/prds/home-nova.prd.md`, 5 marcos; protótipo em `Documents/barchop-prototipo`):
  - **Marco 1, linha de base:**
    - #330: tabela `contagem_do_site`, `POST /site/visita` (uma vez por sessão), signup com `origem: "home"`, links do corpo da home com `?origem=home`;
    - #331: `GET /suporte/numeros` + aba "Números" no Suporte.
  - **Marco 2, a troca da home** (o dono decidiu não esperar a linha de base):
    - **#332:** topo escuro parado do protótipo (`TopoDaHome`), com a imagem da cadeira (`pnpm foto-da-cadeira`, `public/home/`);
    - `CabecalhoDaHome`, escuro que clareia; as outras páginas no grupo `app/(marketing)/(paginas)/` com o cabeçalho de sempre;
    - crédito CC BY 4.0 da cadeira.
    - Lighthouse mobile com acessibilidade 100; LCP 1,3 s e CLS 0 no trace de celular.
  - PRD com marcos 1 e 2 `complete`.

**Ao retomar (só quando o dono pedir):**
1. **Pix do BarChop, urgente pelo prazo:** o teste da `jesus-barber` acaba em **15/11, 14:43 UTC**, e o dono não quer estender. Falta:
   - PR 3 (Suporte confere o Pix);
   - PR 4 (avisos e vencimento);
   - preencher as `PIX_*` em produção;
   - o Pix de R$ 1,00 de teste, que também fecha o (d), o que o extrato de quem recebe mostra.

   Depois, PR 5 (confirmar com o dono a diferença **proporcional** ao começar).
2. **Home nova, marco 3** (cadeira 3D por cima da imagem parada, rolagem que gira e aproxima e dissolve em névoa, cabeçalho que some ao descer, aparelho fraco ou sem WebGL fica na imagem, reduzir movimento): plano via `ecc:plan`, esperar aprovação. Depois:
   - marco 4, abertura da navalha só na 1ª visita da sessão;
   - marco 5, medido em produção.

   Em aberto:
   - status real em vez do exemplo fixo "14:40";
   - `llms.txt`, única auditoria do Lighthouse que falhou.
3. Os da lista de 06/11: testes reais opcionais em produção, onda D (marketing), G3, a primeira conta real da InfinitePay, o standby do marco 4 e do Asaas.
   - **24/11:** olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

**Ambiente local:**
- O protótipo da home roda com `npx vite --port 4318` em `Documents/barchop-prototipo`; `window.__bc.cena` expõe a cena 3D.
- Servidor do Next em segundo plano: TaskStop não mata o Node. Liberar a porta com `taskkill` pelo PID do `netstat`.
- Branches antigas só se apagam com autorização do dono.

## RETOMAR AQUI (2026-11-09, fim do dia — Pix do BarChop, PR 1 no ar) — histórico

**Contexto:** passo 5 dos pedidos do barbeiro da `jesus-barber` (ver o RETOMAR AQUI de 08/11, abaixo): pagar o BarChop por Pix, conferido pelo Suporte. Plano `.claude/plans/pix-do-barchop.plan.md` (5 PRs), canvas "Pix do BarChop" aprovado em 08/11.

**Estado:**
- **`main` = merge deste PR de docs** (antes `caf74c6`, #325). Nada aberto. **Produção = `caf74c6`** (deploy do dono em 09/11, conferido por curl: `/health` 200; `/suporte/pix`, `/barbearias/me/assinatura/pix` e `/suporte/pix/:id/recusar` sem token 401, e rota inexistente do suporte 404; perfil e `proximos-horarios` da `jesus-barber` 200, lendo a coluna nova `assinatura.forma`).
- **Decisões do dono em 09/11 ("OK para as 4"):** 409 cartão×Pix nos dois sentidos; `PIX_*` vazias em produção até os PRs 2–4 no ar, depois Pix de R$ 1,00 de teste; PR 5 com a diferença **proporcional** (o "OK" respondeu uma pergunta "proporcional ou só na renovação": confirmar ao começar o PR 5).
- **(d) extrato, ainda em aberto:** o dono mandou o comprovante de um Pix *enviado*, que não mostra o lado de quem recebe. O manual do Bacen (2.6.2) diz que o banco de quem paga repassa o txid (62/05) ao recebedor. Fecha no Pix de R$ 1,00, olhando o extrato de quem recebe; o destaque do cartão do Suporte se decide no PR 3.
- **PR 1 = #325, mergeado e no ar** (sem mudança visível):
  - `@barchop/formato`: `brCodeDoPix` (CRC conferido com o exemplo do manual do Bacen, `…63041D3D`), `chaveMascarada`, `inicioDoDiaEmSaoPaulo`, `fimDoPeriodoDoPix` (31/01 → fim de fevereiro); `planoEfetivo` com `forma` e `periodoTerminaEm` (Pix vencido cai no Grátis na hora; cartão não).
  - migration `20261109120000_pix_do_barchop` (só acrescenta): `assinatura.forma` (`cartao` | `pix`) e `pagamento_pix` com o retrato de antes; um aguardando por barbearia; identificador único só entre os aguardando.
  - API: cotação (`GET /barbearias/me/assinatura/pix`), "Já paguei" (`POST`, vale na hora), "Ainda não paguei" (`/:id/desfazer`), fila do Suporte (`GET /suporte/pix`, `/:id/confirmar`, `/:id/recusar`). Resumo da assinatura com `forma` e `pix { aguardando, ultimaRecusa }`. Webhook da Stripe: com Pix, só cartão que chega `ativa` assume. Recusa/desfazer só voltam ao retrato se a assinatura ainda é este Pix.
  - api-client e dublê (`pixLigado: true` na semente liga o Pix).
- **Suítes no fim do dia:** API 1546, api-client 258, formato 281, web 1787; type-check do repo, lint e build da API limpos.

**Ao retomar (só quando o dono pedir):**
1. **Duas respostas do dono antes do PR 2:**
   - (a) Pix de renovação com outro plano, ciclo ou número de profissionais **vale na hora** (proposta) ou a tela só deixa renovar no mesmo plano?
   - (b) **O teste da `jesus-barber` acaba em 15/11** (2026-11-15 14:43 UTC). O Pix não fica no ar a tempo (PRs 2–4 + Pix de teste): estender o teste de novo, ou o barbeiro assina no cartão?
2. **PR 2 do Pix: web Faturas** (canvas Pix-Pagar, Pix-Aguardando, Pix-Renovar), com o `GET …/faturas` listando os pagamentos Pix. Depois PR 3 (Suporte), PR 4 (avisos e vencimento), PR 5 (diferença de profissional).
3. Os da lista de 06/11: testes reais opcionais em produção, onda D (marketing), G3, a primeira conta real da InfinitePay, o standby do marco 4 e do Asaas; **24/11** olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

**Ambiente local:** banco `gr_barber_test` já com a migration do Pix. Ao conferir no navegador, subir a semente de novo (com `SENHA_DO_SUPORTE`). Branch `pix-do-barchop-api` ainda não apagada (local e remota; só com autorização do dono). As branches de 08/11 já foram apagadas.

## RETOMAR AQUI (2026-11-08, fim do dia — pedidos do barbeiro da `jesus-barber`, passos 1 a 4 no ar, Pix planejado) — histórico

**Contexto:** em 08/11 o dono trouxe os pedidos do barbeiro que usa o BarChop de verdade em produção (`jesus-barber`, JESUS BARBER; a outra barbearia de produção é a `barbearia-teste`). Ordem combinada: 1 teste +7 dias → 2 Pix dos planos dos clientes → 3 encaixe e horário quebrado → 4 várias pausas → 5 pagar o BarChop por Pix, conferido pelo Suporte.

**Estado:**
- **`main` = merge deste PR de docs** (antes `9f205af`, #323). Nada aberto. **Produção = `9f205af`** (deploy do dono em 08/11, conferido: `/health` 200 e `/barbearias/jesus-barber/proximos-horarios` 200 lendo a jornada nova).
- **Passo 1 feito:** o teste da `jesus-barber` foi estendido até **2026-11-15 14:43 UTC** (`now() + 7 days` no psql da VM, conferido por SELECT). #315: o "uso no teste" conta desde o cadastro quando o teste foi estendido.
- **Passo 2 feito, #316:** "Recebi" adiantado no balcão guarda o próximo ciclo em `pagoAte` (um só à frente; `ja_pago_adiantado`; o teste vai até o fim; a InfinitePay segue recusando com `ciclo_em_dia`). Sem canvas (decisão do dono).
- **Passo 3 feito**, plano `.claude/plans/encaixe-e-horario-quebrado.plan.md`, canvas "Agenda: encaixe e horário quebrado":
  - #317: regra "oferecer logo depois do anterior" no link, com migration.
  - #318: outro horário no painel, a qualquer minuto.
  - #319: encaixe, com duração ajustada (`duracaoMinutos`, derivado, sem coluna). Remarcar pelo cliente usa a duração do serviço.
  - #320: na agenda, etiqueta Encaixe, linha Livre/Encaixar, pausa na lista e linha no Detalhe.
- **Passo 4 feito**, plano `.claude/plans/varias-pausas.plan.md`, canvas "Várias pausas", em expand/contract:
  - #321 expandir: tabela `pausa_da_jornada`, com EXCLUDE pra duas pausas do mesmo dia não se cruzarem.
  - #322 web: várias pausas na jornada, na grade e na lista; "Pausas de sempre" vira lista; aviso da pausa fora do horário.
  - #323 contrair: as colunas `pausa_inicio`/`pausa_fim` e o CHECK `jornada_pausa_inteira` saíram (migration `20261108190000_sem_pausa_unica`). O corpo com campo antigo dá 422 `recarregue_a_pagina`. **A API não volta pra imagem anterior** sem uma migration que recrie as colunas (SQL comentado na migration).
  - Em produção, as 8 pausas antigas estão na tabela nova.
- **Suítes no fim do dia:** API 1515, api-client 251, web 1787; tsc e lint limpos.
- **Passo 5, só desenho e plano:** canvas "Pix do BarChop" (11 pranchas `Pix-*`, escuro e claro), **aprovado** pelo dono em 08/11. Plano `.claude/plans/pix-do-barchop.plan.md`, com 5 PRs:
  1. banco, formato e API;
  2. web: Faturas com Pix;
  3. web: Suporte confere o Pix;
  4. cron de aviso 5 dias antes e de vencimento;
  5. Pix da diferença de profissional.
  - Decisões do dono:
    - QR e copia e cola com o valor exato, na chave do BarChop;
    - "Já paguei" vira pedido na fila do Suporte, sem comprovante;
    - o plano vale na hora, marcado "Aguardando conferência", e a recusa volta ao que era antes;
    - aviso 5 dias antes; sem pagar, cai no Grátis sem apagar nada;
    - as 6 propostas da nota laranja do canvas foram adotadas com o "Aprovado".

**Ao retomar (só quando o dono pedir):**
1. **Antes do PR 1 do Pix, o ok do dono** em:
   - (a) cartão vivo bloqueia Pix e Pix vigente bloqueia cartão (409 nos dois sentidos);
   - (b) `PIX_CHAVE`, `PIX_NOME_DO_RECEBEDOR`, `PIX_CIDADE_DO_RECEBEDOR` e `PIX_SEGREDO_DO_IDENTIFICADOR` em `infra/api.env`, **vazias em produção até os PRs 2, 3 e 4 estarem no ar**, e depois um Pix de R$ 1,00 de teste;
   - (c) PR 5: Pix da diferença proporcional, ou o número novo só vale na renovação;
   - (d) **em aberto:** o que o extrato do banco do dono mostra num Pix recebido (nome, identificador ou só valor e hora).
   - Achados que já estão no plano: o webhook da Stripe atrasado não pode derrubar o Pix (a guarda de hoje deixaria); o identificador é estável (HMAC); pagar o Essencial no meio do teste tira o Completo na hora (como no cartão, `trialing` → `ativa`).
2. **O teste da `jesus-barber` acaba em 15/11.** Se o Pix não estiver no ar até lá, perguntar ao dono se estende de novo ou se o barbeiro assina no cartão.
3. Os da lista de 06/11, abaixo: testes reais opcionais em produção, onda D (marketing), G3, a primeira conta real da InfinitePay, o standby do marco 4 e do Asaas; **24/11** olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

**Ambiente local:** a semente de conferência roda no banco `gr_barber_test`, que já está sem as colunas da pausa única. Ao conferir no navegador, subir a semente de novo (com `SENHA_DO_SUPORTE` pra entrar no Suporte). Branches antigas ainda não apagadas: `logo-depois-do-anterior`, `outro-horario-no-painel`, `encaixe`, `encaixe-na-agenda`, `varias-pausas-api`, `varias-pausas-web`, `varias-pausas-contrair` (só com autorização do dono).

## RETOMAR AQUI (2026-11-06, fim do dia — conta do cliente e link do horário no ar) — histórico

**Estado:**
- **Depois da onda C, quatro PRs mesclados e no ar** (deploy do dono em 06/11, conferido por curl no código publicado; `main` = merge deste PR de docs, antes `606bc9b`). Nada aberto; só a `main`.
  - **#310** link do horário no Confirmado. O cliente sem conta vê o cartão "Pra cancelar ou confirmar depois", com 5 instruções, o botão de mandar o link pro próprio WhatsApp e o de copiar, e o Concluir travado 5 s. O cartão fica salvo na aba até o Concluir. O link também vai no .ics, e a API devolve `linkDoHorario`, que é null sem `URL_DAS_BARBEARIAS`/`URL_DO_PAINEL`. Plano: `.claude/plans/link-do-horario.plan.md`.
  - **#311** a Minha conta pergunta antes de cancelar ("Cancelar este horário? Ele fica livre pra outra pessoa.").
  - **#312** o Confirmado sem conta em duas colunas a partir de 900px, com o cartão do link fixo à direita. A contagem do Concluir só começa com o botão à vista. O dono testou em produção.
  - **#313** criar conta do cliente e juntar os horários do telefone (A + B + C). Plano: `.claude/plans/criar-conta-do-cliente.plan.md`. Canvas: "Página pública", fileira "criar conta e juntar os horários do telefone".
    - **Entrar:** "Esqueci minha senha" junto da senha, e "Primeira vez aqui?" com o botão Criar conta. Recuperar senha virou tela própria.
    - **Tela nova CriarConta:** dados, depois código e senha, depois "Conta criada" ou "Esse telefone já tem histórico aqui".
    - **Confirmado sem conta:** "Prefere não guardar link?" leva a `/entrar?criar=1`, já preenchido.
    - **API:** a conta nova só fica com o cadastro do telefone com prova.
      - A: todos os horários foram marcados pela página com o e-mail provado.
      - B: o `tokenDaConta` (JWT `conta_do_agendamento`, 1 hora, só na aba, nunca o link do horário) e esse é o único horário do cadastro.
      - Fora disso, `telefone_ja_cadastrado`.
    - Conferido ponta a ponta contra a API local, nos casos A, B e C.
- **Suítes:** API 1471, api-client 242, web 1737.
- **Lição de deploy:** corpo de rota com `additionalProperties: false` e campo novo vindo da web → subir a API antes da web (ou junto). Dizer isso no PR.
- **Limite conhecido, que já existia antes:** o telefone nunca é provado, então quem cria conta primeiro com um número fica com os próximos agendamentos dele. Isso some quando o código passar a sair pelo WhatsApp.
- A conferência em produção da onda C (Faturas pagas, Pagamento não concluído, cartaz) foi encerrada: código publicado conferido por curl, e o dono dispensou a visual.

**Ao retomar (só quando o dono pedir):**
1. **Opcional, testes reais em produção** na `barbearia-teste`:
   - agendar sem conta, abrir o link do horário e cancelar (prova que a API de produção gera o `linkDoHorario`);
   - agendar sem conta com um e-mail real, tocar em Criar conta e ver "Conta criada" com o horário.
2. **Onda D** (marketing: início, preços, grátis, termos, privacidade): conferência da tela atual → desenho no Claude Design → "aprovado" → plano → um PR por vez.
3. **G3** (GR Barber em produção com `lembrete_ativo = false`): adiado até o dono pedir.
4. **A primeira conta real da InfinitePay**: olhar o log do conector (seção de 31/10 à noite).
5. **Standby desde 30/10**: marco 4 (relatórios) e o aviso da chave do Asaas parada. **Em 24/11**, olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

## RETOMAR AQUI (2026-11-06, fim — onda C do redesenho concluída) — histórico

**Estado:**
- **Onda C ("Conta, ajuda e suporte") inteira mesclada e no ar** (deploy do dono em 06/11; `main` = merge do #308, `8cf5aba`). Desenho aprovado no canvas https://claude.ai/artifact/LpMm9AAYAVzsQXsZB1w7Xb, página "Conta, ajuda e suporte" (prefixo `Cnt-`). Plano: `.claude/plans/redesenho-conta.plan.md`, com uma nota "Feito" em cada PR (desvios da prancha registrados lá e no corpo de cada PR).
  - #301 entradas: o formato único `TelaDeEntrada` (barra "BarChop" no topo, título em cima, formulário embaixo; no computador, a metade escura com a marca) em Entrar, Recuperar a senha, Convite e Entrar no suporte;
  - #302 cadastro do dono no mesmo formato, com o endereço do link escrito sem o "https://" (`enderecoSemProtocolo`);
  - #303 Faturas para assinar: a trilha Plano → Pagamento → Acesso liberado em 3 colunas, sem selo no título (o apoio diz até quando vai o teste ou que a barbearia está no Grátis), títulos sem caixa alta, "Continuar com o X" sem o preço. "Assinar o X · R$ 0,00 hoje" fica com o preço, por decisão do dono. Dentro de Faturas, a faixa da assinatura mantém o recado e tira o link;
  - #304 Faturas com plano: o selo Em dia / Pagamento pendente no cartão do plano, "Atualizar o cartão" em atraso (o mesmo Portal), as cobranças em lista no lugar da tabela; o retorno do Checkout cancelado virou "Pagamento não concluído", com "Tentar de novo";
  - #305 Central de ajuda: assuntos em título normal, cada pergunta um botão com `aria-expanded`;
  - #306 cartaz: barra "← Voltar ao painel" / "Sai numa folha A4" (some na impressão), o endereço sem https quebrando no ponto e nunca no hífen do nome, a folha A4 com o cartão ocupando a página;
  - #307 suporte: a casca `CascaDoSuporte` (barra "BarChop · Suporte" com Sair e abas Pedidos / Avisos), o pedido com o link de hoje e o pedido num bloco, Motivo com rótulo, Aprovar / Recusar lado a lado; nos avisos, "X de Y leram" num selo;
  - #308 ajustes: o `Botao` com altura mínima de 44px (todos os botões) e as abas do suporte alinhadas ao título no computador.
  - Suíte web: 1705 testes. Conferido a cada PR em 390 escuro, 360 claro e 1280 escuro.
- **A semente de conferência** (`apps/api/scripts/conferencia-visual.ts`), com a variável `SENHA_DO_SUPORTE`, cria o operador `suporte@exemplo.com`, um pedido de troca de link e um aviso publicado. A senha fica só na variável: nunca no repo, e a semente não a imprime.
- **Deploy da onda B conferido** em 06/11 (textos novos no código publicado da página pública).
- Branches das ondas B e C apagadas (autorização do dono): só a `main`.

**Ao retomar:**
1. **Conferir em produção** o que só passou por teste com dados de mentira: Faturas de uma barbearia com plano pago (o selo Em dia, a lista de cobranças), "Pagamento não concluído" (desistir no Checkout da Stripe) e o cartaz num Ctrl+P de verdade (a folha A4 foi conferida só por simulação).
2. **Onda D** (marketing: início, preços, grátis, termos, privacidade): conferência da tela atual → desenho no Claude Design → "aprovado" → plano → um PR por vez. Só quando o dono pedir.
3. **G3** (GR Barber em produção com `lembrete_ativo = false`): adiado até o dono pedir.
4. **A primeira conta real da InfinitePay**: olhar o log do conector (seção de 31/10 à noite).
5. Standby desde 30/10: marco 4 (relatórios) e o aviso da chave do Asaas parada. **Em 24/11**, olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

## RETOMAR AQUI (2026-11-06 — onda B do redesenho concluída) — histórico

**Estado:**
- **Onda B (o que o cliente vê) inteira mesclada** (`main` = merge do #299, `7a767c7`). Plano: `.claude/plans/redesenho-publico.plan.md`, com uma nota "Feito" em cada PR (desvios da prancha registrados lá e no corpo de cada PR).
  - #291 perfil e semente pública; #292 profissional; #293 dia e horário; #294 confirmar e confirmado (ver o RETOMAR AQUI de 05/11, abaixo);
  - #296 Entrar: título "Entrar" com apoio, "Primeira vez aqui, ou esqueceu a senha?" com "Receber um código no e-mail", "Pra agendar não precisa de conta" (volta ao passo de onde a pessoa veio; some no remarcar), "← Entrar com senha" no topo do modo código;
  - #297 Minha conta: títulos de seção em h2, bloco do dia (semana curta, número, mês) no amarelo claro, serviços em destaque com "Com Fulano · até HH:MM", Remarcar e Cancelar lado a lado no celular;
  - #298 Planos (só CSS): "Inclui a cada mês" em texto normal, a linha no pé do cartão, os números do "Como funciona" em círculo;
  - #299 Lembrete: cartão com o bloco do dia, a data por extenso e o selo do estado, a pergunta antes do Confirmar, a caixa "Cancelar o horário?", "Marcar outro horário" depois de cancelar, WhatsApp no rodapé. O bloco do dia virou o componente `BlocoDoDia` (também na Minha conta).
  - Suíte web: 1684 testes. Conferido a cada PR em 390 escuro, 360 claro e 1280 escuro.
- **Ficou fora da onda** (pede API ou é recurso novo): o "Onde" no Lembrete (o lembrete não traz endereço) e o "Sair" na Minha conta.
- **A semente de conferência** (`apps/api/scripts/conferencia-visual.ts`) agora também tem um cliente que entra (`cliente@exemplo.com` / `senha-forte-123`, plano em dia, um horário marcado daqui a 2 dias e dois no histórico) e imprime um link de lembrete (24 h) desse horário.
- Branches da onda B apagadas (autorização do dono): só a `main`.

**Ao retomar:**
1. **Conferir o deploy da onda B** quando o dono subir: no código publicado da página pública, textos como "Sua escolha", "Mudar o profissional", "Te esperamos", "Receber um código no e-mail", "Pra agendar não precisa de conta", "Vai conseguir vir?" e "Marcar outro horário".
2. **Ondas C e D**: conferência da tela atual → desenho no Claude Design → "aprovado" → plano → um PR por vez. C é o resto do painel (faturas, cancelado, ajuda, cartaz, entrar, cadastro, convite, suporte); D é o marketing (início, preços, grátis, termos, privacidade).
3. **G3** (GR Barber em produção com `lembrete_ativo = false`): adiado até o dono pedir.
4. **A primeira conta real da InfinitePay**: olhar o log do conector (seção de 31/10 à noite).
5. Standby desde 30/10: marco 4 (relatórios) e o aviso da chave do Asaas parada. **Em 24/11**, olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

## RETOMAR AQUI (2026-11-05 — onda B do redesenho pela metade) — histórico

**Estado:**
- **Produção conferida = #287** (05/11): `api.barchop.com.br/health` 200 e, no código publicado das rotas do painel (`painel.barchop.com.br/painel/<rota>`), os textos novos da onda A ("Cadastrar", "De quem é este cliente", "Pausa de sempre", "Como o cliente vê", "Como o cliente paga"). Branches da onda A apagadas, com autorização do dono.
- **Design System do BarChop** criado no Claude Design (tokens, Inter, os 15 componentes da página pública compilados de `apps/web/src/componentes`) e instalado no canvas. O gerador mora em `barchop/scripts/design-system/` (#289), e escreve também o `tokens.css` (#290). A Clash Grotesk fica só citada: a licença proíbe subir o arquivo em ferramenta de terceiros.
- **Onda B (o que o cliente vê) desenhada e aprovada** (05/11, "Aprovado"): canvas https://claude.ai/artifact/LpMm9AAYAVzsQXsZB1w7Xb, página "Página pública" (10 pranchas × 2 temas, prefixo `Pub-`, versão `1793889414-5555`). Plano: `.claude/plans/redesenho-publico.plan.md`.
- **PRs 1 a 4 da onda B mesclados** (`main` = merge do #294, `d181ab3`):
  - #291 perfil (categoria em título normal com a contagem, títulos de seção do mesmo tamanho) e semente pública;
  - #292 passo do profissional (voltar, resumo da escolha, foto ou iniciais);
  - #293 passo do dia e horário (voltar que só volta ao profissional se esse passo existe, título "Dia e horário", resumo do pedido, o dia escolhido em h2);
  - #294 confirmar ("Mudar" em cada linha, total destacado) e confirmado (o dia numa frase, "Mapa" ao lado do endereço).
  - O passo dos serviços já batia com a prancha e saiu do plano. O toque segue avançando nos passos 2 e 3, sem o "Continuar" da prancha.
  - Suíte web: 1672 testes. Conferido a cada PR em 390 escuro, 360 claro e 1280 escuro.
- **A semente de conferência** (`apps/api/scripts/conferencia-visual.ts`) agora deixa a página pública inteira conferível: horário seg–sáb 09:00–23:30, endereço, WhatsApp, Instagram, comodidades, formas de pagamento, "Barba completa" e a vitrine de planos ligada.
- Branches da onda B apagadas (autorização do dono): só a `main`.

**Ao retomar:**
1. **PR 5 da onda B (Entrar): só quando o dono liberar** (05/11: "ainda não prossiga com o PR 5"). Depois, um por vez: PR 6 Minha conta, PR 7 Planos, PR 8 Lembrete.
2. **Conferir o deploy da onda B** quando o dono subir: na página pública, textos como "Sua escolha", "Dia e horário", "Mudar o profissional" e "Te esperamos".
3. **Ondas C e D**, depois da B: conferência da tela atual → desenho no Claude Design → "aprovado" → plano → um PR por vez.
4. **G3** (GR Barber em produção com `lembrete_ativo = false`): adiado até o dono pedir.
5. **A primeira conta real da InfinitePay**: olhar o log do conector (seção de 31/10 à noite).
6. Standby desde 30/10: marco 4 (relatórios) e o aviso da chave do Asaas parada. **Em 24/11**, olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

## RETOMAR AQUI (2026-11-02 — onda A do redesenho concluída) — histórico

**Estado:**
- **Onda A concluída**: os 8 PRs do plano `.claude/plans/redesenho-detalhes.plan.md`, #280 a #287, todos mesclados (`main` = merge do #287, `bc3514c`).
  - #280 detalhe do agendamento; #281 concluir e registrar pagamento em folha; #282 novo agendamento; #283 cliente e novo cliente; #284 membro (dados) e convidar; #285 jornada do membro; #286 serviço e novo serviço; #287 plano e novo plano.
  - As cinco decisões do canvas valem em todas: `Interruptor` no que liga e desliga, caixinha na escolha de itens; editar salva pela `BarraDeMudancas` (com o antes e o depois) e criar tem um botão só ("Cadastrar"), sem Cancelar; concluir em folha; categoria e dias da jornada em linha que abre folha; títulos de seção em h2.
  - Fora do canvas, aceito pelo dono nos PRs: selo "Inativo" no serviço e no plano; o valor da categoria some na linha abaixo de 480px; "Voltar" (histórico) no novo agendamento no lugar do "← Agenda"; link "Pagamentos online" sublinhado; textos novos da jornada.
  - Peças novas, reaproveitáveis: `Folha` (casca da folha de baixo, com `focoInicial`), `CampoDeImagem rotuloOculto`, `CabecalhoDaPagina acaoLargaNoCelular`. O `CadastroDePlano.module.css` compõe as classes do `CadastroDeServico.module.css`.
  - Conferido a cada PR em 390 escuro, 360 claro e 1280 escuro, com um salvar de verdade no banco de teste. Suíte web: 1665 testes.
- **Produção conferida = #278.** O deploy da onda A é do dono e ainda não foi conferido.
- **Branches da onda A não apagadas** (só com autorização do dono): `docs-retomar-onda-a`, `redesenho-detalhes-pr1-agendamento` a `redesenho-detalhes-pr8-plano`, locais e remotas.
- **Mudança de fluxo (02/11, pedido do dono):** a partir da onda B, o desenho é feito pelo próprio Claude Design, pelo fluxo do tipo Design (tela a tela, com o Design System do BarChop), e não mais por script gerador de pranchas.

**Ao retomar:**
1. **Conferir o deploy da onda A** quando o dono subir: `api.barchop.com.br/health` e, no código publicado das rotas, textos novos como "Como o cliente paga", "Cadastrar" e "Usar esta".
2. **Design System do BarChop**: criar como artefato do tipo Design System, a partir de `packages/design-tokens`, das fontes e dos componentes de `apps/web/src/componentes`, e instalar no canvas.
3. **Onda B** (o que o cliente vê: página da barbearia, agendar em 6 passos, entrar, minha conta, planos, lembrete; segue o tema da Aparência): conferência da tela atual → desenho no Claude Design → "aprovado" → plano → um PR por vez. Depois, ondas C e D.
4. **G3** (GR Barber em produção com `lembrete_ativo = false`): adiado até o dono pedir.
5. **A primeira conta real da InfinitePay**: olhar o log do conector (seção de 31/10 à noite).
6. Standby desde 30/10: marco 4 (relatórios) e o aviso da chave do Asaas parada. Em 24/11, olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

## RETOMAR AQUI (2026-11-01 noite — redesenho das telas restantes, onda A em andamento) — histórico

**Estado:**
- **Produção = #278**, conferida (seção de 01/11 tarde, abaixo). Configurações redesenhadas e no ar.
- **Pedido do dono (01/11 noite): redesenhar todas as telas que ainda não passaram pelo redesenho**, em 4 ondas, cada uma pelo canvas primeiro:
  - **A** detalhes e cadastros do painel (agendamento, novo agendamento, cliente, novo cliente, membro, serviço, plano) → **em andamento**;
  - **B** o que o cliente vê (página da barbearia, agendar em 6 passos, entrar, minha conta, planos, lembrete; segue o tema da Aparência);
  - **C** o resto do painel (faturas, cancelado, ajuda, cartaz, entrar, cadastro, convite, suporte ×3);
  - **D** o site de divulgação (início, preços, grátis, termos, privacidade).
- **Onda A desenhada e aprovada**: canvas https://claude.ai/artifact/LpMm9AAYAVzsQXsZB1w7Xb, página "Detalhes e cadastros" (11 pranchas × 2 temas, prefixo `Det-`, versão `1793577405-cf1e`). O dono aprovou com as cinco recomendações. Plano: `.claude/plans/redesenho-detalhes.plan.md` (8 PRs, decisões e achados).
- **PR 1 (Detalhe do agendamento) feito, só local**: branch `redesenho-detalhes-pr1-agendamento`, commit `dfaa390`, **sem push e sem PR**. Andamento numa linha (grid de 3 colunas), "Mudar horário" na lista de ações, ações secundárias em linhas no celular, sem o vão de 88px, títulos de seção como nas Configurações. 1651 testes verdes; conferido a 390 escuro, 360 claro e 1280 escuro. O commit também traz este plano e o RETOMAR AQUI antigo, que entraram na `main` por este PR de docs: ao retomar, rebasear a branch na `main` (os dois `.md` ficam com a versão da `main`).
- Fora do PR 1, de propósito: o cliente numa linha só com seta (hoje são dois links, nome e telefone) e o valor ao lado do botão preso no pé.

**Ao retomar:**
1. **PR 1 da onda A**: rebasear `redesenho-detalhes-pr1-agendamento` na `main`, rodar a suíte e perguntar ao dono "posso subir a branch e abrir o PR?". A branch só existe no computador onde foi feita.
2. **PRs 2 a 8 da onda A**, um por vez (plano): concluir em folha, novo agendamento, cliente, membro (dados), jornada, serviço, plano.
3. **Ondas B, C e D**: conferência da tela atual → pranchas no canvas (nova página) → "aprovado" → plano → PRs.
4. **G3** (GR Barber em produção com `lembrete_ativo = false`): adiado até o dono pedir.
5. **A primeira conta real da InfinitePay**: olhar o log do conector (seção de 31/10 à noite).
6. Standby desde 30/10: marco 4 (relatórios) e o aviso da chave do Asaas parada. Em 24/11, olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

## RETOMAR AQUI (2026-11-01 tarde — redesenho das Configurações concluído) — histórico

**Estado:**
- **Redesenho das Configurações no celular concluído:** plano `.claude/plans/redesenho-configuracoes.plan.md`, 9 PRs, #269 a #277, todos mesclados (`main` = merge do #277). Desenho aprovado antes no canvas do Claude Design (página "Configurações", 11 pranchas nos dois temas).
  - #269 peças comuns; #270 Índice; #271 Horários; #272 Regras; #273 Dados; #274 Aparência; #275 Comunicação, Notificações e Seu perfil; #276 Divisão; #277 Pagamentos online.
  - Peças novas, reaproveitáveis: `Interruptor` (`role="switch"`), `FolhaDeEscolha` (rádios + "Usar esta"), `FolhaDeAjuda` (folha só de leitura, mesmo CSS), `BarraDeMudancas` com `podeSalvar`, `SeletorEmPilulas preencher`.
  - Conferido a cada PR em 360, 390 e 1280px, nos dois temas.
- **A semente de conferência** (`apps/api/scripts/conferencia-visual.ts`) agora tem a conta da casa conectada no Asaas (modo teste, final 9876, sem chave de verdade: só pra ver a tela) e o "Corte mensal" só no balcão. Não usar o assinar online com ela.
- **Produção = #278** (deploy do dono em 01/11), conferida: `api.barchop.com.br/health` 200 e, no código publicado de cada rota das Configurações, os textos novos ("Como funciona na InfinitePay", "Não conectada", "Num corte de R$ 100", "Usar esta", "Pedir outro link", "Preencher a semana"). O painel mora em `painel.barchop.com.br` (`barchop.com.br/painel/...` dá 308 pra lá).
- Branches do redesenho apagadas (autorização do dono): só a `main`.

**Ao retomar:**
1. **Redesenho das telas restantes**, em 4 ondas (pedido do dono, 01/11 noite): A detalhes e cadastros do painel (plano `.claude/plans/redesenho-detalhes.plan.md`) → B o que o cliente vê → C o resto do painel → D o site de divulgação. Cada onda passa primeiro pelo canvas.
2. **G3** (a GR Barber em produção, com `lembrete_ativo = false`): segue adiado até o dono pedir.
3. **A primeira conta real da InfinitePay:** olhar o log do conector (seção de 31/10 à noite, abaixo).
4. Standby desde 30/10: marco 4 (relatórios) e o aviso da chave do Asaas parada. Em 24/11, olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

## RETOMAR AQUI (2026-11-01 — pendentes do redesenho no ar) — histórico

**Estado:**
- **Pendentes do redesenho resolvidos.** Primeiro foram desenhados no canvas do Claude Design (https://claude.ai/artifact/LpMm9AAYAVzsQXsZB1w7Xb, fileira "Pendentes (01/11)", nos dois temas), depois implementados. Regra do dono: redesenho passa primeiro pelo canvas.
  - #266: a aba Assinantes vira a lista do celular. Nome em cima; "Plano · de quem" e "Forma · ciclo" embaixo; situação e Recebi à direita.
  - #267: o título da Agenda mostra o mês abreviado ("Set") abaixo de 400px e o mês inteiro a partir de 400px. Medido a 390px, "Novembro" cortava. O `aria-label` continua com o mês inteiro.
  - O corte da lista do celular em 640px fica (decisão do dono). Os três estão registrados em `.claude/plans/redesenho-celular.plan.md`.
- **Produção = #267** (deploy do dono em 01/11), conferida por curl: `api.barchop.com.br/health` 200. O código publicado de `barchop.com.br` tem a regra `@media (max-width:399px)` do mês, o `linhasNoCelular` da lista de Assinantes, "Menu da agenda" e `listaNoCelular`. Isso cobre todo o redesenho, do #259 ao #267.
- A semente `apps/api/scripts/conferencia-visual.ts` ganhou o plano ativo "Corte mensal" com dois assinantes no balcão: um em atraso, outro em dia.
- Só a `main` existe (local e remota); nenhum PR de código aberto.

**Ao retomar:**
0. (Feito depois, na mesma tarde: redesenho das Configurações, #269–#277, seção acima.)
1. **G3** (a GR Barber em produção, com `lembrete_ativo = false`): segue adiado até o dono pedir.
2. **A primeira conta real da InfinitePay:** olhar o log do conector (seção de 31/10 à noite, abaixo).
3. Standby desde 30/10: marco 4 (relatórios) e o aviso da chave do Asaas parada. Em 24/11, olhar no sandbox do Asaas se o cartão guardado cobrou sozinho.

## RETOMAR AQUI (fim de 2026-10-31 — redesenho do celular concluído) — histórico

**Estado:**
- **Redesenho do painel no celular concluído:** plano `.claude/plans/redesenho-celular.plan.md`, 6 PRs, #259 a #264, todos mesclados (`main` = merge do #264). Guia de UI/UX em `barchop/docs/UI_UX_DESIGN_GUIDELINES.md` (#258); toda tela segue ele.
  - #259 peças comuns; #260 Hoje; #261 Agenda; #262 Caixa; #263 Serviços, Equipe e Folgas; #264 listas sem "Rótulo: valor" (`Linha.noCelular` na `Tabela`, lista até 640px).
  - Conferido no navegador: a 360px todas as rotas do painel cabem na largura da tela.
- **Deploy das telas novas: com o dono, não conferido.** A última produção conferida continua sendo o #256 (seção abaixo).
- Só a `main` existe (local e remota), sem PR de código aberto.
- O resto do estado de 31/10 (InfinitePay, Stripe, ambiente) segue valendo na seção abaixo.

**Ao retomar:**
1. **Pendentes do redesenho** (feito em 01/11: #266, #267, seção acima). Eram:
   - a lista de Assinantes (`ListaDeAssinantes`) continua no cartão "Rótulo: valor";
   - a 360px, o título da Agenda corta com "…" os meses longos (setembro, novembro, dezembro, fevereiro);
   - a lista do celular troca em 640px; de 641 a 900px (barra de baixo já visível), as quatro listas seguem na tabela larga.
2. **Conferir o deploy** das telas novas (feito em 01/11: produção = #267).
3. **G3** (a GR Barber em produção, com `lembrete_ativo = false`): segue adiado até o dono pedir.
4. **A primeira conta real da InfinitePay:** olhar o log do conector (seção abaixo).

## RETOMAR AQUI (noite de 2026-10-31 — InfinitePay nos planos no ar) — histórico

**Estado:**
- **Produção = o #256** (`2204eac`), deploy do dono em 31/10, com a migração `20261102120000_infinitepay_nos_planos` (API e web). Conferido por curl:
  - `/health` 200;
  - `POST /webhooks/infinitepay/<conexão desconhecida>` 200 com `{"recebido":true}`; com id inválido, 400;
  - Termos e Privacidade com a InfiniteTag e "Vigente desde 31 de outubro de 2026";
  - o código publicado do painel com "Como funciona na InfinitePay", "Mandar o link pelo WhatsApp", o aviso do mínimo no cadastro do plano e a novidade "Planos pela InfinitePay".
  - Nenhum PR de código aberto. As branches da InfinitePay foram apagadas (locais e remotas).
- **Marco 2 do PRD `pagamentos-online-stripe-infinitepay` feito:** plano `.claude/plans/pagamentos-online-infinitepay.plan.md`, #246 a #256 (as "Diferenças" no topo do plano valem mais que as tarefas), ADR-0013.
  - Quem vende cola a chave `inchk_` e a InfiniteTag. A InfinitePay não renova sozinha: a varredura diária (`ciclos-por-link`, 08:00 de São Paulo) cria o link 3 dias antes do vencimento e manda por e-mail; o painel manda o mesmo link pelo WhatsApp.
  - Sem pagamento: Em atraso no dia seguinte ao vencimento, e cancelada depois dos dias que quem vende escolhe (3 a 30, padrão 10). O "Recebi" vale na InfinitePay. Mínimo de R$ 1,00. Sem modo de teste.
- **Sem teste ponta a ponta** (decisão do dono em 31/10): a primeira conta real conectada é o teste. O conector registra no log o status e os nomes dos campos da resposta do criar link, sem valores; se a documentação não bater, o ajuste vem num PR pequeno.
- **Conhecidos** (nas Diferenças do plano): o caixa ainda diz "Renova em" na assinatura da InfinitePay; o link pago depois de fechado mostra "ainda não confirmamos" ao cliente, e quem vende recebe o sino do estorno.
- **Ambiente:** o `apps/api/.env.test` começa com BOM, e o `node --env-file` não lê o `DATABASE_URL` dele (cai no banco de desenvolvimento). Para rodar algo no banco de teste fora do vitest, ler os dois `.env` com o `dotenv` e recusar banco que não termine em `_test`.
- **Continua de 30/10:** marco 4 e o aviso da chave do Asaas parada em standby; G3 adiado; `barbearia-teste` fica no Completo à mão.

**Ao retomar:**
1. **Pendentes do redesenho:** feito na seção acima.
2. **G3** (a GR Barber em produção, com `lembrete_ativo = false`): segue adiado até o dono pedir.
3. **A primeira conta real da InfinitePay:** quando alguém conectar, olhar o log do conector e confirmar que a resposta do criar link bate.

## RETOMAR AQUI (2026-10-31 — Stripe nos planos no ar) — histórico

**Estado:**
- **Produção = o #244** (`5713322`), deploy do dono em 31/10 (API e web). Conferido por curl: `/health` 200, `/webhooks/stripe/<conexão>` no ar, vitrine com `pagamento`, Termos e Privacidade com "Vigente desde 31 de outubro de 2026", e o código publicado da web com as telas da Stripe e o texto do teste grátis. Nenhum PR aberto.
- **Marco 1 do PRD `pagamentos-online-stripe-infinitepay` feito:** plano `.claude/plans/pagamentos-online-stripe.plan.md`, #237 a #244 (as "Diferenças" no topo do plano valem mais que as tarefas), ADR-0012.
  - Quem vende escolhe Asaas ou Stripe em Pagamentos online (uma conta por vez), colando uma chave restrita `rk_` na Stripe. Sem Stripe Connect.
  - Na Stripe: só cartão, sem CPF, webhook criado pela API com o segredo cifrado na conexão.
- **Teste ponta a ponta da Stripe feito em produção em 31/10** (`barbearia-teste`, modo `teste`, desfeito no fim; detalhes na tarefa 9 do plano):
  - as permissões do guia bastaram e os nomes batem com o painel da Stripe;
  - o cartão `4242` passou na fatura: Ativa, Caixa na linha Online, acerto e sino;
  - cancelar pelo cliente e pelo painel cancelou também na Stripe; o plano com dias grátis nasceu Em teste;
  - o achado (o texto do teste grátis sem fatura) foi corrigido no #244.
- **Não foi visto pelo dono:** as telas da Stripe em 375 (o 1440 apareceu nos prints do teste).
- **Continua de 30/10:** marco 4 e o aviso da chave do Asaas parada em standby; G3 adiado; `barbearia-teste` fica no Completo à mão. O aviso "tarefas obrigatórias vencidas" no painel da Stripe é só do ambiente de teste da conta do BarChop; a de produção está limpa.

**Ao retomar:**
1. **Marco 2 do PRD (InfinitePay, link por ciclo):** ainda sem plano. Só começar quando o dono pedir (`/plan` a partir do PRD).
2. **Pendentes do redesenho:** levantar quais são e mostrar ao dono.
3. **G3** (a GR Barber em produção, com `lembrete_ativo = false`): segue adiado até o dono pedir.

## RETOMAR AQUI (2026-10-30 — a lista revista com o dono) — histórico

**Estado:**
- **Produção = o #235** (`4be9f8c`), igual à seção de 28/10 logo abaixo. Nenhum PR aberto. Esta atualização foi direto na `main`, com o aval do dono, e não muda nada no ar.
- **Decidido pelo dono em 30/10:**
  - **Aceite do marco 3 feito:** plano da casa, assinatura no balcão e o acerto do dia (casa e barbeiro) já estão cobertos em produção. O marco 3 está fechado.
  - **Caixa em produção:** funciona, não precisa de teste.
  - **Conectar a chave `$aact_prod_`** em Pagamentos online é tarefa do dono ou da GR, pela tela. Não é pendência de código.
  - **`barbearia-teste`:** fica online, pra testes (segue no Completo à mão).
  - **Standby:** o marco 4 (relatórios) e o aviso da chave do Asaas parada (sem uso por 3 meses é desabilitada). Só retomar quando o dono pedir.

**Ao retomar:**
1. **Pendentes do redesenho:** levantar quais são e mostrar ao dono.
2. **G3** (a GR Barber em produção, com `lembrete_ativo = false`): segue adiado até o dono pedir.

## RETOMAR AQUI (2026-10-28 — a marca "Corte pelo plano" na Minha conta) — histórico

**Estado:**
- **Produção = o #235** (`4be9f8c`), deploy do dono em 28/10 (API + web, sem migração). Conferido por curl: API `/health` 200 e o chunk da Minha conta com `peloPlano` e " pelo plano". A primeira tentativa deixou a web antiga no ar; com `docker compose up -d --build` foi. O campo da API pede login de cliente e não foi visto por curl. Este PR só atualiza este RETOMAR AQUI e não muda nada no ar. Nenhum PR de código aberto.
- **Feito em 28/10** (com "pode mergear" e deploy do dono):
  - **#235:** a marca "Corte pelo plano" no horário marcado da Minha conta, que tinha ficado de fora do #227. Campo `peloPlano` no `GET /clientes/me/agendamentos` (tipo `AgendamentoDoCliente`): os serviços que o plano vai cobrir. É uma previsão com a regra do balcão (`preverPeloPlano` em `@barchop/formato`, a mesma do `conferirOPlano`): assinatura ativa ou em teste, dia no ciclo, plano de barbeiro só com quem vende, usos do ciclo para os horários mais cedo (de todos os marcados de hoje em diante, não só os do filtro). Depois da renovação: no online, que renova sozinho, a marca segue nos ciclos seguintes com os usos zerados (decisão do dono, 28/10); no balcão fica sem marca, porque o próximo ciclo depende do "recebi". Histórico e marcado com data passada ficam sem marca. Cobertura parcial mostra só os cobertos. API + web, sem migração; a web nova lê o campo novo, então o deploy é API antes da web.
- **Feito em 27/10** (cada um com "pode mergear" e, os de web, deploy do dono conferido por curl):
  - **#230:** em Configurações › Pagamentos online, enquanto uma conta que dá pra conectar está sem conexão, o quadro "Como pegar a chave no Asaas" com 3 passos lado a lado (criar a conta, com o aviso da aprovação por documentos; gerar a chave em Integrações › Chaves de API, com link direto; colar aqui, porque o Asaas mostra a chave uma vez só). Links e prefixo seguem o modo aceito (asaas.com/`$aact_prod_` ou sandbox/`$aact_hmlg_`); some ao conectar. Só web.
  - **#231:** a frase do 422 `assinaturas_ativas` do desativar membro já estava certa na API desde o #219 ("nos planos que vende"); o "dele" sobrava só no dublê do api-client, alinhado (com o singular).
  - **#232:** a Minha conta e a vitrine `/[slug]/planos` leem a sessão por `useTemSessaoDoCliente` (`undefined` no servidor e na hidratação): servidor e navegador desenham o mesmo Carregando e some o aviso de hidratação do Next. Conferido: o HTML do servidor da Minha conta traz o Carregando. Só web.
  - **#233:** as perguntas abertas do #225, respondidas pelo dono. O passo 3 do "Como funciona" diz "No dia, você não paga o que o plano cobre. O resto é pago na hora." e o selo do teste grátis encurtou pra "7 dias grátis". Só web.
- **Feito em 26/10** (cada um com "pode mergear" e deploy do dono, conferido por curl):
  - **#225:** redesenho da vitrine pública `/[slug]/planos` (direção A do canvas do Claude Design https://claude.ai/artifact/A4dCEGDmaEMkFu1p4LsgkZ). Só web.
  - **#226:** plano com online marcado, mas sem a conta do Asaas de quem vende conectada, não some mais da vitrine. Mostra "Pagamento online indisponível" na página pública (no lugar do Assinar), um selo na lista de planos do painel e um aviso no cadastro do plano. Campo `onlineIndisponivel` em `PlanoDoPainel` e `PlanoDaVitrine`. API + web, sem migração.
  - **#227:** Minha conta redesenhada (direção A do canvas https://claude.ai/artifact/AJtR5NCvPG3vh3BzZ4tnGm). Título "Minha conta" com "Voltar pra barbearia" e "Agendar horário"; horários marcados em cartões (bloco do dia, hora, status, o que e com quem, Remarcar/Cancelar); histórico em linhas sem caixa; **Meu plano** numa coluna de 360px ao lado no desktop (embaixo dos marcados no celular), com situação ("Renova em …"), "Neste ciclo" com barras de uso ("sobram N de M"), Pagar, "Pago online/no balcão" e Cancelar assinatura; sem plano e com a vitrine ligada, o convite "Você não assina um plano" com "Ver os planos" (é pra cá que o "Já assina? Veja em Minha conta" da vitrine leva). O link da barra passou de "Meus agendamentos" pra "Minha conta". Só web.
  - **#228:** bug visto pelo dono em produção depois do #227. No desktop, um horário com os dois prazos vencidos (sem botões) punha o `AvisoDoPrazo` na coluna `auto` do cartão, que esmagava o resumo letra por letra. O aviso agora ocupa a linha inteira e perdeu a margem do `<p>`. Só CSS.
- O resto do estado (marco 3 no ar, `barbearia-teste` no Completo à mão, sandbox do Asaas) segue como na seção de 25/10 logo abaixo.

**Ao retomar:**
1. **Pagamento online em produção:** só funciona quando cada vendedor (a casa ou o profissional) conecta uma chave `$aact_prod_` em Pagamentos online (agora com o guia do #230). Até lá, os planos online aparecem como "Pagamento online indisponível".
2. **Aceite do marco 3** (plano `planos-de-assinatura`, Acceptance): a GR cria um plano da casa e um do Gustavo, um cliente assina cada um (um no balcão, um online) e o acerto do dia bate com a conta à mão.
3. **Chave do Asaas parada:** pela doc do Asaas, chave sem uso por 3 meses é desabilitada e em 6 meses expira (religa em Integrações › Chaves de API). Opcional: avisar o dono antes. Ofereci em 27/10, sem resposta.
4. O resto da lista de 21/10: testar o caixa em produção; marco 4 (relatórios); G3; decidir a `barbearia-teste` (hoje no Completo à mão); pendentes do redesenho.

## RETOMAR AQUI (noite de 2026-10-25 — marco 3 no ar e o webhook conferido em produção) — histórico

**Estado:**
- **`main` = este RETOMAR AQUI** (o código é o #223). **Produção = o #223**, deploy de 25/10 feito pelo dono. Nenhum PR de código aberto.
- **#222 (PR 12 do marco 3):** termos, privacidade, ajuda, novidades e documentos. **#223:** Configurações do profissional vira índice (Seu perfil e Pagamentos online, com a final da chave; a recepção segue direto no perfil) e o campo da chave de Pagamentos online deixa de sair da tela no celular (o campo de senha do `Campo` ganhou `width: 100%` e `min-width: 0`).
- **Teste ponta a ponta do webhook, feito em produção em 25/10** na `barbearia-teste`, com `PAGAMENTOS_ONLINE_MODO=teste` por algumas horas:
  - a chave do sandbox conectada pela tela (em "Sua conta"), o plano "Teste do webhook" (R$ 10, do Gustavo, só online) e a vitrine ligada;
  - um cliente assinou pela página, com CPF de teste; a fatura do Asaas abriu;
  - **o cartão de teste na fatura não passou**, nem no navegador automatizado nem à mão (a página voltava pro boleto sem mensagem). O pagamento foi confirmado pelo simulador do sandbox, `POST /v3/sandbox/payment/{id}/confirm`, que dispara o mesmo `PAYMENT_RECEIVED`;
  - o Asaas entregou o evento sem penalidade, e em segundos: **assinatura Ativa** (renova em 25/11), **Caixa** com R$ 10 na linha Online e a mensalidade "paga online", o acerto do Gustavo batendo, e o **sino** "Nova assinatura";
  - desfeito: assinatura cancelada pelo painel (sumiu do Asaas), plano desativado, vitrine desligada, conta desconectada (o webhook saiu do Asaas) e o modo de volta a vazio (a tela pede `$aact_prod_`).
- **`barbearia-teste` no Completo, à mão no banco** (25/10): `situacao='ativa', plano='completo'`, sem assinatura na Stripe por trás (`stripe_subscription_id` solto; a antiga, `sub_1URAuj2Lldv3THCm1Tt2gH1P`, não estava ativa na Stripe). Pra desfazer: `situacao='gratis', plano='gratis'`.
- **Marco 3 da Onda 2 no ar**, plano `.claude/plans/planos-de-assinatura.plan.md` (as "Diferenças do plano" no topo valem mais que as tarefas):
  - Parte A, sem provedor: #204 a #214 (já descritos na seção de baixo);
  - Parte B, Asaas: #215 (cifra e conector), #216 (conectar a conta), #218 (webhook e a mensalidade online, migração `20261028120000_mensalidade_online`), #219 (cancelar no Asaas pelo painel), #220 (assinar online, minhas assinaturas, cancelar pelo cliente), #221 (as telas: Pagamentos online, `/[slug]/planos`, assinaturas na Minha conta) e #222 (PR 12, o fechamento).
- **Conferido no sandbox em 25/10, no PC:** duas assinaturas de verdade pela tela (teste grátis e pendente), CPF, fatura, "Pagar" e cancelar.
- **Sandbox do Asaas:** chave do dono em `apps/api/.env` como `ASAAS_CHAVE_SANDBOX` (nunca no chat nem no repo). Ficaram lá clientes de teste, todos sem assinatura viva: um sem CPF (PR 8), dois com CPF de teste (PR 11) e o do teste do webhook.

**Ao retomar:**
1. **Aceite do marco** (plano, Acceptance): a GR cria um plano da casa e um do Gustavo, um cliente assina cada um (um no balcão, um online) e o acerto do dia bate com a conta à mão.
2. Conferir em 24/11, no sandbox, se a assinatura paga no cartão (`sub_vwsx29uc7fa5ekcv`, cancelada depois do teste) gerou cobrança sozinha. Cancelada, provavelmente não gera: pode ser preciso repetir com uma assinatura viva.
3. A frase do 422 `assinaturas_ativas` do desativar membro (`routers/equipe.ts`) ainda diz "dele": trocar quando mexer ali.
4. Vistos no navegador e anteriores ao marco: a Minha conta lê a sessão do `localStorage` no render (aviso de hidratação do Next) e, sem agendamentos, não mostra frase nenhuma.
5. O cartão de teste na fatura do sandbox não passou no teste do webhook: se um dia for preciso testar cartão de ponta a ponta, ver com o suporte do Asaas qual cartão o sandbox aceita hoje.
6. O resto da lista de 21/10: testar o caixa em produção; marco 4 (relatórios); G3; decidir a `barbearia-teste` (hoje no Completo à mão); pendentes do redesenho.

## RETOMAR AQUI (madrugada de 2026-10-25 — marco 3: PRs 1 a 9 no ar) — histórico

**Estado:**
- **`main` = este RETOMAR AQUI** (o código é o `f427c3b`, #216). **Produção = o #216**, deploy de 24/10 conferido: `migrar` aplicou `20261026120000_planos_de_assinatura` e `20261027120000_conexao_desligada`, API `healthy`, `/health` 200. Nenhum PR de código aberto.
- **Plano do marco 3:** `.claude/plans/planos-de-assinatura.plan.md`. As "Diferenças do plano", no topo dele, valem mais que as tarefas e dizem o que mudou em cada PR.
- **Parte A, sem provedor (completa):** #204 e #205 (a conta em `@barchop/formato`), #206 (migração), #207 (API dos planos), #208 (vitrine pública), #209 (assinante no balcão), #210 ("pelo plano" no pagamento), #211 (mensalidades no caixa), #212, #213 e #214 (as telas: planos, assinantes, "pelo plano" no caixa).
- **Parte B, Asaas:**
  - **#215 (PR 8):** `lib/cifra.ts` (AES-256-GCM) e o conector `lib/provedores` (Asaas, memória, fábrica em `app.provedores`), com as respostas gravadas no sandbox. O sandbox confirmou: **CPF exigido na cobrança** (decisão 8 vale: CPF no checkout, trecho em Privacidade e Termos); pagar a fatura no cartão **guarda o cartão na assinatura**, mas a cobrança automática do mês seguinte só se vê em 24/11; assinatura **sem `callback`** (o Asaas recusa sem site cadastrado na conta do vendedor).
  - **#216 (PR 9):** `GET/PUT/DELETE /barbearias/me/pagamentos-online` (`?daCasa=true` = a conta da casa). Desconectar **desliga** a conexão (`desconectada_em`) em vez de apagar. A **API não sobe em produção sem a `CHAVE_DE_CIFRA`**.
- **VM:** `CHAVE_DE_CIFRA` e `URL_DA_API=https://api.barchop.com.br` estão em `infra/api.env`. Uma cópia da `CHAVE_DE_CIFRA` precisa ficar fora da VM: perdê-la obriga todo vendedor a conectar de novo.
- **Sandbox do Asaas:** conta do dono, chave em `apps/api/.env` como `ASAAS_CHAVE_SANDBOX` (nunca no chat nem no repo). Ficou lá só um cliente de teste sem CPF.

**Ao retomar:**
1. **PR 10 do plano (assinar online e o webhook, API).** Começa pondo `CHAVE_DE_CIFRA`, `URL_DA_API` e `PAGAMENTOS_ONLINE_MODO` no `infra/api.env.example` (pedido do dono). Herda das diferenças do PR 9: o webhook e o assinar só aceitam conexão ligada (`desconectadaEm: null`) e do modo aceito, e o assinar relê a conexão dentro da transação. Mais: CPF no assinar, `recebido_por_id` anulável (migração), cancelar no provedor ao desativar membro e no `DELETE /assinaturas/:id`.
2. PRs 11 (as telas do online), 12 (Privacidade, Termos e ajuda) e o teste ponta a ponta de um dia na VM com `PAGAMENTOS_ONLINE_MODO=teste`.
3. Conferir em 24/11, no sandbox, se a assinatura paga no cartão (`sub_vwsx29uc7fa5ekcv`, cancelada depois do teste) gerou cobrança sozinha. Cancelada, provavelmente não gera: pode ser preciso repetir com uma assinatura viva.
4. A frase do 422 `assinaturas_ativas` do desativar membro (`routers/equipe.ts`) ainda diz "dele": trocar quando mexer ali.
5. O resto da lista de 21/10: testar o caixa em produção; marco 4; G3; decidir a `barbearia-teste`; pendentes do redesenho.

## RETOMAR AQUI (noite de 2026-10-24 — Onda 2, marco 3: modelo decidido) — histórico

**Estado:**
- **`main` = este RETOMAR AQUI** (o código segue o `cec7e32`, #200; produção igual à seção abaixo). Nenhum PR de código aberto.
- **Conferido pelo dono em 24/10:** a agenda no celular (#189 a #196) e tudo de 21/10 (arrastar na agenda, "Mudar horário" e o e-mail, "Mudar ordem" na página pública, passos até o ✓, seções ao rolar, janelas saindo animadas). Os "Ao retomar" das duas seções abaixo estão feitos.
- **Onda 2, marco 3 — decisões do dono** (gravadas em `.claude/prds/onda-2-dinheiro.prd.md`): planos **da casa** e **de barbeiro**; o dinheiro cai na conta de quem vende; plano de barbeiro vale só com ele e a casa fica com o % da "parte da casa" dele sobre a mensalidade; plano da casa vale com qualquer um e paga valor fixo por atendimento; o dono libera "pode vender planos" por membro; vários provedores por conector, começando pelo **Asaas** (chave de API do vendedor, webhook criado pela API com `authToken`).

- **Plano do marco 3 aprovado** em 24/10: `.claude/plans/planos-de-assinatura.plan.md`, com 12 PRs. A Parte A (PRs 1 a 7) não usa provedor; a Parte B (PRs 8 a 12) é o online pelo Asaas. A InfinitePay ficou anotada como provedor futuro ("link por ciclo").

**Ao retomar:**
1. PR 1 do plano `planos-de-assinatura` (a conta em `@barchop/formato`), TDD.
2. O resto da lista de 21/10: testar o caixa em produção; marco 4; G3; decidir a `barbearia-teste`; pendentes do redesenho.

## RETOMAR AQUI (tarde de 2026-10-24 — preços novos no ar: #199 e #200) — histórico

**Estado:**
- **`main` = este RETOMAR AQUI** (o código é o `cec7e32`, #200). **Produção:** API com o #200 (o `criar-precos` da VM já rodou o código novo); web com pelo menos o #199 (`/precos` no ar com os valores novos), então a agenda no celular (#189 a #196) também foi pro ar.
- **#199, preços dos planos pagos** (decisão do dono em 24/10: +R$ 10 na base, +R$ 5 no extra), só em `packages/formato/src/planos.ts`:

  | Plano | Base mensal | Extra por profissional | Anual (1 profissional) |
  |---|---|---|---|
  | Essencial | R$ 34,90 → **R$ 44,90** | R$ 10 → **R$ 15** | R$ 349 → **R$ 449** |
  | Completo | R$ 44,90 → **R$ 54,90** | R$ 15 → **R$ 20** | R$ 449 → **R$ 549** |

- **#200, `criar-precos` e o Portal:** o Portal guarda **ids** de preço, não a `lookup_key`. Ao trocar preço, o script arquivava os antigos e a cópia "sem descida" quebrava com `Only active, per unit licensed prices are supported`. Agora o script troca, na configuração padrão do Portal, cada preço arquivado pelo novo do mesmo produto e ciclo, e só depois copia a "sem descida".
- **Stripe, nos dois modos** (sandbox do PC e real da VM): 4 preços novos com a `lookup_key` de sempre, os antigos arquivados, Portal padrão e "sem descida" apontando para os novos. No real: padrão `bpc_1UQwUL2Lldv3THCmQPCBAkfG`, "sem descida" `bpc_1URCCv2Lldv3THCmy92C3kbo`; preços novos `price_1UU7cU…` (essencial_mensal), `price_1UU7cV…` (essencial_anual), `price_1UU7cW…` (completo_mensal) e `price_1UU7cX…` (completo_anual).
- Branches `precos-mais-10` e `portal-com-precos-novos` apagados pelo dono. Nenhum PR aberto.

**Para lembrar:**
- **Assinaturas que já existiam continuam no preço antigo**: a Stripe não muda preço de assinatura sozinha. Os Termos prometem aviso no painel com 30 dias de antecedência e valor novo só a partir da renovação seguinte. Se um dia for migrar alguém, avisar antes.
- Próxima mudança de preço: mudar `planos.ts`, fazer o deploy de web e API e rodar o `criar-precos` nos dois modos. O Portal acompanha sozinho.

**Ao retomar:**
1. O dono olhar a agenda no celular de verdade (lista da seção abaixo, "Ao retomar" item 2).
2. O resto: a mesma lista da seção de 21/10.

## RETOMAR AQUI (2026-10-24 — agenda no celular mesclada na `main`: #189 a #196) — histórico

**Estado:**
- **`main` = `0e2193c`** (#197, este RETOMAR AQUI; o código é o #196); **produção = `c6a3b33`** (#187). A agenda no celular está na `main` e **ainda não foi pro ar**.
- Mesclados em 24/10, com o "pode mergear" do dono, na ordem:
  1. **#189**: o plano `.claude/plans/agenda-no-celular.plan.md` (canvas aprovado: https://claude.ai/artifact/Vus5qcnD2mRpy5orskvtGy).
  2. **#190**: status no bloco (pendente tracejado, atendido e faltou apagados, anel no "em atendimento").
  3. **#191**: vistas Lista e 3 dias; o celular abre na Lista; última vista lembrada no aparelho.
  4. **#192**: filtro de vários profissionais (`?profissionais=a,b`, o `?profissional=` antigo ainda vale).
  5. **#193**: barra do celular (☰ · título ▾ · ‹ › · Hoje · Bloquear), menu lateral, calendário numa folha.
  6. **#194**: a Lista no desenho aprovado ("Mais cedo", régua do agora, bloqueios, "Mostrar mais 14 dias").
  7. **#195**: semana e 3 dias cabendo na tela do celular (container query por coluna; dia de 4+ profissionais rola com o eixo preso).
  8. **#196**: mês com 3 nomes no tom de cada um e "+N", mais dois commits de ajuste: o da revisão e o do que se viu no navegador a 390px (etiqueta com o primeiro nome, ✓ logo depois do nome, caixinhas do menu na cor de cada um, eixo "09" por `::before`, "Fechado" só pro leitor na semana, pílula do mês com o primeiro nome).
- Conferido no navegador (DevTools, 390px, conta layout-dev): Lista, menu, calendário, 3 dias, semana, dia com 2 profissionais, mês. Suíte do web 1443/1443, `tsc` e lint limpos.
- Branches da pilha (`plano-agenda-celular`, `agenda-celular-*`, `docs-retomar-24-10`) apagados pelo dono, no GitHub e no clone local. Nenhum PR aberto.
- No banco **dev** `gr_barber` há dados de teste na barbearia layout-dev: 10 clientes, 14 agendamentos com a observação "teste-agenda-celular" e um bloqueio "Almoço" da Ana em 24/10. Senha da conta layout-dev@exemplo.com no dev: `layoutdev123`.

**Ao retomar:**
1. Deploy só do `web` (sem migração, sem mudança na API), quando o dono quiser.
2. Depois do deploy, o dono olhar no celular de verdade: barra presa ao rolar, semana com 7 colunas sem rolar de lado, ☰ entrando pela esquerda, "Mais cedo" e régua na Lista, mês com 3 nomes e "+N".

**Para lembrar:** depois de "Mostrar mais", os 14 dias novos dizem "Nenhum horário. Toque para marcar." por um instante, até a busca voltar. Tocar num dia da semana guarda "dia" como a vista lembrada.

**O que falta além disso:** a mesma lista da seção de 21/10 abaixo.

## RETOMAR AQUI (noite de 2026-10-21 — motion e arrastar completos e no ar: #175 a #187) — histórico

**Estado:**
- **`main` = produção = `c6a3b33`** (#187). Deploy feito pelo dono em 21/10 (API + web + `migrate deploy` da ordem). Conferido por fora: `POST /agendamentos/:id/remarcar` responde 401 sem token, a página pública tem `ordemCategorias`, o CSS novo está no ar.
- Nenhum branch pela metade, nenhum PR aberto (só este de docs).

**O que entrou (os dois planos de 19/10, aprovados em 21/10, completos):**
- **`motion-sutil.plan.md`** — 6 PRs (#175, #180–#184): lib `motion` 13.5.1 com `LazyMotion` (raiz `domAnimation`; painel `domMax` à parte, +19KB gz assíncrono, por causa do `layoutId`). Troca de tela com fade; janelas, menus e barra de mudanças com saída (`depoisDaSaida` segura o `onClose` das `<dialog>`); indicador deslizante nos seletores; listas escalonadas e números do Hoje; passos do agendamento com direção e ✓ desenhado na confirmação; seções do site com `Revelar` (HTML do servidor visível).
- **`arrastar-e-reordenar.plan.md`** — 7 PRs (#176–#179, #185–#187): `ordem` em serviço/profissional e `ordem_categorias` (migração); API de ordem; `ListaReordenavel` (dnd-kit); "Mudar ordem" em Serviços e Equipe; **remarcar pelo painel** (`POST /agendamentos/:id/remarcar`, e-mail "Seu horário mudou" ao cliente — decisão do dono: sim); "Mudar horário" no detalhe; **arrastar na agenda** com fantasma encaixado de 15 em 15 e confirmação antes de mudar.
- Cada plano tem as seções "Feito (21/10), desvios" por PR. Os que pesam: sem notificação no sino ao remarcar pelo painel (o sino é só do que o cliente faz); "Mudar horário" não oferece horários que sobrepõem o próprio agendamento (mover 15 min é pelo arrasto).

**Ao retomar:**
1. Perguntar ao dono o que ele viu no navegador (nada disso foi conferido no navegador nesta rodada): arrastar na agenda com mouse e no celular (segurar 250ms); "Mudar horário" e o e-mail chegando; "Mudar ordem" refletindo na página pública; passos do agendamento até o ✓; seções do site entrando ao rolar; janelas e menus saindo animados.
2. Consertar o que ele apontar antes de abrir frente nova.

**O que falta além disso:** testar o caixa em produção; Onda 2 marco 3 (decidir assinante do parceiro + provedor) e marco 4; G3; decidir a `barbearia-teste`; pendentes do redesenho.

**Lição de processo (21/10):** em PR empilhado, trocar a base do filho pra `main` **antes** de apagar o branch de base — apagar com `--delete-branch` fecha o PR filho em vez de redirecionar (aconteceu com o #186; recriei o branch, reabri, troquei a base e mesclei).

## RETOMAR AQUI (tarde de 2026-10-19 — próximo: motion e arrastar) — histórico

**Estado:**
- **`main` = `7996cae`** (#173, só docs). Depois disso, só este PR de docs, que traz os dois planos novos.
- **Produção:** ainda com o redesenho de 17/10 (`cd57bdb`); o deploy do `web` com o #172 (temas paginados) segue pendente com o dono.
- Nenhum branch pela metade, nenhum código novo.

**Próximo trabalho (decidido pelo dono em 19/10):** dois planos, escritos e ainda **sem aprovação formal**:
- **`.claude/plans/motion-sutil.plan.md`**: animações com a lib `motion` (versão fixa `13.5.1`; a 14 é nova demais), carregada com `LazyMotion`. Vale pro painel, pro agendamento público e pro site, no modo sutil e rápido (até 280ms, nada trava clique, "reduzir movimento" respeitado). 6 PRs: base e troca de tela; janelas e menus com saída; micro-interações (indicador deslizante); listas; passos do agendamento; site.
- **`.claude/plans/arrastar-e-reordenar.plan.md`**: dnd-kit (`core 6.3.1`, `sortable 10.0.0`, `utilities 3.2.2`, `modifiers 9.0.0`). 7 PRs:
  - migração com `ordem` em serviço e profissional e `ordem_categorias` na barbearia;
  - API de ordem;
  - lista reordenável (mouse, toque e teclado);
  - aplicar em Serviços, Categorias e Equipe;
  - remarcar pelo painel (API nova);
  - "Mudar horário" no detalhe;
  - arrastar na agenda, sempre com confirmação.
  O limite do Grátis e o "qualquer um" continuam pela ordem de entrada na equipe (`criadoEm`).
- Ordem sugerida: motion PR 1 → arrastar PR 1–4 → motion PR 2–6 → arrastar PR 5–7. O ADR 0011 cobre as duas libs.

**Ao retomar:**
1. Confirmar com o dono a aprovação dos dois planos.
2. Antes do arrastar PR 5: decidir se o cliente recebe aviso por e-mail quando o painel remarca. A recomendação é sim (e-mail "seu horário mudou", lembrete reagendado e notificação interna "remarcado").

**O que falta além disso:** a mesma lista da seção de 19/10 abaixo (deploy do #172, caixa em produção, marcos 3 e 4, G3, `barbearia-teste`).

## RETOMAR AQUI (2026-10-19 — temas da Aparência paginados e descrição no hover: #172) — histórico

**Estado:**
- **`main` = `32303ea`** (merge do #172). Depois disso, só este PR de docs.
- **Produção:** ainda com o redesenho de 17/10 (`cd57bdb`). O #172 pede deploy só do `web` (sem migração, sem mudança na API) — o dono faz.
- **O que entrou no #172** (Aparência › Tema):
  - os 17 temas em páginas de seis; "Mostrar mais temas (N)" traz os próximos seis e diz quantos faltam; "Mostrar menos temas" aparece depois de abrir mais e volta pros seis primeiros. Botões de texto discretos, sem moldura, embaixo da grade;
  - o tema escolhido aparece no fim da grade mesmo fora da página aberta; trocar o filtro (Todos/Claros/Escuros) volta pra primeira página;
  - a descrição do tema sai da carta: com mouse, cobre o pé da amostra no hover ou no foco do teclado, sem mudar a altura da grade; no celular, só a do escolhido. O leitor de tela a recebe como descrição do botão (`aria-describedby`).
- **Testado:** 28/28 na tela da Aparência, `tsc` e lint limpos. Não conferido no navegador (a extensão do Chrome não abriu o localhost); a rota responde 200 no dev.

**Para lembrar:**
- Pendentes do redesenho: o resumo fixo no rodapé do fluxo público desde o passo 3; o app mobile não foi aberto num emulador. (A descrição do tema no hover saiu no #172.)
- Rota do painel presa em "Rendering"/"Compiling …" no dev, com as outras abrindo: é o cache do Turbopack. Parar o `next dev` (e o node que sobrar na porta 3000), apagar `apps/web/.next/dev` e subir de novo. Aconteceu com a Aparência em 19/10; não era o código.
- Os demais lembretes de 17/10 (abaixo) seguem valendo.

**O que falta (o dono escolhe):**
1. Deploy do `web` com o #172 e conferir a Aparência no ar.
2. Testar o caixa por dentro em produção (registrar um pagamento, fechar e reabrir o dia).
3. Onda 2, marco 3 — planos da barbearia para o cliente (antes do `/plan`, a pergunta aberta do PRD: de quem é a mensalidade no acerto, e o provedor pra barbearia receber).
4. Onda 2, marco 4 — relatórios.
5. Onda 1, G3 — o piloto da GR Barber.
6. `barbearia-teste` em produção: apagar ou manter.

## RETOMAR AQUI (noite de 2026-10-17 — redesenho "menos amarelo, menos moldura" no ar: #162 a #169) — histórico

**Estado:**
- **Código do redesenho = `cd57bdb`** (merge do #162; os 8 PRs foram mesclados de cima pra baixo e a `main` ficou idêntica ao topo da pilha). Depois disso, só PRs de docs (#170 e este).
- **Produção:** o dono fez o deploy do `web` em 17/10 (sem migração, sem mudança na API).
- **Conferido no ar:** Home com o ouro novo (`#F0C93A` no HTML, nada do `#FFD900` antigo); página pública da `barbearia-teste` no celular, com "Agendar agora" preso no pé; fluxo público com "Passo 1 de 4" e a barra de passos, sem erro no console; a novidade "Visual novo" nos chunks do painel. A conferência do painel logado foi dispensada pelo dono.
- **A série:** a análise de UI/UX do dono no claude.ai/design (17/10) virou o plano `.claude/plans/menos-amarelo-menos-moldura.plan.md`, em 8 PRs:
  - #162: paleta (escuro neutro quente, ouro #E8C547 / #F0C93A), fio de 1px e sombra difusa, segmentado, ícone do app com o "B" sobre o ouro;
  - #163: barra lateral com monograma, barra inferior no celular (Hoje, Agenda, + Novo, Caixa, Mais), Hoje mais enxuto, faixa da assinatura que fecha por 24h, esqueleto no carregando;
  - #164: Agenda (hora livre só no hover, decisão do dono que substitui a de 11/10; tom por profissional), Novo agendamento com profissional em chips, detalhe com a ação presa no pé do celular;
  - #165: BarraDeMudancas (um Salvar só por tela, diz o que mudou), Regras, índice, Comodidades, papel em segmentado;
  - #166: Aparência e Membro da equipe em abas (jornada em segmentado por dia);
  - #167: listas viram cartão no celular, Dados do negócio com a barra, ajudas em 14px;
  - #168: Caixa (número por pessoa, fechar numa janela), Folgas abrem na lista, Faturas lado a lado, cliente em leitura com Editar;
  - #169: indicador de passo no fluxo público, horários em 4 colunas, a novidade "Visual novo".
- **Decisões do dono (17/10):** a bolinha "Amarelo BarChop" foi pro ouro novo; a descrição do tema BarChop fica; textos novos aprovados ("Ainda não decidido: salve pra manter assim.", "Segunda: horário ou pausa", "Editar as nove cores"); a loja da Aparência numa linha.

**Para lembrar:**
- Pendentes do redesenho (no plano): o resumo fixo no rodapé do fluxo público desde o passo 3; a descrição de cada tema no hover da Aparência; o app mobile não foi aberto num emulador (só as imagens do ícone).
- No banco dev desta máquina, as Regras da Barbearia do Gu ficaram "Configurado" (salvas pra testar a barra).
- O `apps/api/.env` desta máquina tem o `STRIPE_WEBHOOK_SECRET` do `stripe listen` (fora do git): no local, o webhook só chega com o `stripe listen --events ... --forward-to localhost:3333/stripe/webhook` rodando.

**O que falta (o dono escolhe):**
1. Testar o caixa por dentro em produção (registrar um pagamento, fechar e reabrir o dia).
2. Onda 2, marco 3 — planos da barbearia para o cliente (antes do `/plan`, a pergunta aberta do PRD: de quem é a mensalidade no acerto, e o provedor pra barbearia receber).
3. Onda 2, marco 4 — relatórios.
4. Onda 1, G3 — o piloto da GR Barber.
5. `barbearia-teste` em produção: apagar ou manter.

## RETOMAR AQUI (noite de 2026-10-16 — caixa do dia no ar: Onda 2, marco 2 completo, #153 a #160) — histórico

**Estado:**
- **Produção = `main` = `4c6e6ab`** (#160). O dono fez o deploy: `migrar` (migração `20261017120000_caixa`), depois `api` e `web`.
- **Conferido no ar com curl:** as rotas do caixa na API respondem 401 sem login (existem) e uma rota inexistente, 404; nos chunks do painel estão o Caixa ("Fechar o dia", "Entrou no dia"), a Divisão do dinheiro, "Concluir e registrar pagamento", "Salvar troca" (Cliente de X) e a novidade "Caixa do dia".
- **Ainda não testado por dentro em produção:** entrar numa barbearia do Essencial ou do Completo, registrar um pagamento e fechar o dia. No dev local foi testado no navegador, em 1440 e 375.

**O que entrou no marco 2** (plano `.claude/plans/caixa-do-dia.plan.md`, marcado FEITO; PRD da Onda 2 com o marco 2 `complete`):
- #153: a conta em `@barchop/formato` (`caixa.ts`: `dividirPagamento` e `acertoDoDia`).
- #154: a migração (`pagamento`, `pagamento_parte`, `regra_de_divisao`, `fechamento_do_dia`, `cliente.profissional_id` preenchido com quem atendeu o 1º concluído, `barbeiro.parte_da_casa`).
- #155: API do pagamento (`PUT`/`DELETE`/`GET /agendamentos/:id/pagamento`; o PATCH de status solta o pagamento ao sair do concluído; 409 `dia_fechado`; 403 `recurso_do_plano` no Grátis).
- #156: API do caixa do dia (`GET /barbearias/me/caixa?data=`; fechar e reabrir só o dono, com a foto do acerto).
- #157: API da divisão (`GET`/`PUT /barbearias/me/divisao`) e o profissional do cliente (`profissionalId` no `PATCH /clientes/:id`, só o dono).
- #158: o pagamento no detalhe do agendamento ("Concluir e registrar pagamento", resumo com a frase da divisão, editar, remover, dia fechado só leitura).
- #159: a tela Caixa (`/painel/caixa`) e o item no menu, entre Agenda e Folgas.
- #160: a Divisão do dinheiro (`/painel/configuracoes/divisao`), "Cliente de X" no detalhe do cliente, o tema Caixa na Central de ajuda, a novidade e as docs (`screens.md` com 34 rotas).

**Para lembrar:**
- Os clientes antigos ficaram com quem atendeu o 1º agendamento concluído de cada um; se algum estiver errado, o dono troca no detalhe do cliente.
- A novidade "Caixa do dia" está com a data 2026-10-16.
- Barbearia com agendamento não pode ser apagada (RESTRICT da init em `agendamento`; ver "Dívidas conhecidas" no roadmap). Pesa em apagar a `barbearia-teste`.
- Ainda não visto no ar (da cobrança): o Portal "sem descida" com uma barbearia real de mais de 3 profissionais no Completo.

**O que falta (o dono escolhe):**
1. Testar o caixa por dentro em produção (registrar um pagamento, fechar e reabrir o dia).
2. Onda 2, marco 3 — planos da barbearia para o cliente. Antes do `/plan`, decidir a pergunta aberta do PRD: o plano de um cliente que é do parceiro, de quem é a mensalidade no acerto? E o provedor para a barbearia receber dos clientes.
3. Onda 2, marco 4 — relatórios (o que entrou por período, profissional e forma; histórico dos fechamentos).
4. Onda 1, G3 — o piloto da GR Barber (adiado pelo dono para depois da Onda 2).
5. Mais telas de UI/UX: o dono manda print por print.
6. `barbearia-teste` em produção: apagar ou manter.

## RETOMAR AQUI (2026-10-16 — cobrança encerrada: testada de verdade, #147 a #150 no ar, sandbox limpo) — histórico

**Estado:**
- **Produção = `main` = `2880d59`** (#148 `bb74899`, #149 `abeb799`, #150 `2880d59`, mesclados com "pode mergear"; #147 só docs). Sem migração nova.
- **Conferido no ar com curl:** API 200; `POST /stripe/webhook` sem assinatura responde 400; nos chunks do painel, a novidade "Faturas e assinatura" com data 2026-10-15 e o rótulo "Reembolsada em parte".
- **O que entrou:**
  - #148: data da novidade; o `criar-precos` reconhece `rk_live_` como modo real.
  - #149: Portal "sem descida". Com mais de 3 profissionais (dono e profissionais ativos; recepção não conta), a sessão do Portal usa uma configuração que só oferece os 2 preços do Completo. É uma cópia da padrão, achada pelo metadata `barchop=sem_descida` e criada ou atualizada pelo `criar-precos`. Sem a configuração, abre a padrão e avisa no log.
  - #150: Faturas mostram "Reembolsada" ou "Reembolsada em parte" (a Stripe deixa a fatura `paid`). Lido na hora: `expand: data.payments` + `charges.list` do cliente.
- **Stripe real:** links de Termos e Privacidade no Portal. O dono rodou `criar-precos` no real (a `rk_live_` teve permissão): configuração `bpc_1URCCv2Lldv3THCmy92C3kbo` "BarChop — sem descida (mais de 3 profissionais)", conferida no painel com só os 2 preços do Completo.
- **Teste de verdade feito em 16/10, ciclo completo:** `barbearia-teste` assinou o Completo mensal com o cartão do dono; teste encerrado → cobrança real de R$ 44,90; reembolso; cancelamento no fim do período; cancelamento imediato → voltou ao Grátis ("Nada foi apagado"). 8 webhooks, todos 200.
- **Sandbox de teste limpo:** quantidade desligada nos 2 produtos do Portal padrão (`bpc_1UQSPVRszmqdCj2a5Iu7wDXF`); produto "myproduct" arquivado. A configuração "sem descida" do sandbox é `bpc_1URBRrRszmqdCj2awKDHjfty`.

**Para lembrar:**
- **Mudou o Portal padrão no painel da Stripe? Rodar `criar-precos` de novo**, porque a "sem descida" é uma cópia. Na VM, em `~/BarChop/barchop/infra`: `docker compose exec api node dist/criar-precos-no-stripe.js`. No PC (sandbox): `pnpm --filter @barchop/api criar-precos`.
- A `sk_test_` do `apps/api/.env` é de um **Sandbox** da Stripe (outra conta), não do modo de teste da conta real, que fica vazio. No painel, entrar pela lista de Sandboxes.
- A quantidade por produto do Portal não aparece no painel; só muda pela API ou pelo Workbench → Shell (`stripe billing_portal configurations update <id> -d ...`, listando todos os preços; `stripe post` não roda lá).
- Ainda não visto no ar: o Portal "sem descida" com uma barbearia real de mais de 3 profissionais no Completo (no sandbox funcionou).

**Próximo passo (o dono escolhe):**
1. Mais telas de UI/UX: o dono manda print por print.
2. `barbearia-teste` em produção: apagar ou manter (ela também recebe os avisos da plataforma).

**G4 feito em 16/10** (este PR, só docs): `docs/roadmap.md` (o que está no ar da Onda 1 e da Onda 2, dívidas fechadas), `docs/screens.md` (foto de hoje: 32 rotas do painel, 8 telas públicas, 5 do site) e os PRDs (Onda 2 marco 1 `complete`; a linha da Onda 1 segue `in-progress` até o G3). Da Onda 1 só falta o G3.

## RETOMAR AQUI (noite de 2026-10-15 — cobrança no ar: #144, #145 e #146 em produção, Stripe real configurada) — histórico

> Os passos 1 a 5 abaixo foram todos feitos em 16/10 (seção acima).

**Estado:**
- **Produção = `main` = `774581c`** (#144 `070be6c`, #145 `e0b0689`, #146 `774581c`, mesclados em ordem com "pode mergear"). Deploy do dono com o `migrar` (última migração `20261015120000_assinatura_cancela_em`).
- **Conferido no ar com curl:** `/`, `/precos`, `/gratis`, `/termos` e `/privacidade` respondem 200; `/precos` com Essencial R$ 34,90/R$ 349,00 e Completo R$ 44,90/R$ 449,00; termos com nome, CPF e e-mail de quem vende e vigência 15/10, sem "a preencher"; `POST /stripe/webhook` sem assinatura responde 400 `assinatura_invalida` (a API subiu com as chaves).
- **Stripe real** (a conta, não o sandbox de teste — são contas com ids diferentes), conferida no painel:
  - conta ativa (pagamentos e repasses); nome público BarChop; descrição na fatura `BARCHOP.COM.BR`;
  - produtos `barchop_essencial` e `barchop_completo` com os 4 preços (o `criar-precos` rodou do PC do dono com a chave real);
  - Portal do cliente: troca de plano com os 4 preços, **quantidade desligada** (a quantidade é o número de profissionais, o app cuida), troca **não** encerra o teste, rateio cobrado na hora, plano mais barato e anual → mensal no fim do período, cancelar no fim do período com motivo;
  - Pix e Boleto desligados (as Faturas dizem "Em breve");
  - webhook `https://api.barchop.com.br/stripe/webhook`, versão `2026-09-30.endive`, os 6 eventos;
  - a chave da API é **restrita** ("acesso total, exceto operações sensíveis", `rk_live_…`), no `infra/api.env` com o `whsec_…`.
- **Ambiente local:** `apps/api/.env` sempre com `sk_test_` (a chave real só na VM).

**Próximo passo (nesta ordem):**
1. **Dono, na Stripe real:** Dados públicos → links de Termos (`https://barchop.com.br/termos`) e Privacidade (`/privacidade`); hoje o rodapé do Portal mostra "Nenhum link".
2. **Teste de verdade:** o dono assina um plano com cartão próprio; conferir plano ativo no painel, a fatura em `/painel/faturas` e as entregas do webhook na Stripe; depois cancelar ou reembolsar.
3. **PR pequeno:** data da novidade "Faturas e assinatura" (`novidades.ts`); o `criar-precos` escreve "modo: teste" para chave `rk_live_` (só reconhece `sk_live_`) — corrigir.
4. **Depois:** o Portal só troca o preço; quem desce do Completo para o Essencial com mais de 3 profissionais não é barrado lá — segurar no app.
5. Opcional, no sandbox: desligar a quantidade no Portal (lá ficou ligada) e arquivar o produto "myproduct".

## RETOMAR AQUI (2026-10-15 — PRs 4, 5 e 6 da cobrança abertos e empilhados: #144 → #145 → #146) — histórico

> Na época, este RETOMAR AQUI vivia no branch `site-e-termos` (#146); os três foram mesclados e estão em produção (seção acima).

**Estado:**
- **Produção:** igual à seção de 14/10 abaixo (`main` = `10ff35c`; última migração em produção `20261014120000_assinatura`).
- **#145 virou "Faturas"** no modelo do `Telas_Assinatura_BarbeiroApp.docx` do dono (plano em `.claude/plans/faturas-no-modelo-do-barbeiro-app.plan.md`):
  - `/painel/faturas`, só do dono: sem plano pago, Plano → Pagamento (Cartão; Pix e Boleto "Em breve") → Acesso liberado, com o Seu pedido ao lado; com plano pago, a lista de faturas da Stripe e o Seu plano com **Gerenciar assinatura** (o Portal);
  - `/painel/faturas/cancelado` na volta do Checkout desistido;
  - API: `GET /barbearias/me/assinatura/faturas` e `usoNoTeste` no resumo; o webhook cancela e reembolsa a 2ª assinatura viva da mesma barbearia (dois Checkouts antes do webhook).
- **Portal da Stripe (modo de teste), conferido em 15/10:**
  - troca de plano ligada, com Essencial e Completo, mensal e anual;
  - subir de plano: **cobra na hora só a diferença proporcional** (`always_invoice`, pedido do dono);
  - descer de plano ou anual → mensal: no fim do período;
  - trocar durante o teste mantém o teste (`continue_trial`);
  - cancelar: no fim do período, sem reembolso parcial;
  - nome público e descrição na fatura do cartão: **BarChop / BARCHOP**.
  - A pergunta "Mudei de plano no meio do mês, quanto pago?" está nas Faturas.
- **#146 (PR 6):** Home sem o "lançamento" e com a tabela dos planos; `/precos`; `/gratis`; termos com a seção da cobrança; privacidade com a Stripe; Preços no cabeçalho (no celular estreito, só no rodapé); site sem rolar pro lado em 375px.
  - **Quem vende** (pessoa física: nome, CPF e e-mail; sem cidade) vem de `NEXT_PUBLIC_VENDEDOR_NOME`, `_CPF` e `_EMAIL`, porque o repositório é **público**. Nesta máquina estão no `apps/web/.env.local` (fora do git). O `compose.yaml` exige as três no `infra/.env`.
  - Os termos prometem aviso de 30 dias antes de mudar preço e o arrependimento de 7 dias (CDC art. 49, devolução pedida por e-mail, feita à mão na Stripe). Conferir com o dono/revisão jurídica.

**Próximo passo (nesta ordem):**
1. O dono confere `/painel/faturas`, `/`, `/precos`, `/gratis` e `/termos` no navegador.
2. **Entrada no ar dos PRs 4, 5 e 6 juntos** (merge só com "pode mergear"; mesclar #144, depois #145, depois #146). Antes:
   - o dono ativa a conta PF no modo real;
   - no modo real, repetir o Portal do cliente como no teste (troca de plano com os 4 preços, `always_invoice`, descida no fim do período, `continue_trial`) e conferir nome público e descrição na fatura;
   - criar o webhook real `https://api.barchop.com.br/stripe/webhook` com os eventos `checkout.session.completed`, `customer.subscription.created/updated/deleted`, `invoice.paid` e `invoice.payment_failed`;
   - `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET` no `infra/api.env` da VM;
   - `NEXT_PUBLIC_VENDEDOR_NOME`, `_CPF` e `_EMAIL` no `infra/.env` da VM (rebuild do web);
   - o deploy roda **as duas migrações** (`migrar`);
   - depois, `docker compose exec api node dist/criar-precos-no-stripe.js`;
   - a data da novidade "Faturas e assinatura" (`novidades.ts`) e a vigência dos termos (`controlador.ts`, hoje 15/10) mudam para o dia da entrada no ar.
3. Depois: o Portal só troca o preço, não a quantidade. Quem desce do Completo para o Essencial com mais de 3 profissionais não é barrado lá; segurar no app.

**Ambiente local:** como na seção de 14/10 abaixo. A API dev roda com `STRIPE_WEBHOOK_SECRET` do `stripe listen` e `CANAL_DE_MENSAGEM=log` (o Resend falha no dev).

## RETOMAR AQUI (noite de 2026-10-14 — #143 no ar, PR 4 testado na Stripe, PR 5 aberto como #145) — histórico

> **Este RETOMAR AQUI vive no branch `tela-do-plano` (#145), empilhado sobre o `stripe-na-cobranca` (#144).** Nenhum dos dois foi mesclado. Na outra máquina: `git fetch` e `git checkout tela-do-plano`. A `main` ainda mostra o RETOMAR AQUI de 13/10.

**Estado:**
- **Produção:**
  - **#143 no ar**, conferido em 14/10 à noite:
    - a disponibilidade aceita `?remarcar=` (a versão antiga dava 400);
    - o JS publicado tem "Com o mesmo profissional".
  - A `main` = `10ff35c`, toda em produção.
- **Última migração:** `20261015120000_assinatura_cancela_em` (PR 5).
  - Está aplicada só no dev e no test **desta** máquina.
  - Em produção, a última continua sendo `20261014120000_assinatura`.
- **Branches abertos (não mesclar ainda):**
  - `stripe-na-cobranca`: **#144**, o PR 4;
  - `tela-do-plano`: o PR 5, **#145**, aberto com base `stripe-na-cobranca`. Na abertura, as suítes estavam verdes: API 960, web 1141, formato 175.

**Feito em 14/10 à noite:**
- **Teste de fumaça do #144 na Stripe de teste: passou.** Os detalhes estão no plano `cobranca-do-barchop.plan.md`, na seção "Teste de fumaça do PR 4".
  - O `criar-precos` rodou no modo de teste com o OK do dono. A 2ª rodada deu "já está certo" nos 4 preços.
  - A `layout-dev` (banco dev) assinou o Essencial mensal com 2 profissionais e pagou com o cartão 4242. A assinatura está `trialing` na Stripe e `ativa` no banco.
  - O webhook respondeu 200. O evento repetido não foi aplicado duas vezes. O aviso "Assinatura ativa" chegou ao dono. O Portal abre.
- **Stripe CLI 1.53.1** instalado em `~/bin` (`stripe.exe`), sem `stripe login`.
  - Os comandos usam `--api-key` com a `sk_test_` do `apps/api/.env`.
  - `stripe listen --print-secret --api-key …` dá o `whsec_`. Passar esse valor no ambiente ao subir a API (`STRIPE_WEBHOOK_SECRET=… npx tsx --env-file=.env src/server.ts`), sem gravar no `.env`.
  - Cuidado: o `--print-secret` sai com uma linha em branco antes do segredo.
- **PR 5 (tela do plano), feito no branch `tela-do-plano`:**
  - **API:**
    - migração `cancela_em`: o webhook grava o `cancel_at` da Stripe e o apaga quando a assinatura chega `cancelada`. Testado na Stripe de verdade: cancelar e desfazer;
    - o `GET /barbearias/me/assinatura` ganhou `primeiraCobrancaPendente`, `cancelaEm`, `foraDoLink` (nomes, sem convite pendente nem quem não atende) e `temPortal`;
    - o `ResumoDaAssinatura` mora em `@barchop/types`.
  - **Web:**
    - `/painel/assinatura`, só do dono, no modelo do `Planos_BarbeiroApp.docx` do dono: configurador, cartão do plano, plano atual com Gerenciar pagamento e faturas, e perguntas frequentes;
    - faixa no topo, só do dono;
    - menu da conta com Plano, e Faturas abrindo o Portal;
    - `formatarReais` em `@barchop/formato`;
    - novidade "Plano da barbearia".
  - Conferido no navegador em 1440 e 375, sem nada vazando para os lados.

**Decisões do dono em 14/10 à noite:**
- **(b) Assinou durante o teste, vale o plano assinado na hora.** A tela diz "1ª cobrança em X".
- **Cancelar no Portal ganha migração própria** (`cancela_em`). As opções descartadas foram texto neutro e ler da Stripe na hora.
- A referência visual da tela do plano é o `Planos_BarbeiroApp.docx` do dono.

**Próximo passo (nesta ordem):**
1. **Ajustes miúdos do #145, se o dono quiser:**
   - a página do plano fica alinhada à esquerda em telas largas (até 880px);
   - o tema claro não foi conferido;
   - a data da novidade (14/10) muda para o dia da entrada no ar.
2. **PR 6:** site (`/precos`, `/gratis`, Home) e termos.
   - Branch empilhado no `tela-do-plano`; o PR vai com base `tela-do-plano`.
   - A tabela vem de `planos.ts` e o preço sai de `formatarReais`.
   - Os termos falam da cobrança recorrente, do cancelamento, do fim do teste e do atraso, e da Stripe como processadora. A política de privacidade cita a Stripe como operadora.
   - O dono decide quais dados pessoais aparecem nos termos, porque o vendedor é pessoa física.
3. **Entrada no ar dos PRs 4, 5 e 6 juntos** (#144, #145 e o PR 6; o merge só com "pode mergear" do dono). Antes:
   - **o dono ativa a conta PF no modo real** (hoje `charges_enabled: false`);
   - criar o webhook real `https://api.barchop.com.br/stripe/webhook`;
   - preencher `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET` no `~/BarChop/barchop/infra/api.env` da VM;
   - o deploy roda **as duas migrações** (`migrar`);
   - depois, `docker compose exec api node dist/criar-precos-no-stripe.js`.

**Na outra máquina, antes de rodar qualquer coisa:**
- `pnpm install`. O `node-linker=hoisted` põe o `stripe` em `barchop/node_modules`, e não em `apps/api/node_modules`.
- `pnpm exec prisma generate` em `packages/database`. Pare a API de desenvolvimento antes, senão dá EPERM na DLL do Prisma.
- `prisma migrate deploy` nos bancos dev e test, até `20261015120000_assinatura_cancela_em`.
- Copiar a `STRIPE_SECRET_KEY=sk_test_...` para o `apps/api/.env`. Para o webhook local, instalar o Stripe CLI como acima.

**O que mais falta:** igual à seção de 13/10 abaixo.

**Ambiente local e Combinados:** iguais aos da seção de 11/10 abaixo.

## RETOMAR AQUI (2026-10-14 — cobrança: PRs 1 a 3 mesclados, PR 4 aberto) — histórico

> **Este RETOMAR AQUI vive no branch `stripe-na-cobranca` (PR #144), que ainda não foi mesclado.** Na outra máquina: `git fetch` e `git checkout stripe-na-cobranca`. A `main` ainda mostra o RETOMAR AQUI de 13/10.

**Estado:**
- **Produção:**
  - a API está com o **#142** (assinatura no banco). O deploy foi conferido em 14/10:
    - `GET /barbearias/me/assinatura` sem token dá 401;
    - pelo console do painel, deu `situacao: "teste"` com 14 dias.
  - O **#143** está mesclado (`main` = `10ff35c`) e **ainda não foi para produção**. Ele mexe na API e na web.
- **Última migração:** `20261014120000_assinatura`. Foi aplicada em produção e no dev e no test desta máquina.
- **Teste das barbearias que já existiam:** acaba em **28/10/2026 às 11h43**. Em produção só existem a teste1 e a barbearia-teste. **A GR Barber ainda não existe em produção**: vai se cadastrar e ganhar os 14 dias dela.
- **Branch aberto:** `stripe-na-cobranca`, o **PR #144** (PR 4 de 6), com todos os testes verdes. **Não mesclar ainda** (ver "Próximo passo").

**Feito em 14/10 (plano `.claude/plans/cobranca-do-barchop.plan.md`):**
- **#141 (PR 1):**
  - `@barchop/formato/src/planos.ts`: preços em centavos, limite, recursos, `precoDoPlano`, `precosDoCiclo` e `planoEfetivo`;
  - ADR-0010 (Stripe na cobrança, conta PF). A ADR-0005 passou a parcialmente substituída;
  - PRD da Onda 2 atualizado.
- **#142 (PR 2, MIGRAÇÃO):**
  - tabelas `assinatura` (1:1 com a barbearia, CHECK das listas) e `evento_stripe`;
  - o signup cria a assinatura em teste;
  - `GET /barbearias/me/assinatura`, só do dono. As rotas ficam sob `/barbearias/me`, e não `/me`.
- **#143 (PR 3):**
  - **Na equipe:** acima do limite do plano que vale agora, dá 422 `limite_do_plano`, com o convite de cada plano.
  - **No Grátis acima do limite**, o link público esconde quem ficou de fora. Isso vale para a página, a disponibilidade, os próximos horários, o "qualquer um" e o agendamento novo. O painel segue vendo todos.
- **#144 (PR 4, aberto):** lib `cobranca` (memória/Stripe/desligada), Checkout, Portal, webhook `POST /stripe/webhook`, quantidade na Stripe acompanhando a equipe e script `criar-precos`. Dependência `stripe` ^23. **Em produção, a API não sobe sem `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET`.**

**Decisões do dono em 14/10:**
- **Pix:** está habilitado na conta, mas "Pagamentos recorrentes: Não". A assinatura fica **só no cartão**.
- **Portal do cliente:** configurado. A chave `sk_test_` está no `apps/api/.env` **desta** máquina.
- **Quem fica no link (Grátis acima do limite):** quem atende, com o dono à frente. Se o dono não atende, fica o profissional mais antigo que atende.
- **Remarcar:** o cliente **remarca** pela conta com o mesmo profissional, mesmo que ele tenha saído do link, desde que dentro do prazo de remarcar da barbearia.
- **Primeira cobrança:** assinar durante o teste só cobra **no fim do teste** (`trial_end`). Se faltarem menos de 48h, cobra na hora.

**Próximo passo (nesta ordem):**
1. **O dono faz o deploy do #143** (API + web, sem migração). Eu confiro no ar com curl.
2. **O dono responde duas perguntas:**
   - **(a)** posso rodar o `pnpm --filter @barchop/api criar-precos` no **modo de teste**? Rodar duas vezes: na 2ª, todos os preços têm que dizer "já está certo";
   - **(b)** a conta PF está **ativada no modo real**? Sem isso não existe `sk_live_`.
3. **Teste de fumaça do #144 na Stripe de teste, antes de pedir o merge:**
   - subir a API dev com a `sk_test_`;
   - gerar o JWT de dono (o truque da seção de 11/10);
   - `POST /barbearias/me/assinatura/checkout` tem que devolver uma URL real da Stripe;
   - opcional: pagar com o cartão 4242 4242 4242 4242 e conferir a assinatura (`trialing`, `lookup_key`, metadata `barbeariaId`, `current_period_end`);
   - o webhook local precisa do Stripe CLI (`stripe listen --forward-to localhost:3333/stripe/webhook`), que dá o `STRIPE_WEBHOOK_SECRET`.
4. **PR 5 (tela do plano):** empilhado sobre o #144, a partir do branch `stripe-na-cobranca`.
   - `/painel/assinatura` com plano em pílulas, profissionais −/+, Mensal/Anual, preço por `precoDoPlano`, Assinar e Gerenciar;
   - a faixa no topo;
   - Faturas e Plano no menu da conta;
   - Novidades.
   - **Pendências para o PR 5:**
     - `trialing` vira `ativa`, então quem assina o Essencial no dia 2 cai do Completo para o Essencial na hora. Combinar com o dono. Correção barata: expor "em teste na Stripe" e `periodoTerminaEm` ("1ª cobrança em X").
     - A faixa "X fora do link" precisa dos nomes do `foraDoLink`. Deixar de fora o convite pendente e o dono que não atende.
5. **PR 6:** site (`/precos`, `/gratis`, Home) e termos (cobrança recorrente, cancelamento, Stripe).
6. **Entrada no ar:** os PRs 4, 5 e 6 entram juntos, porque depois do merge do #144 a `main` só sobe em produção com as chaves reais. Antes:
   - criar o webhook real `https://api.barchop.com.br/stripe/webhook` com os eventos listados no PR #144;
   - preencher `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET` no `infra/api.env` da VM;
   - depois de subir, rodar `docker compose exec api node dist/criar-precos-no-stripe.js`.

**Na outra máquina, antes de rodar qualquer coisa:**
- `pnpm install` (por causa da dependência `stripe` nova);
- `pnpm exec prisma generate` em `packages/database`;
- `prisma migrate deploy` nos bancos dev e test, até `20261014120000_assinatura`;
- copiar a `STRIPE_SECRET_KEY=sk_test_...` para o `apps/api/.env` de lá. O `.env` não viaja; o dono pega a chave no painel da Stripe.

**O que mais falta:** igual à seção de 13/10 abaixo.

**Ambiente local e Combinados:** iguais aos da seção de 11/10 abaixo.

## RETOMAR AQUI (noite de 2026-10-13 — Onda 2 começou: marco 1, cobrança pela Stripe) — histórico

**Estado:** produção = `baf335c` (#139). A `main` ganhou depois disso só docs (este PR). Nada pela metade em branch nenhuma. Última migração: `20261013120000_notificacoes`.

**Feito em 13/10 (#132–#139, tudo em produção):**
- Prévia da Aparência numa moldura só: Celular/Computador e Modo escuro.
- Medidas recomendadas: logo 512×512 e capa 1600×400.
- Logo com botão, como a capa, e com o título "Logo".
- Barra de topo do painel:
  - menu "…": Novidades, Central de ajuda, Aparência Claro/Escuro/Sistema;
  - menu da conta, com Faturas e Indique como "Em breve".
- Notificações e avisos (MIGRAÇÃO), sino com abas, e a tela de avisos do suporte.

**Onda 2 — o dono escolheu começar pelo marco 1 (BarChop cobra a assinatura):**
- Provedor: **Stripe**, conta de pessoa física (CPF), sem CNPJ.
- Plano aprovado: `.claude/plans/cobranca-do-barchop.plan.md`, em 6 PRs:
  1. `planos.ts` em `@barchop/formato` e ADR-0010;
  2. assinatura no banco (MIGRAÇÃO);
  3. limite de profissionais;
  4. Stripe: Checkout, Portal, webhook e o script dos preços;
  5. tela do plano no painel;
  6. site (`/precos`, `/gratis`) e termos.
- Decisões do dono:
  - GR Barber **paga**, sem cortesia;
  - `/precos` mostra a tabela, `/gratis` leva ao cadastro com o Grátis em destaque;
  - as decisões propostas no plano foram aceitas: recepção não conta, existentes ganham 14 dias a partir do deploy, sem pagar cai no Grátis sem apagar nada, só cartão até o Pix se confirmar;
  - marco 2: a gorjeta vai 100% para quem atendeu, e o desconto reduz o valor que é dividido.
- PRD: marco 1 `in-progress`.
- **Conta na Stripe criada pelo dono em 13/10:**
  - categoria Software (SaaS);
  - descrição no extrato `BARCHOP.COM.BR`, descrição curta `BARCHOP`.

**Próximo passo (nesta ordem):**
1. O dono põe a chave de teste no `barchop/apps/api/.env` como `STRIPE_SECRET_KEY=sk_test_...`. Nunca colar a chave no chat; conferir só o prefixo.
2. O dono vê se o Pix aparece em Formas de pagamento, e se é recorrente.
3. O dono configura o Portal do cliente nos dois modos: trocar cartão, faturas e cancelar no fim do período ligados; trocar plano e quantidade desligados.
4. Começar o PR 1 com `ecc:tdd-workflow`. Os PRs 1 a 3 não precisam da Stripe; a partir do PR 4, a chave é necessária.

**O que mais falta (depois da Onda 2 ou quando o dono pedir):**
- telas de UI/UX por print;
- `barbearia-teste` em produção (o aviso de teste de 13/10 só sai pelo banco);
- G4 (docs da onda 1);
- conferir no navegador a foto do membro e o serviço novo;
- razão social/CNPJ/DPO "a preencher" no site;
- G3 (GR Barber) só quando o dono pedir.

**Ambiente local e Combinados:** iguais aos da seção de 11/10 abaixo.

## RETOMAR AQUI (2026-10-12 — PRD da Onda 2 na main, Onda 2 adiada) — histórico

**Estado:** produção segue em `336717d` (#128); a `main` só ganhou docs depois disso (#129, #130 e este PR). Nada pela metade em branch nenhuma. Sem migração nova (última: `20261012120000_aparencia`).

**Onda 2 (dinheiro) — PRD pronto, mas o dono decidiu NÃO começar agora** (não propor `/plan` dela sem ele pedir):
- PRD: `.claude/prds/onda-2-dinheiro.prd.md` (#130). Quatro marcos, nessa ordem:
  1. BarChop cobra a assinatura.
  2. Caixa do dia e comissões: acerto por profissional, regra "de quem é o cliente × quem atendeu"; o cliente é de quem o atendeu primeiro e o dono troca à mão.
  3. Planos da barbearia para o cliente, com pagamento online e o dinheiro na conta da própria barbearia; o BarChop não cobra taxa sobre essas vendas.
  4. Relatórios.
- O que o PRD mestre (`barchop-saas.prd.md`) passou a registrar:
  - o piloto da GR Barber só começa com o sistema pronto, Onda 2 incluída;
  - sem entrevistas com outras barbearias;
  - o clube de assinatura subiu da Onda 3 para a 2.
- Preços decididos: Grátis (1 profissional, agendamentos sem limite), Essencial R$ 34,90 + R$ 10 por extra (até 3), Completo R$ 44,90 + R$ 15 por extra. Anual com 2 meses grátis. Teste de 14 dias com tudo liberado, sem cartão.
- Referências em `.claude/prds/referencias/`: as duas análises do Barbeiro.app e a pesquisa de preços dos concorrentes.
- Trava o `/plan` do marco 1:
  - CNPJ ou razão social (nenhum provedor abre conta sem);
  - escolha do provedor de pagamento;
  - custos da mensagem de WhatsApp na Meta, da taxa do provedor e da VM.
- O marco 2 não depende de gateway nem de CNPJ.

**O que falta (perguntar ao dono a ordem):** os itens 1 a 5 e 7 da lista da seção abaixo seguem valendo. O item 6 (Onda 2) virou o bloco acima e está adiado.

**Ambiente local e Combinados:** iguais aos da seção abaixo.

## RETOMAR AQUI (noite de 2026-10-11 — a tela Aparência inteira, marcos A a H, tudo em produção) — histórico

**Estado:** `main` = **produção** = `336717d` (até o #128; cada deploy conferido no ar com curl e grep nos chunks — por último: `PUT /barbearias/me/aparencia/layout-dos-servicos` dá 401 sem token (rota que não existe dá 404), "Categorias de serviço" no chunk da página pública e "Layout dos serviços" no de `/painel/configuracoes/aparencia`). Nada pela metade em branch nenhuma. **Migração nova:** `20261012120000_aparencia` (aplicada em produção pelo dono, e no dev e no test).

**A Aparência** (pedido do dono com o guia e as prints do Barbeiro.app; plano em `.claude/plans/aparencia.plan.md`, que tem as decisões e as armadilhas): `/painel/configuracoes/aparencia`, só o dono, área nova `aparencia` no índice (agora **6** áreas). Barbearia que nunca publicou fica exatamente como antes (tema BarChop = os tokens).
- #121 (A) `@barchop/formato/aparencia`: 17 temas (BarChop + os 16 da referência, descrições nossas), paleta pura com contraste WCAG garantido em teste, `normalizarAparencia`. Token novo `onAccent` (texto sobre a marca).
- #122 (B, **migração**) colunas `aparencia` (no ar) e `aparencia_rascunho` (**decisão do dono: rascunho guardado no servidor** até publicar/descartar); rotas PUT rascunho, POST publicar (409 sem rascunho), DELETE rascunho; hex estrito no schema.
- #123 (C) a página pública aplica a aparência publicada: `<style>` nos três blocos do tokens-css (só hex) + `<script>` do modo padrão; botão lua/sol quando o dono deixa (escolha em `pagina.<slug>.modo`, nunca `painel.tema`); texto sobre a marca vira `--cor-on-accent` em todos os componentes; `--cor-accent-on-dark` nas iniciais da fachada.
- #124 (D) a tela: blocos 1 (logo/capa → atalho pra Marca), 2 (temas com filtro, "personalizado · Voltar ao original", modo padrão, Sim/Não do botão do cliente) e 3 (16 cores, outra cor em hex, fundo por modo); rascunho gravado a cada mudança, uma gravação por vez; barra Publicar/Descartar presa ao pé; "Não guardado · Tentar de novo" quando falha. Publicar decide a área.
- #125 (G) ajuste fino: cantos, botão (sólido/contorno/gradiente), cards (plano/elevado/borda) e as nove cores por modo — variáveis com o valor de hoje como reserva (`var(--raio-botao, var(--raio-md))`), então o painel não muda. Marca herdada no escuro clareia até 3:1 (o Carvão sumia). **Corrigiu bug que estava no ar desde o #123:** o filtro de hex só aceitava maiúsculas e o BarChop personalizado no escuro vazava o claro.
- #126 (E) prévia ao vivo: iframe da página de verdade numa coluna presa à direita (celular/computador, Início/Agendar, claro/escuro, Atualizar, Ampliar num `<dialog>`, Abrir a página); rascunho por `postMessage` com origem conferida dos dois lados (cross-origin em produção: `painel.` → `<slug>.`), nunca pela URL.
- #127 (F) a letra: Roboto, Poppins, Montserrat, Open Sans e Lato em `barchop/font/` (recorte latino + licença, como a Inter), **sem pré-carga** (o painel segue só com Clash e Inter); a Inter virou `--fonte-inter` com `--fonte-corpo: var(--fonte-inter)` no `:root`; títulos em outra fonte e tamanho do texto (régua `--texto-*` a 0,9/1,1).
- #128 (H) layout dos serviços (lista agrupada × abas de categoria), **salva na hora** e leva junto o rascunho pendente; abas são um `tablist` acessível na página inicial. O passo Agendar segue em lista.

**Ambiente local:** `migrate deploy` nos bancos dev e test ao trocar de máquina (última migração: `20261012120000_aparencia`). O banco dev da `layout-dev` ficou com uma aparência que o dono testou (publicado Clássico + Poppins + Espaçoso; rascunho Oceano + Pílula + Open Sans) — não apagar sem perguntar. Pra ver o painel dev sem senha: gerar um JWT com o `JWT_SECRET` do `apps/api/.env` (payload `{tipo:"barbeiro", barbeiroId, barbeariaId, iat}`) e gravar em `localStorage["sessao.barbeiro"]` + `["sessao.barbearia"]`; um 401 (ex.: a API dev reiniciando com o `tsx watch`) derruba a sessão por regra. O servidor web dev travado ("Next stale", erro de worker) se resolve matando o PID da porta 3000 e subindo de novo.

**O que falta (perguntar ao dono a ordem):**
1. Aparência, depois: Histórico de alterações (adiado pelo dono; seria pras Configurações todas); abas também no passo Agendar (decidido que não, por ora); barra do proprietário dentro da prévia (a referência tem; aqui não).
2. Mais telas de UI/UX — o dono manda print por print ("não divida em quadrados").
3. Conferir no navegador o que só os testes cobriram: capa (Configurações) e foto do membro com o `CampoDeImagem` novo, a logo no painel (aba Marca), a tela de serviço novo e o editar membro do #110 em produção.
4. G4 — docs da onda 1.
5. `barbearia-teste` em produção: apagar ou manter.
6. Onda 2 (dinheiro): caixa, cobrança, planos — começar pelo PRD (`ecc:plan-prd`); preços/plano grátis do site entram aqui.
7. Solta: razão social/CNPJ/DPO "a preencher" (`apps/web/src/site/controlador.ts`).

**Combinados:** um PR por item, TDD RED → GREEN, português; push, PR e merge por mim só com "pode mergear" do dono no turno ("aprovado" é aprovação visual); `gh pr merge` passa no modo automático. **PR empilhado:** depois de mesclar a base, `gh pr edit <n> --base main` e conferir antes de mesclar o de cima (o GitHub não troca sozinho sem apagar o branch). Telas sem caixas: colunas sem moldura com título pequeno, linhas finas, pílulas no lugar de select/checkbox de poucas opções, Salvar/Descartar só quando muda (por grupo), frase do efeito antes da ação; conferir no navegador em 375 e 1440. Prettier não é do projeto — não rodar (reformata o arquivo inteiro). Deploy: o dono roda na VM sozinho e já sabe os comandos (não passar), rebuildando o `migrar` quando houver migração; eu confiro com curl e grep nos chunks.

## RETOMAR AQUI (fim de 2026-10-11 — Open Graph, semana sombreada, por profissional, no celular e horas nos livres, tudo em produção) — histórico

**Estado:** `main` = **produção** = `41465d5` (até o #119; #114 a #117 e #119 só web, sem migração, conferidos no ar em 2026-10-11 com `/health`, curl e grep: `og:image` de `https://www.barchop.com.br/` → 200 `image/png` no `www` e na raiz, sem 308; no chunk de `/painel/agenda`, `profissionais=` (#115) e `Filtrar por profissional` (#116); no CSS da agenda, `minmax(120px, 1fr)` (#117) e o `.livre` com `color:var(--cor-muted)` (#119)). Nada pela metade em branch nenhuma. Nenhuma migração nova desde `20261011120000_categoria_fechada`.

**Também de 2026-10-11 (#116–#120):**
- #119 **horários livres com a hora escrita** (pedido do dono; `b8f0b27` RED → `975954b` GREEN): cada faixa livre mostra a hora (09:00, 09:15, 09:30…) o tempo todo, no canto de cima, miúda e no cinza do eixo (`--cor-muted`); ao passar o mouse acende como antes. Pausa, fechado, ocupado e horário passado seguem sem hora. Contraste: no claro, em texto pequeno, fica abaixo de 4,5:1 — trocar o tom se o dono achar difícil de ler.
- #120 docs: este RETOMAR AQUI.
- #116 **semana por profissional** (`b36967d` RED → `213963d` GREEN): pílulas "Todos · Rafael · Ana" na semana, pra dono e recepção (não no dia, que já tem uma coluna por pessoa; não pro profissional). Escolhida uma pessoa (`?profissional=` na URL, mantido ao andar e ao trocar de vista), a semana mostra só os agendamentos e o expediente dela — pausa, folgas e o horário livre, que já leva ela pro Novo agendamento. Conferido em 1440.
- #117 **semana no celular** (`c46e866` RED → `8e2cf6c` GREEN → `169a1b0` teste sem CRLF): em 375 as sete colunas se sobrepunham (o `min-width: 120px` ia nos itens, com trilhas `minmax(0, 1fr)`). Os 120px vão nas trilhas, e cabeçalho e corpo têm a mesma largura mínima pra rolarem juntos dentro do quadro. Conferido em 375: colunas de 120px, página sem rolagem horizontal, cabeçalho alinhado depois de rolar. O eixo das horas rola junto (não fica fixo).

**Feito em 2026-10-11 (#113–#118):**
- #113 e #118 docs.
- **#89 decidido:** a grade da agenda continua clicável de 15 em 15 (sem código).
- #114 **imagem de Open Graph da home**: `app/(marketing)/opengraph-image.tsx`, 1200×630 gerado no build com a Clash Grotesk do repositório (TTF estáticos; o gerador não lê woff2). O Next serve em `/opengraph-image-<hash>`, que no host do site passava no formato de slug e ia pro subdomínio de uma barbearia: o `matcher` do `proxy.ts` deixa esse caminho de fora. Termos e Privacidade herdam a imagem.
- #115 **semana da agenda sombreada**: 7 consultas da rota do dia (`ocupacaoDoDia`, sem rota de período), presas ao domingo; a semana também busca as folgas. `expediente` da grade virou registro por data. **Regras do dono:** na coluna que junta a equipe só fica sombreado onde ninguém atende ("Pausa" quando todos no turno param; "Fechado" fora de todos os turnos, inclusive o vão entre turnos); um horário fica livre se alguém pode atender (no turno, fora da pausa, sem folga e sem agendamento dele) e leva essa lista pro Novo agendamento (`?profissionais=`), que oferece só essas pessoas — sendo uma, já escolhida; trocar dia ou hora tira a restrição. Todos em pausa = sem horário. Limite não visto: um agendamento que cubra a largura da coluna da semana pode esconder o horário livre de outro embaixo (vista de Dia ou o filtro por profissional resolvem).
- Convite pendente não entra na agenda nem na ocupação (`PODE_ATENDER` = ativo, atende e com senha) — foi o que confundiu o teste do dono com a Ana.

**G3 adiado:** o dono decidiu (2026-10-08) que a GR Barber ainda não entra em produção. Não propor até ele pedir.

**Ambiente local:** ao trocar de máquina, `migrate deploy` nos bancos dev e test (última migração: `20261011120000_categoria_fechada`). Banco dev da `layout-dev`: casa de segunda a sábado, 9–19; Rafael Dono com pausa 12–13 e folga na quarta; **Ana Souza ativada só no dev** (senha `ana-dev-123`, sem aceitar convite) com segunda 10–18 e pausa 12–13. Sem clientes. O `TaskStop` não derruba os filhos do `pnpm dev`: encerrar pelos PIDs das portas 3000 e 3333.

**O que falta (perguntar ao dono a ordem):**
1. Mais telas de UI/UX — o dono manda print por print ("não divida em quadrados").
2. Conferir no navegador o que só os testes cobriram: capa (Configurações) e foto do membro com o `CampoDeImagem` novo, a logo no painel (aba Marca), a tela de serviço novo e o editar membro do #110 em produção.
3. G4 — docs da onda 1.
4. `barbearia-teste` em produção: apagar ou manter.
5. Onda 2 (dinheiro): caixa, cobrança, planos — começar pelo PRD (`ecc:plan-prd`); preços/plano grátis do site entram aqui.
6. Solta: razão social/CNPJ/DPO "a preencher" (`apps/web/src/site/controlador.ts`).

**Combinados:** um PR por item, TDD RED → GREEN, português; push, PR e merge por mim só com "pode mergear" do dono no turno ("aprovado" é aprovação visual); `gh pr merge` passa no modo automático. Telas sem caixas: colunas sem moldura com título pequeno, linhas finas, pílulas no lugar de select/checkbox de poucas opções, Salvar/Descartar só quando muda (por grupo), frase do efeito antes da ação; conferir no navegador em 375 e 1440. Deploy: o dono roda na VM sozinho e já sabe os comandos (não passar), rebuildando o `migrar` quando houver migração; eu confiro com curl e grep nos chunks.

## RETOMAR AQUI (2026-10-11 — editar membro sem caixas e Cancelar no novo agendamento, tudo em produção) — histórico

**Estado:** `main` = **produção** = `305e764` (até o #112; #110 e #112 só web, sem migração, os dois conferidos no ar em 2026-10-11 com `/health` e grep nos chunks — #110: "perde o acesso ao painel" e "Reativar devolve os dois" em `/painel/equipe/[id]`; #112: "Cancelar" e `.replace(` no chunk de `/painel/agendamentos/novo`). Nada pela metade em branch nenhuma. Nenhuma migração nova desde `20261011120000_categoria_fechada`.

**Feito em 2026-10-10 (#110):**
- **Editar membro sem caixas** (pedido do dono): topo no desenho do detalhe do cliente ("← Equipe", nome, selo da situação, resumo do papel); duas colunas sem caixas — dados e jornada à esquerda, foto, serviços e situação à direita (uma coluna no celular). **Cada grupo salva sozinho** (dados, jornada, serviços), com Salvar/Descartar só quando aquele grupo mudou. Situação com a frase do efeito antes de Reenviar/Desativar. Convidar membro numa coluna só. Peça nova `componentes/Grupo` (a `Secao` sem moldura; as Configurações seguem com a `Secao`).
- **Bug corrigido (estava em produção):** depois de "Salvar jornada"/"Salvar serviços" a tela voltava pro valor antigo (a API gravava certo): o GET antigo sobrescrevia a resposta do salvar. Agora a última resposta do GET e a base gravada ficam separadas.

**Feito em 2026-10-11 (#111–#112):**
- #111 docs: este RETOMAR AQUI.
- #112 **Cancelar no novo agendamento** (pedido do dono): botão abaixo do Agendar, no fecho, que volta pra tela anterior (`router.back()` — a tela abre do Hoje, da Agenda, da lista e do detalhe do cliente). Dia e hora agora trocam a URL com `router.replace` (com `push` o voltar caía na mesma tela). Limite: aberto direto numa aba nova, sem histórico, o Cancelar não faz nada. No teste, `navegacaoFalsa.back`.
- `gh pr merge` voltou a passar no modo automático (com o "pode mergear" do dono).

**G3 adiado:** o dono decidiu (2026-10-08) que a GR Barber ainda não entra em produção. Não propor até ele pedir.

**Ambiente local:** ao trocar de máquina, `migrate deploy` nos bancos dev e test (última migração: `20261011120000_categoria_fechada`). O banco dev da barbearia `layout-dev` está sem horário de funcionamento e sem clientes: nenhum dia com vaga no novo agendamento.

**O que falta (perguntar ao dono a ordem):**
1. Mais telas de UI/UX — o dono manda print por print ("não divida em quadrados").
2. Conferir no navegador o que só os testes cobriram: capa (Configurações) e foto do membro com o `CampoDeImagem` novo, a logo no painel (aba Marca), a tela de serviço novo e o editar membro do #110 em produção.
3. G4 — docs da onda 1.
4. Sombrear também a vista de semana da agenda (hoje só o dia; precisa de 7 consultas ou rota de período).
5. `barbearia-teste` em produção: apagar ou manter.
6. Onda 2 (dinheiro): caixa, cobrança, planos — começar pelo PRD (`ecc:plan-prd`); preços/plano grátis do site entram aqui.
7. Soltas: razão social/CNPJ/DPO "a preencher" (`apps/web/src/site/controlador.ts`); imagem de Open Graph da home; pergunta do #89 (só hora cheia clicável na grade?).

**Combinados:** um PR por item, TDD RED → GREEN, português; push, PR e merge por mim só com "pode mergear" do dono no turno ("aprovado" é aprovação visual). Telas sem caixas: colunas sem moldura com título pequeno, linhas finas, pílulas no lugar de select/checkbox de poucas opções, Salvar/Descartar só quando muda (por grupo), frase do efeito antes da ação; conferir no navegador em 375 e 1440. Deploy: o dono roda na VM sozinho e já sabe os comandos (não passar), rebuildando o `migrar` quando houver migração; eu confiro com curl e grep nos chunks.

## RETOMAR AQUI (fim de 2026-10-09 — categoria fechada, Inter local e telas sem caixas, tudo em produção) — histórico

**Estado:** `main` = **produção** = `4874b7c` (até o #108; cada deploy conferido no ar com curl e grep nos chunks). Nada pela metade em branch nenhuma. A migração `20261011120000_categoria_fechada` está aplicada em produção e no banco local de desenvolvimento.

**Feito em 2026-10-09 (#101–#108):**
- **Categoria do serviço em lista fechada** (plano `.claude/plans/categoria-fechada.plan.md`). #101 (API, **migração**): `CATEGORIAS_DE_SERVICO` em `@barchop/formato` — cabelo, barba, combo, sobrancelha, quimica ("Química e tratamentos"), infantil; a migração converteu o texto livre por palavra-chave (sem acento e sem caixa; não casou = sem categoria, caso do "CEBELO") e pôs o CHECK; a API valida com `enum`. #102 (telas): pílulas no cadastro, seções da página pública e da lista do painel na ordem da lista com `ROTULO_DA_CATEGORIA`, ícone por valor. #104: `categoriaConhecida()` — valor fora da lista vira "sem categoria" em vez de sumir (no primeiro deploy o web novo subiu antes do `migrar` e o serviço sumiu da página).
- #103 **Inter self-hosted** em `barchop/font/Inter/` (Inter 4.1, recorte latino, licença OFL) por `next/font/local`, com `tests/app/fontes.test.ts`: o build do web tinha quebrado na VM ao baixar a fonte do `fonts.gstatic.com`. O build não depende mais de internet pras fontes.
- #105 **cadastro de serviço**: prévia "Como o cliente vê" (o `CartaoDeServico`, `inert`) na coluna da direita com a foto embaixo; `CampoDeImagem` sem o input cru do navegador (botão "Escolher/Trocar foto", lugar "Sem foto" tracejado, Remover discreto) — vale também pra capa e foto do membro; rodapé Salvar/Cancelar | Desativar com a frase do efeito; preço abre com vírgula.
- #106 **detalhe do cliente sem caixas**: topo com "← Clientes", resumo ("N agendamentos · próximo em … · último em …") e as ações WhatsApp e Agendar (`BotaoLink`; `linkDoZap` em `painel/whatsapp.ts`); histórico em Próximos/Anteriores com cada linha levando ao agendamento; dados com Salvar/Descartar só quando algo mudou.
- #107 **folgas sem caixas**; o `FormularioDeBloqueio` (também da janela "Bloquear horário" da agenda) ganhou membro e "Dia inteiro / Só algumas horas" em pílulas, o Até acompanhando o De, atalhos de motivo (Folga, Férias, Almoço, Médico) e a frase "X fica fora da agenda …"; a lista mostra o período por extenso (`formatarPeriodo`).
- #108 **página pública**: a Equipe foi pra lateral, logo abaixo do Horário de funcionamento.
- **Lição do deploy (de novo):** com migração, o `migrar` precisa ser rebuildado e subido — ficou pra trás no #97 e no #101.

**G3 adiado:** o dono decidiu (2026-10-08) que a GR Barber ainda não entra em produção. Não propor até ele pedir.

**Ambiente local:** ao trocar de máquina, `migrate deploy` nos bancos dev e test (migração nova: `20261011120000_categoria_fechada`). Sem login, o dev deu 404 em `/painel/servicos/novo` e `/painel/clientes/novo`; logado, abriu normal.

**O que falta (perguntar ao dono a ordem):**
1. Mais telas de UI/UX — o dono manda print por print ("não divida em quadrados").
2. Conferir no navegador o que só os testes cobriram: capa (Configurações) e foto do membro com o `CampoDeImagem` novo, a logo no painel (aba Marca) e a tela de serviço novo.
3. G4 — docs da onda 1.
4. Sombrear também a vista de semana da agenda (hoje só o dia; precisa de 7 consultas ou rota de período).
5. `barbearia-teste` em produção: apagar ou manter.
6. Onda 2 (dinheiro): caixa, cobrança, planos — começar pelo PRD (`ecc:plan-prd`); preços/plano grátis do site entram aqui.
7. Soltas: razão social/CNPJ/DPO "a preencher" (`apps/web/src/site/controlador.ts`); imagem de Open Graph da home; pergunta do #89 (só hora cheia clicável na grade?).

**Combinados:** um PR por item, TDD RED → GREEN, português; push, PR e merge por mim só com "pode mergear" do dono no turno ("aprovado" é aprovação visual). Telas sem caixas: colunas sem moldura com título pequeno, linhas finas, pílulas no lugar de select/checkbox de poucas opções, Salvar/Descartar só quando muda, frase do efeito antes da ação; conferir no navegador em 375 e 1440. Deploy: o dono roda na VM sozinho e já sabe os comandos (não passar), rebuildando o `migrar` quando houver migração; eu confiro com curl e grep nos chunks.

## RETOMAR AQUI (fim de 2026-10-08, noite — polimento de UI/UX e logo, tudo em produção) — histórico

**Estado:** `main` = **produção** = `4cc2296` (até o #99, conferido no ar com curl e grep no bundle e no CSS). Nada pela metade em branch nenhuma. A migração `20261010120000_logo_da_barbearia` está aplicada em produção e no banco local de desenvolvimento.

**Feito em 2026-10-08 à tarde (#92–#99, UI/UX pedido pelo dono, print por print):**
- #92 trilha "Primeiros passos": barra de progresso, próximo passo destacado (único botão amarelo), número no círculo, feitos viram selo, Recolher/Mostrar (`localStorage` `painel.trilha`), "Esperando o primeiro cliente". #93 as ações viram rodapé do cartão (`IconeSeta` novo).
- #94 detalhe do agendamento **sem blocos**: faixa do próximo passo (caminho Pendente → Confirmado → Concluído; só as ações do estado, com verbo; Cancelar com confirmação inline; Reabrir/Reativar/Desfazer falta), corpo em duas colunas sem caixas, observações com Salvar/Descartar só quando mudam.
- #95 página pública: capa 4:1 no desktop, atalhos Mapa/WhatsApp/Instagram no topo, lateral sem moldura com "Agendar agora" no topo (no celular segue grudado no rodapé), serviços em lista única, equipe sem cartões. #99 selo de aberto + endereço numa linha; no desktop os atalhos à direita.
- #96 página pública e fluxo do cliente seguem o tema do sistema; o site de marketing segue claro pelo host (`scriptDeTema(hostDoSite(NEXT_PUBLIC_URL_DO_SITE))` em `src/painel/tema.ts`).
- #97 (API, **migração**) logo: `logo_chave` + `logo_formato` (redonda/quadrada/livre), `logo_url` apagada; `POST /barbearias/me/logo?formato=` e `DELETE`; PATCH só `logoFormato`. #98 (telas) `painel/logo.ts` (sugere a moldura pelos pixels; 512px WebP com alfa — a capa segue em JPEG), `LogoDaBarbearia`, `CampoDaLogo` na aba Marca, logo na fachada (metade sobre a capa), no topo do fluxo e na marca do painel.
- **Lição do deploy do #97:** o `migrar` tem imagem própria (target `migrar` do `api.Dockerfile`). Buildar só a `api` deixou o `migrar` velho ("No pending migrations") e a API nova deu 500 (`column barbearia.logo_chave does not exist`). Com migração: `docker compose build migrar` + `docker compose up migrar`.

**G3 adiado:** o dono decidiu (2026-10-08) que a GR Barber ainda não entra em produção. Não propor até ele pedir (`/barbearias/gr-barber` dá 404 em produção — esperado).

**Ambiente local:** a API de dev ficou fora do ar depois do `prisma generate` do #97 (o `tsx watch` vivo, sem servidor) — reiniciar `pnpm dev` em `apps/api`. Ao trocar de máquina, rodar `migrate deploy` nos bancos dev e test (migração nova: `20261010120000_logo_da_barbearia`).

**O que falta (perguntar ao dono a ordem):**
1. Conferir a logo no painel em produção (aba Marca e barra lateral): só os testes cobriram; a sessão local do painel tinha caído.
2. Mais telas de UI/UX — o dono vinha mandando print por print.
3. G4 — docs da onda 1.
4. Sombrear também a vista de semana (hoje só o dia; precisa de 7 consultas ou rota de período).
5. `barbearia-teste` em produção: apagar ou manter.
6. Onda 2 (dinheiro): caixa, cobrança, planos — começar pelo PRD (`ecc:plan-prd`); preços/plano grátis do site entram aqui.
7. Soltas: categoria "CEBELO" nos dados do dono (aparece na página pública); razão social/CNPJ/DPO "a preencher" (`apps/web/src/site/controlador.ts`); imagem de Open Graph da home; pergunta do #89 (só hora cheia clicável na grade?).

**Combinados:** um PR por item, TDD RED → GREEN, português; push, PR e merge por mim com "pode mergear" do dono no turno. Telas sem pilha de caixas com título: ação principal em destaque, resto sem moldura. Deploy: o dono roda na VM sozinho e já sabe os comandos (não passar), rebuildando o `migrar` quando houver migração; eu confiro com curl e grep no bundle.

## RETOMAR AQUI (fim de 2026-10-08 — painel v2 completo e em produção) — histórico

**Estado:** `main` = **produção** (até o #90, conferido no ar com curl e grep no bundle do painel). Nada pela metade em branch nenhuma. **Painel v2 completo** (os 6 marcos do PRD `painel-v2.prd.md`).

**Feito em 2026-10-08 (#79–#90):**
- Marco 5 — Listas (`painel-v2-listas.plan.md`): #79 serviços por categoria + pílulas + busca; #80 `GET /clientes?faixa=recentes|sumidos` + `contagens`; #81 clientes com pílulas contadas no servidor (faixa na URL); #82 equipe com pílulas e Situação; #83 docs.
- Marco 6 — Agenda (`painel-v2-agenda.plan.md`): #84 a ocupação devolve `janela`/`pausa` de cada profissional; #85 vista de dia sombreia fora do expediente e a pausa, sem horário livre ali; #86 faixa de resumo + "Agora"; #87 "Bloquear" na agenda (formulário extraído de Folgas; coluna única desenha bloqueios); #88 docs.
- #89 grade da agenda dividida por hora (pedido do dono): uma linha por hora cheia, eixo de hora em hora; o clique continua de 15 em 15.
- #90 tipo do `packages/formato/tests/regras.test.ts` corrigido: `pnpm -r --no-bail type-check` limpo nos 6 pacotes.

**G3 adiado:** o dono decidiu (2026-10-08) que a GR Barber ainda não entra em produção. Não propor até ele pedir.

**O que falta (perguntar ao dono a ordem):**
1. G4 — docs da onda 1.
2. Sombrear também a vista de semana (hoje só o dia; precisa de 7 consultas ou rota de período).
3. `barbearia-teste` em produção: apagar ou manter.
4. Onda 2 (dinheiro): caixa, cobrança, planos — começar pelo PRD (`ecc:plan-prd`); preços/plano grátis do site entram aqui.
5. Soltas: razão social/CNPJ/DPO "a preencher" (`apps/web/src/site/controlador.ts`); imagem de Open Graph da home; telas do 3g e várias horizontais não vistas no navegador; cartaz/janela não vistos no tema claro e cartaz no celular.
6. Pergunta em aberto (#89): na grade, só hora cheia clicável?

**Combinados:** um PR por item, TDD RED → GREEN, português; push, PR e merge por mim com "pode mergear" do dono no turno; telas novas com aprovação visual (375 e 1440). Deploy: o dono roda na VM, **um comando por vez** (`git pull` → `docker compose build api` (+ `migrar`) → `build web` → `up -d`); eu confiro com curl e grep no bundle.

## RETOMAR AQUI (2026-10-08, tarde — painel v2 completo na main) — histórico

**Estado:** **painel v2 completo** (os 6 marcos do PRD `painel-v2.prd.md`). Hoje entraram o marco 5 (Listas, #79–#83) e o marco 6 (Agenda, plano `painel-v2-agenda.plan.md`): #84 a ocupação devolve `janela`/`pausa` de cada profissional; #85 a vista de dia sombreia fora do expediente e a pausa e não oferece horário livre ali; #86 faixa de resumo + "Agora"; #87 "Bloquear" na agenda (janela com o formulário extraído de Folgas; coluna única passa a desenhar bloqueios). **Produção = marco 4** (`8fff69d`, último conferido). **Primeiro:** deploy dos marcos 5 e 6 juntos — API e web, sem migration: `git pull` → `docker compose build api` → `docker compose build web` → `docker compose up -d`; conferir `/health`, `GET /clientes?faixa=sumidos` e `GET /barbearias/me/ocupacao?data=` sem login = 401, `/painel/agenda`. Nada pela metade em branch nenhuma.

**Depois (perguntar ao dono a ordem):** G3 (GR Barber em produção com `lembrete_ativo = false`), G4 (docs da onda 1), soltas: dados legais (razão social/CNPJ/DPO); `barbearia-teste` em produção; `packages/formato` com erro de tipo em `tests/regras.test.ts` (já na `main` antes do marco 5); sombrear a semana também (marco 6 deixou só no dia).

## RETOMAR AQUI (2026-10-08 — marco 5 completo na main) — histórico

**Estado:** marco 5 do painel v2 (Listas) **completo** na `main` (plano `painel-v2-listas.plan.md`): #79 serviços por categoria + pílulas + busca; #80 `GET /clientes?faixa=recentes|sumidos` + `contagens` (API, types, api-client e dublê com `hoje` na semente); #81 clientes com pílulas contadas no servidor; #82 equipe com pílulas e Situação. **Produção = marco 4** (`8fff69d`). **Primeiro:** deploy do marco 5 — API e web, sem migration: `git pull` → `docker compose build api` → `docker compose build web` → `docker compose up -d`; conferir `/health`, `GET /clientes?faixa=sumidos` sem login = 401, `/painel/clientes`. Nada pela metade em branch nenhuma.

**Depois (perguntar ao dono a ordem):** marco 6 do painel v2 (Agenda: resumo do dia, "Agora", "Bloquear" na agenda, almoço sombreado — plano a criar com `ecc:plan`), G3 (GR Barber com `lembrete_ativo = false`), G4 (docs), soltas (dados legais; `barbearia-teste` em produção; `packages/formato` com erro de tipo em `tests/regras.test.ts`, já na `main` antes do marco 5).

## RETOMAR AQUI (2026-10-07, fim da noite — marco 4 completo na main) — histórico

**Estado:** `main` = `8fff69d` (marco 4 do painel v2, Hoje, completo: #75 ocupação na API, #76 link/QR/cartaz, #77 próximos + ocupação + layout). **Produção = `3e3f80d`** (1s-c no ar, conferido com curl). **Primeiro:** deploy do marco 4 — API e web, sem migration: `git pull` → `docker compose build api` → `docker compose build web` → `docker compose up -d`, e conferir (`/health`; `GET /barbearias/me/ocupacao` sem login = 401; `/painel`). Nada pela metade em branch nenhuma.

**Depois (perguntar ao dono a ordem):** marco 5 do painel v2 (Listas: serviços por categoria, clientes e equipe com pílulas e tabela nova — plano a criar com `ecc:plan` do PRD `painel-v2.prd.md`), marco 6 (Agenda), G3 (GR Barber com `lembrete_ativo = false`), G4 (docs) e as soltas do item 4 abaixo.

### Bloco anterior (marco 3 completo)

**Feito depois do bloco abaixo (PRs #65–#72):**
- Marco 3 do painel v2 **completo**: 3e #65 regras na API (migration `20261009120000_regras_de_agendamento`), 3f #66 tela Regras + 5ª área + Novo agendamento com token, 3g #67 cliente obedece os prazos (botões somem + WhatsApp/telefone da casa).
- Página pública sem a fita listrada, com ou sem capa (#68, #69).
- **Todas as telas horizontais no desktop** (pedido do dono): Configurações (#66), painel (#71), fluxo do cliente (#72), termos/privacidade (#70). Peças `apps/web/src/componentes/Colunas` (`LadoALado`, `CamposLadoALado`). Tela nova já nasce assim.
- **Onda 1s-b** (#70): `/termos`, `/privacidade`, links no rodapé, aceite no cadastro. Razão social, CNPJ e e-mail do DPO "a preencher" em `apps/web/src/site/controlador.ts` (o dono ainda não tem).

**O que falta (perguntar ao dono a ordem):**
1. ~~`onda-1s-c`~~ — **feito em 2026-10-07** (PR `onda-1s-c`): robots, sitemap, description/Open Graph, docs. **Onda 1s completa** no mínimo; precisa de deploy do web (sem migration).
2. ~~Marco 4 do painel v2 — Hoje~~ — **feito em 2026-10-07** (plano `painel-v2-hoje.plan.md`; PRs #75 ocupação na API, #76 link/QR/cartaz, `painel-v2-hoje-dia` próximos + ocupação + layout). Deploy: API e web, sem migration. Próximos: marcos 5 (Listas) e 6 (Agenda).
3. G3 (GR Barber com `lembrete_ativo = false`) e G4 (docs).
4. Soltas: dados legais a preencher; telas do 3g e várias horizontais não vistas no navegador; `barbearia-teste` em produção.

**Combinados (atualizados):** um PR por item, TDD RED → GREEN, português; **push, PR e merge por mim** com testes verdes (o dono reafirmou em 2026-10-07); telas novas com aprovação visual antes do merge. Deploy: o dono roda na VM (PC de casa ou notebook, MobaXterm), **um comando por vez**: `git pull` → `docker compose build api` (+ `migrar` se tiver migration) → `build web` → `up -d`; eu confiro produção com curl.

## RETOMAR AQUI (2026-10-07, fim do dia — marco 3 do painel v2 pela metade) — histórico

**Estado:** `main` em #63, nada pela metade em branch nenhuma. Produção no ar (G1); na VM roda a `main` até o #61.

**Feito hoje:** G1 (#56, #57, conferido de ponta a ponta, ver a seção abaixo); dívida dos ícones (#59: o que não pode ser link de barbearia não consulta a API); marco 3 do painel v2 (plano `painel-v2-regras-de-agendamento.plan.md`, decisões do dono lá dentro):
- **3a** #60 — pausa do almoço na jornada de cada profissional (API; migration `20261008120000_jornada_pausa`; `horario_na_pausa`). **Em produção.**
- **3b** #61 — pausa nas telas (jornada do membro + "Pausas da equipe" em Horários). **Em produção.**
- **3c** #62 — exceções por data da barbearia (API; migration `20261008130000_excecao_horario`; `GET/PUT/DELETE /barbearias/me/horarios/excecoes[/:data]`, `foraDoHorario`). **Não está na VM.**
- **3d** #63 — "Datas especiais" em Horários; `Aviso` ganhou o tom `atencao`. **Não está na VM** e o dono ainda não viu no navegador.

**Primeiro amanhã:** levar 3c+3d pra VM, um build por vez (1 OCPU; o `--build` de tudo junto levou 413 s e arrisca memória):
`cd ~/BarChop && git pull && cd barchop/infra && docker compose build migrar api && docker compose build web && docker compose up -d`; conferir `docker compose logs migrar | grep excecao_horario` e `curl -sI https://api.barchop.com.br/health`. Depois o dono olha Horários (pausas + datas especiais) em 375px e 1440px.

**3e feito** (regras de agendamento na API; diferenças do previsto no plano do marco 3). **Próximo no código:** **3f**. Histórico do 3e: Regras de agendamento na API, o maior PR do marco (7 colunas em `barbearia`, padrões = comportamento de hoje, só pra `origem = cliente`; token de membro desliga as regras na disponibilidade; prazos de remarcar/cancelar no `garantirAlteravel` dos caminhos do cliente). Depois **3f** (tela Regras, 5ª área, "X de 5") e **3g** (cliente obedece os prazos: botões somem + WhatsApp da casa). Fora do marco 3: G3 (GR Barber), `onda-1s-b`/`onda-1s-c`, dívidas do roadmap.

**Ao trocar de máquina:** em `barchop/`: `git checkout main && git pull`; `pnpm install` (se pedir pra recriar o `node_modules`: `pnpm install --config.confirmModulesPurge=false`); `migrate deploy` nos bancos dev **e** test (`pnpm --filter @barchop/database migrate:deploy`, e o mesmo com o `DATABASE_URL` do `apps/api/.env.test`, que tem BOM) — migrations novas desde 06/10: `20261008120000_jornada_pausa`, `20261008130000_excecao_horario`; `pnpm --filter @barchop/database generate` com a API de dev **parada** (EPERM na DLL do Prisma — pedir ao dono pra parar). Subir: `pnpm dev` em `apps/api` (3333) e `apps/web` (3000).

**Combinados (atualizados 2026-10-07):** um PR por item, TDD com commit RED e depois GREEN, português; push, PR **e merge** sem perguntar quando os testes passam (o dono reafirmou: "quero que vc de merge as PRs"). Telas novas: aprovação visual do dono antes do merge. Rodar os testes afetados + tsc + lint, e a suíte inteira quando mexer em `lib/disponibilidade.ts` ou `lib/agendamento.ts`. Skills só do ECC.

## RETOMAR AQUI (2026-10-07, G1 no ar) — histórico

**Produção no ar** (G1, plano `onda-1-g1-infra.plan.md`): PRs #56 (G1a: web standalone, `criar-suporte` no bundle) e #57 (G1b: `barchop/infra/`) mergeados pelo dono (o modo automático bloqueia `gh pr merge`: pedir o merge ao dono). Na VM (`~/BarChop`, na `main`; atualizar = `git pull` + `docker compose up -d --build` em `barchop/infra`): compose com postgres 18, migrar, api, web, caddy e backup; certificados da raiz e do coringa emitidos; `api.`, raiz e `painel.` respondendo 200; log do Caddy com `/lembretes/***`. VM: Ubuntu 26.04 ARM, 1 OCPU, 5,8 GB + swap 4 GB; iptables com 80/443/443udp salvos; Docker 29.8. Bucket `barchop-imagens` (namespace `grljjvpwv9ed`, `sa-saopaulo-1`), Customer Secret Key e chave do Resend nos `infra/.env` e `infra/api.env` da VM (só lá). Token da Cloudflare com Zone:Read + DNS:Edit. Acesso à VM pelo MobaXterm do PC de casa; repo público, clone por HTTPS.

**G1 conferido de ponta a ponta (2026-10-07):** conta de suporte de produção criada (e-mail do dono), fila do suporte abre vazia, cadastro de barbearia com o código chegando pelo Resend, capa subindo pro bucket e aparecendo em `<slug>.barchop.com.br`. A API vê o IP real do cliente (trustProxy ok). Ficou em produção a barbearia de teste `barbearia-teste` — apagar ou manter até o G3.

- **Onda 1:** blocos A–F, F4, G1 e G2 completos. Faltam **G3** (GR Barber entra com `lembrete_ativo = false`) e **G4** (docs).
- **Onda 1s (site):** #40 (home em `/`) feito; faltam `onda-1s-b` (termos + aceite no cadastro) e `onda-1s-c` (robots/sitemap/docs). Plano `onda-1s-site-de-marketing.plan.md`.
- **Serviços com foto e descrição:** #42–#44 feitos (plano `servicos-com-foto-e-descricao.plan.md`). Candidato: foto + descrição também na PerfilDaBarbearia.
- **Painel v2** (PRD `.claude/prds/painel-v2.prd.md`, 6 marcos): **marco 1** peças comuns completo (#45–#47, plano `painel-v2-pecas-comuns.plan.md`); **marco 2** Configurações em decisões completo (#48–#51, plano `painel-v2-configuracoes.plan.md`) + ajustes visuais pedidos pelo dono (#52 cartão em pé, #53 Identidade com os 2 quadros lado a lado, #54 "Próxima área faltando" no canto inferior direito).

**Próximo — perguntar ao dono qual:** marco 3 do painel v2 (**Regras de agendamento**, inclui pausa do almoço e exceções por dia; criar plano com `ecc:plan` a partir do PRD do painel v2) **ou** G3 (GR Barber).

**Ao trocar de máquina:** `git checkout main && git pull`, `pnpm install`, `migrate deploy` nos bancos dev **e** test (em `packages/database`; `.env.test` tem BOM; migrations novas desde 05/10: `lembrete_ativo`, `servico_descricao_foto`, `areas_decididas`, `areas_decididas_horarios`), `prisma generate` com a API de dev desligada (EPERM na DLL). Subir: `pnpm dev` em `apps/api` (3333) e `apps/web` (3000).

**Combinados de trabalho:** um PR por item, TDD com commit RED e depois GREEN, mensagens/PRs em português; push, PR e merge sem perguntar quando os testes passam. Rodar só os testes afetados + tsc + lint. Skills só do ECC (`ecc:*`), nunca superpowers.

## RETOMAR AQUI (2026-10-05, fim do dia)

**Estado:** `main` em PR #35. Onda 1: blocos A–F e **F4 completos**. Nada pela metade em branch nenhuma. Falta só o **G** (produção na OCI e piloto).

**O G começa pelo DNS, feito pelo dono nas contas (eu oriento):**
1. Cloudflare (Free): "Add a site" `barchop.com.br`, anotar os 2 nameservers.
2. Registro.br: desligar o DNSSEC se estiver ligado; trocar os servidores DNS pelos da Cloudflare; esperar a zona ficar "Active" (horas, até 48 h).
3. Com o IP público da VM da OCI: `A @` e `A *` (coringa) → IP, em "DNS only" — o TLS é do Caddy.
4. Token de API da Cloudflare só com `Zone → DNS → Edit` na zona, pro Caddy emitir o coringa por DNS-01. Segredo da VM: nunca no repo nem no chat.
5. Resend: adicionar o domínio, criar na Cloudflare os TXT/MX que ele pedir, esperar "Verified".

**G2 em três PRs (começado 2026-10-05, enquanto o DNS propaga):** **G2a feito** (branch `onda-1-bloco-g2a`): `lib/borda.ts` — `PROXIES_CONFIAVEIS` (saltos de proxy, vira `trustProxy` em forma de função porque os tipos do Fastify não aceitam número) e `ORIGENS_PERMITIDAS` (lista com coringa de um nível, `https://*.barchop.com.br`); em produção a API não sobe sem as duas; `buildApp({ ambiente })` pros testes. **G2b feito** (branch `onda-1-bloco-g2b`): limites no `POST` público de agendar (5/h por e-mail do lembrete, só quando há e-mail; 20/h por IP), nos próximos horários (60/min por IP) e no convite+reenvio da equipe (20/dia por barbearia, no escopo protegido). **Bug achado e corrigido:** o handler do `rateLimit()` do plugin marca a requisição na primeira passagem e pula os outros contadores da mesma rota — os limites por IP de auth (o 2º de cada lista) nunca rodavam; `contador` agora usa `createRateLimit` e lança o 429 com `Retry-After`. Intermitente visto: `tests/lib/fila.test.ts` (pg-boss real) às vezes não entrega o trabalho a tempo nesta máquina. **G2c feito** (branch `onda-1-bloco-g2c`): migration `20261005120000_lembrete_ativo` (`barbearia.lembrete_ativo`, ligado por padrão — decisão do dono 2026-10-05); desligado, `agendarLembrete` não enfileira e `enviarLembrete` descarta o que já estava na fila (sem marcar); `PATCH /barbearias/me` com `lembreteAtivo`, e só a virada desligado→ligado chama `enfileirarLembretesFuturos` (ativos, não lembrados; piso de 1 h como sempre); chave "Enviar lembrete por e-mail" na seção Lembrete de Configurações. **No G3:** a GR Barber migrada entra com `lembrete_ativo = false`. **G2 completo.** Ao trocar de máquina: `migrate deploy` nos dois bancos (migration nova).

**Depois, código (um PR por item, TDD, push+PR+merge sem perguntar):** G1 `infra/` (compose api+worker, web, postgres com backup, Caddy coringa) → G2 `trustProxy`, CORS por lista, limites nas rotas públicas, interruptor do lembrete, `CANAL_DE_MENSAGEM=email` → G3 GR Barber (medir faltas antes de ligar o lembrete) → G4 docs. Conferir no navegador as telas do F4c/F4d (não vistas: a extensão do Chrome não conectou).

## Histórico do F4 (2026-10-05)

**Estado:** Onda 1: blocos **A–F completos** (PRs #14–#30), **F4 completo**: F4a (PR #31), F4b (PR #33), F4c (PR #34) e F4d (branch `onda-1-bloco-f4d`). Próximo: **G**.

**Ao chegar no outro computador:** `git fetch && git checkout main && git pull`; `pnpm install`; aplicar as migrations novas nos DOIS bancos — `pnpm --filter @barchop/database migrate:deploy` (dev) e o mesmo com `DATABASE_URL` do `apps/api/.env.test` (atenção: esse arquivo tem BOM; `sed '1s/^\xEF\xBB\xBF//'` antes do grep); `pnpm --filter @barchop/database generate` com a API de dev DESLIGADA (ela trava a DLL do Prisma → EPERM). Migrations desta leva: `20261004180000_slug_antigo`, `20261004190000_onboarding`, `20261004200000_suporte`. Conferir: API 681, web 624, api-client 131, formato 24.

**O que falta, em ordem (um PR por item, TDD com commit RED e GREEN, push+PR+merge sem perguntar):**

1. ~~F4b~~ **feito** (branch `onda-1-bloco-f4b`): `packages/api-client/src/suporte.ts` (`criarApiSuporte`, em `criarApiClient().suporte`), os três métodos do pedido em `barbeiro.ts`, tipos em `packages/types`; dublê com `solicitacoesDeLink` e `slugsEmUso` na semente, a fila mostra a barbearia do dublê com o nome e o link de agora, aprovar com o link em `slugsEmUso` é 409 e deixa pendente (como a API). Testes em `packages/api-client/tests/solicitacao-de-link.test.ts` (23). O que era a especificação: Tipos em `packages/types`: `SolicitacaoDeLink { id, slugPedido, motivo, status: "pendente"|"aprovada"|"recusada"|"cancelada", resposta, criadoEm, decididoEm }`, `SolicitacaoNaFila = SolicitacaoDeLink & { barbearia: { id, nome, slug } }`, `SessaoSuporte { token, operador: { id, nome, email } }`. Em `barbeiro.ts`: `solicitacaoDeLink()` (GET `/barbearias/me/solicitacao-de-link` → `.solicitacao`, pode ser null), `pedirTrocaDeLink(slug, motivo?)` (POST), `cancelarPedidoDeLink()` (POST `/cancelar`). Novo `suporte.ts` registrado em `criarApiClient` (`index.ts`): `login(email, senha)` sem token (POST `/suporte/login`), `solicitacoes()` (GET `/suporte/solicitacoes` → `.solicitacoes`), `aprovar(id)`, `recusar(id, resposta)`. O painel do suporte monta um client próprio com `obterToken` da sessão do suporte. Dublê (`falso.ts`): semente `solicitacoesDeLink?: SolicitacaoNaFila[]` e `slugsEmUso?: string[]`; mesmas recusas da API — 403 `sem_permissao` pra quem não é dono, 422 `slug_reservado` (usar `slugReservado` do `@barchop/formato`) e `slug_igual_ao_atual` (`estado.perfil.slug`), 409 `conflito` (slug em `slugsEmUso`) e 409 `solicitacao_pendente`; cancelar sem pendente → 404; suporte: credenciais falsas exportadas (`EMAIL_DO_SUPORTE_FALSO`/`SENHA_DO_SUPORTE_FALSA`), senão 401 `credenciais_invalidas`; aprovar/recusar inexistente → 404, já decidido → 422 `solicitacao_decidida`; aprovar da própria barbearia troca `estado.perfil.slug`. Testes no padrão de `packages/api-client/tests/onboarding.test.ts`.
2. ~~F4c~~ **feito** (branch `onda-1-bloco-f4c`): seção própria "Link da barbearia" em Configurações (campo só leitura com o endereço pelo host; sem pedido ou com o último cancelado/aprovado, formulário "Novo link" + "Motivo (opcional)" + "Pedir troca", validação de formato, reservado e igual ao atual na tela, 409 `conflito` no campo, `solicitacao_pendente` relê; pendente mostra o link pedido, o motivo e "Cancelar pedido"; recusado mostra a resposta do suporte e o formulário). A resposta do pedir/cancelar entra por cima da leitura, sem reler. `SessaoDoPainel` relê `GET /barbearias/me` ao abrir e regrava o slug (falha não fecha o painel). Cadastro avisa que o link só muda pelo suporte. `PATCH /barbearias/me/slug` saiu da API (404), e o `trocarSlug` do api-client e do dublê; `slug-antigo.test.ts` troca pela lib numa transação; a matriz de papéis ganhou as três rotas do pedido. O que era a especificação: Configurações: o campo "Link da barbearia" vira **só leitura** (mostra `enderecoDaBarbearia`), com formulário "Pedir troca do link" (novo link + motivo, validação espelhada: formato/reservado/igual ao atual), o status do pedido pendente com botão Cancelar, e a última decisão (recusada mostra a resposta do suporte). `SessaoDoPainel`: ao abrir, reler o slug em `GET /barbearias/me` e gravar em `sessaoDaBarbearia` (senão, depois de uma aprovação, o Novo agendamento chama a disponibilidade pública com o slug velho e quebra — desde o E3a as outras rotas públicas só aceitam o slug atual — e a trilha copiaria o link velho). Cadastro do dono (`CadastroDoDono`): avisar no apoio do link que depois ele só muda pelo suporte. **Só neste PR** sai o `PATCH /barbearias/me/slug` da API (`routers/barbearias.ts`) e os testes dele (`barbearias-me.test.ts` e `slug-antigo.test.ts` usam o PATCH pra preparar slug antigo — trocar por `trocarSlug` de `lib/slug.ts` numa `prisma.$transaction`), e o `trocarSlug` do api-client e do dublê.
3. ~~F4d~~ **feito** (branch `onda-1-bloco-f4d`): `sessaoDoSuporte` (chave `sessao.suporte`), `apiDoSuporte` em `cliente-da-api.ts`, `src/suporte/ProvedorDoSuporte.tsx`; telas `src/telas/suporte/EntrarNoSuporte.tsx` (`/painel/suporte/entrar`, sem esqueci-a-senha nem cadastro) e `FilaDoSuporte.tsx` (`/painel/suporte`, guarda no efeito como o `SessaoDoPainel`; cada pedido é um `<article>` com barbearia, link atual → pedido, motivo e data no fuso de São Paulo; Aprovar; Recusar abre a resposta obrigatória; 409 avisa "link tomado" e abre a recusa; 404/`solicitacao_decidida` tira da fila; 401 limpa só a sessão do suporte). Rodado contra a API real com curl (a extensão do Chrome não conectou nesta máquina): PATCH antigo 404, pedido do dono, token de barbeiro 401 no suporte, fila, aprovação, `GET /barbearias/me` e o link antigo devolvendo o novo, dono lendo `aprovada`; as três páginas respondem 200 no `next dev`. **As telas não foram vistas no navegador** — ver no G. O que era a especificação: Em `/painel/suporte/...` FORA do `(guardado)` (como `/painel/entrar`), sessão própria (`sessaoDoSuporte` em `src/sessao/armazenamento.ts`, chave `sessao.suporte`): `/painel/suporte/entrar` (login) e `/painel/suporte` (fila de pendentes: barbearia, link atual → pedido, motivo, data; Aprovar; Recusar com resposta obrigatória; 409 na aprovação = "link tomado no meio, recuse com uma resposta"). O host `painel.` já serve `/painel/*` sem mexer no proxy. Rodar de verdade: criar conta de dev com `SENHA_DO_SUPORTE='...' pnpm --filter @barchop/api criar-suporte "Suporte" suporte@barchop.com.br`.
4. Depois do F4: **G** (produção na OCI e piloto) — a lista do que falta está no fim de `barchop/docs/roadmap.md` (limites nas rotas públicas, `trustProxy`, CORS por lista, interruptor do lembrete, bucket S3, Resend com domínio, `NEXT_PUBLIC_URL_DO_SITE`/`URL_DAS_BARBEARIAS`/DNS coringa/Caddy com Host, conta de suporte de produção).

**Testes intermitentes vistos em 2026-10-05 (máquina mais lenta):** API `auth-limites.test.ts` "recusa a tentativa seguinte ao limite" (falhou 1× na suíte inteira, passa isolado) e web `cadastro-do-dono.test.tsx` "manda o código pro e-mail…" (~2,7 s normal, às vezes passa dos 5 s do Vitest). Não tocados; se voltarem, dar folga de tempo ou encurtar a digitação.

**Decisões do dono que valem daqui pra frente:** link (slug) único PRA SEMPRE e trocado só pelo suporte numa tela de suporte; nome exibido o dono edita livre; e-mail do dono verificado antes de criar a conta; "Trabalho sozinho" fecha o passo da equipe na trilha; push+PR+merge sem perguntar ao fim de cada tarefa.

## Onde paramos (2026-10-04)
**Blocos A, B e C mergeados** na main (PRs #14, #15, #16). **Bloco D completo**: D1 a D5 mergeados na main, um PR por tarefa (PRs #17 a #21). **Bloco E em andamento.** E1 (página rica) na branch `onda-1-bloco-e`: migration `20261004160000_pagina_da_barbearia` (whatsapp, instagram, comodidades e formas de pagamento com CHECK da lista de `@barchop/formato/pagina.ts`; categoria no serviço); `GET /barbearias/:slug/proximos-horarios` (3 por serviço em 14 dias, união do "qualquer um", `agendaDoPeriodo` com uma consulta por tabela, também usado pelo `diasComVaga`); página pública com categorias, próximos horários levando à confirmação, Contato/Comodidades/Pagamento; Configurações "Página da barbearia"; categoria no cadastro de serviço. Capa e fotos ficaram inteiras pro E2 (upload + URL só do bucket). Rodado de verdade no Chrome (desktop e celular). Suítes: API 592, web 557, api-client 94, formato 19. Escolhas de produto a confirmar com o dono: comodidades = wifi, ar-condicionado, estacionamento, acessibilidade, café, bebidas, TV, espaço kids; pagamento = pix, dinheiro, débito, crédito. E1 mergeado (PR #22). **E2 (imagens) feito** na branch `onda-1-bloco-e2`: o upload passa **pela API** — a OCI aceita POST pré-assinado com `content-length-range`, mas o CORS do Object Storage atual não ficou confirmado, e pela API o tipo é conferido pelos bytes em produção também. `lib/armazenamento.ts` (local em dev/testes, S3 da OCI path-style pronto; produção recusa o local); migration `20261004170000_imagens_por_chave` (guarda a chave, a URL sai da config; `foto_url`, nunca usada, virou `foto_chave`); `POST/DELETE /barbearias/me/capa` e `/equipe/:id/foto` (só dono, multipart num escopo filho, png/jpeg/webp pelos bytes, 4 MB/2 MB); `GET /arquivos/*` só no local. Web: `CampoDeImagem`, redimensionamento no navegador (1600 px, JPEG — tira o EXIF/GPS), capa em Configurações, foto na edição do membro, capa e Equipe na página pública. Rodado de verdade: PNG 2400×1350 virou JPEG 1600×900 de 23 KB. Suítes: API 618, web 565, api-client 99. Sem bucket na OCI ainda (decisão do dono): o S3 liga no G. E2 mergeado (PR #23). **E3 em três PRs.** **E3a (API) feito** na branch `onda-1-bloco-e3a`: migration `20261004180000_slug_antigo` — **tabela** (`slug` PK → `barbearia_id`), não coluna: a coluna guardaria só a última troca. O atual de qualquer barbearia ganha do antigo (signup e `PATCH /me/slug` apagam a linha na mesma transação; voltar ao nome anterior também). `GET /barbearias/:slug` acha pelo antigo e devolve o `slug` atual — as outras rotas públicas só aceitam o atual. `lib/endereco.ts`: `URL_DAS_BARBEARIAS` (molde com `{slug}`, sem ele a API não sobe) põe o link do lembrete (e-mail e wa.me) em `<slug>.barchop.com.br/lembrete/<token>`; sem ela, `URL_DO_PAINEL/<slug>`. Suíte API 632. E3a mergeado (PR #24). **E3b feito** (branch `onda-1-bloco-e3b`): `apps/web/proxy.ts` + `src/tenant/rota.ts` (`decidirRota`), ligado por `NEXT_PUBLIC_URL_DO_SITE` (ausente = nada muda); `allowedDevOrigins: ["*.localhost"]`; matcher só tira `_next/`, `__next` e favicon/robots/sitemap — **não** "todo caminho com ponto" como na doc, porque o token JWT do lembrete tem pontos; o utilitário de teste se chama `unstable_doesMiddlewareMatch` (a doc diz `doesProxyMatch`, não existe no 16.3.3). Rodado de verdade (API + web, Chrome em `barbearia-do-gu.localhost:3000`): reescrita, 308s e navegação cliente funcionam, sem aviso de hidratação; **`usePathname()` devolve o caminho do navegador (`/`)**, então a `BarraDaBarbearia` aparece na home duplicando o h1 — conserto no E3c. Com a API de dev rodando, o `pnpm type-check` cai no `prisma generate` (EPERM na DLL); rodar `tsc --noEmit` por pacote. Suítes: web 591, formato 20. E3b mergeado (PR #25). **E3c feito** (branch `onda-1-bloco-e3c`): `useNoHost()` (`src/tenant/ProvedorDoHost.tsx`) embrulha todo link e `router.push` do fluxo — as funções puras (`caminhoDoPasso`, `caminhoDoLogin`) continuam devolvendo `/<slug>/…` e os testes antigos não mudaram; o layout de `/[slug]` virou async, lê `x-barchop-barbearia` e `x-barchop-caminho` do proxy, provê o host e redireciona slug antigo com 307 (`destinoDoSlugAntigo`, caminho e query inteiros); barra some na home pelo host; Configurações e o cadastro mostram o link pelo host (`enderecoDaBarbearia`). Rodado de verdade: slug trocado, `antigo.localhost:3000/lembrete/<token real>` → 307 → página do lembrete no host novo → "Confirmar presença" ok; fluxo navega com URLs limpas. Suíte web 607. Dívidas no roadmap: sessão do cliente por origem (chave por id não resolve), nome largado tomado por outra barbearia, configuração do tenant no G. **Bloco E completo** (PR #26). **Bloco F em andamento.** Decisões do dono (2026-10-04): e-mail verificado **antes** de criar a conta (fecha o 409 que revela e-mail; o cadastro passa a depender do Resend em produção); a trilha tem "Trabalho sozinho" que marca a equipe como feita (gravado no servidor). Ordem: F1 tela → F3 código no cadastro (API, api-client, dublê e tela num PR só, senão a main fica quebrada) → F2a rota do onboarding → F2b trilha. **F1 feito** (branch `onda-1-bloco-f1`): `/painel/cadastro` (`CadastroDoDono`), promessa + mini-painel à esquerda (mini-painel some abaixo de 880px), `sugerirSlug` no `@barchop/formato` (acompanha o nome até o dono editar o link; apagar o campo devolve a sugestão); `/painel/entrar` só com login e link "Criar barbearia". Rodado de verdade: cadastro real pelo celular emulado entrou no painel. Suítes: web 612, formato 24. Pro F3: `criarBarbeariaComToken` (quase toda a suíte da API) chama o signup — decidir antes como o helper consegue o código; consumir o código dentro da `$transaction` da criação, senão um 409 de slug queima o código. F1 mergeado (PR #27). **F3 feito** (branch `onda-1-bloco-f3`): `POST /auth/cadastro/codigo` (202 sempre; livre recebe código `cadastro_dono`, tomado ou convite recebe aviso sem código; limite por e-mail e por IP em chaves próprias); signup exige `codigo` e o consome dentro da transação via `consumirCodigo(..., tx)` — código errado devolve `null` da transação (a tentativa gasta fica gravada) e o 422 sai depois; 409 do link desfaz tudo e o código volta a valer. Helper de teste `comCodigo` emite pela lib. Tela: passo do código na mesma rota (`Fragment` com `key` por passo — sem ela o React reaproveitava o input do link e o foco caía no `<body>`, achado no Chrome), reenviar, trocar e-mail, 409 volta pros dados sem pedir outro código. Rodado de verdade com o código lido do log da API. Suítes: API 644, web 617, api-client 101. F3 mergeado (PR #28). **F2a feito** (branch `onda-1-bloco-f2a`): migration `20261004190000_onboarding` (`link_compartilhado_em`, `trabalha_sozinho`; backfill do link pra quem já tem agendamento `origem = cliente`); `routers/onboarding.ts`: `GET /barbearias/me/onboarding` (só dono; passos horarios → servicos → equipe → link → primeira_reserva, `completo`), `PATCH` com `{ trabalhoSozinho }` (marca e desmarca, devolve o estado), `POST /barbearias/me/link-copiado` (qualquer membro, guarda a primeira vez, 204). Equipe = segundo membro ativo OU trabalho sozinho; primeira reserva = agendamento `origem = cliente`. api-client (`onboarding`, `marcarTrabalhoSozinho`, `marcarLinkCopiado`) e dublê (semente `onboarding`, 403 pra quem não é dono). Suítes: API 655, api-client 108. Próximo: F2b (a trilha no painel e o botão de copiar o link). F2a mergeado (PR #29). **F2b feito** (branch `onda-1-bloco-f2b`): `TrilhaDoOnboarding` no topo do `DashboardDoDia`, só pro dono (o profissional nem pergunta à API); some com a trilha completa ou se não carregar; ações por passo (Definir horário → Configurações, Cadastrar serviço, Convidar + "Trabalho sozinho", "Copiar link" com `navigator.clipboard` e o endereço pelo host — sem permissão mostra o link e não marca —, primeira reserva sem ação). Rodado de verdade: conta nova, trabalho sozinho e copiar link marcaram e o estado voltou do servidor ao recarregar; desktop e celular. Suíte web 624. **Bloco F completo.** **F4 — link único e troca pelo suporte** (decisão do dono, 2026-10-04): o link (slug) é único **pra sempre** — o atual e os antigos de uma barbearia nunca vão pra outra (fecha a pendência da quarentena; o "atual ganha do antigo" do E3a se inverte); o nome exibido o dono continua editando; trocar o link é **solicitação** que o **suporte** avalia numa **tela de suporte** (conta própria, fora da equipe, JWT `tipo: "suporte"`, escopo irmão, conta criada só por comando no `apps/api`). PRs: F4a API (unicidade com `pg_advisory_xact_lock` nos dois caminhos, solicitação do dono com uma pendente por vez, autenticação e decisão do suporte, comando; o `PATCH /me/slug` fica até o F4c) → F4b api-client e dublê → F4c painel (Configurações só leitura + pedir/cancelar, `SessaoDoPainel` relê o slug do `GET /barbearias/me`, aviso no cadastro; sai o `PATCH /me/slug`) → F4d área do suporte em `/painel/suporte`. **F4a feito** (branch `onda-1-bloco-f4a`): migration `20261004200000_suporte` (`operador_suporte`; `solicitacao_troca_link` com CHECK do status e índice único parcial "uma pendente por barbearia"); `lib/slug.ts` (`travarSlugs` = `pg_advisory_xact_lock` de chave fixa, `slugDeOutra`, `garantirSlugLivre`, `trocarSlug(tx, …)`) usado no signup (lança dentro da transação: o rollback devolve o código), no `PATCH /me/slug` e na aprovação; teste de concorrência provado falhando sem a trava. `routers/solicitacao-de-link.ts` (dono: GET a mais recente, POST com 422 `slug_reservado`/`slug_igual_ao_atual`, 409 `conflito`/`solicitacao_pendente`, POST cancelar). `routers/suporte.ts`: `POST /suporte/login` (limite próprio, scrypt descartável), escopo irmão com `autenticarSuporte` (`tipo: "suporte"`, `ativo`, troca de senha), `GET /suporte/solicitacoes` (pendentes, mais antigos primeiro, com a barbearia), aprovar (pedido `FOR UPDATE` + `trocarSlug` + marca, 409 deixa pendente) e recusar (resposta obrigatória); 422 `solicitacao_decidida`. Matriz: token de suporte dá 401 no painel, barbeiro e lembrete dão 401 no suporte. Comando `pnpm --filter @barchop/api criar-suporte "Nome" email` com `SENHA_DO_SUPORTE` (mín. 12). Suíte API 681. Depois: G (produção na OCI e piloto) — as pendências estão no fim de `barchop/docs/roadmap.md`. Desenho que era do E3b: `proxy.ts` com a decisão numa função pura (host + caminho + config → rewrite/redirect/next), sem tocar link nenhum: no host do tenant, caminho sem prefixo reescreve pra `/<slug>/…` e caminho já com `/<slug>` passa; raiz/www `/<slug>/…` → 308 pro subdomínio; `painel.` só `/` → `/painel`; host desconhecido passa (fallback `/[slug]`). URLs de redirect montadas da config, nunca do `request.url` (atrás do Caddy vem o host interno). `agendar` e `lembrete` entram nos reservados. **E3c**: base dos links por contexto (header do proxy lido no layout `[slug]`), redirect do slug antigo no layout com o caminho inteiro (o token do lembrete sobrevive) e **307**, não 308 — 308 fica em cache e ida-e-volta de slug daria loop; link público em Configurações pelo host. A chave da sessão do cliente pelo id **não** fecha a dívida no modo tenant: `localStorage` é por origem, `novo.dom` nunca vê o de `antigo.dom` — trocar o slug desloga os clientes, aceitável por ser raro.

### Bloco D — completo (PRs #17 a #21)
| Tarefa | Estado | O que ficou |
|---|---|---|
| D1 fila | feito | `lib/fila.ts`: `Fila` (`agendar(trabalho, dados, { quando, chave })` → `false` se a chave já está na fila; `trabalhar`), `filaDeMemoria` (`pendentes`, `rodarVencidos(agora)`) e `filaDoPgBoss` (pg-boss 12, ESM, externo no bundle CJS — `require(esm)` do Node ≥22.12). Fila com política **`exclusive`**: na `standard` a `singletonKey` não deduplica nada; chave ausente vira UUID (a `exclusive` indexa `COALESCE(chave,'')`). `buildApp({ fila })`; sem fila só em `NODE_ENV=test` (`filaPadrao`). `server.ts` monta o pg-boss (`urlDoPg` tira o `?schema=`), ouve `error`, `start` antes do `listen`, `stop` no `onClose`. Contrato em `tests/lib/fila.test.ts` roda contra memória **e** pg-boss real no banco de teste. Retenção: o pg-boss conta `keep_until` a partir do `start_after`, então lembrete a 30+ dias não expira |
| D2 lembrete | feito | Branch `onda-1-bloco-d2`. Migration `20261004130000_lembrete`: `barbearia.lembrete_antecedencia_horas` (2/12/24, padrão 24, CHECK) e `agendamento.lembrete_enviado_em`. `lib/lembrete.ts`: `agendarLembrete` depois do commit em POST painel, POST público, remarcar e PATCH com `status` (chave `lembrete:<id>` — o horário de um agendamento não muda, remarcar cria outro); falha da fila só no log. `enviarLembrete` relê; some/cancelado/começou/sem e-mail → sai sem erro; reivindica a marca com status no WHERE, envia, devolve a marca se falhar. `instanteNaBarbearia` em `horas.ts`. Fila de memória entrega JSON; pg-boss repete 5× (1 min dobrando até 1 h). Worker registrado no `server.ts` depois do `start` — sem teste automatizado, só a fumaça (fila criada no dev com a config certa) |
| D3 link | feito | Branch `onda-1-bloco-d3`. Migration `20261004140000_presenca_confirmada`. Token `{ tipo: "lembrete", agendamentoId, exp: início }` (`assinarTokenDoLembrete`); hooks do painel e do cliente recusam pelo `tipo` (testado). `routers/lembretes.ts`: `GET /lembretes/:token` (só lê), `POST …/confirmar` (idempotente, cancelado → 422), `POST …/cancelar` (repetido → 200, concluído/falta → 422); vencido 410 `link_expirado`, resto 401 `link_invalido`. Link `URL_DO_PAINEL/<slug>/lembrete/<token>` no e-mail (`criarLinkDoLembrete`). Token oculto no log (`ocultarTokenDoLembrete` no serializer). `maxParamLength: 512`. `server.ts` chama `app.ready()` antes do worker. Fumaça no bundle: worker real assinou o link e o `GET` respondeu 200 |
| D4 telas | feito | Branch `onda-1-bloco-d4`. **D4a API**: migration `20261004150000_email_do_lembrete` — o e-mail digitado na página pública vai pro **agendamento** (`email_lembrete`), nunca pro cadastro (o cadastro é achado pelo telefone e o e-mail dele é o login: gravar ali deixaria tomar a conta de quem tem o telefone conhecido); tratador manda pro do agendamento antes do do cadastro; remarcar leva o do antigo. `GET/PATCH /barbearias/me` com `lembreteAntecedenciaHoras` (só painel). `presencaConfirmadaEm` no agendamento. `GET /agendamentos/:id/lembrete-whatsapp` (no-store, 422 se não ativo, `agendaVisivel`). **D4b**: api-client + dublê com as mesmas recusas. **D4c**: tela `/[slug]/lembrete/[token]` (só age no clique, cancelar com confirmação, metadata no-referrer/noindex), selo ✓ na agenda e no detalhe, link "Lembrar pelo WhatsApp" (buscado ao carregar, `<a>` real), seção Lembrete em Configurações, e-mail opcional na confirmação. Rodado de verdade (API + web + Chrome): link real → confirmar → selo e link no painel |
| D5 WhatsApp | feito | Branch `onda-1-bloco-d5`. `lib/canal-whatsapp.ts` (Cloud API; só envia `Mensagem.modelo`, porque a Meta descarta mensagem da empresa sem modelo aprovado); `canalComposto` (e-mail pro endereço, WhatsApp pro telefone); `WHATSAPP_ATIVO=true` junta o WhatsApp, ausente/`false` nada muda, valor torto ou credencial faltando a API não sobe. ADR-0009 lista o que falta antes de ligar (modelos aprovados, chamadores passando `modelo`). Dívidas do D no `docs/roadmap.md` |

**Piso de 1 h** (decisão do dono, 2026-10-04): faltando menos de 1 h pro horário ao marcar, o lembrete não entra na fila (walk-in com o cliente na cadeira); vale pra qualquer origem. Entre 1 h e a antecedência, sai na hora.

**Pro G (do D4):** o e-mail da página pública não é verificado — qualquer um faz o domínio mandar e-mail pra qualquer caixa; a rota pública de agendar não tem limite de taxa (só as de auth têm). Pôr limite antes de ligar o Resend em produção. Os logs de acesso do proxy da OCI também gravam o caminho `/…/lembrete/<token>` — ocultar ou não logar o caminho dessa rota.

**Pro D4 (da D3, aplicado):** a tela `/[slug]/lembrete/[token]` lê `GET /lembretes/:token` e só confirma/cancela no clique (POST) — nunca ao carregar, leitor de e-mail abre links; ela se monta do que o GET devolve (barbearia vem junto), não de um lookup pelo slug, que pode ter mudado depois do e-mail. 410 vira "o horário já começou", 401 "link inválido". api-client e dublê ganham os três métodos; o selo "confirmou presença" na agenda precisa de `presencaConfirmadaEm` no `serializarAgendamento` (e nos tipos). **No E3:** o link usa `URL_DO_PAINEL` porque site e painel ainda são o mesmo host — separar quando o tenant for por subdomínio.

**Pro D4:** a antecedência ainda não tem rota nem tela (só a coluna, padrão 24). Ela é lida ao agendar: mudar depois não move lembretes já na fila — a tela diz isso, ou a troca reagenda os futuros. O texto do e-mail ganha os links de confirmar/cancelar no D3. **Falta um interruptor:** o G3 pede medir a linha de base de faltas *antes* de ligar o lembrete, mas hoje ele liga no deploy e não desliga. Antes do G: chave por barbearia (migration nova) ou por ambiente, e ao ligar enfileirar os agendamentos futuros que já existem — inclusive os da GR Barber migrados no G3, que nunca passaram por `agendarLembrete`.

Decisões pro D2 (antes do RED, todas aplicadas): agendar o lembrete **depois** do `$transaction` commitar (pg-boss tem pool próprio: dentro da transação, o job sobreviveria ao rollback do 409, e o `comRetryDeDeadlock` roda o callback duas vezes); `quando` = instante absoluto de `data` + `horaInicio` em `FUSO_DA_BARBEARIA` menos a antecedência, função pura testada; quando o momento do lembrete já passou na hora de marcar (marcou às 15h pras 18h com antecedência de 24 h), **manda na hora** (decisão do dono, 2026-10-04) — o `quando` no passado faz o pg-boss rodar assim que houver worker; o job continua relendo o agendamento e não manda se o horário já passou. O `trabalhar` do lembrete é registrado no `server.ts` **depois** do `boss.start()` — no `buildApp` rodaria antes do start e quebraria na subida, e nenhum teste com a fila de memória mostraria. Idempotência: o pg-boss repete o trabalho que lança (`retryLimit` 2) e a fila de memória não — o tratador precisa de uma marca de "lembrete enviado" conferida antes de enviar, senão uma falha depois do envio manda o e-mail de novo.

Suítes no fim do D1: API 506. No fim do D2: API 529. No fim do D3: API 547. No fim do D4: API 566, web 544, api-client 88, formato 19. No fim do D5: API 577.

### Bloco B (histórico)
Cada tarefa com commit RED e GREEN:

| Tarefa | Estado | O que ficou |
|---|---|---|
| B1 schema | feito | migrations `20261004120000_jornada_servicos_bloqueio` (tabelas, CHECKs, **triggers**) e `20261004120100_equipe_nasce_inteira` (backfill); jornada = 7 linhas por membro, modo `barbearia`/`proprio`/`folga` (decisão 4 revista, abaixo); trigger no insert do membro dá a semana e todos os serviços; trigger no insert do serviço o dá à equipe inteira |
| B2 rotas | feito | `GET/PUT /equipe/:id/jornada` e `/equipe/:id/servicos` (PUT só dono, na matriz); `routers/bloqueios.ts`: `GET/POST/DELETE /bloqueios`, dono e recepção de qualquer um, profissional só os dele (403 criar no colega, 404 apagar) |
| B3 disponibilidade | feito | `janelaEfetiva` (pura) = jornada ∩ funcionamento; `aplicarBloqueios`, `caiEmBloqueio`, `contextoDoDia` em `lib/disponibilidade.ts`; 422 `horario_bloqueado`, `servico_fora_do_profissional`, `profissional_nao_atende`; o mês faz uma consulta por tabela |
| B4 telas | feito | `JornadaDoMembro` e `ServicosDoMembro` na edição do membro; `FolgasEBloqueios` em `/painel/bloqueios` (link "Folgas" pra todos); api-client + dublê com as mesmas recusas |

Suítes no fim do B: API 482, web 492, api-client 75, formato 19; lint, type-check e `next build` verdes. Mergeado no PR #15.

Dívidas novas do B (em `docs/roadmap.md`): o fluxo público ainda agenda com `barbeiros[0]` e mostra o catálogo inteiro — serviço que esse profissional não faz dá "Não foi possível carregar a agenda" (fecha no C2); a agenda do painel ainda não desenha os bloqueios (C3).

### Bloco C (histórico — mergeado no PR #16)
Decisões tomadas antes do RED (2026-10-04):
- **Candidato** ("qualquer um" e passo do profissional): ativo, atende, `senha_hash` não nulo e faz todos os serviços pedidos — uma constante/consulta só, a mesma do perfil público.
- **Uma função por profissional e dia** (janela efetiva, bloqueios, ocupados, `descartarPassados`) usada pela união do "qualquer um" e pela escolha no POST: todo horário oferecido tem que ser marcável. O mês recebe uma lista de `barbeiroId` e consulta cada tabela uma vez (`in`).
- **POST público sem `barbeiroId`**: `pg_advisory_xact_lock` por barbearia+data **só nesse caminho**, antes de ler candidatos; escolhe o livre com menos agendamentos no dia (empate: ordem de entrada). Com `barbeiroId` nada muda (409 `horario_ocupado` da EXCLUDE continua). Teste segura a trava de verdade; função da chave exportada.
- **Agendamento serializado ganha `barbeiro: {id, nome}`** (INCLUDE_AGENDAMENTO e o include próprio do histórico em `clientes.ts`); no dublê o campo é opcional na semente, padrão `bb1`.
- **C2**: perfil público com `servicoIds` por barbeiro; passo `/agendar/profissional` entre serviços e data, `?profissional=<id>` (ausente = qualquer um), **por último** no `montarQuery`; revalidado no passo de data (fora da lista ou não faz o serviço → `replace` pro passo do profissional); pulado quando só um candidato; mensagem quando ninguém faz a combinação; remarcar leva `profissional=<barbeiro.id do agendamento>`.
- **C3**: seletor de profissional no Novo agendamento e colunas por profissional na Agenda (com bloqueios), em pares RED/GREEN separados.

Progresso: **C1 feito** (`bb61d2e`): `candidatosDoQualquerUm`, `horariosDoProfissionalNoDia`, `diasComVaga`, `travarQualquerUm`/`chaveDoQualquerUm` e `PODE_ATENDER` em `lib/disponibilidade.ts`; `escolherProfissional` em `lib/agendamento.ts`; teste de concorrência prova a trava (sem ela, 409). Dublê aceita agendamento semeado sem `barbeiro` (`SementeFalsa`), completa com `bb1`, e o conflito passou a ser por profissional. Suítes: API 491, web 492, api-client 75. **C2 feito** (`4424241`): `EscolhaDoProfissional` em `/agendar/profissional`, `profissionaisQueFazem` em `src/fluxo/profissionais.ts`, `?profissional=` revalidado na `EscolhaDaData`, confirmação com "Com X"/"Com quem estiver livre" e o nome de quem ficou no sucesso, remarcar com o profissional original. Suítes: API 492, web 506 (uma falha intermitente vista uma vez em "bloqueia o almoço da Ana", não reproduziu em 5 execuções). **C3 feito**: `NovoAgendamento` com seletor de profissional (`?profissional=` da URL), agenda do dia em colunas por profissional com bloqueios listrados (`gradeDeTempo` com `profissionais`/`bloqueios`), painel do dia com "com X" quando há equipe. Corrida de teste do `<select>` encontrada e corrigida (memória `select-carregado-espere-a-opcao`).

**Bloco C completo.** Suítes: API 492, web 521, api-client 75, formato 19; lint, type-check e build verdes. Dívidas novas no roadmap: coluna da agenda sem a jornada, ocupação sem a equipe, semana mistura a equipe, remarcar com profissional que saiu. Próximo bloco: **D** (lembrete).

### Bloco A (histórico)
Cada tarefa com commit RED e GREEN:

| Tarefa | Estado | O que ficou |
|---|---|---|
| A0 lint | feito | `pnpm lint` roda o ESLint da raiz; config em `barchop/packages/config/eslint.mjs` |
| A1 e-mail | feito | `apps/api/src/lib/canal-email.ts` (Resend); `CanalDeMensagem.destinos`; `CANAL_DE_MENSAGEM=email` exige `RESEND_API_KEY` e `EMAIL_REMETENTE` |
| A1b cliente por e-mail | feito | código, senha e login do cliente aceitam telefone ou e-mail; tela `/[slug]/entrar` por e-mail; 422 `destino_indisponivel` e `telefone_ja_cadastrado` |
| A2 papel | feito | migrations `20261003120000_papel_do_membro` e `20261003120100_dono_da_barbearia`; signup cria o dono; login recusa conta sem senha |
| A3 guardas | feito | `plugins/auth.ts`: `request.membro`, `exigirPapel` no `onRequest`, `agendaVisivel`; matriz em `apps/api/tests/routers/auth-papeis.test.ts` |
| A4 equipe e convite | feito | `routers/equipe.ts`; `POST /equipe` já manda o convite (409 `email_em_uso`, 422 `destino_indisponivel`); reenvio 422 `convite_desnecessario` pra quem tem senha; `POST /auth/convite/aceitar` só pra quem não tem senha; 422 `ultimo_dono` conta só donos ativos **com senha**, trava `FOR NO KEY UPDATE` na linha da barbearia; lista pública de barbeiros = ativo + atende + com senha, por `criadoEm` |
| A5 telas | feito | `ListaDaEquipe`, `CadastroDeMembro` (convidar e editar), `AceitarConvite` em `/painel/convite` (fora da guarda, `?email=` do link); `SoDoDono` nas páginas de Equipe e do cadastro de serviço; barra esconde Equipe de quem não é dono; Serviços só leitura e Configurações só "Seu perfil" pra quem não é dono; `recarregarPerfil` no `SessaoDoPainel`; dublê com `papel` semeável e as regras da API; `URL_DO_PAINEL` põe o link no e-mail do convite |

**Bloco A completo** e mergeado (PR #14), com teste de fumaça contra a API real. Suítes no fim do A5: API 438, web 482, api-client 68, formato 19.

Dívidas abertas no Bloco A (registradas em `docs/roadmap.md`): o Novo agendamento marca em quem está logado (a recepção marcaria em si mesma) até o C3; `POST /auth/senha` não devolve `papel`; convite e reenvio sem limite de envio; e-mail único na plataforma impede um profissional em duas barbearias.

Pra continuar em outra máquina: `git checkout onda-1-bloco-b` (ou a main, depois do merge do B), `pnpm install`, criar `apps/api/.env`, `apps/api/.env.test` e `packages/database/.env` a partir dos `.example`, e rodar `pnpm --filter @barchop/database migrate:deploy` nos bancos de dev e de teste (nunca `migrate dev`).

Pendências do dono antes do Bloco G: conta no Resend com o domínio `barchop.com.br` verificado; DNS do domínio na Cloudflare (certificado coringa por DNS-01).

## Summary
Transformar a barbearia de "um barbeiro só" em equipe: profissionais com papel (dono, profissional, recepção), jornada e folgas próprias, serviços que cada um faz; o cliente escolhe o profissional (ou "qualquer um") na página da barbearia, servida em `<slug>.barchop.com.br`; um lembrete por e-mail chega antes do horário e o cliente confirma ou cancela com um toque; o dono se cadastra e configura sozinho com uma trilha de onboarding; tudo rodando na OCI com a GR Barber.

A onda é grande demais para um PR só. Ela é executada em **7 blocos (A–G)**, cada um entregável sozinho, com `ecc:tdd-workflow` (commit RED, depois GREEN) e **um PR por bloco**. A ordem respeita dependências: equipe antes de jornada, jornada antes do fluxo público, e-mail antes de convite e lembrete.

**Verificação da Meta em standby (decisão do dono, 2026-10-03).** Nada da Onda 1 depende do WhatsApp oficial: o lembrete automático sai por e-mail; o painel ganha "lembrar pelo WhatsApp" que abre o `wa.me` com o texto pronto (envio manual, zero aprovação); o canal WhatsApp Cloud API fica só como interface, ligado por flag quando a Meta aprovar.

## Patterns to Mirror
| Category | Source | Pattern |
|---|---|---|
| Naming | `barchop/apps/api/src/lib/padroes.ts:9` | Constantes `PADRAO_*`/`SCHEMA_*` compartilhadas, comentário com o porquê |
| Schema de rota | `barchop/apps/api/src/routers/horarios.ts:16` | JSON Schema `as const` no topo, `additionalProperties: false`, estado sem ambiguidade (7 dias sempre gravados) |
| Errors | `barchop/apps/api/src/lib/erro-negocio.ts:7` | `ErroDeNegocio(mensagem, codigo)` → 422 com código snake_case estável |
| Auth / escopo | `barchop/apps/api/src/plugins/auth.ts:79` e `app.ts:110` | Hook `onRequest` lê o banco a cada requisição; escopo por `app.register`, nunca hook rota a rota |
| Canal de mensagem | `barchop/apps/api/src/lib/canal.ts:12` | Interface `CanalDeMensagem` + `canalDoAmbiente` que recusa subir sem provedor real em produção |
| Disponibilidade | `barchop/apps/api/src/lib/disponibilidade.ts:33` | Funções puras (`horariosLivres`, `descartarPassados`) com "agora" injetado, comparação por string |
| Códigos | `barchop/apps/api/src/lib/codigos.ts:10` | `emitirCodigo`/`consumirCodigo` por `Finalidade`, hash, uso único |
| Limites | `barchop/apps/api/src/lib/limites.ts` | Contador nomeado por rota, montado no escopo `comLimite` |
| Migrations | `barchop/packages/database/prisma/migrations/20261002120000_senha_alterada_em` | SQL à mão, `migrate deploy` (nunca `migrate dev`), aditivo + backfill |
| Next 16 | `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md` | O antigo `middleware.ts` agora é `proxy.ts` — ler o guia antes de escrever |
| Rotas web | `barchop/apps/web/app/(publico)/[slug]/…`, `app/(painel)/painel/(guardado)/…` | Route groups; telas em `src/telas`, CSS modules ao lado |
| Tests (API) | `barchop/apps/api/tests/routers/auth-barbeiro-senha.test.ts` | Vitest + `buildApp({ canal })` + `app.inject`, helpers em `tests/helpers/`, datas de `helpers/datas.ts` |
| Tests (web) | `barchop/apps/web/tests/telas/painel/entrar-no-painel.test.tsx` | Vitest + Testing Library contra o dublê do `api-client` |

## Decisões de desenho (propostas — confirmar no aceite)
1. **"Profissional" é o `barbeiro` de hoje.** Tabela e rotas mantêm o nome (sem rename gigante); entra `papel` (`dono | profissional | recepcao`) e `atende` (aparece na agenda e no fluxo público). Recepção nasce com `atende = false`. O primeiro barbeiro de cada barbearia vira `dono` no backfill.
2. **Papel lido no hook, não no token.** O `autenticar` já consulta o banco; passa a decorar `request.membro = { id, barbeariaId, papel }`. Guardas `exigirPapel("dono")` por escopo. Trocar o papel vale na próxima requisição.
3. **Convite = código de verificação.** Dono cria o profissional com e-mail e `senha_hash` nulo; o convite reaproveita `emitirCodigo` (finalidade `convite_profissional`, validade 7 dias) e o aceite reaproveita o caminho do `POST /auth/senha`. Login recusa conta sem senha.
4. **Jornada explícita, sem fallback silencioso** (revista no B1, 2026-10-04). `jornada_profissional` grava os 7 dias, cada um num modo explícito: `barbearia` (acompanha o funcionamento), `proprio` (horas do membro) ou `folga`; tudo nasce `barbearia`. Não é cópia do horário da barbearia, como dizia a versão anterior: o signup cria a barbearia sem horário (a cópia daria ao dono uma semana de folga) e a cópia congelaria a jornada quando o dono mudasse o horário. "Acompanha" é estado gravado e visível, não linha ausente. A janela efetiva é a interseção jornada ∩ funcionamento.
5. **Folga, almoço e bloqueio = uma tabela.** `bloqueio (barbeiro_id, data_inicio, data_fim, hora_inicio?, hora_fim?, motivo)`; hora nula = dia inteiro. Entra como "ocupado" no `horariosLivres` e é checado no criar/remarcar.
6. **Serviços por profissional explícitos.** `profissional_servico`; backfill: todo profissional faz todo serviço ativo; serviço novo entra para todos que `atende`.
7. **"Qualquer um"** = disponibilidade sem `barbeiroId` devolve a união; no criar, o servidor escolhe dentro da transação o profissional livre com menos agendamentos no dia (a `EXCLUDE` gist continua sendo a trava final).
8. **Lembrete por job, verificado na hora de rodar.** pg-boss atrás de `lib/fila.ts`; criar/remarcar agenda o job com `startAfter`; o job relê o agendamento e só envia se status e horário ainda batem (sem depender de cancelar job). Antecedência configurável por barbearia (padrão 24 h; opções 2/12/24 h).
9. **Confirmar/cancelar sem login.** Link assinado (JWT `tipo: "lembrete"`, `agendamentoId`, expira no horário) → `/[slug]/lembrete/[token]`. Nova coluna `presenca_confirmada_em`; cancelar passa por `garantirAlteravel`.
10. **Tenant pelo host no `proxy.ts`.** `<slug>.barchop.com.br/*` reescreve para `/[slug]/*`; `painel.` serve o painel; `www`/raiz ficam para o site (1s). Slug trocado grava em `slug_antigo` e responde 308 para o novo. A chave da sessão do cliente passa a ser o id da barbearia (fecha a dívida da revisão da Onda 0).
11. **Código do cliente por e-mail no piloto (decidido 2026-10-03).** Primeiro acesso e recuperação de senha do cliente saem por e-mail (Resend, Bloco A); cliente só com telefone agenda sem conta. SMS/WhatsApp ficam para quando a Meta sair do standby.

## Files to Change
| File | Action | Why |
|---|---|---|
| `barchop/packages/database/prisma/schema.prisma` + migrations `2026100x…` | UPDATE/CREATE | `papel`, `atende`, `foto_url`, `senha_hash` nulo; `jornada_profissional`; `bloqueio`; `profissional_servico`; `presenca_confirmada_em`; config de lembrete; campos da página rica; `slug_antigo`; categoria de serviço |
| `barchop/apps/api/src/plugins/auth.ts` | UPDATE | Decorar `request.membro` com papel; `exigirPapel`; login recusa senha nula |
| `barchop/apps/api/src/routers/equipe.ts` | CREATE | CRUD de profissionais, papel, serviços, convite/reenviar |
| `barchop/apps/api/src/routers/jornada.ts`, `bloqueios.ts` | CREATE | Jornada da semana e bloqueios por profissional |
| `barchop/apps/api/src/lib/disponibilidade.ts`, `routers/disponibilidade.ts` | UPDATE | Janela = jornada ∩ funcionamento; bloqueios como ocupados; união para "qualquer um" |
| `barchop/apps/api/src/lib/agendamento.ts`, `routers/agendamentos.ts`, `clientes-me.ts` | UPDATE | Validar serviço do profissional e bloqueio; escolher profissional em "qualquer um"; agendar lembrete |
| `barchop/apps/api/src/routers/barbearias.ts` | UPDATE | Página rica no público; `slug_antigo` no `PATCH /me/slug`; onboarding em `GET /barbearias/me/onboarding` |
| `barchop/apps/api/src/lib/canal.ts` + `lib/canal-email.ts` | UPDATE/CREATE | Mensagem com `assunto` opcional; canal Resend; canal WhatsApp só como interface atrás de `WHATSAPP_ATIVO` |
| `barchop/apps/api/src/lib/fila.ts`, `lib/lembrete.ts`, `src/worker.ts` | CREATE | pg-boss, job de lembrete, worker no mesmo processo da API |
| `barchop/apps/api/src/routers/lembrete.ts` | CREATE | `GET/POST /lembretes/:token` confirmar e cancelar |
| `barchop/apps/api/src/app.ts`, `server.ts` | UPDATE | Escopos novos; `trustProxy` e CORS por lista só com o proxy da OCI (bloco G) |
| `barchop/packages/api-client/src/*` + dublê | UPDATE | Métodos de equipe, jornada, bloqueios, lembrete, onboarding, página rica |
| `barchop/apps/web/proxy.ts` | CREATE | Tenant por host, `painel.`, redirect de slug antigo |
| `barchop/apps/web/src/sessao/armazenamento.ts` | UPDATE | Chave da sessão do cliente pelo id da barbearia |
| `barchop/apps/web/src/telas/painel/{Equipe,Profissional,FolgasEBloqueios,AceitarConvite,CadastroDoDono,Onboarding}.tsx` | CREATE | Telas novas do painel (screens.md, Onda 1) |
| `barchop/apps/web/src/telas/painel/{Agenda,DashboardDoDia,NovoAgendamento,ConfiguracoesDaBarbearia}.tsx` | UPDATE | Colunas por profissional, bloqueios visíveis, profissional vê só a própria, escolher profissional, config de lembrete e página rica |
| `barchop/apps/web/src/telas/{EscolhaDoProfissional,ConfirmarOuCancelar}.tsx` | CREATE | Passo do profissional; destino do link do lembrete |
| `barchop/apps/web/src/telas/{PerfilDaBarbearia,EscolhaDaData}.tsx` | UPDATE | Página rica; data por profissional (sai o `barbeiros[0]`) |
| `barchop/packages/config` + `package.json` de cada pacote | UPDATE | ESLint compartilhado (dívida "monorepo sem lint") |
| `barchop/infra/` (compose, Caddyfile, scripts) | CREATE | Deploy na VM da OCI |
| `barchop/docs/roadmap.md`, `screens.md`, `docs/adr/0009…` | UPDATE/CREATE | Estado por bloco; ADR do papel no hook e do lembrete por e-mail primeiro |
| testes em `apps/api/tests/**`, `apps/web/tests/**` | CREATE/UPDATE | RED antes de cada GREEN |

## Tasks

### Bloco A — Equipe e papéis (+ e-mail de verdade)
#### Task A0: Lint no monorepo
- **Action**: ESLint flat config em `packages/config`, script `lint` em cada pacote, `pnpm lint` verde (só regras que não reescrevem o código existente).
- **Validate**: `pnpm lint`.
#### Task A1: Canal de e-mail (Resend)
- **Action**: `Mensagem` ganha `assunto?`; `canalDeEmail` via Resend (`RESEND_API_KEY`, `EMAIL_REMETENTE`); `canalDoAmbiente` aceita `email`; códigos do barbeiro passam a sair por e-mail. Fecha metade da dívida "códigos só pelo log".
- **Mirror**: `lib/canal.ts` (recusa subir em produção sem provedor).
- **Validate**: `tests/lib/canal.test.ts` (escolha por ambiente; fetch mockado no Resend).
#### Task A1b: Código do cliente por e-mail
- **Action**: `POST /barbearias/:slug/auth/codigo` aceita e-mail como destino (além do telefone) e envia pelo canal de e-mail; tela `/[slug]/entrar` oferece entrar por e-mail.
- **Validate**: `auth-cliente-senha.test.ts` com destino e-mail; teste da tela.
#### Task A2: Schema de papel
- **Action**: migration aditiva: `papel` enum, `atende boolean`, `foto_url`, `senha_hash` nulo; backfill: mais antigo de cada barbearia = `dono`.
- **Validate**: `tests/banco.test.ts`; `migrate deploy` em dev e test.
#### Task A3: Papel no hook + guardas
- **Action**: `request.membro`; `exigirPapel(...)`; matriz: dono tudo; recepção agenda/clientes de todos, sem config/equipe/serviços; profissional só a própria agenda (outro = 404, marcar pra outro = 403) e vê/cadastra clientes da barbearia — restringir aos clientes atendidos ficou fora do piloto (o walk-in chega pra qualquer profissional). Guarda no `onRequest` da rota, antes da validação.
- **Validate**: `auth-papeis.test.ts` (matriz rota × papel, 403 `sem_permissao`).
#### Task A4: Rotas de equipe e convite
- **Action**: `GET/POST/PATCH /equipe`, `POST /equipe/:id/convite`, `POST /auth/convite/aceitar` (código + senha → sessão). Desativar não apaga histórico; não se pode desativar/rebaixar o último dono.
- **Validate**: `equipe.test.ts`, `auth-convite.test.ts`.
#### Task A5: Telas Equipe, Profissional, Aceitar convite
- **Validate**: testes de tela; navegação do painel esconde o que o papel não pode.

### Bloco B — Jornada, serviços por profissional, folgas e bloqueios
#### Task B1: Schema `jornada_profissional`, `bloqueio`, `profissional_servico` + backfill
#### Task B2: Rotas `PUT/GET /equipe/:id/jornada`, `/equipe/:id/servicos`, CRUD `/bloqueios`
- **Mirror**: `routers/horarios.ts` (7 dias sempre gravados).
#### Task B3: Disponibilidade por profissional
- **Action**: janela = jornada ∩ funcionamento; bloqueios entram como ocupados; profissional que não faz o serviço → 422 `servico_fora_do_profissional`; criar/remarcar recusam horário em bloqueio (`horario_bloqueado`).
- **Validate**: `tests/lib/disponibilidade.test.ts` (puro), `disponibilidade-*.test.ts`, `agendamentos-*.test.ts`.
#### Task B4: Telas Profissional (jornada + serviços) e Folgas e bloqueios

### Bloco C — Agenda da equipe (cliente e painel)
#### Task C1: "Qualquer um"
- **Action**: disponibilidade dia/mês sem `barbeiroId` = união dos que fazem todos os serviços; `POST` público sem `barbeiroId` escolhe na transação o livre com menos agendamentos no dia.
- **Validate**: testes de rota com 2 profissionais e conflito simultâneo.
#### Task C2: Passo "Escolher profissional" no fluxo público
- **Action**: tela entre serviços e data, com fotos e "qualquer um"; `EscolhaDaData` deixa o `barbeiros[0]`; público só lista `atende = true`.
#### Task C3: Painel — novo agendamento escolhe profissional; agenda em colunas por profissional com bloqueios; painel do dia por profissional; profissional vê só a própria
- **Validate**: testes das telas e das rotas com papel `profissional`.

### Bloco D — Lembrete com confirmar/cancelar
#### Task D1: Fila pg-boss atrás de `lib/fila.ts`
- **Action**: `agendar(nome, dados, { startAfter, singletonKey })`; worker sobe com a API (`server.ts`), não no `buildApp` dos testes; implementação de memória para teste.
- **Validate**: `tests/lib/fila.test.ts`.
#### Task D2: Job de lembrete
- **Action**: criar/remarcar agenda o job (chave = agendamento + horário); job relê e só envia se status ∈ {confirmado, pendente} e o horário bate; cliente sem e-mail → nada (registrado). Config `lembrete_antecedencia_horas` na barbearia.
- **Validate**: `tests/lib/lembrete.test.ts` com relógio controlado.
#### Task D3: Link assinado + rotas `GET/POST /lembretes/:token/{confirmar,cancelar}`
- **Action**: `presenca_confirmada_em`; cancelar respeita `garantirAlteravel`; token expira no horário.
- **Validate**: `lembrete.test.ts` (token de outro tipo → 401, expirado → 410, dupla confirmação idempotente).
#### Task D4: Tela "Confirmar ou cancelar" + selo "confirmou presença" na agenda + botão "lembrar pelo WhatsApp" (`wa.me` com texto e link) + e-mail incentivado no passo de dados
#### Task D5: Canal WhatsApp Cloud API só como interface + flag `WHATSAPP_ATIVO` (desligada); ADR-0009 registra "e-mail primeiro, Meta em standby"

### Bloco E — Página da barbearia no endereço próprio
#### Task E1: Página rica
- **Action**: campos: capa, comodidades, WhatsApp, Instagram, mapa (link pelo endereço), formas de pagamento, categoria de serviço; público devolve equipe com foto e os 3 próximos horários livres por serviço.
#### Task E2: Imagens
- **Action**: upload direto ao bucket (OCI Object Storage, API S3) por URL pré-assinada; API só valida tipo/tamanho e grava a URL.
#### Task E3: `proxy.ts` de tenant
- **Action**: host → reescrita para `/[slug]`; `painel.` → painel; `slug_antigo` → 308; `/[slug]` segue como fallback local; chave da sessão do cliente pelo id.
- **Validate**: testes unitários da função de resolução de host (pura) + teste de rota do 308.

### Bloco F — Cadastro self-service e onboarding
#### Task F1: Tela "Cadastro do dono" (sai do primeiro acesso do `/painel/entrar`), prévia do link, slug validado com `slugValido()`
#### Task F2: `GET /barbearias/me/onboarding` (estado derivado: horários, serviços, equipe, link copiado, primeira reserva) + tela de trilha no painel
#### Task F3: Verificação de e-mail do dono no cadastro (fecha a dívida do `409` que revela e-mail)

### Bloco G — Produção na OCI e piloto
#### Task G1: `infra/`: docker compose (api+worker, web, postgres com backup diário), Caddy com certificado coringa por DNS-01
#### Task G2: `trustProxy` atrás do Caddy, CORS por lista, `CANAL_DE_MENSAGEM=email`, segredos fora do repo
#### Task G3: GR Barber migrada: dados atuais, equipe real, jornada; medir linha de base de faltas (open question do PRD) antes de ligar o lembrete
#### Task G4: Roteiro/screens.md/PRD atualizados; linha 1 do PRD → `complete` só com o piloto rodando — FEITO em 2026-10-16 (a linha 1 espera o G3)

## Validation
```bash
cd barchop
pnpm lint
pnpm type-check
pnpm --filter @barchop/api test
pnpm --filter @barchop/web test
pnpm --filter @barchop/api-client test
pnpm --filter @barchop/formato test
pnpm --filter @barchop/database exec prisma migrate deploy   # dev e test, nunca migrate dev
pnpm --filter @barchop/web build                             # pega erro de proxy.ts/rotas do Next 16
```

## Risks
| Risk | Likelihood | Mitigation |
|---|---|---|
| Cliente só com telefone não recebe lembrete por e-mail → métrica de faltas não se mexe | High | Pedir e-mail no passo de dados (opcional, com o porquê); botão `wa.me` no painel para os sem e-mail; WhatsApp automático quando a Meta sair do standby |
| Código de primeiro acesso do cliente não tem canal em produção (telefone sem WhatsApp/SMS) | High | Decidido: código por e-mail no piloto (decisão 11); agendar continua sem conta |
| Papel espalhado em ~10 routers abre brecha (profissional vê agenda alheia) | Medium | Matriz rota × papel num teste só (A3), escopos por `register` |
| "Qualquer um" sob concorrência | Medium | Escolha dentro da transação; `EXCLUDE` gist como trava final; teste com requisições simultâneas |
| Certificado coringa exige DNS com API (o Registro.br não tem) | Medium | Apontar o DNS do `barchop.com.br` para a Cloudflare antes do bloco G |
| Next 16 mudou convenções (`proxy.ts`) | Medium | Ler `node_modules/next/dist/docs` antes do E3; `next build` na validação |
| Worker pg-boss no mesmo processo derruba a API se travar | Low | Concorrência baixa, timeout no job, processo separado é só trocar o entrypoint |
| Onda cresce além do piloto | High | Um PR por bloco; nada fora desta lista sem passar pelo PRD |

## Acceptance
- [ ] Blocos A–G completos, cada um com PR
- [ ] Validação passa em todos os pacotes
- [ ] Patterns mirrored, not reinvented
- [ ] GR Barber em produção no subdomínio dela, com equipe, jornada e lembrete por e-mail ligado
- [ ] Roteiro e screens.md refletem o que entrou; dívidas fechadas saem da lista
