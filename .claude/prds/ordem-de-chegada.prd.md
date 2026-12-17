# Dia por ordem de chegada

## Problem
Hoje um dia da barbearia só pode ser "aberto com agendamento pelo link" ou "fechado". O dono que quer abrir num dia sem hora marcada (atendimento por ordem de chegada) não tem como: se marca o dia como fechado, a página pública e o status ao vivo dizem "fechado" e o cliente não aparece; se deixa aberto, recebe agendamentos pelo link que atrapalham a fila de quem chega. Sem meio-termo, o dono perde clientes ou perde o controle do dia.

## Evidence
- Ideia do dono do produto (17/12/2026). Nenhum pedido de barbearia nem caso relatado até agora.
- Assumption — needs validation via conversa com o dono da Jesus Barber (piloto), depois que a opção estiver no ar.

## Users
- **Primary**:
  - **Dono da barbearia**: quer que certos dias (ex.: todo sábado, ou um feriado específico) funcionem por ordem de chegada, sem agendamento pelo link.
  - **Cliente da barbearia**: abre a página pública pelo link e precisa entender que naquele dia a barbearia está aberta, mas é só chegar.
- **Not for**: recepção e profissionais, que seguem encaixando pelo painel como hoje; o app do celular, que ainda não tem a página pública.

## Hypothesis
We believe **marcar um dia como "ordem de chegada"** will **deixar a barbearia aberta sem receber agendamento pelo link** for **donos que atendem sem hora marcada em certos dias**.
We'll know we're right when **nenhum agendamento pelo link cai num dia por ordem de chegada, a página mostra o dia como aberto com o rótulo "Ordem de chegada", e pelo menos uma barbearia usa a opção**.

## Definições
- **Dia por ordem de chegada**: dia em que a barbearia está aberta, com horário de funcionamento, mas o link não oferece nenhum horário. Vale para o dia inteiro e para a barbearia inteira.
- **Semana fixa**: o dono marca um dia da semana (ex.: sábado) como por ordem de chegada; vale toda semana.
- **Data específica**: o dono marca uma data (ex.: 24/12) como por ordem de chegada. A data específica vence a semana fixa, como as exceções de horário já fazem hoje (decisão do dono, 17/12).
- Só dia **aberto e com horário** pode ser por ordem de chegada. Dia fechado continua fechado.

## Success Metrics
| Metric | Target | How measured |
|---|---|---|
| Agendamento pelo link em dia por ordem de chegada | 0 — o link não oferece e a reserva é recusada | Testes automáticos (semana fixa e data específica, inclusive reserva direta sem passar pela tela) |
| Dia aparece aberto com o rótulo "Ordem de chegada" na página pública | 100% dos dias marcados | Testes automáticos |
| Encaixe pelo painel em dia por ordem de chegada | Continua funcionando como hoje | Testes automáticos |
| Barbearias usando a opção | TBD — needs validation via conversa com o dono da Jesus Barber | Consulta no banco depois de no ar |

## Scope
**MVP**
1. **Semana fixa**: no horário de funcionamento, o dono marca um dia aberto da semana como "ordem de chegada".
2. **Data específica**: nas exceções de horário, o dono marca uma data aberta como "ordem de chegada". Vence a semana fixa.
3. **Link não agenda**: nesses dias o link não oferece horário e recusa reserva com motivo próprio ("dia por ordem de chegada"), não com "fechado" nem "sem horário".
4. **Painel segue livre**: recepção, dono e profissionais encaixam atendimentos nesses dias como hoje.
5. **Agendamentos já marcados ficam**: ao marcar um dia que já tem agendamentos pelo link, eles não são cancelados; o painel avisa quantos existem (como já avisa quando o horário muda e sobra agendamento fora dele).
6. **Página pública**: o calendário mostra o dia como "Ordem de chegada" (não como fechado nem lotado); a lista de horários de funcionamento mostra o dia com "· ordem de chegada", sem agrupar com outros dias de mesmo horário; o status ao vivo mostra "aberto" normalmente.
7. **Agenda cheia não confunde**: se o link não oferece nenhum horário porque os dias da janela são por ordem de chegada, a página mostra um texto de ordem de chegada no lugar de "Todos os horários estão reservados" (decisão do dono, 17/12). O aviso de lotação (e-mail e sininho pro dono e pro profissional) ignora dias por ordem de chegada — esse dia não "lota" (decisão do dono, 17/12).

**Out of scope**
- Parte do dia (ex.: manhã com agendamento, tarde por ordem de chegada) — fica pra depois (decisão do dono, 17/12).
- Por profissional (um profissional por ordem de chegada, os outros com agenda) — fica pra depois (decisão do dono, 17/12).
- Fila de chegada digital (cliente entra na fila pelo link) — ideia futura, outra frente (decisão do dono, 17/12).
- App do celular — ainda não tem a página pública.
- Cancelar ou avisar o cliente que já tinha agendamento no dia marcado — o dono resolve, o painel só avisa quantos são.

## Delivery Milestones
<!-- Status: pending | in-progress | complete -->

| # | Milestone | Outcome | Status | Plan |
|---|---|---|---|---|
| 1 | Regra no sistema | Um dia marcado como ordem de chegada (semana fixa ou data) deixa de oferecer horário no link e recusa reserva com motivo próprio; o painel segue encaixando; agenda cheia e lotação ignoram esse dia | complete | `.claude/plans/ordem-de-chegada-regra.plan.md` (PR #479, no ar 17/12) |
| 2 | Configuração no painel | O dono marca e desmarca dias por ordem de chegada no horário de funcionamento e nas exceções, e vê quantos agendamentos já existem nesses dias | complete | `.claude/plans/ordem-de-chegada-painel.plan.md` (PR #480, no ar 17/12) |
| 3 | Página pública | O cliente vê o dia como "Ordem de chegada" no calendário e na lista de horários, e o texto de ordem de chegada no lugar do aviso de agenda cheia quando for o caso | complete | `.claude/plans/ordem-de-chegada-pagina.plan.md` (PR #481, no ar 17/12) |

## Open Questions
- [x] Texto do aviso — decidido 17/12: "Atendimento por ordem de chegada." + "Para mais informações, mande mensagem para a barbearia no número (XX) XXXXX-XXXX."; o "Agendar agora" vira o contato, como na agenda cheia.
- [x] Janela mista (dias por ordem de chegada + o resto lotado) — decidido 17/12: vale o texto de ordem de chegada.
- [x] "Próximos horários" — decidido 17/12: citam o dia por ordem de chegada, como item não tocável na ordem das datas.
- [x] Calendário (pergunta nova do plano) — decidido 17/12: o dia por ordem de chegada fica tocável, com outra cor, e tocado mostra o recado com o horário no lugar dos horários.

## Risks
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Aviso de agenda cheia aparece com "Todos os horários estão reservados" quando, na verdade, os dias são por ordem de chegada | Alta sem tratamento | Médio — cliente desiste achando que lotou | Testes de agenda cheia com janela só de dias por ordem de chegada e janela mista |
| Reserva direta (sem passar pela tela) entra num dia por ordem de chegada | Baixa | Alto — fura a regra | Recusa no servidor, não só na tela; teste de reserva direta |
| Dono marca um dia que já tem agendamentos e acha que foram cancelados | Média | Médio | Aviso de quantos agendamentos existem nesses dias ao salvar |
| Dono confunde "ordem de chegada" com "fechado" e o cliente não aparece | Baixa | Médio | Rótulo próprio na página e status ao vivo "aberto" |

---
*Status: COMPLETE — marcos 1-3 no ar em 17/12 (#479, #480, #481). Validação com barbearia descartada pelo dono (17/12).*
