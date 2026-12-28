import { BigNumber, db } from "@barchop/database";
import { CATEGORIAS_DE_SERVICO } from "@barchop/formato";
import { pedirConferenciaDaAgenda } from "../lib/agenda-cheia-avisos";
import { exigirLinha } from "../lib/erro-http";
import { corpoDaOrdem, garantirMesmoConjunto, NO_FIM, ordemNaPosicao } from "../lib/ordem";
import { PADRAO_PRECO, PADRAO_SLUG, PADRAO_UUID } from "../lib/padroes";
import { serializarServico } from "../lib/serializar";
import { exigirPapel } from "../plugins/auth";
import type { App } from "../tipos";

// Preço entra como string pelo mesmo motivo que sai como string: number
// aqui passaria por float e perderia centavo. O BigNumber lê o texto sem
// passar por float.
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
    const servicos = await db.orm.public.Servico.where({ barbeariaId })
      .orderBy([(s) => s.ordem.asc(), (s) => s.id.asc()])
      .all();
    // O Prisma 8 não ordena por booleano. O sort é estável: dentro de
    // cada parte fica a ordem do banco.
    servicos.sort((a, b) => Number(b.ativo) - Number(a.ativo));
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
      await db.transaction(async (tx) => {
        const daBarbearia = await tx.orm.public.Servico.where({ barbeariaId }).select("id").all();
        garantirMesmoConjunto(ids, daBarbearia.map((servico) => servico.id), "todos os serviços");
        for (const [indice, id] of ids.entries()) {
          const servico = tx.orm.public.Servico.where({ id, barbeariaId }).select("id");
          exigirLinha(await servico.updateFirst({ ordem: ordemNaPosicao(indice) }));
        }
      });
      return listaDoPainel(barbeariaId);
    }
  );

  app.post(
    "/servicos",
    { schema: { body: corpoNovoServico }, onRequest: exigirPapel("dono") },
    async (request, reply) => {
      const servico = await db.orm.public.Servico.create({
        // barbeariaId do token, sempre. O corpo não tem como mandar o
        // dele: additionalProperties: false recusa antes.
        barbeariaId: request.user.barbeariaId,
        ...request.body,
        preco: new BigNumber(request.body.preco),
        descricao: limparTextoOpcional(request.body.descricao) ?? null,
        ordem: NO_FIM,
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
      const { preco, ...resto } = request.body;
      // O barbeariaId vai no MESMO where da escrita. Conferir a posse
      // numa consulta separada antes deixaria uma janela entre a checagem
      // e o update; aqui, se a barbearia não casa, não volta linha: 404.
      const servico = exigirLinha(
        await db.orm.public.Servico.where({
          id: request.params.id,
          barbeariaId: request.user.barbeariaId,
        }).updateFirst({
          ...resto,
          preco: preco === undefined ? undefined : new BigNumber(preco),
          descricao: limparTextoOpcional(request.body.descricao),
        })
      );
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
      const servico = exigirLinha(
        await db.orm.public.Servico.where({
          id: request.params.id,
          barbeariaId: request.user.barbeariaId,
        }).updateFirst({ ativo: false })
      );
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
      const barbearia = await db.orm.public.Barbearia.where({ slug: request.params.slug })
        .select("id")
        .firstOrThrow();

      const servicos = await db.orm.public.Servico.where({ barbeariaId: barbearia.id, ativo: true })
        .orderBy([(s) => s.ordem.asc(), (s) => s.id.asc()])
        .all();

      return { servicos: servicos.map((servico) => serializarServico(servico, app.armazenamento.urlPublica)) };
    }
  );
}
