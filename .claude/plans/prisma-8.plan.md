# Plano: Prisma 7 → 8 (substitui o #517 do Dependabot)

**Decisão do dono (28/12/2026):** ir pro 8.0.1, adaptando as consultas.
**Guia oficial seguido:** "Prisma ORM 7 to 8, route by route" (prisma.io/docs/guides/upgrade-prisma-orm/postgresql-incremental).

## Resumo
O 8 é outro ORM: não há PrismaClient nem `generate`, e a consulta muda de sintaxe. São umas 500 chamadas em `apps/api/src`. Os dois clientes convivem no mesmo banco e no mesmo pool, e a API muda por partes. Cada PR deixa a API publicável. O 7 sai no fim.

## O que foi medido (28/12, banco de teste)
| Assunto | Prisma 8 |
|---|---|
| Schema | `prisma7Schema(...)` lê o `schema.prisma` sem mudança |
| `@db.Date` / `@db.Time` | texto: `"2027-01-04"`, `"10:00:00"` (no 7, `Date`) |
| `Decimal` | `BigNumber`; grava só `BigNumber`, texto é recusado; JSON igual ao do 7 (`"35.5"`) |
| Unique / EXCLUDE / uuid torto | `SqlQueryError` com `sqlState` e `constraint` |
| `firstOrThrow` sem linha | código `RUNTIME.NO_ROWS` |
| `updateFirst` / `deleteFirst` sem linha | **devolve `null`, não lança** (no 7, P2025 → 404) |
| `undefined` em create/update | ignorado, como no 7 |
| `undefined` em filtro | **recusado** (`ORM.ARGUMENT_INVALID`; no 7 era ignorado) |
| `upsert` | só grava valor pronto, sem somar: contador que soma vai em `db.raw.sql` |
| Listas (`String[]`) | o tipo aceita `null` na lista e nos itens; as colunas são NOT NULL |
| Relação incluída | sempre anulável no tipo, mesmo com chave obrigatória: `obrigatoria`, em `lib/relacao.ts` |
| Travas | `.forUpdate()`, `.forNoKeyUpdate()`; `pg_advisory_xact_lock` por `db.raw.sql` |
| `timestamptz` | respeita o fuso da sessão; **o 7 não**. O pool fixa a sessão em UTC |
| `ordem` (barbeiro, serviço) | o tipo exige no create; quem preenche é o trigger, e só se chegar vazia: `NO_FIM`, em `lib/ordem.ts` (um 0 poria o novo na frente) |
| Coluna `Json` | `null` grava NULL do banco (no 7, `Prisma.DbNull`) |
| Ordenar por booleano | não existe: ordenar em memória |
| Dentro do `tx` | escritas em sequência, sem `Promise.all` |

## Regras de cada PR
1. **Cortar por transação, não por rota.** O `tx` do 7 e o do 8 são conexões diferentes: misturar perde a atomicidade e pode travar num `FOR UPDATE`. Função que recebe `tx` muda junto com todos que a chamam.
2. Todo `update`/`delete` que contava com o P2025 ganha conferência do `null` (`exigirLinha`, em `lib/erro-http.ts`).
3. Data e hora se convertem num lugar só, na borda do banco. As contas puras e o JSON das respostas não mudam.
4. Filtro que pode ser `undefined` é reescrito.
5. Os testes seguem criando e conferindo dados pelo 7 até o último PR: é a prova independente.

## PRs
- [x] **1. Fundação (#518, no ar em 28/12):** `prisma7` e `prisma` lado a lado, cliente `db`, pool único em UTC, erros dos dois formatos, imagem `migrar` no `prisma7`. Nenhuma consulta muda.
- [x] **2. Folhas sem transação compartilhada (#519, no ar em 28/12):** contagem do site, contador de limite, imagens, notificações (rotas), áreas. `regras` saiu daqui: `carregarRegras` recebe o `tx` de quem marca e remarca, então muda no PR 8.
- [x] **3. Relatórios e ocupação do Hoje (#520, no ar em 28/12)** (só leitura). Comparado com a versão do 7 num ano sintético (8.651 agendamentos): JSON idêntico em 28 relatórios e 90 ocupações; o 8 leva de 1,3 a 2 vezes mais, 132 ms no pior caso. As telas e a ocupação do período (marco 3 dos Relatórios) seguem no plano delas, já escritas no 8.
- [ ] **4. Barbearia:** cadastro, horários, serviços, bloqueios, onboarding, slug, troca de link, suporte. Duas funções ficam com uma versão do 7 até quem as chama mudar: `garantirSlugLivreNoSete` (cadastro, sai no PR 5) e `registrarAuditoriaNoSete` (titular sai no PR 5; avisos e Pix do suporte, no 6). A trava do slug é a mesma nos dois clientes, com teste.
- [ ] **5. Contas:** auth, Google, código, clientes, juntar cadastro, equipe, titular, auditoria.
- [ ] **6. Assinatura do BarChop:** Stripe, Pix, avisos.
- [ ] **7. Planos dos clientes:** provedores, ciclos, webhooks, assinantes.
- [ ] **8. Agenda e caixa:** disponibilidade, agendamentos, regras, caixa, lembretes, agenda cheia.
- [ ] **9. Migrations pro 8:** ver abaixo.
- [ ] **10. Sair do 7:** testes no 8, remover `@prisma/client`, `@prisma/adapter-pg`, `@prisma/prisma7`, `.pnpmfile.cjs` e o formato antigo em `erro-do-banco.ts`.

A divisão 4 a 8 é a primeira proposta: `notificacoes`, `planos-do-cliente`, `assinatura` e `slug` são chamados de vários grupos com `tx`, e o mapa de quem chama quem é o primeiro passo de cada PR.

## Migrations (PR 9): o risco maior
- **Não apagar `prisma/migrations` como o guia manda.** A baseline do 8 sai do contrato, que não conhece `periodo`, a `sem_conflito_horario`, triggers, CHECKs nem índices parciais. Um banco novo nasceria sem a trava contra dois agendamentos no mesmo horário.
- **Condição pra mergear:** o dump do esquema de um banco feito pelas migrations de hoje tem que ser igual ao de um feito pela baseline do 8 mais o SQL à mão.
- Provar num banco descartável que `migration plan` não propõe derrubar `periodo`.
- `db verify --schema-only` acusa 7 diferenças hoje (cinco listas que aceitam nulo no contrato, uma chave estrangeira e um índice). Ajustar o contrato ao banco. Nunca `prisma db update`.
- Em produção: backup, depois `prisma db sign`.

## Deploy
PR 1: API e imagem `migrar`. Sem migration. O Postgres da VM está em `Etc/UTC` (conferido pelo dono em 28/12): fixar a sessão em UTC não muda a leitura das horas gravadas.
