import { db } from "@barchop/database";
import { juntarAreas, type AreaDeConfiguracao } from "@barchop/formato";
import { exigirLinha } from "./erro-http";

// Marca áreas das Configurações como decididas (painel v2, marco 2).
// Chamada DEPOIS da escrita que a decide ter dado certo: um salvar
// recusado não é decisão. Ler e regravar a lista inteira, e não `push`,
// porque push repetiria a área a cada salvar.
//
// O PATCH /barbearias/me não passa por aqui: ele já lê e grava a
// barbearia, e junta as áreas no mesmo update.
export async function marcarAreas(barbeariaId: string, novas: AreaDeConfiguracao[]): Promise<void> {
  const barbearia = db.orm.public.Barbearia.where({ id: barbeariaId });
  const { areasDecididas } = await barbearia.select("areasDecididas").firstOrThrow();
  // O contrato do Prisma 8 dá toda lista como anulável; a coluna não é.
  const atuais = (areasDecididas ?? []).filter((area) => area !== null);
  const juntas = juntarAreas(atuais, novas);
  if (juntas.length === atuais.length) return;

  exigirLinha(await barbearia.select("id").updateFirst({ areasDecididas: juntas }));
}
