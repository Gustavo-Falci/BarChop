import { PrismaPg } from "@prisma/adapter-pg";
import postgres, { type PostgresTransactionContext } from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import { Pool } from "pg";
import { PrismaClient } from "./generated/prisma/client";
import type { Contract } from "./generated/prisma8/contract";
import contratoJson from "./generated/prisma8/contract.json";

// Dois clientes sobre o mesmo banco enquanto a API passa do Prisma 7 pro
// 8 (.claude/plans/prisma-8.plan.md): `prisma` é o 7, `db` é o 8.
//
// Uma transação é de um cliente só: o `tx` de um não enxerga o que o
// outro ainda não commitou, e espera pelas travas dele. Função que
// recebe `tx` muda de cliente junto com todos que a chamam.
function criarClientes() {
  // Um pool pros dois, senão a API dobraria as conexões. O máximo é o
  // padrão do `pg` (10); sem o timeout, ele esperaria uma conexão para
  // sempre.
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5_000,
    // O 7 lê e grava `timestamptz` como se a sessão estivesse em UTC; o 8
    // respeita o fuso dela. Num Postgres em outro fuso (o instalado no
    // Windows), um leria a hora do outro deslocada.
    options: "-c TimeZone=UTC",
  });
  // Conexão parada que cai (o Postgres reiniciou) vira "error" no pool,
  // e sem ouvinte isso derruba o processo. O pool abre outra sozinho.
  pool.on("error", (erro) => {
    console.error("conexão parada com o banco caiu:", erro.message);
  });

  return {
    // `disposeExternalPool`: o `$disconnect` fecha o pool, e com ele os
    // dois clientes. É o que deixa os scripts de linha de comando saírem.
    prisma: new PrismaClient({
      adapter: new PrismaPg(pool, { disposeExternalPool: true }),
    }),
    db: postgres({
      contract: contractFromJson<Contract>(contratoJson),
      pg: pool,
      // O banco só é assinado quando o 8 assumir as migrations. Até lá,
      // conferir a assinatura só encheria o log de avisos.
      verifyContractSignature: false,
    }),
  };
}

type Clientes = ReturnType<typeof criarClientes>;

// Em dev, o hot-reload recriaria os clientes a cada mudança de arquivo
// sem isso — reaproveita os guardados no global.
const globalComClientes = globalThis as unknown as { clientesDoBanco?: Clientes };

const clientes = globalComClientes.clientesDoBanco ?? criarClientes();

if (process.env.NODE_ENV !== "production") {
  globalComClientes.clientesDoBanco = clientes;
}

export const prisma: Clientes["prisma"] = clientes.prisma;
export const db: Clientes["db"] = clientes.db;

// Pra levar uma Date (ou outro tipo que não é texto nem número) a um
// `db.raw.sql`. Sai daqui porque só este pacote depende do Prisma.
export { BigNumber, param } from "@prisma/orm-postgres/runtime";
export { or } from "@prisma/orm-postgres/orm-client";

// O `tx` do `db.transaction`. A função que serve dentro e fora de uma
// transação pede só o que usa: `Pick<Transacao, "orm">`.
export type Transacao = PostgresTransactionContext<Contract>;

export * from "./generated/prisma/client";
