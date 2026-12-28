# @barchop/database

ORM: **Prisma**, em troca do 7 pro 8 (`.claude/plans/prisma-8.plan.md`,
na raiz do repositório). `prisma/schema.prisma` é a fonte da verdade dos
modelos; `schema.sql` na raiz deste pacote fica só como referência
legível — não é mais o que roda.

## Setup

```bash
cp .env.example .env   # ajuste DATABASE_URL pro seu Postgres
pnpm --filter @barchop/database generate
pnpm --filter @barchop/database migrate:dev
```

## A pegadinha da EXCLUDE constraint

O Prisma não sabe representar `EXCLUDE USING gist` nem colunas
`GENERATED ALWAYS AS ... STORED` no schema declarativo — são
recursos avançados demais do PostgreSQL. A migration inicial em
`prisma/migrations/20260829120000_init/migration.sql` já tem isso
adicionado à mão no final do arquivo, claramente marcado.

**Ao criar novas migrations depois desta**, se você rodar
`prisma7 migrate dev` normalmente ele vai gerar SQL baseado só no
`schema.prisma` — o que não inclui a constraint. Ela já existe no
banco desde a migration inicial, então isso não é problema pra
migrations futuras que não mexem na tabela `agendamento`. Se
precisar alterar essa tabela, gere a migration com
`--create-only`, confira se a constraint não foi afetada, e edite
à mão se precisar.

## Dois clientes, por enquanto

`prisma` é o cliente do Prisma 7 e `db` é o do 8, no mesmo pool de
conexões. `pnpm --filter @barchop/database generate` gera os dois.

- O CLI do 7 é `prisma7` (config em `prisma7.config.ts`) e segue dono das
  migrations. O comando `prisma` é o 8, e não tem `migrate`.
- Uma transação é de um cliente só: função que recebe `tx` muda de
  cliente junto com todos que a chamam.
- Nunca rodar `prisma db update`, `db init` ou `db migrate`: o 8 não
  conhece a EXCLUDE constraint, e ainda não assumiu o banco.

## Usando o client

```ts
import { prisma } from "@barchop/database";

const servicos = await prisma.servico.findMany({
  where: { barbeariaId, ativo: true },
});

import { db } from "@barchop/database";

const servicos = await db.orm.public.Servico.where({ barbeariaId, ativo: true }).all();
```

Os tipos (`Barbearia`, `Agendamento`, etc.) vêm do
`@prisma/client` gerado — não precisam mais ser mantidos à mão em
`@barchop/types` (esse pacote agora guarda só os DTOs de
API que não são um espelho direto de tabela).
