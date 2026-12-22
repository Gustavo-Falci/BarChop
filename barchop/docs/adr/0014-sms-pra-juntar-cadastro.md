# ADR-0014: SMS da Comtele para juntar o cadastro à conta

**Date**: 2026-12-22
**Status**: accepted
**Deciders**: Gustavo Falci (dono do produto), Claude

## Context

Quem já agendou tem um cadastro pelo telefone, sem senha. Ao criar a
conta, só o e-mail era provado, e juntar pelo número sozinho entregaria o
histórico a quem soubesse o telefone de outra pessoa. A saída era pedir à
barbearia. O WhatsApp oficial (ADR-0004) segue em espera na Meta.

## Decision

Com o e-mail provado, um SMS prova o número e o cadastro vira a conta. O
SMS só sai quando o telefone tem cadastro sem senha e sem e-mail. O
fornecedor é a Comtele, pré-paga. O emissor (`apps/api/src/lib/sms.ts`)
é separado do `CanalDeMensagem`, e fica desligado sem `SMS_PROVEDOR`.

## Alternatives Considered

### Alternativa 1: "telefone" no canal geral
- **Pros**: nenhuma rota nova.
- **Why not**: ligaria a definição de senha só com o número, em cima de conta existente. Número reciclado pela operadora viraria conta tomada.

### Alternativa 2: SMS em toda conta nova
- **Why not**: custa mais e põe um passo onde não há histórico a proteger.

### Alternativa 3: WhatsApp oficial
- **Pros**: cerca de um terço do preço por código.
- **Why not**: depende da verificação da Meta, em espera por decisão do dono.

## Consequences

### Positive
- O cliente junta o histórico sozinho, inclusive o do balcão e o plano.
- Trocar de fornecedor é escrever outro `EmissorDeSms`.

### Negative
- Custo por mensagem. Tetos: por IP, 3 por 15 min e 5 por dia no número, 30 por dia na barbearia e `SMS_TETO_POR_DIA` no total. Estourado, só o SMS para.
- O telefone passa a ir para mais um operador de dados.

### Risks
- **Contrato da API não validado.** O formato veio do conector n8n oficial da Comtele, não de um envio real. Antes de ligar: mandar um SMS com a conta real, conferir a resposta e o id da rota de códigos (`GET https://api.comtele.com.br/routes`).
- **Privacidade.** A Política precisa citar a Comtele antes de ligar.
- **Ordem.** API, depois web, e só então `SMS_PROVEDOR`: o web antigo não conhece a resposta 202 de `/auth/cliente/senha`.
