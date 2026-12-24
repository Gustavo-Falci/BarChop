# Architecture Decision Records

Uma decisão por arquivo, no formato de Michael Nygard. As decisões
anteriores a 2026-10-02 (monorepo, Fastify, Prisma, Postgres com
exclusion constraint) continuam em `../decisions.md`.

Para uma decisão nova, copie `template.md` com o próximo número.

| ADR | Título | Status | Data |
|-----|--------|--------|------|
| [0001](0001-saas-em-ondas.md) | BarChop é um SaaS multi-tenant, construído em ondas | accepted | 2026-10-02 |
| [0002](0002-tenant-por-subdominio.md) | Tenant resolvido pelo subdomínio | accepted | 2026-10-02 |
| [0003](0003-fila-pg-boss.md) | Fila de jobs com pg-boss | accepted | 2026-10-02 |
| [0004](0004-whatsapp-cloud-api-oficial.md) | WhatsApp pela Cloud API oficial da Meta | accepted | 2026-10-02 |
| [0005](0005-gateway-asaas.md) | Asaas como gateway de pagamento | parcialmente substituída pela 0010 | 2026-10-02 |
| [0006](0006-site-marketing-route-group.md) | Site de marketing como route group no app Next | accepted | 2026-10-02 |
| [0007](0007-nomes-de-planos-unicos.md) | Planos definidos num lugar só | accepted | 2026-10-02 |
| [0008](0008-fluxo-ecc-no-lugar-do-superpowers.md) | Fluxo de desenvolvimento com o plugin ECC | accepted | 2026-10-02 |
| [0009](0009-lembrete-por-email-primeiro.md) | Lembrete por e-mail primeiro, WhatsApp oficial atrás de flag | accepted | 2026-10-04 |
| [0010](0010-stripe-na-cobranca-do-saas.md) | Stripe na cobrança da assinatura do BarChop | accepted | 2026-10-14 |
| [0011](0011-motion-e-dnd-kit.md) | `motion` pra animação e dnd-kit pra arrastar no web | accepted | 2026-10-21 |
| [0012](0012-stripe-nos-planos-da-barbearia.md) | Stripe nos planos que a barbearia vende | accepted | 2026-10-31 |
| [0013](0013-infinitepay-nos-planos-da-barbearia.md) | InfinitePay nos planos que a barbearia vende | accepted | 2026-10-31 |
| [0014](0014-sms-pra-juntar-cadastro.md) | SMS da Comtele para juntar o cadastro à conta | accepted | 2026-12-22 |
| [0015](0015-google-do-cliente-por-redirect.md) | Login com Google do cliente por redirect | accepted | 2026-12-22 |
| [0016](0016-entrada-do-cliente-por-codigo.md) | Entrada do cliente só com o código do e-mail, e sessão de 90 dias | accepted | 2026-12-24 |
