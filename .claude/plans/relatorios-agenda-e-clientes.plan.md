# Plan: Relatórios — básicos de agenda e cliente

**Source PRD**: `.claude/prds/relatorios.prd.md`
**Selected Milestone**: 2 — Básicos de agenda e cliente
**Complexity**: Medium

## Summary
Duas partes novas na tela `/painel/relatorios`, abaixo do faturamento e do histórico: **Atendimentos e faltas** (atendidos, faltas, cancelados e "sem marcar" por profissional, com a taxa de falta) e **Clientes** (novos × recorrentes no período e a lista de quem sumiu há mais de 30 dias, com botão do WhatsApp). Mesmo recurso `relatorios` e mesma regra de quem vê do marco 1. Dois PRs, como no marco 1: conta + API + cliente da API; depois a tela.

## Decisões (propostas — confirmar com o dono)
1. **"Cliente dele"** = o dono do cliente no caixa (`Cliente.profissionalId`: quem atendeu primeiro, e o dono pode trocar). Fecha a pergunta aberta do PRD. Cliente sem dono só o dono da barbearia vê.
2. **Atendido** = agendamento `concluido` (marcado como atendido ou com pagamento registrado no caixa).
3. **Sem marcar** = agendamento de dia que já passou ainda `pendente` ou `confirmado`. Aparece separado: não conta como falta nem como atendido. Mostra ao dono o que ficou sem desfecho na agenda.
4. **Taxa de falta** = faltas ÷ (atendidos + faltas). Cancelados ficam fora da taxa (o horário foi devolvido).
5. **Atendimentos por profissional** = por quem atendeu (o profissional do agendamento), não pelo dono do cliente. O profissional vê só a linha dele.
6. **Novos × recorrentes** contam clientes distintos com atendimento concluído no período: novo = o primeiro atendimento concluído na barbearia caiu no período; recorrente = já tinha atendimento concluído antes. Profissional: só os clientes dele (decisão 1).
7. **Quem sumiu** não depende do período escolhido: último atendimento concluído há mais de 30 dias (contando de hoje, no fuso da barbearia) e nenhum agendamento futuro `pendente`/`confirmado`. Ordem: quem sumiu há menos tempo primeiro (mais fácil de trazer de volta). A tela mostra até 50, com "e mais N".
8. **Cada linha de quem sumiu**: nome, última visita, quantas visitas no total e o botão do WhatsApp (`linkDoZap`), que já existe em Clientes.

## Patterns to Mirror
| Category | Source | Pattern |
|---|---|---|
| Conta pura | `packages/formato/src/relatorios.ts:145` | `somarFaturamento(…, somente?)`: lista crua entra, resumo sai; `somente` filtra a linha do profissional |
| Status que ocupam | `apps/api/src/lib/ocupacao.ts:21` | `OCUPAM = ["pendente","confirmado","concluido"]`; cancelado e falta devolvem o horário |
| Hoje no fuso | `apps/api/src/lib/horas.ts:97` | `agoraNaBarbearia()` dá a data de hoje da barbearia |
| Rota | `apps/api/src/routers/relatorios.ts:26` | `exigirPapel("dono","profissional")` → `garantirRecurso(…,"relatorios")` → `periodoDoRelatorio` → `agendaVisivel(request).barbeiroId` |
| Erros | `apps/api/src/lib/relatorios.ts:31` | `ErroDeNegocio` 422 `periodo_invalido`; 403 `recurso_do_plano` e `sem_permissao` vêm prontos |
| Leitura | `apps/api/src/lib/relatorios.ts:63` | `findMany` com `select` mínimo e `orderBy` estável; conta na `@barchop/formato` |
| Testes API | `apps/api/tests/routers/relatorios.test.ts:111` | `prepararAgenda` + `marcarDireto` + `criarMembroComToken`; blocos "quem vê" e "o período" |
| Cliente falso | `packages/api-client/src/falso.ts` | `exigirRelatorios` (recepção 403 → plano 403 → 422) antes do dado |
| Tela | `apps/web/src/telas/painel/Relatorios.tsx` | `useRequisicao` por seção, `.corpo` lado a lado, tabela com `rowheader`, convite/aviso já prontos |
| WhatsApp | `apps/web/src/painel/whatsapp.ts` | `linkDoZap(telefone, texto?)` |

## Files to Change
| File | Action | Why |
|---|---|---|
| `packages/formato/src/relatorios.ts` | UPDATE | `contarAtendimentos`, `separarClientes`, `quemSumiu`, `DIAS_PARA_SUMIR = 30` |
| `packages/formato/src/index.ts` | UPDATE | exportar |
| `packages/formato/tests/relatorios.test.ts` | UPDATE | casos das decisões 2–7 |
| `packages/types/src/index.ts` | UPDATE | `AtendimentosDoPeriodo`, `ClientesDoPeriodo`, `ClienteQueSumiu` |
| `apps/api/src/lib/relatorios.ts` | UPDATE | `atendimentosDoPeriodo`, `clientesDoPeriodo` (leitura + conta) |
| `apps/api/src/routers/relatorios.ts` | UPDATE | `GET /barbearias/me/relatorios/atendimentos` e `/relatorios/clientes` |
| `apps/api/tests/routers/relatorios.test.ts` | UPDATE | rotas novas + "quem vê" e "o período" cobrindo as 4 rotas |
| `packages/api-client/src/barbeiro.ts` | UPDATE | `atendimentos(de, ate)`, `clientesDoPeriodo(de, ate)` |
| `packages/api-client/src/falso.ts` | UPDATE | versões falsas |
| `packages/api-client/tests/relatorios.test.ts` | UPDATE | chamadas novas |
| `apps/web/src/telas/painel/Relatorios.tsx` | UPDATE | segunda faixa: Atendimentos e faltas · Clientes |
| `apps/web/src/telas/painel/Relatorios.module.css` | UPDATE | a faixa nova (mesma grade `.corpo`) |
| `apps/web/tests/telas/painel/relatorios.test.tsx` | UPDATE | as duas seções, por papel |
| `docs/screens.md`, PRD | UPDATE | marco 2 |

Sem migração: tudo sai de `Agendamento` e `Cliente`, que já têm índice por `barbeariaId, data` e `clienteId`.

## Tasks
### PR 1 — conta, API e cliente da API (pede deploy só da API)
### Task 1: conta em `@barchop/formato`
- **Action**: `contarAtendimentos(agendamentos, hoje, somente?)` → `{ pessoas: [{ pessoa, atendidos, faltas, cancelados, semMarcar }], total, taxaDeFalta | null }`; `separarClientes(primeiraVisitaPorCliente, periodo)` → `{ novos, recorrentes }`; `quemSumiu(clientes, hoje)` → lista ordenada (decisão 7).
- **Mirror**: `somarFaturamento`.
- **Validate**: `pnpm --filter @barchop/formato exec vitest run tests/relatorios.test.ts` (RED antes, GREEN depois).

### Task 2: tipos
- **Action**: `AtendimentosDoPeriodo { de, ate, total, taxaDeFalta, pessoas }`, `ClientesDoPeriodo { de, ate, novos, recorrentes, sumiram: ClienteQueSumiu[], maisSumiram }`, `ClienteQueSumiu { id, nome, telefone, ultimaVisita, visitas }`.
- **Validate**: `tsc` dos pacotes.

### Task 3: API
- **Action**: duas rotas no `registrarRotasRelatorios`, mesmo `filtroDoPeriodo` e as mesmas travas. Atendimentos: `agendamento.findMany` do período (`barbeiroId` = `somente` se profissional). Clientes: `groupBy` por cliente dos concluídos (min e max da data, contagem) + agendamentos futuros, filtrados por `profissionalId` se profissional.
- **Mirror**: `faturamentoDoPeriodo`.
- **Validate**: `npx vitest run tests/routers/relatorios.test.ts` (RED: 404) → GREEN; regressão `caixa`, `auth-papeis`.

### Task 4: cliente da API
- **Action**: duas chamadas reais e as falsas (mesma conta da `formato`).
- **Validate**: `npx vitest run tests/relatorios.test.ts` no `api-client`.

### PR 2 — tela (pede deploy só do web)
### Task 5: tela
- **Action**: abaixo do faturamento e do histórico, outra faixa lado a lado: **Atendimentos e faltas** (números grandes de atendidos e da taxa de falta; tabela por profissional: Atendidos · Faltas · Cancelados · Sem marcar) e **Clientes** (novos e recorrentes; "Sumiram há mais de 30 dias" com nome, última visita, visitas e WhatsApp; "e mais N"). Profissional vê a linha dele e os clientes dele. Uma coluna abaixo de 60rem.
- **Mirror**: `SecaoDoFaturamento` / `SecaoDoHistorico`.
- **Validate**: `npx vitest run tests/telas/painel/relatorios.test.tsx` (RED → GREEN).

### Task 6: conferência e docs
- **Action**: navegador em 1440 e 375 px, como dono e profissional, com a barbearia de demonstração local; `docs/screens.md` e PRD.
- **Validate**: `tsc` do web, eslint dos arquivos tocados.

## Validation
```bash
pnpm --filter @barchop/formato exec vitest run tests/relatorios.test.ts
cd apps/api && npx vitest run tests/routers/relatorios.test.ts tests/routers/caixa.test.ts tests/routers/auth-papeis.test.ts
cd packages/api-client && npx vitest run tests/relatorios.test.ts
cd apps/web && npx vitest run tests/telas/painel/relatorios.test.tsx tests/painel
pnpm turbo run type-check
npx eslint <arquivos tocados>
```

## Risks
| Risk | Likelihood | Mitigation |
|---|---|---|
| Agenda sem desfecho marcado faz o relatório parecer errado | Medium | "Sem marcar" separado (decisão 3), nunca contado como falta |
| Profissional vê cliente ou número de colega | Low | Filtro na consulta da API; teste por papel com chamada direta |
| Lista de quem sumiu grande em barbearia antiga | Low | Corta em 50 na resposta, com o total (`maisSumiram`) |
| "Hoje" errado perto da meia-noite | Low | `agoraNaBarbearia()`, fuso da barbearia, como o resto da API |
| Cliente sem dono no caixa some da visão do profissional | Medium | Esperado (decisão 1); o dono vê todos |

## Acceptance
- [x] Decisões 1 a 8 confirmadas pelo dono (18/12)
- [ ] All tasks complete
- [ ] Validation passes
- [ ] Patterns mirrored, not reinvented
