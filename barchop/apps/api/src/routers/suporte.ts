import { db, type Transacao } from "@barchop/database";
import { normalizarEmail } from "@barchop/formato";
import { registrarAuditoria } from "../lib/auditoria";
import { numerosDoSite } from "../lib/contagem-do-site";
import { exigirLinha } from "../lib/erro-http";
import { ErroDeNegocio } from "../lib/erro-negocio";
import type { LimitesDeAuth } from "../lib/limites";
import { PADRAO_EMAIL, PADRAO_UUID } from "../lib/padroes";
import { obrigatoria } from "../lib/relacao";
import { conferirSenha, obterHashDescartavel, regravarSeMaisFraco } from "../lib/senha";
import { trocarSlug } from "../lib/slug";
import { apagarSessao, gravarSessao } from "../lib/sessao-por-cookie";
import { assinarSessao, operadorDoToken } from "../plugins/auth";
import type { App } from "../tipos";
import { serializarSolicitacao } from "./solicitacao-de-link";

// O suporte da plataforma (bloco F4): entra com conta própria e avalia
// os pedidos de troca de link. Login no escopo com limite; o resto no
// escopo do suporte (app.ts), atrás do autenticarSuporte.

const corpoLogin = {
  type: "object",
  required: ["email", "senha"],
  additionalProperties: false,
  properties: {
    email: { type: "string", pattern: PADRAO_EMAIL, maxLength: 160 },
    senha: { type: "string", minLength: 1, maxLength: 200 },
  },
} as const;

const DATA_E_HORA = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export function registrarRotasLoginDoSuporte(app: App, limites: LimitesDeAuth): void {
  // Sair do suporte apaga só o cookie dele: o painel, se aberto, fica.
  app.post("/suporte/sair", async (_request, reply) => {
    apagarSessao(reply, "suporte");
    return reply.code(204).send();
  });

  app.post(
    "/suporte/login",
    { schema: { body: corpoLogin }, preHandler: limites.loginDoSuporte },
    async (request, reply) => {
      const operador = await db.orm.public.OperadorSuporte.where({
        email: normalizarEmail(request.body.email)!,
      }).first();

      // O mesmo cuidado do login do painel: e-mail desconhecido, conta
      // desativada e senha errada custam o mesmo scrypt e respondem igual.
      const autorizado = operador?.ativo ? operador : null;
      const confere = await conferirSenha(
        request.body.senha,
        autorizado?.senhaHash ?? (await obterHashDescartavel())
      );
      if (!autorizado || !confere) {
        return reply.code(401).send({ erro: "credenciais_invalidas" });
      }

      // A senha conferiu: se o hash guardado é do custo antigo, migra
      // agora (lib/senha.ts). As sessões abertas não caem.
      await regravarSeMaisFraco(
        autorizado.senhaHash,
        request.body.senha,
        async (senhaHash) => {
          await db.orm.public.OperadorSuporte.where({ id: autorizado.id }).select("id").updateFirst({ senhaHash });
        },
        request.log
      );

      const token = assinarSessao(app, { tipo: "suporte", operadorId: autorizado.id });
      gravarSessao(request, reply, "suporte", token);

      // Cada entrada fica na trilha, com o IP, e avisa o operador por
      // e-mail: é assim que o dono da conta descobre uma entrada que não
      // foi dele (auditoria de 15/11, SEC-008). A trilha é aguardada — a
      // sessão não nasce sem registro. O e-mail não: provedor fora do ar
      // não pode trancar o Suporte do lado de fora.
      await registrarAuditoria(db, {
        ator: { tipo: "suporte", id: autorizado.id },
        acao: "suporte.login",
        ip: request.ip,
      });
      if (app.canal.destinos.includes("email")) {
        void app.canal
          .enviar({
            para: autorizado.email,
            assunto: "Novo acesso ao Suporte do BarChop",
            texto:
              `Alguém entrou no Suporte do BarChop com a sua conta em ${DATA_E_HORA.format(new Date())} ` +
              `(horário de Brasília), do endereço ${request.ip}. ` +
              "Se foi você, não precisa fazer nada. Se não foi, troque a senha agora e avise o responsável pela plataforma.",
          })
          .catch((erro: unknown) => request.log.error({ erro }, "falha ao avisar o acesso ao suporte"));
      }

      return {
        token,
        operador: { id: autorizado.id, nome: autorizado.nome, email: autorizado.email },
      };
    }
  );
}

const paramsComId = {
  type: "object",
  required: ["id"],
  additionalProperties: false,
  properties: { id: { type: "string", pattern: PADRAO_UUID } },
} as const;

const corpoRecusa = {
  type: "object",
  required: ["resposta"],
  additionalProperties: false,
  properties: { resposta: { type: "string", minLength: 1, maxLength: 500 } },
} as const;

// Lê e trava a linha do pedido: duas decisões ao mesmo tempo (dois
// operadores, ou o dono cancelando) esperam uma pela outra.
async function pedidoPendente(tx: Transacao, id: string) {
  const linha = await tx.orm.public.SolicitacaoTrocaLink.where({ id }).forUpdate().first();
  const pedido = exigirLinha(linha, "pedido não encontrado");
  if (pedido.status !== "pendente") {
    throw new ErroDeNegocio("esse pedido já foi decidido", "solicitacao_decidida");
  }
  return pedido;
}

async function decidir(
  tx: Transacao,
  id: string,
  decisao: { status: "aprovada" | "recusada"; decididoPor: string; resposta?: string }
) {
  const decidido = await tx.orm.public.SolicitacaoTrocaLink.where({ id }).updateFirst({
    ...decisao,
    decididoEm: new Date(),
  });
  return exigirLinha(decidido, "pedido não encontrado");
}

// A janela dos números do site: padrão 30 dias, até 90 (home nova,
// marco 1). O ajv do Fastify converte "7" da busca em número.
const filtroNumeros = {
  type: "object",
  additionalProperties: false,
  properties: {
    dias: { type: "integer", minimum: 1, maximum: 90, default: 30 },
  },
} as const;

export function registrarRotasSuporte(app: App): void {
  // A linha de base da home nova: visitas da home, cadastros e cadastros
  // vindos dela, por dia, com a taxa do período.
  app.get("/suporte/numeros", { schema: { querystring: filtroNumeros } }, async (request) => {
    operadorDoToken(request);
    return numerosDoSite(request.query.dias);
  });

  // A fila: os pendentes, do mais antigo pro mais novo, com a barbearia.
  app.get("/suporte/solicitacoes", async (request) => {
    operadorDoToken(request);
    const pendentes = await db.orm.public.SolicitacaoTrocaLink.where({ status: "pendente" })
      .orderBy((s) => s.criadoEm.asc())
      .include("barbearia", (barbearia) => barbearia.select("id", "nome", "slug"))
      .all();
    return {
      solicitacoes: pendentes.map((pedido) => ({
        ...serializarSolicitacao(pedido),
        barbearia: obrigatoria(pedido.barbearia),
      })),
    };
  });

  // Aprovar = trocar o link (a mesma regra de sempre: nome de outra
  // barbearia, atual ou antigo, é 409) e marcar o pedido, numa transação
  // só. Um 409 desfaz tudo e o pedido fica pendente pro suporte recusar
  // com uma resposta.
  app.post(
    "/suporte/solicitacoes/:id/aprovar",
    { schema: { params: paramsComId } },
    async (request) => {
      const { operadorId } = operadorDoToken(request);
      const decidido = await db.transaction(async (tx) => {
        const pedido = await pedidoPendente(tx, request.params.id);
        const { slug: de } = await tx.orm.public.Barbearia.where({ id: pedido.barbeariaId })
          .select("slug")
          .firstOrThrow();
        await trocarSlug(tx, pedido.barbeariaId, pedido.slugPedido);
        await registrarAuditoria(tx, {
          ator: { tipo: "suporte", id: operadorId },
          acao: "suporte.link.aprovar",
          alvo: { tipo: "solicitacao_troca_link", id: pedido.id },
          barbeariaId: pedido.barbeariaId,
          detalhe: { de, para: pedido.slugPedido },
          ip: request.ip,
        });
        return decidir(tx, pedido.id, { status: "aprovada", decididoPor: operadorId });
      });
      return serializarSolicitacao(decidido);
    }
  );

  app.post(
    "/suporte/solicitacoes/:id/recusar",
    { schema: { params: paramsComId, body: corpoRecusa } },
    async (request) => {
      const { operadorId } = operadorDoToken(request);
      const decidido = await db.transaction(async (tx) => {
        const pedido = await pedidoPendente(tx, request.params.id);
        await registrarAuditoria(tx, {
          ator: { tipo: "suporte", id: operadorId },
          acao: "suporte.link.recusar",
          alvo: { tipo: "solicitacao_troca_link", id: pedido.id },
          barbeariaId: pedido.barbeariaId,
          detalhe: { pedido: pedido.slugPedido },
          ip: request.ip,
        });
        return decidir(tx, pedido.id, {
          status: "recusada",
          resposta: request.body.resposta.trim(),
          decididoPor: operadorId,
        });
      });
      return serializarSolicitacao(decidido);
    }
  );
}
