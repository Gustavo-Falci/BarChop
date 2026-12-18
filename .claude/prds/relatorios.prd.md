# Relatórios

**PRD-mãe**: `.claude/prds/onda-2-dinheiro.prd.md` (marco 4)

## Problem
O caixa do BarChop fecha um dia por vez. Para saber quanto entrou no mês, quem faturou mais, quantas faltas houve ou se o cliente está voltando, o dono soma dia por dia de cabeça ou numa planilha — ou simplesmente não olha. Sem isso, os planos pagos (Essencial e Completo) vendem "Relatórios (em breve)" na tabela de preços e o BarChop não entrega uma visão do negócio além do dia.

## Evidence
- Nenhuma barbearia pediu relatórios até agora; é decisão de produto do dono do BarChop (18/12/2026).
- "Relatórios (em breve)" já aparece na tabela de preços do site e na tela Faturas como item do Essencial ("básicos") e do Completo ("completos").
- Os dados existem: pagamentos, divisão, fechamentos do dia e mensalidades de planos são registrados desde que os marcos 2 e 3 da Onda 2 entraram no ar (outubro de 2026).
- Uso real dos relatórios: Assumption — needs validation via uso do dono da Jesus Barber (piloto) depois de no ar.

## Users
- **Primary**: dono de barbearia pequena (1 a ~6 profissionais) que já fecha o caixa no BarChop e quer ver o mês, a equipe e os clientes sem somar dia a dia.
- **Secondary**: profissional da barbearia, que quer ver quanto fez, seus atendimentos, seus clientes e sua ocupação.
- **Not for**: recepção (não vê relatórios); barbearia no plano Grátis (não tem o recurso); redes com várias unidades; quem precisa de relatório fiscal ou de lucro.

## Definições
- **Período**: hoje, esta semana, este mês, mês passado ou um intervalo escolhido.
- **Dia do faturamento**: o dia do atendimento, como no caixa do dia — não o dia em que o pagamento foi registrado (decisão do dono, 18/12/2026).
- **Cliente novo**: cliente cujo primeiro atendimento concluído na barbearia caiu dentro do período.
- **Cliente recorrente**: cliente com atendimento concluído antes do período que voltou dentro dele.
- **Quem sumiu**: cliente com ao menos um atendimento concluído, cujo último foi há mais de **30 dias**, e sem agendamento futuro (decisão do dono, 18/12/2026).
- **Ocupação**: tempo agendado do profissional sobre o tempo disponível na jornada dele, **descontando pausas e bloqueios** (decisão do dono, 18/12/2026).
- **"Só o dele"** (visão do profissional): o que ele atendeu, o que recebeu e o que lhe cabe na divisão, os clientes dele e a ocupação dele. Nunca os números dos colegas nem o total da casa.

## Hypothesis
We believe **relatórios por período no painel** will **acabar com a soma dia a dia de cabeça e dar motivo concreto para assinar o Essencial e o Completo** for **donos de barbearia que já usam o caixa do BarChop**.
We'll know we're right when **o dono da Jesus Barber abrir os relatórios pelo menos 1 vez por semana e o "(em breve)" sair da tabela de preços**.

## Success Metrics
| Metric | Target | How measured |
|---|---|---|
| Uso pelo dono do piloto | ≥ 1 acesso por semana, 4 semanas seguidas | Registro de acesso à tela de relatórios |
| Números batem com o caixa | 0 divergência entre o faturamento de um dia no relatório e o caixa desse dia | Testes automáticos + conferência manual de um mês no piloto |
| Ninguém vê o que não deve | Profissional vê só o dele; recepção e Grátis não veem; Essencial não vê os completos | Testes automáticos por papel e por plano, inclusive chamada direta sem passar pela tela |
| "(em breve)" fora da tabela de preços | Removido no site e nas Faturas | Conferência em produção |
| Conversão para plano pago influenciada por relatórios | TBD — needs validation via contas que assinam depois do teste | Sem medição no MVP |

## Scope
**MVP** — três marcos, nesta ordem, cada um no ar antes do próximo:

1. **Básicos de dinheiro** (recurso `relatorios`: Essencial e Completo):
   - Faturamento do período: total, por forma de pagamento e por profissional, com gorjeta e desconto.
   - Histórico do caixa: dias fechados e o acerto de cada um.
   - Já com a trava por plano e a regra de quem vê (dono tudo; profissional só o dele; recepção não).
2. **Básicos de agenda e cliente** (recurso `relatorios`):
   - Atendimentos e faltas: atendidos, cancelados e faltas por profissional no período.
   - Clientes novos × recorrentes no período, e a lista de quem sumiu (30 dias).
3. **Completos** (recurso `relatoriosCompletos`: só Completo):
   - Ocupação da agenda por profissional, por dia da semana e hora.
   - Serviços mais vendidos, por quantidade e por valor.
   - Planos de assinatura: mensalidades recebidas, assinantes ativos, cancelamentos e uso do plano.
   - Comparar períodos: este período × o anterior, com a variação.
   - No fim do marco, "(em breve)" sai da tabela de preços e das Faturas.

Barbearia no teste de 14 dias vê tudo (o teste libera o Completo). Plano sem o recurso não vê o relatório, como o Caixa já faz hoje.

**Out of scope**
- Exportar em PDF ou Excel — pedir quando alguém precisar.
- Relatório enviado por e-mail ou WhatsApp — depende do uso real.
- Relatórios no app do celular — só no painel web.
- Meta de faturamento — não pedida.
- Relatório fiscal (NFS-e) — Onda 5.
- Custo e lucro — o BarChop não registra despesas.

## Delivery Milestones
| # | Milestone | Outcome | Status | Plan |
|---|---|---|---|---|
| 1 | Básicos de dinheiro | Dono vê faturamento do período (forma, profissional, gorjeta, desconto) e histórico do caixa; profissional vê só o dele; Grátis e recepção não veem | complete — API no ar 18/12 (#486); tela no PR 2 | `.claude/plans/relatorios-dinheiro.plan.md` |
| 2 | Básicos de agenda e cliente | Dono vê atendimentos, cancelamentos e faltas por profissional, clientes novos × recorrentes e quem sumiu | complete — API no ar 18/12 (#488); tela no PR 2 | `.claude/plans/relatorios-agenda-e-clientes.plan.md` |
| 3 | Completos | No Completo: ocupação, serviços mais vendidos, planos de assinatura e comparação de períodos; "(em breve)" sai dos preços | in-progress | `.claude/plans/relatorios-completos.plan.md` |

## Open Questions
- [x] Quem sumiu — decidido pelo dono em 18/12/2026: 30 dias sem voltar.
- [x] Ocupação — decidido pelo dono em 18/12/2026: sobre a jornada, descontando pausas e bloqueios.
- [x] O que o profissional vê — decidido pelo dono em 18/12/2026: dinheiro, atendimentos, clientes e ocupação dele.
- [x] Dia do faturamento — decidido pelo dono em 18/12/2026: o dia do atendimento.
- [ ] Mensalidades de planos entram no faturamento dos básicos (como entram no caixa) ou só no relatório de planos dos completos? Decidir no `/plan` do marco 1.
- [ ] Profissional no plano Essencial vê o histórico do caixa só com a linha dele do acerto, ou não vê o histórico? Decidir no `/plan` do marco 1.
- [ ] Dias sem caixa fechado entram no faturamento (com os pagamentos registrados) ou só dias fechados? Decidir no `/plan` do marco 1.
- [x] Cliente "de" um profissional — decidido pelo dono em 18/12/2026 (plano do marco 2): o dono do cliente no caixa.

## Risks
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Número do relatório diferente do caixa do mesmo dia e o dono deixa de confiar | Medium | High | Mesma conta do caixa, testes que comparam os dois, conferência de um mês no piloto |
| Profissional vê número de colega ou da casa | Low | High | Filtro aplicado na API, não só na tela; testes por papel com chamada direta |
| Consulta de período longo pesada na VM pequena | Medium | Medium | Medir com o volume do piloto; limitar o intervalo escolhido se precisar |
| Ninguém usa os relatórios (nenhum pedido até hoje) | Medium | Low | Marcos pequenos; medir acesso no piloto antes de investir nos completos |
| Ocupação errada quando jornada, pausa ou bloqueio mudam no meio do período | Medium | Medium | Definir no `/plan` do marco 3 qual jornada vale para cada dia |

---
*Status: DRAFT — requisitos apenas. Planejamento pendente via /plan (marco 1).*
