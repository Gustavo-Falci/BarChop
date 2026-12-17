# Plan: Dia por ordem de chegada — configuração no painel

**Source PRD**: `.claude/prds/ordem-de-chegada.prd.md`
**Selected Milestone**: 2 — Configuração no painel
**Complexity**: Small

## Summary
O dono marca e desmarca dias por ordem de chegada em Configurações › Horários: na semana (cada dia aberto ganha a marca "Ordem de chegada") e nas datas especiais (a nova data aberta pode ser por ordem de chegada). Ao salvar, a tela avisa quantos agendamentos feitos pelo link já caem nesses dias, sem mexer neles. A API já está pronta (marco 1, PR #479); aqui é só web e api-client.

## Patterns to Mirror
| Category | Source | Pattern |
|---|---|---|
| Marca no formulário | `apps/web/src/telas/painel/configuracoes/ExcecoesDeHorario.tsx:139` | checkbox com rótulo ("Fechado o dia todo", classe `marcaDaData`) |
| Linha do dia | `apps/web/src/telas/painel/configuracoes/HorariosDaBarbearia.tsx:163` | nome · horas · interruptor; aberto e fechado na mesma área (a linha não pula) |
| O que mudou | `HorariosDaBarbearia.tsx:37` (`oQueMudou`/`horarioDoDia`) | a barra descreve "Sábado: 09:00–18:00 → …" |
| Aviso de marcados | `ExcecoesDeHorario.tsx:21` (`avisoDosMarcados`) | "Data salva. N agendamentos… continuam na agenda: remarque ou cancele pela Agenda." |
| Fechar limpa | `HorariosDaBarbearia.tsx:98` (`ligarDia`) | fechar zera as horas; agora zera a marca também |
| Cliente da API | `packages/api-client/src/barbeiro.ts:440` | `requisicao<…>` tipada; dublê em `falso.ts` espelha a API |
| Testes de tela | `apps/web/tests/telas/painel/horarios-semana.test.tsx`, `horarios-excecoes.test.tsx` | vitest + Testing Library + `criarApiClientFalso` e `vi.spyOn` |

## Files to Change
| File | Action | Why |
|---|---|---|
| `packages/types/src/index.ts` | UPDATE | `HorariosSalvos { horarios; marcadosPeloLink }` |
| `packages/api-client/src/barbeiro.ts` | UPDATE | `salvarHorarios` devolve `HorariosSalvos` (único chamador é a tela da semana, que hoje ignora o retorno) |
| `packages/api-client/src/falso.ts` | UPDATE | dublê devolve `marcadosPeloLink: 0` |
| `packages/api-client/tests/barbeiro.test.ts` | UPDATE | formato novo do retorno |
| `apps/web/src/telas/painel/configuracoes/HorariosDaBarbearia.tsx` | UPDATE | marca por dia aberto; barra mostra a mudança; aviso depois de salvar |
| `apps/web/src/telas/painel/configuracoes/rotina.ts` | UPDATE | o atalho mantém a marca dos dias que seguem abertos |
| `apps/web/src/telas/painel/configuracoes/ExcecoesDeHorario.tsx` | UPDATE | marca na nova data aberta; lista mostra "· ordem de chegada"; aviso junta fora do horário + marcados pelo link |
| `apps/web/src/telas/painel/configuracoes/Configuracoes.module.css` | UPDATE (se preciso) | lugar da marca na linha do dia, sem a linha pular |
| `apps/web/tests/telas/painel/horarios-semana.test.tsx`, `horarios-excecoes.test.tsx`, `tests/painel/rotina-da-semana.test.ts` | UPDATE | os casos novos |

## Tasks
### Task 1: Cliente da API
- **Action**: tipo `HorariosSalvos`; `salvarHorarios` devolve `{ horarios, marcadosPeloLink }`; dublê igual.
- **Mirror**: `ExcecaoSalva`.
- **Validate**: `packages/api-client` vitest.

### Task 2: A semana (TDD)
- **Action**: na linha de cada dia **aberto**, abaixo de Abre/Fecha, a marca "Ordem de chegada" (checkbox, nome acessível "Ordem de chegada no sábado"). Dia fechado não mostra a marca. Desligar o dia zera a marca. `horarioDoDia` vira "09:00–18:00 · ordem de chegada", então a barra diz "Sábado: 09:00–18:00 → 09:00–18:00 · ordem de chegada". A descrição da seção ganha uma frase: "Ordem de chegada: a barbearia abre, mas o link não aceita agendamento; a equipe encaixa pela Agenda." Depois de salvar, se `marcadosPeloLink > 0`, aviso de atenção na seção: "Horário salvo. N agendamento(s) feito(s) pelo link já está(ão) em dia por ordem de chegada — continua(m) na agenda: remarque ou cancele pela Agenda." O atalho (`aplicarRotina`) mantém a marca dos dias que continuam abertos.
- **Mirror**: checkbox das datas especiais; `avisoDosMarcados`; `ligarDia`.
- **Validate**: testes — marcar o sábado e salvar manda `porChegada: true` só no sábado; dia fechado sem marca; desligar zera; a barra mostra a mudança; aviso com 2 marcados; sem aviso com 0; atalho mantém a marca.

### Task 3: Datas especiais (TDD)
- **Action**: com "Fechado o dia todo" desmarcado, aparece a marca "Por ordem de chegada". Salvar manda `porChegada`. A lista mostra "09:00–18:00 · ordem de chegada · Motivo". O aviso de depois de salvar soma as duas contas da API: fora do horário (frase de hoje) e marcados pelo link (frase da semana), uma frase cada, as duas quando as duas forem > 0.
- **Mirror**: `oQueVale`, `avisoDosMarcados`.
- **Validate**: testes — marca só aparece com a data aberta; salvar manda `porChegada: true`; lista mostra o rótulo; aviso com `marcadosPeloLink`.

### Task 4: Conferir na tela
- **Action**: rodar o web local, abrir Configurações › Horários no desktop e no celular (375 px): a linha do dia não pula ao marcar, a marca cabe sem quebrar a grade, foco e leitura por teclado ok.
- **Mirror**: manual de UI/UX (`docs/UI_UX_DESIGN_GUIDELINES.md`); painel horizontal, sem pilha de caixas.
- **Validate**: print desktop + celular.

## Validation
```bash
cd barchop
(cd packages/api-client && npx vitest run)
(cd apps/web && npx vitest run tests/telas/painel/horarios-semana.test.tsx tests/telas/painel/horarios-excecoes.test.tsx tests/painel/rotina-da-semana.test.ts tests/telas/painel/configuracoes.test.tsx)
pnpm turbo run type-check
pnpm lint
```

## Risks
| Risk | Likelihood | Mitigation |
|---|---|---|
| Marca a mais na linha do dia quebra a grade no celular | Média | conferir em 375 px; a marca fica na área das horas |
| Atalho apaga a marca sem o dono perceber | Média | atalho mantém a marca dos dias que seguem abertos; teste |
| Dono acha que o aviso cancelou os agendamentos | Baixa | frase diz "continuam na agenda", como o aviso de hoje |
| Deploy do marco 1 ainda não feito em prod | — | o PR do marco 2 só vai pro ar depois do marco 1 (a API antiga recusaria `porChegada` com 400) |

## Acceptance
- [ ] All tasks complete
- [ ] Validation passes
- [ ] Patterns mirrored, not reinvented
- [ ] Dono marca/desmarca na semana e na data; salvar manda o campo certo
- [ ] Aviso de quantos agendamentos do link já estão nesses dias

## Evidência (TDD, 17/12/2026)
Branch `ordem-de-chegada-painel`. Checkpoints: `f6123ea2` (RED), `92b65e04` (GREEN).

| Task | Teste | RED | GREEN |
|---|---|---|---|
| 1 Cliente | `api-client` (288) | — | `salvarHorarios` devolve `HorariosSalvos`; dublê espelha |
| 2 Semana | `horarios-semana.test.tsx > horários: dia por ordem de chegada` (5) + `rotina-da-semana.test.ts` (1) | sem a marca; atalho apagava | marca só em dia aberto, fechar tira, barra mostra, aviso com 2 / sem aviso com 0, atalho mantém |
| 3 Datas | `horarios-excecoes.test.tsx > datas especiais por ordem de chegada` (3) | sem a marca/rótulo/aviso | marca só com a data aberta, lista "· ordem de chegada", aviso dos marcados pelo link |
| 4 Tela | navegador, API de conferência (`scripts/conferencia-visual.ts`, banco de teste) | — | desktop 1440: marca embaixo das horas, barra "Segunda: 09:00–23:30 → 09:00–23:30 · ordem de chegada", salvar e recarregar mantém; data 24/12 salva e listada. Celular 375: sem rolagem lateral, marca em linha própria, domingo fechado sem marca |

Regressão: web (6 arquivos de Configurações/Horários) 91; api-client 288; type-check 7/7; eslint limpo nos arquivos tocados. 1 ajuste de teste antigo: o corpo da data aberta agora leva `porChegada: false`.
