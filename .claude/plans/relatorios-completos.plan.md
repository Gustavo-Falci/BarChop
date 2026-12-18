# Plan: Relatórios — completos

**Source PRD**: `.claude/prds/relatorios.prd.md`
**Selected Milestone**: 3 — Completos
**Complexity**: Large

## Summary
Quatro relatórios só do plano Completo (recurso `relatoriosCompletos`): **comparar períodos** (resumo no topo com a variação), **serviços mais vendidos**, **planos de assinatura** e **ocupação da agenda** (por profissional e um mapa dia da semana × hora). No Essencial, um convite curto no lugar deles. No fim, "(em breve)" sai dos Relatórios na tabela de preços do site e nas Faturas. Quatro PRs, em dois pares (API → tela), porque a ocupação é a conta mais pesada e vai sozinha.

## Decisões (propostas — confirmar com o dono)
1. **Essencial** vê os básicos como hoje e, no lugar dos completos, uma linha: "Ocupação, serviços mais vendidos, planos e comparação de períodos estão no plano Completo", com "Ver os planos" só pro dono. Grátis continua com o convite geral. Teste de 14 dias vê tudo.
2. **Comparar períodos**: um resumo no topo da tela (faturamento, atendidos, ticket médio, taxa de falta, clientes novos e ocupação), cada um com a variação em relação ao período anterior. **Período anterior**: se o escolhido é um mês inteiro, o mês anterior inteiro; senão, o mesmo número de dias logo antes. Variação em % (faturamento, atendidos, ticket, novos) e em pontos (taxa de falta, ocupação). Sem base (anterior zerado), mostra só o número, sem %.
3. **Ticket médio** = faturamento dos atendimentos (sem mensalidades) ÷ atendimentos pagos.
4. **Serviços mais vendidos**: só atendimentos concluídos no período; por serviço, quantidade e valor pelo **preço do serviço no agendamento** (o desconto é do pagamento inteiro e não se divide por serviço). Coluna à parte: quantos saíram **pelo plano**. Ordem: por valor, depois quantidade. Profissional: só os que ele atendeu.
5. **Planos de assinatura**, por plano: assinantes ativos hoje (ativa ou teste), novos no período, cancelados no período, mensalidades recebidas no período (quantidade e valor) e usos no período. Total da barbearia no topo. Profissional: só os planos que ele vende.
6. **Ocupação** = tempo agendado ÷ tempo de trabalho, descontando pausas e bloqueios (PRD), com a **jornada de hoje** valendo pra todos os dias do período — o BarChop não guarda jornada antiga. Exceções de horário e bloqueios valem no dia em que estão. Agendado = pendente, confirmado e concluído (como o Hoje: cancelado e falta devolvem o horário).
7. **Mapa da ocupação**: dia da semana (seg–dom) × hora cheia do expediente, cada célula com a % de ocupação somando os dias do período; tom mais forte = mais cheio. Dono vê a casa e escolhe um profissional; profissional vê só o dele.
8. **Fim do marco**: "Relatórios (em breve)" e "Relatórios completos (em breve)" perdem o "(em breve)" no site e nas Faturas; WhatsApp continua "(em breve)".

## Patterns to Mirror
| Category | Source | Pattern |
|---|---|---|
| Conta pura | `packages/formato/src/relatorios.ts` | `somarFaturamento`, `contarAtendimentos`: lista crua → resumo; `somente` = profissional |
| Ocupação | `apps/api/src/lib/ocupacao.ts:64` | `janelaEfetiva` + `aplicarBloqueios` + `pausaComoOcupado` + `minutosDeTrabalho` / `minutosAgendados`; `OCUPAM` |
| Rota | `apps/api/src/routers/relatorios.ts` | `exigirPapel("dono","profissional")` → `garantirRecurso(…)` → `periodoDoRelatorio` → `agendaVisivel` |
| Planos | `packages/formato/src/planos-do-cliente.ts:23` | `SITUACOES_DO_ASSINANTE`; ativo = `ativa` ou `teste` |
| Testes API | `apps/api/tests/routers/relatorios-agenda.test.ts` | `prepararAgenda`, `prisma.*.create` direto, datas relativas a `agoraNaBarbearia()` |
| Tela | `apps/web/src/telas/painel/Relatorios.tsx` | faixas `.corpo` lado a lado, `useRequisicao` por seção, tabela com `rowheader` |
| Preços | `apps/web/src/site/TabelaDePrecos.tsx:27`, `apps/web/src/telas/painel/Faturas.tsx:80` | listas de itens com "(em breve)" |

## Files to Change
| File | Action | Why |
|---|---|---|
| `packages/formato/src/relatorios.ts` (+ index, testes) | UPDATE | `periodoAnterior`, `variacao`, `somarServicos`, `resumirPlanos`, `ocuparPorHora` |
| `packages/types/src/index.ts` | UPDATE | `ComparacaoDoPeriodo`, `ServicosDoPeriodo`, `PlanosDoPeriodo`, `OcupacaoDoPeriodo` |
| `apps/api/src/lib/relatorios.ts` | UPDATE | leituras de serviços, planos e comparação |
| `apps/api/src/lib/ocupacao-do-periodo.ts` | CREATE | ocupação de um período: tudo do período em poucas consultas, conta por dia em memória |
| `apps/api/src/routers/relatorios.ts` | UPDATE | `/relatorios/comparacao`, `/servicos`, `/planos`, `/ocupacao` com `relatoriosCompletos` |
| `apps/api/tests/routers/relatorios-completos.test.ts` | CREATE | as quatro rotas, por papel e por plano |
| `packages/api-client/src/{barbeiro,falso}.ts` (+ testes) | UPDATE | as quatro chamadas, reais e no dublê |
| `apps/web/src/telas/painel/Relatorios.tsx` / `.module.css` | UPDATE | resumo comparado no topo, faixa serviços · planos, faixa ocupação, convite do Essencial |
| `apps/web/tests/telas/painel/relatorios.test.tsx` | UPDATE | seções novas, Essencial, profissional |
| `apps/web/src/site/TabelaDePrecos.tsx`, `apps/web/src/telas/painel/Faturas.tsx` (+ testes) | UPDATE | tirar "(em breve)" dos relatórios |
| `docs/screens.md`, PRD | UPDATE | marco 3 |

Sem migração.

## Tasks
### PR 1 — API de comparação, serviços e planos (deploy só da API)
### Task 1: contas na `formato` — feito (PR 1)
- **Action**: `periodoAnterior(de, ate)` (decisão 2), `variacao(atual, anterior)`, `somarServicos(itens, somente?)` (decisão 4), `resumirPlanos(planos, assinaturas, recebimentos, usos, periodo, hoje)` (decisão 5).
- **Validate**: vitest da `formato` (RED → GREEN).

### Task 2: rotas e tipos — feito (PR 1)
- **Action**: `GET /relatorios/comparacao` (o resumo dos dois períodos reaproveitando `somarFaturamento`, `contarAtendimentos` e `contarClientes`; ocupação entra no PR 3), `/relatorios/servicos`, `/relatorios/planos`. Recurso `relatoriosCompletos`: Essencial e Grátis → 403 `recurso_do_plano`.
- **Validate**: `relatorios-completos.test.ts` (RED 404 → GREEN); regressão dos relatórios.

### Task 3: cliente da API — feito (PR 1)
- **Action**: `comparacao`, `servicosDoPeriodo`, `planosDoPeriodo`, reais e no dublê.
- **Validate**: vitest do `api-client`.

### PR 2 — tela de comparação, serviços e planos (deploy só do web)
### Task 4: tela
- **Action**: resumo comparado no topo (abaixo do período): seis números, cada um com a variação ("+12% vs novembro"), verde/âmbar pelo sentido bom de cada métrica. Faixa nova lado a lado: **Serviços mais vendidos** (tabela: Serviço · Qtd. · Valor · Pelo plano) e **Planos de assinatura** (totais + tabela por plano). Essencial: a linha da decisão 1.
- **Validate**: `relatorios.test.tsx` (RED → GREEN); navegador 1440/375, dono, profissional e Essencial.

### PR 3 — API da ocupação (deploy só da API)
### Task 5: ocupação de um período
- **Action**: `ocupacao-do-periodo.ts` lê de uma vez funcionamento, exceções do período, jornadas com pausas, bloqueios que tocam o período e agendamentos que ocupam; para cada dia e profissional usa as mesmas funções do Hoje; `ocuparPorHora` (formato) parte cada dia em horas cheias. Rota `GET /relatorios/ocupacao` → por profissional (minutos de trabalho, agendados, %) e o mapa 7 × horas. A comparação passa a trazer a ocupação.
- **Mirror**: `ocupacaoDoDia`.
- **Validate**: testes com jornada, pausa, bloqueio de horas, bloqueio de dia, exceção de dia fechado; um dia do período = `ocupacaoDoDia` do mesmo dia.

### PR 4 — tela da ocupação e fim do "(em breve)" (deploy só do web)
### Task 6: tela
- **Action**: faixa **Ocupação**: tabela por profissional (Trabalho · Agendado · Ocupação) e o mapa dia × hora (grade CSS com tons dos tokens, número na célula, legenda; dono escolhe profissional); "(em breve)" sai dos relatórios no site e nas Faturas.
- **Validate**: testes da tela, `TabelaDePrecos` e `Faturas`; navegador 1440/375.

## Validation
```bash
pnpm --filter @barchop/formato exec vitest run tests/relatorios*.test.ts
cd apps/api && npx vitest run tests/routers/relatorios*.test.ts tests/routers/ocupacao*.test.ts
cd packages/api-client && npx vitest run tests/relatorios.test.ts
cd apps/web && npx vitest run tests/telas/painel/relatorios.test.tsx tests/painel tests/site
pnpm turbo run type-check
npx eslint <arquivos tocados>
```

## Risks
| Risk | Likelihood | Mitigation |
|---|---|---|
| Ocupação de um ano pesada na VM pequena | Medium | Poucas consultas pro período inteiro e conta em memória; medir com o volume do piloto; teste de 366 dias |
| Jornada mudou no meio do período e a ocupação antiga fica "errada" | Medium | Decisão 6 explícita e uma nota na tela |
| Ocupação do relatório diferente da do Hoje no mesmo dia | Low | Mesmas funções; teste comparando um dia com `ocupacaoDoDia` |
| Valor por serviço não bate com o faturamento (desconto, plano) | Medium | Decisão 4 explícita; coluna "Pelo plano"; nota na tela |
| Profissional vê plano ou número de colega | Low | Filtro na API; teste por papel |

## Acceptance
- [x] Decisões 1 a 8 confirmadas pelo dono (18/12)
- [ ] All tasks complete
- [ ] Validation passes
- [ ] Patterns mirrored, not reinvented
