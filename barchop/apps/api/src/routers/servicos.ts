import { prisma } from "@barchop/database";
import { CATEGORIAS_DE_SERVICO } from "@barchop/formato";
import { pedirConferenciaDaAgenda } from "../lib/agenda-cheia-avisos";
import { corpoDaOrdem, garantirMesmoConjunto, ordemNaPosicao } from "../lib/ordem";
import { PADRAO_PRECO, PADRAO_SLUG, PADRAO_UUID } from "../lib/padroes";
import { serializarServico } from "../lib/serializar";
import { exigirPapel } from "../plugins/auth";
import type { App } from "../tipos";

// Preço entra como string pelo mesmo motivo que sai como string: number
// aqui passaria por float e perderia centavo. O Prisma aceita string
// direto numa coluna Decimal.
//
// A duração tem teto: um serviço de 2000 minutos faria o hora_fim do
// agendamento passar da meia-noite na fase 4, e `somarMinutos` recusa —
// mas aí já seria erro 500 no meio de um POST de agendamento. Melhor
// barrar no cadastro. O `multipleOf: 5` mantém o cadastro alinhado com a
// grade de horários sugeridos.
const corpoNovoServico = {
  type: "object",
  additionalProperties: false,
  required: ["nome", "duracaoMinutos", "preco"],
  properties: {
    nome: { type: "string", minLength: 2, maxLength: 120 },
    duracaoMinutos: {
      type: "integer",
      minimum: 5,
      maximum: 480,
      multipleOf: 5,
    },
    preco: { type: "string", pattern: PADRAO_PRECO },
    // Agrupa na página pública. Só valor da lista; null = sem categoria.
    categoria: { type: ["string", "null"], enum: [...CATEGORIAS_DE_SERVICO, null] },
    // O texto curto do cartão na página pública. Vazio vira null.
    descricao: { type: ["string", "null"], maxLength: 300 },
  },
} as const;

const paramsComId = {
  type: "object",
  required: ["id"],
  additionalProperties: false,
  properties: { id: { type: "string", pattern: PADRAO_UUID } },
} as const;

// `ativo` entra aqui porque é como o barbeiro reativa o que desativou —
// o DELETE é reversível de propósito.
const corpoPatchServico = {
  type: "object",
  additionalProperties: false,
  minProperties: 1,
  properties: {
    nome: { type: "string", minLength: 2, maxLength: 120 },
    duracaoMinutos: {
      type: "integer",
      minimum: 5,
      maximum: 480,
      multipleOf: 5,
    },
    preco: { type: "string", pattern: PADRAO_PRECO },
    ativo: { type: "boolean" },
    categoria: { type: ["string", "null"], enum: [...CATEGORIAS_DE_SERVICO, null] },
    // O texto curto do cartão na página pública. Vazio vira null.
    descricao: { type: ["string", "null"], maxLength: 300 },
  },
} as const;

// Texto livre opcional (a descrição): "  Corte " e "Corte" são o mesmo
// texto, e só espaço é o mesmo que nada.
// undefined passa como undefined — no PATCH, campo ausente não mexe.
function limparTextoOpcional(texto: string | null | undefined): string | null | undefined {
  if (texto === undefined) return undefined;
  return texto?.trim() || null;
}

const paramsSlug = {
  type: "object",
  required: ["slug"],
  additionalProperties: false,
  properties: { slug: { type: "string", pattern: PADRAO_SLUG } },
} as const;

export function registrarRotasServicos(app: App): void {
  // A lista do barbeiro inclui os inativos: é dela que sai a tela de
  // Serviços, onde ele reativa o que desativou. A pública não. Os
  // inativos vêm depois dos ativos; dentro de cada parte, a ordem que o
  // dono arrastou.
  async function listaDoPainel(barbeariaId: string) {
    const servicos = await prisma.servico.findMany({
      where: { barbeariaId },
      orderBy: [{ ativo: "desc" }, { ordem: "asc" }, { id: "asc" }],
    });
    return { servicos: servicos.map((servico) => serializarServico(servico, app.armazenamento.urlPublica)) };
  }

  app.get("/servicos", async (request) => listaDoPainel(request.user.barbeariaId));

  // A lista inteira, de uma vez (lib/ordem.ts). Devolve a lista do
  // painel já na ordem nova.
  app.put(
    "/servicos/ordem",
    { schema: { body: corpoDaOrdem }, onRequest: exigirPapel("dono") },
    async (request) => {
      const { barbeariaId } = request.user;
      const { ids } = request.body;
      await prisma.$transaction(async (tx) => {
        const daBarbearia = await tx.servico.findMany({ where: { barbeariaId }, select: { id: true } });
        garantirMesmoConjunto(ids, daBarbearia.map((servico) => servico.id), "todos os serviços");
        for (const [indice, id] of ids.entries()) {
          await tx.servico.update({ where: { id, barbeariaId }, data: { ordem: ordemNaPosicao(indice) } });
        }
      });
      return listaDoPainel(barbeariaId);
    }
  );

  app.post(
    "/servicos",
    { schema: { body: corpoNovoServico }, onRequest: exigirPapel("dono") },
    async (request, reply) => {
      const servico = await prisma.servico.create({
        // barbeariaId do token, sempre. O corpo não tem como mandar o
        // dele: additionalProperties: false recusa antes.
        data: {
          barbeariaId: request.user.barbeariaId,
          ...request.body,
          descricao: limparTextoOpcional(request.body.descricao) ?? null,
        },
      });
      // A lotação "parada" (plano agenda-cheia-lotacao-parada): o serviço
      // novo, mais curto ou desativado muda os horários do link.
      await pedirConferenciaDaAgenda({ fila: app.fila, log: request.log }, request.user.barbeariaId);

      return reply.code(201).send(serializarServico(servico, app.armazenamento.urlPublica));
    }
  );

  app.patch(
    "/servicos/:id",
    {
      schema: { params: paramsComId, body: corpoPatchServico },
      onRequest: exigirPapel("dono"),
    },
    async (request) => {
      const servico = await prisma.servico.update({
        // O barbeariaId vai no MESMO where da escrita. Conferir a posse
        // numa consulta separada antes deixaria uma janela entre a
        // checagem e o update; aqui, se a barbearia não casa, o Prisma
        // lança P2025 e o tratador central devolve 404.
        where: { id: request.params.id, barbeariaId: request.user.barbeariaId },
        data: {
          ...request.body,
          descricao: limparTextoOpcional(request.body.descricao),
        },
      });
      // Nome, preço, categoria e descrição não mudam os horários.
      if (request.body.ativo !== undefined || request.body.duracaoMinutos !== undefined) {
        await pedirConferenciaDaAgenda({ fila: app.fila, log: request.log }, request.user.barbeariaId);
      }

      return serializarServico(servico, app.armazenamento.urlPublica);
    }
  );

  app.delete(
    "/servicos/:id",
    { schema: { params: paramsComId }, onRequest: exigirPapel("dono") },
    async (request) => {
      // Soft delete: AgendamentoServico tem FK ON DELETE RESTRICT pro
      // serviço — apagar de verdade quebraria o histórico de quem já foi
      // atendido. Some da listagem pública, continua na do barbeiro.
      const servico = await prisma.servico.update({
        where: { id: request.params.id, barbeariaId: request.user.barbeariaId },
        data: { ativo: false },
      });
      await pedirConferenciaDaAgenda({ fila: app.fila, log: request.log }, request.user.barbeariaId);

      return serializarServico(servico, app.armazenamento.urlPublica);
    }
  );
}

// Primeira tela do fluxo do cliente depois da landing: a escolha dos
// serviços, com a soma de duração em tempo real. Sem token.
export function registrarRotasServicosPublicas(app: App): void {
  app.get(
    "/barbearias/:slug/servicos",
    { schema: { params: paramsSlug } },
    async (request) => {
      const barbearia = await prisma.barbearia.findUniqueOrThrow({
        where: { slug: request.params.slug },
      });

      const servicos = await prisma.servico.findMany({
        where: { barbeariaId: barbearia.id, ativo: true },
        orderBy: [{ ordem: "asc" }, { id: "asc" }],
      });

      return { servicos: servicos.map((servico) => serializarServico(servico, app.armazenamento.urlPublica)) };
    }
  );
}
