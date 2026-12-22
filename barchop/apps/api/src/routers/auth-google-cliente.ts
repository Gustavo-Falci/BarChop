import { randomBytes } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { type Cliente, prisma } from "@barchop/database";
import { normalizarEmail } from "@barchop/formato";
import { sqlstate } from "../lib/erro-do-banco";
import { ErroHttp } from "../lib/erro-http";
import { ErroDeNegocio } from "../lib/erro-negocio";
import { emailConfiavel } from "../lib/google";
import {
  assinarEntrega,
  assinarEstado,
  assinarProvaDoGoogle,
  CAMINHO_DO_RETORNO,
  lerEntrega,
  lerEstado,
  lerProvaDoGoogle,
} from "../lib/google-do-cliente";
import { tratarTelefone } from "../lib/juntar-cadastro";
import { gastarTentativaDaConta, type LimitesDeAuth } from "../lib/limites";
import { PADRAO_SLUG, PADRAO_TELEFONE } from "../lib/padroes";
import { hashSorteado } from "../lib/senha";
import { abrirSessaoDoCliente } from "../lib/sessao-do-cliente";
import { normalizarTelefoneObrigatorio } from "../lib/telefone";
import type { App } from "../tipos";

// O login com Google do cliente (ADR-0015); o caminho está desenhado em
// lib/google-do-cliente.ts. As regras de conta:
//
// - conta Google já ligada nesta barbearia: entra;
// - e-mail que o Google não garante (nem Gmail nem Workspace): não liga
//   nem cria; a tela segue pelo código de e-mail;
// - e-mail que já tem cadastro aqui: liga e entra;
// - e-mail novo: falta o telefone, e ele segue as regras da criação de
//   conta (lib/juntar-cadastro.ts).

const paramsSlug = {
  type: "object",
  required: ["slug"],
  additionalProperties: false,
  properties: { slug: { type: "string", pattern: PADRAO_SLUG } },
} as const;

const queryIniciar = {
  type: "object",
  required: ["desafio"],
  additionalProperties: false,
  // SHA-256 em base64url.
  properties: { desafio: { type: "string", pattern: "^[A-Za-z0-9_-]{43}$" } },
} as const;

// O Google manda outros campos (scope, authuser, prompt), e pode criar
// mais: aqui sobrar não é erro.
const queryRetorno = {
  type: "object",
  properties: {
    state: { type: "string", maxLength: 2000 },
    code: { type: "string", maxLength: 2000 },
    error: { type: "string", maxLength: 200 },
  },
} as const;

const bilhete = { type: "string", minLength: 1, maxLength: 4096 } as const;

const corpoEntrar = {
  type: "object",
  required: ["entrega", "verificador"],
  additionalProperties: false,
  properties: {
    entrega: bilhete,
    verificador: { type: "string", pattern: "^[A-Za-z0-9_-]{43,128}$" },
  },
} as const;

const corpoTelefone = {
  type: "object",
  required: ["prova", "telefone"],
  additionalProperties: false,
  properties: {
    prova: bilhete,
    telefone: { type: "string", pattern: PADRAO_TELEFONE, maxLength: 20 },
    // Quem acabou de agendar fica com aquele horário sem SMS.
    tokenDaConta: { type: "string", minLength: 1, maxLength: 2000 },
  },
} as const;

// Os tamanhos das colunas de `cliente`.
const EMAIL_MAX = 160;
const NOME_MAX = 120;

type MotivoDaVolta = "cancelado" | "limite" | "indisponivel" | "falhou";

interface Identidade {
  barbeariaId: string;
  sub: string;
  email: string;
}

function vencido() {
  return new ErroDeNegocio("A entrada com o Google venceu. Tente de novo.", "google_vencido");
}

function deOutraConta() {
  return new ErroHttp(409, "google_de_outra_conta", "Esta conta já está ligada a outra conta Google.");
}

// O cadastro que esta conta Google abre, ligando-a se for a primeira
// vez. Null quando o e-mail não tem cadastro. Quem chama já conferiu
// que o e-mail é confiável; o `sub` já ligado dispensa isso.
async function contaDoEmail({ barbeariaId, sub, email }: Identidade): Promise<Cliente | null> {
  const cadastro = await prisma.cliente.findUnique({
    where: { barbeariaId_email: { barbeariaId, email } },
  });
  if (!cadastro) return null;
  if (cadastro.googleSub === sub) return cadastro;
  if (cadastro.googleSub !== null) throw deOutraConta();

  // Sem senha, o e-mail foi anotado pela barbearia: provado, o cadastro
  // vira conta, como pelo código. Com senha, ela continua valendo.
  const viraConta = cadastro.senhaHash === null;
  const { count } = await prisma.cliente.updateMany({
    // O e-mail no where: o dono pode tê-lo trocado depois da leitura.
    where: { id: cadastro.id, email, googleSub: null, ...(viraConta ? { senhaHash: null } : {}) },
    data: viraConta
      ? { googleSub: sub, senhaHash: await hashSorteado(), senhaAlteradaEm: new Date() }
      : { googleSub: sub },
  });
  if (count !== 1) throw vencido();
  return prisma.cliente.findUniqueOrThrow({ where: { id: cadastro.id } });
}

function contaDoSub({ barbeariaId, sub }: Identidade): Promise<Cliente | null> {
  return prisma.cliente.findUnique({ where: { barbeariaId_googleSub: { barbeariaId, googleSub: sub } } });
}

// Dois pedidos ao mesmo tempo disputam o telefone, o e-mail ou a conta
// Google. O que perdeu começa de novo e cai na conta que o outro criou.
async function semCorrida<T>(gravar: () => Promise<T>): Promise<T> {
  try {
    return await gravar();
  } catch (erro) {
    if (sqlstate(erro) === "23505") throw vencido();
    throw erro;
  }
}

export function registrarRotasAuthGoogleCliente(
  app: App,
  limites: LimitesDeAuth,
  endereco: ((slug: string) => string) | undefined
): void {
  // Sempre pra página da própria barbearia, com o slug lido do banco: a
  // API não aceita endereço de volta de quem pede. No fragmento, que o
  // navegador não manda a servidor nenhum.
  function voltar(reply: FastifyReply, slug: string, fragmento: { google: string } | { google_erro: MotivoDaVolta }) {
    return reply
      .header("cache-control", "no-store")
      .redirect(`${endereco!(slug)}/entrar#${new URLSearchParams(fragmento)}`, 302);
  }

  // Quem está aqui está navegando: um JSON na tela seria um beco.
  function motivoDe(erro: unknown, request: FastifyRequest): MotivoDaVolta {
    if (erro instanceof ErroHttp && erro.status === 429) return "limite";
    if (erro instanceof ErroHttp && erro.status === 503) return "indisponivel";
    request.log.error({ erro }, "falha no login com Google do cliente");
    return "falhou";
  }

  async function conferirLimite(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    for (const limite of limites.idaAoGoogle) await limite(request, reply);
  }

  app.get(
    "/barbearias/:slug/auth/cliente/google/iniciar",
    { schema: { params: paramsSlug, querystring: queryIniciar } },
    async (request, reply) => {
      if (!endereco) throw new ErroHttp(503, "google_indisponivel", "o login com Google não está ligado");
      const barbearia = await prisma.barbearia.findUniqueOrThrow({
        where: { slug: request.params.slug },
        select: { id: true, slug: true },
      });
      try {
        await conferirLimite(request, reply);
      } catch (erro) {
        return voltar(reply, barbearia.slug, { google_erro: motivoDe(erro, request) });
      }
      if (!app.googleDoCliente) return voltar(reply, barbearia.slug, { google_erro: "indisponivel" });

      const nonce = randomBytes(16).toString("base64url");
      const estado = assinarEstado(app, { barbeariaId: barbearia.id, desafio: request.query.desafio, nonce });
      return reply
        .header("cache-control", "no-store")
        .redirect(app.googleDoCliente.enderecoDeEntrada({ estado, nonce }), 302);
    }
  );

  app.get(CAMINHO_DO_RETORNO, { schema: { querystring: queryRetorno } }, async (request, reply) => {
    const { state, code, error } = request.query;
    const estado = state ? lerEstado(app, state) : null;
    const barbearia = estado
      ? await prisma.barbearia.findUnique({ where: { id: estado.barbeariaId }, select: { slug: true } })
      : null;
    // Sem um estado nosso, não se sabe de qual barbearia a pessoa veio.
    if (!estado || !barbearia || !endereco) {
      return reply
        .code(400)
        .header("cache-control", "no-store")
        .type("text/plain; charset=utf-8")
        .send("Essa entrada venceu. Volte à página da barbearia e tente de novo.");
    }

    try {
      if (error || !code) {
        return voltar(reply, barbearia.slug, { google_erro: error === "access_denied" ? "cancelado" : "falhou" });
      }
      await conferirLimite(request, reply);
      if (!app.googleDoCliente) return voltar(reply, barbearia.slug, { google_erro: "indisponivel" });

      const identidade = await app.googleDoCliente.trocar(code, estado.nonce);
      const email = identidade?.emailVerificado ? normalizarEmail(identidade.email) : null;
      if (!identidade || !email || email.length > EMAIL_MAX) {
        return voltar(reply, barbearia.slug, { google_erro: "falhou" });
      }
      const entrega = assinarEntrega(app, {
        barbeariaId: estado.barbeariaId,
        desafio: estado.desafio,
        sub: identidade.sub,
        email,
        nome: identidade.nome?.slice(0, NOME_MAX) ?? null,
        confiavel: emailConfiavel(identidade, email),
      });
      return voltar(reply, barbearia.slug, { google: entrega });
    } catch (erro) {
      return voltar(reply, barbearia.slug, { google_erro: motivoDe(erro, request) });
    }
  });

  app.post(
    "/barbearias/:slug/auth/cliente/google",
    { schema: { params: paramsSlug, body: corpoEntrar }, preHandler: limites.googleDoCliente },
    async (request, reply) => {
      const barbearia = await prisma.barbearia.findUniqueOrThrow({
        where: { slug: request.params.slug },
        select: { id: true },
      });
      const entrega = lerEntrega(app, request.body.entrega, request.body.verificador, barbearia.id);
      if (!entrega) throw vencido();

      const ligada = await contaDoSub(entrega);
      if (ligada) return abrirSessaoDoCliente(app, request, reply, ligada);

      // Conta Google aberta com e-mail de outro provedor: o endereço foi
      // conferido uma vez, e pode ser de outra pessoa hoje. O código por
      // e-mail prova a posse agora.
      const { email, nome, sub } = entrega;
      if (!entrega.confiavel) {
        return reply.code(403).send({
          erro: "google_sem_prova_do_email",
          mensagem: "Confirme seu e-mail com um código pra continuar.",
          email,
          nome,
        });
      }

      const conta = await semCorrida(() => contaDoEmail(entrega));
      if (conta) return abrirSessaoDoCliente(app, request, reply, conta);

      return reply.code(202).send({
        faltaTelefone: true,
        prova: assinarProvaDoGoogle(app, { barbeariaId: barbearia.id, sub, email, nome }),
        email,
        nome,
      });
    }
  );

  // A primeira vez: o telefone é obrigatório no cadastro.
  app.post(
    "/barbearias/:slug/auth/cliente/google/telefone",
    { schema: { params: paramsSlug, body: corpoTelefone }, preHandler: limites.googleDoCliente },
    async (request, reply) => {
      const telefone = normalizarTelefoneObrigatorio(request.body.telefone);
      const barbearia = await prisma.barbearia.findUniqueOrThrow({
        where: { slug: request.params.slug },
        select: { id: true },
      });
      const prova = lerProvaDoGoogle(app, request.body.prova, barbearia.id);
      if (!prova) throw vencido();
      // A prova vale 20 minutos, e a resposta diz se o número tem
      // cadastro: sem teto por conta Google, daria pra testar uma lista.
      await gastarTentativaDaConta(reply, `google-telefone:${prova.sub}`);

      // Toque repetido, ou o dono incluiu o e-mail neste meio-tempo.
      const jaTem = (await contaDoSub(prova)) ?? (await semCorrida(() => contaDoEmail(prova)));
      if (jaTem) return abrirSessaoDoCliente(app, request, reply, jaTem);

      const { sub, email } = prova;
      const desfecho = await semCorrida(() =>
        tratarTelefone(app, {
          barbeariaId: barbearia.id,
          telefone,
          email,
          googleSub: sub,
          tokenDaConta: request.body.tokenDaConta,
          gerarHash: hashSorteado,
        })
      );
      if (desfecho.tipo === "juntado") return abrirSessaoDoCliente(app, request, reply, desfecho.cliente);
      if (desfecho.tipo === "confirmar") {
        return reply.code(202).send({ telefoneAConfirmar: true, prova: desfecho.prova });
      }

      const senhaHash = await hashSorteado();
      const cliente = await semCorrida(() =>
        prisma.cliente.create({
          data: {
            barbeariaId: barbearia.id,
            nome: prova.nome ?? email.slice(0, email.indexOf("@")),
            telefone,
            email,
            senhaHash,
            googleSub: sub,
          },
        })
      );
      return abrirSessaoDoCliente(app, request, reply, cliente, 201);
    }
  );
}
