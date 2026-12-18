# Plan: Relatórios — básicos de dinheiro

**Source PRD**: `.claude/prds/relatorios.prd.md`
**Selected Milestone**: 1 — Básicos de dinheiro
**Complexity**: Medium

## Summary
Nova tela **Relatórios** no painel (`/painel/relatorios`), com o período na URL (hoje, esta semana, este mês, mês passado ou intervalo). Duas seções lado a lado: **Faturamento** (total, por forma de pagamento, por profissional, gorjetas, descontos e mensalidades) e **Histórico do caixa** (cada dia com movimento: quanto entrou, fechado ou aberto, e o acerto). Plano sem o recurso `relatorios` mostra o convite, como o Caixa. Recepção não vê (API 403 e link fora da navegação). Profissional vê só o dele. A conta mora em `@barchop/formato` e reaproveita a do caixa, para os números baterem com o caixa de cada dia.

## Decisões propostas (perguntas abertas do PRD, marco 1)
1. **Mensalidades entram no faturamento**, como no caixa (numa linha própria). Sem isso, o total do período não bate com a soma dos caixas.
2. **Dias abertos entram.** O faturamento soma tudo o que foi registrado no período. O histórico mostra cada dia com movimento e diz se está "fechado por X às HH:MM" ou "aberto". Dia fechado usa a foto do acerto; dia aberto usa a conta de agora, igual ao Caixa.
3. **Profissional vê o histórico só com a linha dele** (saldo do dia e repasses em que entra), igual ao Caixa de hoje.
4. **Profissional, no faturamento**: os atendimentos que ele fez, quanto cabe a ele (partes em que é beneficiário, inclusive o "cliente" de outro atendente e o fixo do plano), as gorjetas dele e as mensalidades que recebeu ou dos planos dele. Nunca o total da casa nem a linha dos colegas.
5. **Intervalo máximo de 366 dias**; `de > ate`, intervalo maior ou data que não existe é 422 `periodo_invalido` (regra de negócio, como o `data_invalida` do caixa; 400 fica para o schema).
6. **Semana = segunda a domingo.**

## Patterns to Mirror
| Category | Source | Pattern |
|---|---|---|
| Rota protegida + recurso | `apps/api/src/routers/caixa.ts:168` | `garantirRecurso(prisma, barbeariaId, "caixa", new Date())` no começo; `agendaVisivel(request).barbeiroId` vira `somente` |
| Papel | `apps/api/src/plugins/auth.ts:304` | `onRequest: exigirPapel("dono", "profissional")` (403 `sem_permissao` antes da validação) |
| Recorte do profissional | `apps/api/src/lib/caixa.ts:383` (`caixaDoDia`) | conta com tudo e só depois recorta (`entra`, `dele`, `pessoas`, `repasses`) |
| Acerto | `apps/api/src/lib/caixa.ts:350` (`contarOAcerto`) | pagamentos + mensalidades → `acertoDoDia`; dia fechado usa `fechamento.acerto` |
| Conta pura | `packages/formato/src/caixa.ts` | centavos inteiros, funções puras, testadas em `packages/formato/tests/caixa.test.ts` (ADR-0007) |
| Validação de data | `apps/api/src/lib/padroes.ts` (`PADRAO_DATA`), `diaDoCaixa` | querystring com `additionalProperties: false` |
| Erros | `apps/api/src/lib/erro-negocio.ts`, `erro-http.ts` | `ErroDeNegocio(msg, codigo)` → 400; `ErroHttp(403, …)` |
| Cliente da API + dublê | `packages/api-client/src/barbeiro.ts:886`, `falso.ts` | `requisicao<…>(…, { comToken: true })`; dublê espelha a API e o 403 `recurso_do_plano` |
| Tela | `apps/web/src/telas/painel/CaixaDoDia.tsx` | `useRequisicao`, período na URL, convite no `recurso_do_plano`, `CabecalhoDaPagina`, `reais`, `ROTULO_DA_FORMA` (`src/painel/caixa.ts`) |
| Navegação | `apps/web/src/painel/NavegacaoDoPainel.tsx:41` | `SECUNDARIAS` com filtro por papel (`soDoDono`) |
| Testes API | `apps/api/tests/routers/caixa.test.ts` | cenário da barbearia com dois membros, `marcarDireto`, `criarMembroComToken`, banco de teste |
| Matriz de papéis | `apps/api/tests/routers/auth-papeis.test.ts:51` | toda rota nova entra na matriz |
| Testes de tela | `apps/web/tests/telas/painel/caixa-do-dia.test.tsx` | `criarApiClientFalso` + `SementeFalsa`, `montarPainel`, `comTelaDeCelular` |

## Files to Change
| File | Action | Why |
|---|---|---|
| `packages/formato/src/relatorios.ts` | CREATE | período (`periodoDoAtalho`, validação dos 366 dias) e a soma do faturamento (por forma, por profissional, casa) |
| `packages/formato/src/index.ts` | UPDATE | exportar o novo módulo |
| `packages/formato/tests/relatorios.test.ts` | CREATE | contas e atalhos de período |
| `packages/types/src/index.ts` | UPDATE | `FaturamentoDoPeriodo`, `DiaDoHistorico`, `HistoricoDoCaixa` |
| `apps/api/src/lib/caixa.ts` | UPDATE | exportar `contarOAcerto` e os `findMany` de pagamentos/mensalidades num intervalo (sem mudar o caixa do dia) |
| `apps/api/src/lib/relatorios.ts` | CREATE | ler o período e montar faturamento e histórico, com o recorte do profissional |
| `apps/api/src/routers/relatorios.ts` | CREATE | `GET /barbearias/me/relatorios/faturamento?de&ate` e `GET /barbearias/me/relatorios/caixa?de&ate` |
| `apps/api/src/app.ts` | UPDATE | registrar as rotas nas protegidas |
| `apps/api/tests/routers/relatorios.test.ts` | CREATE | números, recorte por papel, plano, período inválido |
| `apps/api/tests/routers/auth-papeis.test.ts` | — | sem mudança: a matriz lá é das rotas só do dono; a recusa da recepção ficou em `relatorios.test.ts` |
| `packages/api-client/src/barbeiro.ts` | UPDATE | `faturamento(de, ate)` e `historicoDoCaixa(de, ate)` |
| `packages/api-client/src/falso.ts` | UPDATE | dublê com semente e o 403 do plano |
| `packages/api-client/tests/relatorios.test.ts` | CREATE | o dublê |
| `apps/web/app/(painel)/painel/(guardado)/relatorios/page.tsx` | CREATE | a rota |
| `apps/web/src/telas/painel/Relatorios.tsx` + `.module.css` | CREATE | a tela |
| `apps/web/src/painel/NavegacaoDoPainel.tsx` | UPDATE | link "Relatórios" fora da vista da recepção |
| `apps/web/src/painel/icones.tsx` | UPDATE (se preciso) | ícone do link |
| `apps/web/tests/telas/painel/relatorios.test.tsx` | CREATE | a tela |
| `apps/web/tests/painel/navegacao*.test.tsx` | UPDATE | link some pra recepção |
| `barchop/docs/screens.md` | UPDATE | Relatórios: 🆕 → em andamento (marco 1) |

## Tasks

Dois PRs: **PR 1** (Tasks 1 a 4: conta, API e cliente; sem tela, não pede nada do dono além do deploy da API) e **PR 2** (Tasks 5 a 7: tela e navegação).

### Task 1: A conta (TDD)
- **Action**: em `@barchop/formato`, `periodoDoAtalho(atalho, hoje)` → `{ de, ate }` (hoje, semana seg–dom, mês, mês passado), `validarPeriodo(de, ate)` (de ≤ ate, ≤ 366 dias) e `somarFaturamento(pagamentos, mensalidades, somente?)` → total, por forma (ordem de `FORMAS_DA_MENSALIDADE`), quantidade de atendimentos, gorjetas, descontos, mensalidades, e por pessoa `{ atendimentos, atendeuCentavos, cabeCentavos, gorjetaCentavos }` + a casa. Atendimento pelo plano conta como atendimento e entra com R$ 0 no dinheiro; o fixo do plano entra no "cabe" de quem atendeu.
- **Mirror**: `packages/formato/src/caixa.ts` (centavos inteiros, `garantirCentavos`).
- **Validate**: `cd packages/formato && npx vitest run tests/relatorios.test.ts`. Inclui o caso que prova que a soma do período é a soma dos `totais` de cada dia.

### Task 2: A API (TDD)
- **Action**: `routers/relatorios.ts` com `exigirPapel("dono", "profissional")`, querystring `{ de, ate }` com `PADRAO_DATA`, `garantirRecurso(…, "relatorios", …)`, `validarPeriodo`. **Faturamento**: lê pagamentos (com partes) e mensalidades do intervalo e chama `somarFaturamento`, com `somente` = profissional logado. **Histórico**: agrupa pagamentos e mensalidades por dia, junta os `FechamentoDoDia` do intervalo; dia fechado usa a foto, dia aberto usa `contarOAcerto`; devolve só dias com movimento ou fechamento, do mais recente pro mais antigo, cada um com `entrouCentavos`, `fechamento` e o acerto (recortado pro profissional, como em `caixaDoDia`). Os nomes saem de uma consulta só dos membros.
- **Mirror**: `routers/caixa.ts` e `lib/caixa.ts` (`caixaDoDia`).
- **Validate**: `cd apps/api && npx vitest run tests/routers/relatorios.test.ts tests/routers/auth-papeis.test.ts tests/routers/caixa.test.ts`. Casos: dono vê os dois profissionais e a casa; profissional só a linha dele, sem total da casa; recepção 403 `sem_permissao`; Grátis 403 `recurso_do_plano`; Essencial 200; teste de 14 dias 200; `de > ate` e 367 dias → 400; faturamento de um dia = `totais` do caixa desse dia; dia fechado mostra a foto mesmo depois de mudar a divisão; outra barbearia não vaza.

### Task 3: Tipos e cliente da API
- **Action**: tipos em `@barchop/types`; `api.barbeiro.faturamento(de, ate)` e `api.barbeiro.historicoDoCaixa(de, ate)`; dublê em `falso.ts` com semente `relatorios?` e o mesmo 403 do Caixa no Grátis.
- **Mirror**: `caixaDoDia` em `barbeiro.ts:886` e no `falso.ts`.
- **Validate**: `cd packages/api-client && npx vitest run tests/relatorios.test.ts`.

### Task 4: Conferir o PR 1
- **Action**: `tsc` do monorepo e lint dos pacotes tocados; PR 1.
- **Validate**: ver Validation.

### Task 5: A tela (TDD)
- **Action**: `/painel/relatorios`. Cabeçalho "Relatórios" e, embaixo, os atalhos de período (Hoje · Esta semana · Este mês · Mês passado · Escolher), com o período em `?de=&ate=` (padrão: este mês). No desktop, **Faturamento** e **Histórico do caixa** lado a lado (`.ladoALado`), sem pilha de caixas com título. Faturamento: o total grande; as formas numa `dl` (como "Entrou no dia"); por profissional, uma linha cada (atendimentos · atendeu · cabe · gorjeta), a casa por último. Histórico: uma linha por dia (data com semana · entrou · "fechado por X às HH:MM" ou "aberto"), que leva a `/painel/caixa?data=…`; dono vê os repasses do dia; profissional vê o saldo dele. Estados: carregando, vazio ("Nada registrado neste período."), erro, convite no `recurso_do_plano` (texto do Essencial; botão "Ver os planos" só pro dono), e `sem_permissao` com frase curta.
- **Mirror**: `CaixaDoDia.tsx` (convite, `reais`, `ROTULO_DA_FORMA`, `formatarDataComSemana`); manual `docs/UI_UX_DESIGN_GUIDELINES.md` e tokens.
- **Validate**: `cd apps/web && npx vitest run tests/telas/painel/relatorios.test.tsx`. Casos: atalho muda a URL e a requisição; dono vê todos e a casa; profissional não vê a casa nem colegas; convite no Grátis sem botão pro profissional; histórico linka pro caixa do dia; vazio; celular empilha.

### Task 6: Navegação
- **Action**: "Relatórios" em `SECUNDARIAS`, depois de "Planos", com marca nova `semRecepcao` (some pra recepção). Ícone do conjunto existente ou um novo no mesmo traço.
- **Mirror**: `soDoDono` em `NavegacaoDoPainel.tsx`.
- **Validate**: teste da navegação: dono e profissional veem; recepção não.

### Task 7: Conferir na tela
- **Action**: rodar o web local com o dublê ou a API local; abrir Relatórios no desktop e no celular (375 px) como dono e como profissional; teclado e leitor de tela nos atalhos (`aria-current` no atalho ativo). Atualizar `docs/screens.md`.
- **Validate**: print desktop + celular.

## Validation
```bash
cd barchop
(cd packages/formato && npx vitest run tests/relatorios.test.ts)
(cd apps/api && npx vitest run tests/routers/relatorios.test.ts tests/routers/auth-papeis.test.ts tests/routers/caixa.test.ts)
(cd packages/api-client && npx vitest run tests/relatorios.test.ts)
(cd apps/web && npx vitest run tests/telas/painel/relatorios.test.tsx tests/painel)
pnpm turbo run type-check
pnpm turbo run lint --filter=@barchop/formato --filter=@barchop/api --filter=@barchop/web --filter=@barchop/api-client
```

## Risks
| Risk | Likelihood | Mitigation |
|---|---|---|
| Soma do período diferente da soma dos caixas | Medium | A conta usa os mesmos campos do caixa; teste que compara dia a dia |
| Profissional enxerga dado de colega pelo histórico | Low | Recorte feito na API, como em `caixaDoDia`; teste por papel com chamada direta |
| Período de um ano pesado na VM | Low | Índices `(barbearia_id, data)` já existem em `pagamento` e `recebimento_do_plano`; teto de 366 dias; medir com o volume da Jesus Barber |
| Mexer em `lib/caixa.ts` quebra o caixa do dia | Low | Só exportar e extrair; `caixa.test.ts` e `mensalidades-no-caixa.test.ts` no Validation |
| "Esta semana" e "hoje" no fuso errado | Low | `hoje` vem do relógio da barbearia como no Caixa (`hojeIso`); atalho calculado na tela e testado com `agora` fixo |

## Acceptance
- [ ] All tasks complete
- [ ] Validation passes
- [ ] Patterns mirrored, not reinvented
- [ ] Decisões 1 a 6 confirmadas pelo dono e registradas no PRD
