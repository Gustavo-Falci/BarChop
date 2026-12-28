import type { Prisma, Transacao } from "@barchop/database";
import { conflito, exigirLinha } from "./erro-http";

// O link da barbearia é único PRA SEMPRE (bloco F4, decisão do dono,
// 2026-10-04): o slug atual e os antigos de uma barbearia nunca vão pra
// outra — os links velhos já circularam no WhatsApp, no Instagram e nos
// e-mails de lembrete.
//
// Constraint não basta: são duas tabelas (barbearia.slug e
// slug_antigo). Sem trava, o suporte trocando o link da "um" (o antigo
// entra em slug_antigo) e alguém se cadastrando com esse mesmo nome
// leriam, cada um, o banco antes do commit do outro — e o nome ficaria
// das duas. Uma trava só, de chave fixa, em todo caminho que grava slug:
// troca é rara, então serializar não custa nada.
export async function travarSlugs(tx: Transacao): Promise<void> {
  await tx.execute(
    tx.raw.sql`SELECT pg_advisory_xact_lock(hashtext('slugs-das-barbearias'))`.affectedCount().build()
  );
}

// O slug é de outra barbearia, atual ou antigo?
//
// Chamar depois de `travarSlugs`, na mesma transação.
export async function slugDeOutra(tx: Transacao, slug: string, barbeariaId: string): Promise<boolean> {
  const atual = await tx.orm.public.Barbearia.where({ slug })
    .where((b) => b.id.neq(barbeariaId))
    .select("id")
    .first();
  if (atual) return true;
  const antigo = await tx.orm.public.SlugAntigo.where({ slug })
    .where((s) => s.barbeariaId.neq(barbeariaId))
    .select("slug")
    .first();
  return antigo !== null;
}

// O cadastro ainda cria a barbearia numa transação do Prisma 7 (PR 5 de
// .claude/plans/prisma-8.plan.md). A trava é do Postgres, com a mesma
// chave: quem se cadastra e quem troca o link continuam se esperando.
export async function garantirSlugLivreNoSete(tx: Prisma.TransactionClient, slug: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('slugs-das-barbearias'))`;
  const atual = await tx.barbearia.count({ where: { slug } });
  const antigo = await tx.slugAntigo.count({ where: { slug } });
  if (atual + antigo > 0) throw conflito("esse endereço já está em uso");
}

// Troca o link de uma barbearia: o atual vai pra slug_antigo, e um
// antigo DELA pode voltar a ser o atual. Dentro da transação de quem
// chama (a aprovação do suporte marca a solicitação na mesma).
export async function trocarSlug(tx: Transacao, barbeariaId: string, novo: string) {
  await travarSlugs(tx);
  if (await slugDeOutra(tx, novo, barbeariaId)) throw conflito("esse endereço já está em uso");

  const barbearia = tx.orm.public.Barbearia.where({ id: barbeariaId });
  const atual = await barbearia.firstOrThrow();
  if (atual.slug === novo) return atual;

  const antigos = tx.orm.public.SlugAntigo;
  await antigos.where({ slug: novo, barbeariaId }).deleteAndCount();
  await antigos.create({ slug: atual.slug, barbeariaId });
  return exigirLinha(await barbearia.updateFirst({ slug: novo }));
}
