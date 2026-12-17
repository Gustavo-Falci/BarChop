# Plan: Dia por ordem de chegada — regra no sistema

**Source PRD**: `.claude/prds/ordem-de-chegada.prd.md`
**Selected Milestone**: 1 — Regra no sistema
**Complexity**: Medium

## Summary
Coluna `porChegada` em `horario_funcionamento` e `excecao_horario` (com CHECK: só dia aberto e com horas). O link deixa de oferecer e recusa reserva nesses dias com o código `dia_por_ordem_de_chegada`; o painel segue encaixando livre. Os PUTs de horário aceitam e devolvem o campo e contam os agendamentos do link que já existem nesses dias. Agenda cheia e lotação não contam agendamento de dia por ordem de chegada. Sem tela nova: painel (marco 2) e página pública (marco 3) ficam pra depois; aqui só o que for preciso pra compilar.

## Patterns to Mirror
| Category | Source | Pattern |
|---|---|---|
| Migração à mão | `packages/database/prisma/migrations/20261127150000_agenda_cheia_profissional/migration.sql` | SQL escrito à mão, comentário dizendo o porquê, só acrescenta coluna (`migrate deploy`) |
| CHECK de estado | `packages/database/prisma/migrations/20261008130000_excecao_horario/migration.sql:29` | `excecao_horas_do_estado`: os mesmos estados que o PUT deixa gravar |
| Regra só pro cliente | `apps/api/src/lib/regras.ts:77` (`gradeDe(regras, paraCliente)`) e `apps/api/src/routers/disponibilidade.ts:162` | `paraCliente` decide; o painel nunca vê menos que o cliente |
| Exceção vence semana | `apps/api/src/lib/disponibilidade.ts:194` e `:341` | `excecao ?? funcionamento` antes do `janelaEfetiva` |
| Recusa com código próprio | `apps/api/src/lib/agendamento.ts:213` (`horario_bloqueado`) | `ErroDeNegocio(frase, codigo)` antes do cálculo dos livres, pra não sair `horario_indisponivel` |
| Parâmetro obrigatório | `apps/api/src/lib/disponibilidade.ts:40` (`pausas` obrigatória) | quem esquece não compila, em vez de errar em silêncio |
| Aviso de marcados | `apps/api/src/routers/horarios.ts:276` (`foraDoHorario`) | não mexe nos agendamentos; devolve quantos |
| Testes de rota | `apps/api/tests/routers/excecoes-de-horario.test.ts:187`, `:248` | vitest + banco de teste; PUT, depois disponibilidade/POST |
| Testes puros | `apps/api/tests/lib/janela-efetiva.test.ts` | função pura, sem banco |

## Files to Change
| File | Action | Why |
|---|---|---|
| `packages/database/prisma/schema.prisma` | UPDATE | `porChegada Boolean @default(false) @map("por_chegada")` nos dois models |
| `packages/database/prisma/migrations/2026121…_dia_por_chegada/migration.sql` | CREATE | colunas + CHECK `…_por_chegada_aberto` nas duas tabelas |
| `packages/types/src/index.ts` | UPDATE | `porChegada` em `HorarioSerializado`, `ExcecaoDeHorario`, `EdicaoDeExcecao` (opcional) e contagem em `ExcecaoSalva`; código novo onde houver lista de códigos |
| `apps/api/src/lib/disponibilidade.ts` | UPDATE | `LinhaDeHorario.porChegada`; `linhaDoDia(linha, paraCliente)`; `paraCliente` obrigatório em `contextoDoDia`, `horariosDoProfissionalNoDia`, `agendaDoPeriodo`, `diasComVaga`; `contextoDoDia` devolve `porChegada` |
| `apps/api/src/lib/agendamento.ts` | UPDATE | recusa `dia_por_ordem_de_chegada` em `conferirHorario` (cliente, marcar e remarcar) e em `escolherProfissional` |
| `apps/api/src/lib/servicos-do-agendamento.ts` | UPDATE | passar `paraCliente` (conferir quem chama: se só o painel, `false`) |
| `apps/api/src/routers/disponibilidade.ts` | UPDATE | passar `barbearia.paraCliente` |
| `apps/api/src/lib/proximos-horarios.ts` | UPDATE | `paraCliente: true` |
| `apps/api/src/lib/agenda-cheia.ts` | UPDATE | `paraCliente: true`; agendamento em dia por ordem de chegada não entra em `reservados` |
| `apps/api/src/lib/serializar.ts` | UPDATE | `serializarHorario` devolve `porChegada` |
| `apps/api/src/routers/horarios.ts` | UPDATE | schemas aceitam `porChegada`; fechado ganha (vira `false`); devolve `porChegada` e `marcadosPeloLink` |
| `packages/api-client/src/falso.ts` e o que mais o `tsc` apontar no web | UPDATE | só `porChegada: false` pra compilar; nada de tela |
| `apps/api/tests/lib/janela-efetiva.test.ts` (ou `disponibilidade.test.ts`) | UPDATE | `linhaDoDia` pura |
| `apps/api/tests/routers/dia-por-chegada.test.ts` | CREATE | os cenários do link × painel |
| `apps/api/tests/lib/agenda-cheia.test.ts` | UPDATE | janela só de dias por chegada e janela mista |
| `apps/api/tests/routers/horarios.test.ts`, `excecoes-de-horario.test.ts` | UPDATE | campo novo, fechado ganha, contagem |

## Tasks
### Task 1: Banco
- **Action**: coluna `por_chegada BOOLEAN NOT NULL DEFAULT false` em `horario_funcionamento` e `excecao_horario`. CHECK em cada uma: `NOT por_chegada OR (NOT fechado AND hora_abertura IS NOT NULL AND hora_fechamento IS NOT NULL)`. Atualizar o `schema.prisma` e gerar o client.
- **Mirror**: migração da agenda cheia (só acrescenta; a API anterior ignora) e o `excecao_horas_do_estado`.
- **Validate**: `migrate deploy` no banco de teste; teste de banco que um insert `fechado + por_chegada` é recusado.

### Task 2: A regra no cálculo (TDD)
- **Action**: `LinhaDeHorario` ganha `porChegada?: boolean`. Função pura `linhaDoDia(linha, paraCliente)`: devolve `FECHADO` quando `paraCliente && linha?.porChegada`; senão a própria linha. `janelaEfetiva` não muda. `contextoDoDia` e `agendaDoPeriodo` aplicam `linhaDoDia(excecao ?? funcionamento, paraCliente)` antes do `janelaEfetiva`, lêem `porChegada` da exceção (o `select` hoje não traz) e `contextoDoDia` devolve também `porChegada` (do dia, sem olhar quem pede). `paraCliente` vira parâmetro **obrigatório** de `contextoDoDia`, `horariosDoProfissionalNoDia`, `agendaDoPeriodo` e `diasComVaga`, e cada chamador passa o seu: rotas de disponibilidade `barbearia.paraCliente`; próximos horários, agenda cheia e "qualquer um" `true`; criação `origem === "cliente"`; mudar serviços conforme quem chama. `ocupacao.ts` (painel) não muda.
- **Mirror**: `gradeDe(regras, paraCliente)`; a exceção vencendo a semana.
- **Validate**: teste puro do `linhaDoDia` (cliente fecha, painel não, linha nula, dia normal) + `tsc`.

### Task 3: Recusa própria
- **Action**: em `conferirHorario`, logo depois de `garantirRegrasDoCliente` e do `contextoDoDia`: se `paraCliente && contexto.porChegada` → `ErroDeNegocio("nesse dia a barbearia atende por ordem de chegada, sem agendamento pelo link", "dia_por_ordem_de_chegada")`. Vale pra marcar e pra remarcar pelo link. Em `escolherProfissional`, a mesma recusa antes de rodar os candidatos (sem ela o "qualquer um" sai como `horario_indisponivel`). Uma função pequena que lê a linha do dia (exceção ?? semana) serve as duas.
- **Mirror**: `horario_bloqueado` (`agendamento.ts:213`).
- **Validate**: testes da Task 5.

### Task 4: PUTs de horário
- **Action**: `corpoPutHorarios` e `corpoPutExcecao` aceitam `porChegada` (boolean, opcional, padrão `false`). Fechado ganha: dia fechado grava `porChegada: false`, como já faz com as horas. `serializarHorario` e `serializarExcecao` devolvem `porChegada`. A semana responde `{ horarios, marcadosPeloLink }`: agendamentos não cancelados com `origem = cliente`, de hoje em diante, em dia da semana por ordem de chegada que nenhuma exceção sobrepõe (sobreposta por exceção aberta comum ou fechada, sai da conta). A exceção soma `marcadosPeloLink` (os do link na data, se `porChegada`; senão 0) ao `foraDoHorario` que já existe. `pedirConferenciaDaAgenda` já roda depois dos dois PUTs.
- **Mirror**: `foraDoHorario` (`horarios.ts:276`); "fechado ganha das horas" (`horarios.ts:153`).
- **Validate**: testes de `horarios.test.ts` e `excecoes-de-horario.test.ts`.

### Task 5: Testes do link × painel
- **Action**: arquivo novo `dia-por-chegada.test.ts`, com sábado por ordem de chegada na semana e com uma data por ordem de chegada numa terça normal:
  - cliente: `disponibilidade` vazia, `disponibilidade/mes` com o dia `false`, POST com profissional → 422 `dia_por_ordem_de_chegada`, POST "qualquer um" → 422 com o mesmo código, remarcar pra esse dia → 422 com o mesmo código;
  - painel (token de membro): `disponibilidade` com horários e POST → 201;
  - exceção aberta comum num sábado por chegada → o link volta a oferecer (data vence semana);
  - `proximos-horarios` pula o dia.
- **Mirror**: `excecoes-de-horario.test.ts:248` ("exceção na disponibilidade").
- **Validate**: `pnpm --filter @barchop/api test -- dia-por-chegada`.

### Task 6: Agenda cheia e lotação
- **Action**: em `lotacaoDoLink`, ler os dias por ordem de chegada do período (semana + exceções, a mesma regra do `agendaDoPeriodo`) e tirar de `reservados` o agendamento que cai num deles. O efeito: janela só de dias por chegada com agendamento antigo → não cheia (a página do marco 3 mostra o texto de ordem de chegada); janela mista com os dias comuns lotados → cheia (os dias comuns lotaram de verdade).
- **Mirror**: o comentário do `reservados > 0` (`agenda-cheia.ts:18`).
- **Validate**: testes em `agenda-cheia.test.ts`: (a) todos os dias por chegada com agendamento do link → não cheia, nem barbearia nem profissional; (b) dias comuns lotados + um por chegada → cheia; (c) um dia comum com vaga → não cheia.

### Task 7: Fazer o resto compilar
- **Action**: `tsc` em api, web e api-client; onde o web ou o `falso.ts` montam `HorarioSerializado`/`ExcecaoDeHorario`, `porChegada: false`. Nenhuma tela nova.
- **Validate**: `pnpm -w turbo run typecheck lint` (ou os comandos do repo).

## Validation
```bash
cd barchop
pnpm --filter @barchop/database exec prisma migrate deploy   # no banco de teste (.env.test)
pnpm --filter @barchop/api test -- dia-por-chegada janela-efetiva agenda-cheia horarios excecoes-de-horario agendamentos-post agendamentos-remarcar disponibilidade
pnpm turbo run typecheck lint
```
Só os testes afetados, não a suíte toda.

## Risks
| Risk | Likelihood | Mitigation |
|---|---|---|
| Chamador esquece de passar `paraCliente` e o link oferece dia por chegada | Média | parâmetro obrigatório: não compila |
| Rota pública com token de membro (painel) vê dia por chegada como fechado | Baixa | `paraCliente` sai do `barbeariaComRegras`, que já distingue; teste com token |
| "Qualquer um" recusa com `horario_indisponivel` em vez do código próprio | Média | recusa antes dos candidatos; teste |
| Agendamentos antigos num dia por chegada viram "agenda cheia" mentirosa | Alta sem tratamento | Task 6 |
| Banco com linha `fechado + por_chegada` vinda de outro caminho | Baixa | CHECK no banco |
| Migração em prod | Baixa | só acrescenta coluna com default; API antiga ignora; deploy é do dono |

## Acceptance
- [ ] All tasks complete
- [ ] Validation passes
- [ ] Patterns mirrored, not reinvented
- [ ] Link não oferece nem aceita dia por ordem de chegada (semana e data); painel encaixa
- [ ] Recusa com `dia_por_ordem_de_chegada` no POST direto, no "qualquer um" e no remarcar
- [ ] Agenda cheia não fica "cheia" só por causa de dia por chegada

## Evidência (TDD, 17/12/2026)
Branch `ordem-de-chegada-regra`. Checkpoints: `797a97c1` (RED), `cc61fb4f` (GREEN), refactor em seguida.

| Task | Teste | RED | GREEN |
|---|---|---|---|
| 1 Banco | `dia-por-chegada.test.ts > banco` | passava por acaso (coluna inexistente também lança) | CHECK recusa fechado + por chegada |
| 2 Regra | `janela-efetiva.test.ts > linhaDoDia` (3) | `linhaDoDia` não existia | verde |
| 3 Recusa | `dia-por-chegada.test.ts` semana, data, "qualquer um", remarcar do cliente | `horario_indisponivel` / 400 | `dia_por_ordem_de_chegada` |
| 4 PUTs | `dia-por-chegada.test.ts > PUT…` (4) | 400 (campo recusado) | grava, devolve, fechado ganha, `marcadosPeloLink` = 1 (só os do link) |
| 5 Link × painel | `dia-por-chegada.test.ts` painel, data vence semana, próximos horários | painel sem horários | painel encaixa; link fechado |
| 6 Agenda cheia | `agenda-cheia.test.ts > lotacaoDoLink com dia por ordem de chegada` (2) | `'2026-12-24' to be null` / `null to be '2026-12-24'` | verde |
| 7 Compilar | `pnpm turbo run type-check` | — | 7/7 |

Regressão (só os afetados): 20 suítes da API (256 testes; 7 ajustes de formato exato por `porChegada`/`marcadosPeloLink`), api-client 288, web 33 arquivos / 535.

Desvios do plano:
- `porChegada` ficou **opcional** em `HorarioSerializado`/`ExcecaoDeHorario` (`packages/types`): obrigatório espalhava ~20 fixtures do web e o `rotina.ts` monta a semana pro PUT, onde o campo é mesmo opcional. A API sempre devolve; dentro da API o campo é obrigatório.
- Lint: `pnpm lint` acusa 3 erros só em `barchop-prototipo/` (pré-existentes, fora desta mudança).
