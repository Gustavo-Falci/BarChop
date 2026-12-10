# Plan: Agenda cheia — lotação "parada"

**Source PRD**: `.claude/prds/agenda-cheia.prd.md` (COMPLETE; questão aberta "lotação parada")
**Selected Milestone**: continuação — lotação sem mudança de agendamento
**Complexity**: Small/Medium (2 PRs)

## Summary

Hoje a conferência da agenda cheia (`pedirConferenciaDaAgenda`) só entra na fila quando um agendamento muda. Se a agenda enche porque o dono fechou um dia, lançou uma folga ou mudou a equipe, os serviços ou as regras, ninguém é avisado; o mesmo quando o tempo passa e os últimos horários de hoje acabam. Este plano pede a conferência também nessas rotas (PR 1) e põe uma varredura periódica que pega o que sobra (PR 2).

Decisão do dono (10/12): fica a regra do dono que também atende. Quando a barbearia inteira lota (contando a agenda dele), ele recebe só o aviso da barbearia. Sem mudança de código; registrar no PRD.

## Patterns to Mirror

| Category | Source | Pattern |
|---|---|---|
| Pedir a conferência | `apps/api/src/routers/agendamentos.ts:289` | `await pedirConferenciaDaAgenda({ fila: app.fila, log: request.log }, barbeariaId)` depois de gravar, antes de responder. Não lança (loga erro). |
| Teste rota → fila | `apps/api/tests/routers/agenda-cheia-na-fila.test.ts:57` | `buildApp()` + `prepararAgenda`, `esvaziarFila` depois da preparação, ação via `app.inject`, `expect(conferencias(app)).toEqual([{ barbeariaId }])`. |
| Trabalho repetido | `apps/api/src/lib/agenda-cheia-avisos.ts:258` e `src/lib/faxina.ts:58` | `fila.trabalhar(TRABALHO_X, ...)` + `fila.repetir(TRABALHO_X, CRON_X)`; cron no fuso da barbearia (`src/lib/fila.ts:175`). |
| Varrer barbearias | `apps/api/src/lib/agenda-cheia-avisos.ts:216` (`limparAgendasQueVagaram`) | `findMany` com `orderBy: { id: "asc" }`, laço com `try/catch` por barbearia e `log.warn` por falha, sem derrubar as outras. |
| Idempotência | `apps/api/src/lib/agenda-cheia-avisos.ts:105-113` | marca e aviso por `updateMany` condicional: 1 aviso por lotação, no máximo 1 por dia. A varredura pode chamar `conferirAgendaCheia` de novo sem duplicar aviso. |

## Files to Change

| File | Action | Why |
|---|---|---|
| `apps/api/src/routers/horarios.ts` | UPDATE | pedir conferência ao salvar o horário de funcionamento e as datas especiais (PUT/DELETE) |
| `apps/api/src/routers/bloqueios.ts` | UPDATE | pedir conferência ao criar e ao apagar folga/bloqueio |
| `apps/api/src/routers/equipe.ts` | UPDATE | pedir conferência nas rotas que mudam quem atende e quando: ativo/no link, jornada, pausas, serviços do profissional, novo e remover |
| `apps/api/src/routers/servicos.ts` | UPDATE | pedir conferência ao criar, mudar (ativo, duração, quem faz) e apagar serviço |
| `apps/api/src/routers/barbearias.ts` | UPDATE | pedir conferência no `PATCH /barbearias/me` quando o corpo mexe nas regras de agendamento (`janelaDias` e as outras da grade) |
| `apps/api/tests/routers/agenda-cheia-na-fila.test.ts` | UPDATE | um caso por rota nova (RED → GREEN) |
| `apps/api/src/lib/agenda-cheia-avisos.ts` | UPDATE (PR 2) | trabalho `varrer-agendas-cheias` + cron: `conferirAgendaCheia` em toda barbearia com `janelaDias` definido |
| `apps/api/tests/lib/agenda-cheia-avisos.test.ts` | UPDATE (PR 2) | a varredura avisa a lotação que veio só do tempo passando; não avisa de novo no mesmo dia; falha de uma não para as outras |
| `.claude/prds/agenda-cheia.prd.md` | UPDATE | fechar as duas questões abertas (lotação parada resolvida; regra do dono que atende confirmada pelo dono em 10/12) |

## Tasks

### PR 1 — as rotas de configuração pedem a conferência

#### Task 1: testes RED
- **Action**: em `agenda-cheia-na-fila.test.ts`, um `it` por rota: fechar um dia (exceção), mudar o horário de funcionamento, criar e apagar folga, mudar a jornada/pausa do profissional, tirar o profissional do link, tirar um serviço do profissional, desativar serviço, mudar `janelaDias`. Cada um espera `[{ barbeariaId }]` na fila.
- **Mirror**: `agenda-cheia-na-fila.test.ts:57`.
- **Validate**: `pnpm --filter @barchop/api exec vitest run tests/routers/agenda-cheia-na-fila.test.ts` → falha nos casos novos.

#### Task 2: GREEN
- **Action**: chamar `pedirConferenciaDaAgenda` depois da gravação em cada rota da tabela. No `PATCH /barbearias/me`, só quando o corpo traz campo de regra (aparência e textos não mudam lotação).
- **Mirror**: `agendamentos.ts:289`.
- **Validate**: o mesmo arquivo verde + `pnpm --filter @barchop/api type-check` + `pnpm exec eslint apps/api`.

#### Task 3: PRD
- **Action**: marcar as duas questões abertas como resolvidas, com a decisão do dono de 10/12.

### PR 2 — varredura periódica (o tempo passando)

#### Task 4: testes RED
- **Action**: em `agenda-cheia-avisos.test.ts`, com `agora` injetado:
  - a agenda que lota só porque os horários de hoje passaram é avisada pela varredura;
  - rodar de novo no mesmo dia não avisa outra vez;
  - barbearia sem `janelaDias` é pulada;
  - erro numa barbearia não impede as outras.
- **Mirror**: os testes de `limparAgendasQueVagaram` no mesmo arquivo.

#### Task 5: GREEN
- **Action**: `varrerAgendasCheias(deps)` chamando `conferirAgendaCheia` por barbearia; registrar em `registrarAgendaCheia` com `fila.repetir(TRABALHO_VARRER_AGENDAS_CHEIAS, CRON_DA_VARREDURA)`. Cron proposto: de hora em hora, das 7h às 22h de São Paulo (`10 7-22 * * *`), pra e-mail não sair de madrugada.
- **Validate**: o arquivo de teste verde + type-check + eslint.

## Validation

```bash
cd barchop
pnpm --filter @barchop/api exec vitest run tests/routers/agenda-cheia-na-fila.test.ts tests/lib/agenda-cheia-avisos.test.ts
pnpm --filter @barchop/api type-check
pnpm exec eslint apps/api
```

Sem migração. Deploy: só a API (e o `migrar` junto, por ser a mesma imagem).

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Esquecer alguma rota que muda a lotação | Média | A varredura do PR 2 pega o que escapar em até 1 hora. |
| Conferências demais na fila (ex.: salvar a semana inteira de horários) | Baixa | Uma conferência por requisição, e a conta é a mesma da página pública. Se pesar, usar `singletonKey` por barbearia no pg-boss. |
| Aviso fora de hora pela varredura | Baixa | Cron só das 7h às 22h; mesmo assim, 1 aviso por lotação e no máximo 1 por dia (já garantido). |
| Mudança do suporte (fora dessas rotas) não dispara | Baixa | Coberta pela varredura. |

## Acceptance

- [ ] Fechar um dia, lançar folga ou mudar equipe/serviço/regra que encha a agenda avisa o dono (e o profissional) como uma mudança de agendamento avisaria.
- [ ] A lotação que vem só do tempo passando é avisada em até 1 hora, entre 7h e 22h.
- [ ] Nada de aviso duplicado (1 por lotação, no máximo 1 por dia).
- [ ] Regra do dono que atende mantida e registrada no PRD.
- [ ] Testes, type-check e lint verdes; padrões acima seguidos.
