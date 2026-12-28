import "dotenv/config";
import {
  defineConfig,
  postgres18,
  postgresDriver,
  prisma7Schema,
} from "@prisma/orm-postgres/config";
import { definePrismaConfig } from "prisma/config";

// Configuração do CLI do Prisma 8 (`prisma contract emit`). O Prisma 7
// segue no prisma7.config.ts e é dono das migrations até o fim da troca.
// Os dois leem o mesmo schema.prisma.
export default definePrismaConfig({
  orm: defineConfig({
    contract: prisma7Schema("prisma/schema.prisma", {
      requiredCapabilities: [...postgres18, ...postgresDriver],
    }),
    output: "src/generated/prisma8",
    db: {
      connection: process.env.DATABASE_URL,
    },
  }),
});
