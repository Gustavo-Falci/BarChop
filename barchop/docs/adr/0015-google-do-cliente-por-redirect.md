# ADR-0015: Login com Google do cliente por redirect, com uma volta só na API

**Date**: 2026-12-22
**Status**: accepted
**Deciders**: Gustavo Falci (dono do produto), Claude

## Context

O painel entra com o botão do Google, que exige cada origem cadastrada no
Google Cloud e não aceita curinga. O cliente entra na página da barbearia,
e cada uma tem o próprio host (ADR-0002): seria um cadastro manual por
barbearia nova.

## Decision

Navegação com authorization code e um endereço de volta único, na API
(`/auth/google/cliente/retorno`):

1. A página sorteia um verificador, guarda na aba e abre `/iniciar` com o
   SHA-256 dele.
2. A API manda ao Google com um `state` assinado (barbearia, desafio, nonce).
3. Na volta, a API troca o código com o segredo, confere o comprovante e o
   nonce, e devolve a pessoa à página com uma entrega de 2 minutos no
   fragmento do endereço.
4. A página troca entrega e verificador pela sessão.

A conta Google (`sub`) é única por barbearia, como o telefone e o e-mail.

## Regras de conta

- `sub` já ligado: entra.
- E-mail fora do Gmail e do Workspace: não liga nem cria; segue pelo código
  de e-mail. É mais restrito que o painel, que aceita confirmar com a senha.
- E-mail que já tem cadastro: liga e entra. A senha, se há, continua valendo.
- E-mail novo: pede o telefone, com as mesmas regras da conta por e-mail,
  inclusive o SMS (ADR-0014).
- O dono da barbearia trocou o e-mail do cliente: o Google antigo desliga.

## Alternatives Considered

### Alternativa 1: o botão do painel
- **Why not**: um cadastro no Google Cloud por barbearia.

### Alternativa 2: login num host único, com cookie do domínio inteiro
- **Why not**: a sessão do cliente é por barbearia e por host (SEC-003); um cookie comum deixaria a página de uma alcançar a sessão de outra.

### Alternativa 3: entregar o comprovante do Google à página
- **Why not**: o painel usa o mesmo Client ID e aceitaria aquele comprovante.

## Consequences

### Positive
- Barbearia nova não exige nada no Google Cloud.
- Sem tabela nova: os bilhetes são assinados e curtos, e a entrega só serve à aba que começou.

### Negative
- A API passa a guardar o `GOOGLE_CLIENT_SECRET`. Sem ele, só o Google do cliente desliga.
- A conta criada pelo Google nasce sem senha conhecida; quem quiser uma usa o "Esqueci minha senha".

### Risks
- **Navegador do Instagram.** O Google recusa login em navegador embutido; a tela precisa orientar a abrir no navegador.
- **Não validado com o Google real.** Antes de anunciar: cadastrar o endereço de volta e entrar com uma conta de verdade.
- **Ordem.** Migration e API, depois web.
