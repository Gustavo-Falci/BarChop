# Plan: Dia por ordem de chegada — página pública (marco 3)

**Source PRD**: `.claude/prds/ordem-de-chegada.prd.md`
**Selected Milestone**: 3 — Página pública
**Complexity**: Medium

## Summary
O cliente do link passa a *ver* o dia por ordem de chegada, em vez de só achar o dia sem vaga: a lista de horário de funcionamento mostra "· ordem de chegada", o calendário pinta o dia com outra cor e, tocado, mostra um recado com o horário no lugar dos horários; os "Próximos horários" citam o dia; e quando o link não oferece nada por causa desses dias, o topo da página diz "Atendimento por ordem de chegada." com o contato, no lugar de "Todos os horários estão reservados.". A regra de agendamento não muda (marco 1).

## Decisões do dono (17/12, fechadas no plano)
1. **Texto do aviso**: título "Atendimento por ordem de chegada." + "Para mais informações, mande mensagem para a barbearia no número (XX) XXXXX-XXXX." (o mesmo contato e o mesmo "Agendar agora" virando contato da agenda cheia).
2. **Janela mista** (dias por chegada + o resto lotado): vale o texto de ordem de chegada.
3. **Próximos horários**: **citam** o dia por chegada — um item não tocável "Sáb, 20/12 · ordem de chegada" na ordem das datas, junto dos horários do serviço.
4. **Calendário**: o dia por chegada fica **tocável e com uma cor diferente**; tocado, no lugar dos horários: "Nesse dia o atendimento é por ordem de chegada, das 09:00 às 18:00. Não precisa agendar."

## Patterns to Mirror
| Category | Source | Pattern |
|---|---|---|
| Rota pública, campo a mais | `apps/api/src/routers/disponibilidade.ts:263` (`/disponibilidade/mes` devolve `{ dias }`) | Campo novo ao lado, sem mudar o que existe — o app mobile e o painel leem a mesma rota |
| Dia por chegada | `apps/api/src/lib/disponibilidade.ts:403` (`diasPorChegada`) | Exceção da data vence a semana; uma consulta por tabela pro período |
| Agenda cheia | `apps/api/src/lib/agenda-cheia.ts:48` (`lotacaoDoLink`) | Uma passada; os avisos ao dono (`agenda-cheia-avisos`) leem a mesma função e **não podem mudar** |
| Aviso no topo | `apps/web/src/telas/PerfilDaBarbearia.tsx:283` | `section` com `h2` + contato de `contatoDaBarbearia`; botão do rodapé (`:579`) vira contato |
| Lista da semana | `apps/web/src/fluxo/funcionamento.ts:17` (`faixa`/`agruparSemana`) | Agrupa por texto igual: "· ordem de chegada" no texto já separa dos dias comuns |
| Dia do calendário | `apps/web/src/componentes/Calendario.tsx:69`, `FaixaDeDias.tsx:28` | `aria-label` com a data por extenso; `disabled` quando sem vaga |
| Cor | `packages/design-tokens/src/index.ts` (`paleBlue`) | Token existente, nunca cor sozinha: aria-label + legenda |
| Testes | `apps/api/tests/routers/dia-por-chegada.test.ts`, `apps/web/tests/telas/perfil.test.tsx`, `escolha-da-data.test.tsx` | vitest; API com banco de teste real; web com Testing Library + dublê do api-client |

## Files to Change
| File | Action | Why |
|---|---|---|
| `apps/api/src/lib/disponibilidade.ts` | UPDATE | `diasPorChegada` passa a saber o horário do dia (abre/fecha), pro recado do calendário |
| `apps/api/src/lib/agenda-cheia.ts` | UPDATE | `lotacaoDoLink` diz também se o link ficou sem horário **e** há dia por chegada na janela; `agendaCheia` devolve os dois |
| `apps/api/src/routers/disponibilidade.ts` | UPDATE | `/agenda-cheia` → `{ cheia, porChegada }`; `/disponibilidade/mes` → `{ dias, porChegada: [{ data, horaAbertura, horaFechamento }] }` (só pro cliente; painel recebe `[]`) |
| `apps/api/src/lib/proximos-horarios.ts` | UPDATE | Cada serviço ganha `diaPorChegada: string \| null` |
| `packages/types/src/index.ts` | UPDATE | `DisponibilidadeDoMes.porChegada`, `ProximosHorariosDoServico.diaPorChegada`, `SituacaoDaAgenda` |
| `packages/api-client/src/publico.ts`, `falso.ts` | UPDATE | `agendaCheia` → `{ cheia, porChegada }`; novo `diasDoMes` (dias + porChegada), `disponibilidadeDoMes` segue igual pro painel |
| `apps/web/src/fluxo/funcionamento.ts` | UPDATE | `faixa` diz "09:00 às 18:00 · ordem de chegada" |
| `apps/web/src/telas/PerfilDaBarbearia.tsx` (+ `.module.css`) | UPDATE | Aviso de ordem de chegada; item não tocável nos próximos |
| `apps/web/src/telas/EscolhaDeServicos.tsx`, `componentes/CartaoDeServico.tsx` | UPDATE | O mesmo item nos próximos da escolha de serviços |
| `apps/web/src/telas/EscolhaDaData.tsx`, `componentes/Calendario.tsx`, `FaixaDeDias.tsx` (+ CSS) | UPDATE | Dia por chegada tocável e com cor; recado no lugar dos horários; legenda |
| testes (API, api-client, web) | UPDATE | ver Tasks |

## Tasks
### Task 1: API — agenda cheia sabe de ordem de chegada
- **Action**: `lotacaoDoLink` ganha `linkPorChegada: boolean` = nenhum profissional com horário **e** algum dia da janela é por chegada. `/agenda-cheia` devolve `{ cheia, porChegada }`; a página usa `porChegada` antes de `cheia` (janela mista → chegada). `barbearia`/`profissionais` não mudam — os avisos ao dono seguem iguais.
- **Mirror**: `lotacaoDoLink` (uma passada, `diasPorChegada` já carregado).
- **Validate**: `agenda-cheia.test.ts` (lib + rota): só dias por chegada → `porChegada: true, cheia: false`; chegada + lotados → os dois `true`; chegada + dia com vaga → os dois `false`; `agenda-cheia-avisos.test.ts` verde sem mudança.

### Task 2: API — calendário do mês e próximos horários
- **Action**: `diasPorChegada` também devolve o horário do dia (da exceção ou da semana). `/disponibilidade/mes` devolve `porChegada` com os dias do mês por chegada e o horário de cada um — `[]` quando quem pergunta é o painel. `proximosHorarios`: `diaPorChegada` = o primeiro dia por chegada a partir de hoje que cai antes do último horário listado (ou dentro dos 14 dias quando a lista tem menos de 3).
- **Mirror**: `dias` do mês; `horarios` dos próximos.
- **Validate**: `dia-por-chegada.test.ts`: semana e exceção (exceção com outro horário vence); painel recebe `[]`; próximos com o dia antes, depois e fora da lista.

### Task 3: Cliente da API e tipos
- **Action**: `agendaCheia(slug)` → `{ cheia, porChegada }`; novo `diasDoMes(slug, filtro, opcoes)` → `{ dias, porChegada }`; `disponibilidadeDoMes` fica (painel `NovoAgendamento`). Dublê espelha.
- **Validate**: `packages/api-client` (`publico.test.ts`, `pagina.test.ts`).

### Task 4: Página da barbearia
- **Action**: (a) lista de horário: "Sábado · 09:00 às 13:00 · ordem de chegada" sem agrupar com dias comuns; (b) aviso do topo "Atendimento por ordem de chegada." + contato, e o "Agendar agora" vira contato; (c) próximos: item não tocável "Sáb, 20/12 · ordem de chegada" na ordem das datas (perfil e escolha de serviços).
- **Mirror**: seção `agendaCheia`; `rotuloDoProximoHorario`.
- **Validate**: `funcionamento.test.ts`, `perfil.test.tsx`, `escolha-de-servicos.test.tsx`.

### Task 5: Escolha da data
- **Action**: `EscolhaDaData` usa `diasDoMes`. Dia por chegada: tocável no calendário e na faixa, com fundo `paleBlue`, `aria-label` "sábado, 20 de dezembro, ordem de chegada", e uma legenda "Ordem de chegada" embaixo do calendário quando o mês tem algum. Tocado: no lugar dos horários, "Nesse dia o atendimento é por ordem de chegada, das 09:00 às 18:00. Não precisa agendar." Abrir a tela continua indo pro primeiro dia **com vaga**.
- **Mirror**: `Calendario`/`FaixaDeDias` (`disabled`, `aria-current`).
- **Validate**: `escolha-da-data.test.tsx`, testes do `Calendario`/`FaixaDeDias` em `tests/componentes`.

### Task 6: Conferência visual
- **Action**: `scripts/conferencia-visual.ts` + web local; perfil, escolha de serviços e escolha da data no desktop e a 375 px (chrome-devtools `emulate`); contraste do `paleBlue` com o número do dia nos dois temas.
- **Validate**: capturas; anotar no fim deste plano.

## Validation
```bash
pnpm --filter @barchop/api test -- tests/lib/agenda-cheia.test.ts tests/lib/agenda-cheia-avisos.test.ts tests/routers/agenda-cheia.test.ts tests/routers/dia-por-chegada.test.ts
pnpm --filter @barchop/api-client test
pnpm --filter @barchop/web test -- tests/telas/perfil.test.tsx tests/telas/escolha-da-data.test.tsx tests/telas/escolha-de-servicos.test.tsx tests/fluxo/funcionamento.test.ts tests/componentes
pnpm turbo run type-check
pnpm exec eslint <arquivos tocados>
```

## Risks
| Risk | Likelihood | Mitigation |
|---|---|---|
| Mudar `/agenda-cheia` ou `/mes` quebra o app mobile | Low | Só campos novos; `cheia` e `dias` com o mesmo sentido |
| Aviso ao dono muda sem querer | Low | `barbearia`/`profissionais` intocados; `agenda-cheia-avisos.test.ts` no Validate |
| Cor sozinha não chega a quem não distingue cor | Med | `aria-label` com "ordem de chegada" + legenda escrita; recado ao tocar |
| `paleBlue` sem contraste no tema escuro | Med | Conferir os dois temas na Task 6; se faltar, usar a borda/texto em vez do fundo |
| Janela sem limite (`janelaDias` nulo) com todos os dias por chegada fica sem aviso | Low | Igual à agenda cheia hoje; registrar, não resolver neste marco |
| Deploy da web antes da API lê `porChegada` ausente | Med | Web trata ausência como `false`/`[]`; subir API e web juntas (mesma main) |

## Acceptance
- [ ] All tasks complete
- [ ] Validation passes
- [ ] Patterns mirrored, not reinvented
- [ ] Nenhum agendamento novo possível pelo link em dia por chegada (marco 1 intacto)

## Evidência (TDD + conferência, 17/12/2026)
Branch `ordem-de-chegada-pagina`. Checkpoints: `14d3a455` (RED), `4000f587` (GREEN), `4170433c` (formatação), e o commit da correção da conferência visual.

| Task | Teste | RED | GREEN |
|---|---|---|---|
| 1 Agenda cheia | `tests/lib/agenda-cheia.test.ts` (+4 `linkPorChegada`), `tests/routers/agenda-cheia.test.ts` (+2 `{ cheia, porChegada }`) | campo ausente (`undefined`) | só chegada → `porChegada`; mista → `porChegada`; chegada + dia livre → não; lotada sem chegada → não. `agenda-cheia-avisos` verde sem mudança |
| 2 Mês e próximos | `tests/routers/dia-por-chegada.test.ts` (+7) | `porChegada`/`diaPorChegada` ausentes | sábado da semana com horário; data com o horário da data; data comum tira o sábado; painel `[]`; próximos citam antes do último, não citam depois, citam o primeiro sem horário |
| 3 Cliente | `api-client` `publico.test.ts` (+3), `pagina.test.ts` (2 mudados) | `diasDoMes` inexistente; `agendaCheia` booleano | `{ cheia, porChegada }` e `{ dias, porChegada }`, com padrão pra API antiga; dublê com sementes |
| 4 Página | `perfil.test.tsx` (+3), `pagina-rica.test.tsx` (+2), `escolha-de-servicos.test.tsx` (+1), `funcionamento.test.ts` (+3) | sem aviso / sem item / texto da semana | aviso "Atendimento por ordem de chegada." (também mista), item sem link na ordem das datas, linha da semana com `porChegada`, status segue "Aberto" |
| 5 Escolha da data | `escolha-da-data.test.tsx` (+4), `calendario.test.tsx` (+3) | dia desativado, sem recado/legenda | dia tocável com o nome dizendo isso, recado com horário, legenda, passado desativado, abre no 1º dia com vaga |
| 6 Conferência | navegador (chrome-devtools), API `scripts/conferencia-visual.ts` + web local | — | ver abaixo |

**Ajustes de teste no GREEN**: espiões do mês passaram de `disponibilidadeDoMes` pra `diasDoMes` (`escolha-da-data`, `escolha-do-profissional`); o teste do recado usa a data na URL, porque o roteador do teste não navega; tirada a asserção "nem pergunta os horários" — com a data na URL a pergunta sai junto com a do mês (sem cascata) e a resposta é ignorada.

**Conferência visual** (desktop 1280/1440 e celular 375, tema escuro e claro):
- Perfil: "Sábado · 09:00 às 18:00" com "ordem de chegada" embaixo; próximos "sáb 19/12 · ordem de chegada" tracejado antes dos horários de segunda; status "Fechado agora · abre sábado às 09:00".
- Aviso (todos os dias por chegada, janela 14): "Atendimento por ordem de chegada." + contato; "Agendar agora" vira "Chamar no WhatsApp".
- Escolha da data: dias por chegada tracejados e azuis (19, 23 pela data especial, 26), passados desativados, legenda; tocado → recado "das 09:00 às 18:00"; abre no 1º dia com vaga (seg 21); sem rolagem lateral a 375.
- **Achados e corrigidos**: (1) o dia escolhido por chegada perdia o amarelo e o número sumia no escuro — o seletor do dia por chegada ganhava do `aria-current`; agora exclui o escolhido e o hover. (2) No celular, "· ordem de chegada" na mesma linha do horário (com `nowrap`) alargava a coluna do perfil pra 401 px — a linha da semana agora leva `porChegada` à parte e a página escreve "ordem de chegada" embaixo do horário.

**Regressão**: API 314 (19 arquivos), api-client 292, web 50 arquivos afetados verdes; `pnpm turbo run type-check` 7/7; eslint limpo nos tocados.

**Gaps conhecidos**: sem limite de dias (`janelaDias` nulo) não há aviso, igual à agenda cheia; na faixa do celular a legenda só aparece com o calendário aberto ("Outra data") — o nome do dia e o recado dizem "ordem de chegada".
