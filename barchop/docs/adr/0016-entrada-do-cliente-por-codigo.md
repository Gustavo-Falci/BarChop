# ADR-0016: Entrada do cliente só com o código do e-mail, e sessão de 90 dias

**Date**: 2026-12-24
**Status**: accepted
**Deciders**: Gustavo Falci (dono do produto), Claude

## Context

Muita gente abre a página da barbearia pelo link do Instagram, e ali o
Google recusa a entrada (ADR-0015). O Instagram não informa ao site quem é a
pessoa. Restava criar conta com senha, dentro do navegador do aplicativo. E a
sessão durava 7 dias: quem corta todo mês entrava de novo a cada visita.

## Decision

1. `POST /auth/cliente/entrar-com-codigo` recebe e-mail e código. Tem
   cadastro: abre a sessão. Não tem: devolve uma prova assinada de 20 minutos,
   e `/entrar-com-codigo/cadastro` cria a conta com nome e telefone.
2. O telefone segue as regras de sempre, inclusive o SMS (ADR-0014).
3. A sessão do cliente dura 90 dias, no token e no cookie. A do painel segue
   em 7 dias e a do suporte em 2 horas.

A conta nasce com senha sorteada; quem quiser uma usa o "Esqueci minha senha".

## Alternatives Considered

### Alternativa 1: tirar a pessoa do Instagram pro navegador do celular
- **Why not**: no iPhone não há caminho confiável, segundo as fontes consultadas.

### Alternativa 2: link de entrada no e-mail
- **Why not**: abriria em outro navegador, sem o agendamento em andamento.

## Consequences

### Positive
- Entra sem senha e sem sair do agendamento.
- O código não abre nada novo: com ele já se definia a senha da conta.

### Negative
- Um aparelho perdido fica logado por mais tempo. Trocar a senha derruba as
  sessões na hora.

### Risks
- **Cookies do Instagram.** Se o aplicativo os apagar, os 90 dias não valem
  ali. Conferir num celular real.
- **Ordem.** API, depois web. A Privacidade cita o prazo e muda no web.
