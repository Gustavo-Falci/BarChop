import { randomBytes } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { type Prisma, prisma } from "@barchop/database";
import { normalizarEmail, slugReservado } from "@barchop/formato";
import { fimDoTeste } from "../lib/assinatura";
import { consumirCodigo } from "../lib/codigos";
import { contar } from "../lib/contagem-do-site";
import { ErroDeNegocio } from "../lib/erro-negocio";
import { ErroHttp } from "../lib/erro-http";
import { emailConfiavel, type IdentidadeDoGoogle, type VerificadorDoGoogle } from "../lib/google";
import { gastarTentativaDaConta, type LimitesDeAuth } from "../lib/limites";
import { PADRAO_SLUG } from "../lib/padroes";
import { conferirSenha, gerarHashSenha, obterHashDescartavel } from "../lib/senha";
import { gravarSessao } from "../lib/sessao-por-cookie";
import { garantirSlugLivre } from "../lib/slug";
import { assinarSessao } from "../plugins/auth";
import type { App } from "../tipos";

// O login com Google do painel (plano login-com-google). A tela recebe
// do botão do Google um comprovante (ID token) e o manda pra cá; ele é
// conferido em lib/google.ts. Decisões do dono (21/12):
//
// - o Google serve pra entrar e pra criar barbearia: o e-mail vem
//   provado, então sem senha e sem código;
// - conta que já tem senha liga sozinha só no Gmail e no Workspace; nos
//   outros provedores a pessoa confirma a senha (ou um código) uma vez;
// - o convidado que entra com o Google no e-mail do convite já entra;
// - "criar" com um e-mail que já tem conta entra nela.
//
// Depois de ligada, a conta é achada pelo `sub` (barbeiro.google_sub),
// e não mais pelo e-mail.

const credencial = { type: "string", minLength: 1, maxLength: 4096 } as const;

const corpoEntrar = {
  type: "object",
  required: ["credencial"],
  additionalProperties: false,
  properties: { credencial },
} as const;

// Senha OU código, nunca os dois: o código é o do "Esqueci a senha"
// (POST /auth/codigo), pra quem não lembra a senha.
const corpoVincular = {
  type: "object",
  required: ["credencial"],
  additionalProperties: false,
  properties: {
    credencial,
    senha: { type: "string", minLength: 1, maxLength: 200 },
    codigo: { type: "string", pattern: "^[0-9]{6}$" },
  },
  oneOf: [{ required: ["senha"] }, { required: ["codigo"] }],
} as const;

const corpoCriar = {
  type: "object",
  required: ["credencial", "barbearia"],
  additionalProperties: false,
  properties: {
    credencial,
    barbearia: {
      type: "object",
      required: ["nome", "slug"],
      additionalProperties: false,
      properties: {
        nome: { type: "string", minLength: 2, maxLength: 120 },
        slug: { type: "string", pattern: PADRAO_SLUG },
      },
    },
    origem: { type: "string", enum: ["home"] },
  },
} as const;

// O tamanho da coluna barbeiro.email.
const EMAIL_MAX = 160;

interface Prova {
  identidade: IdentidadeDoGoogle;
  email: string;
}

type BarbeiroComBarbearia = Prisma.BarbeiroGetPayload<{ include: { barbearia: true } }>;

type Desfecho =
  | { tipo: "entrou"; barbeiro: BarbeiroComBarbearia; aviso?: "convite_aceito" | "ja_tinha_conta" }
  | { tipo: "sem_conta"; email: string; nome: string | null }
  // `comSenha`: a tela oferece a senha ou só o código (convite pendente).
  | { tipo: "confirmar"; email: string; comSenha: boolean }
  | { tipo: "recusado" };

function exigirGoogle(app: App): VerificadorDoGoogle {
  if (!app.google) {
    throw new ErroHttp(503, "google_indisponivel", "o login com Google não está ligado");
  }
  return app.google;
}

// O comprovante confere e o Google diz que o e-mail é da pessoa. Um
// e-mail não verificado não prova nada: recusado como o comprovante
// falso, com a mesma resposta.
async function provar(app: App, texto: string): Promise<Prova | null> {
  const identidade = await exigirGoogle(app).conferir(texto);
  if (!identidade?.emailVerificado) return null;
  const email = normalizarEmail(identidade.email);
  if (!email || email.length > EMAIL_MAX) return null;
  return { identidade, email };
}

// A conta criada (ou o convite aceito) pelo Google também ganha um
// senhaHash, de um segredo sorteado que ninguém conhece: senhaHash nulo
// é "convite pendente" no resto do sistema (agenda pública, plano,
// equipe). Quem quiser senha usa o "Esqueci a senha".
async function hashSorteado(): Promise<string> {
  return gerarHashSenha(randomBytes(32).toString("base64url"));
}

// Grava o `sub` na conta. Convite pendente vira conta, e o código do
// convite deixa de valer. O `googleSub: null` no where: duas ligações
// ao mesmo tempo, com contas Google diferentes, não ficam as duas. E o
// `senhaHash: null` no convite: um /auth/convite/aceitar que entrou
// entre a leitura e esta escrita já definiu a senha, e o hash sorteado
// a apagaria.
async function ligar(barbeiro: BarbeiroComBarbearia, sub: string): Promise<boolean> {
  const convite = barbeiro.senhaHash === null;
  const dados = convite
    ? { googleSub: sub, senhaHash: await hashSorteado(), senhaAlteradaEm: new Date() }
    : { googleSub: sub };
  return prisma.$transaction(async (tx) => {
    const ligado = await tx.barbeiro.updateMany({
      where: convite ? { id: barbeiro.id, googleSub: null, senhaHash: null } : { id: barbeiro.id, googleSub: null },
      data: dados,
    });
    if (ligado.count !== 1) return false;
    if (convite && barbeiro.email) {
      await tx.codigoVerificacao.updateMany({
        where: { finalidade: "convite_profissional", destino: barbeiro.email, usadoEm: null },
        data: { usadoEm: new Date() },
      });
    }
    return true;
  });
}

function outraContaGoogle(): ErroHttp {
  return new ErroHttp(
    409,
    "google_de_outra_conta",
    "Esta conta do BarChop já está ligada a outra conta Google."
  );
}

async function entrarPeloGoogle({ identidade, email }: Prova): Promise<Desfecho> {
  const porSub = await prisma.barbeiro.findUnique({
    where: { googleSub: identidade.sub },
    include: { barbearia: true },
  });
  if (porSub) return porSub.ativo ? { tipo: "entrou", barbeiro: porSub } : { tipo: "recusado" };

  const porEmail = await prisma.barbeiro.findUnique({
    where: { email },
    include: { barbearia: true },
  });
  if (!porEmail) return { tipo: "sem_conta", email, nome: identidade.nome };
  // Desativada responde como o login: a mesma recusa.
  if (!porEmail.ativo) return { tipo: "recusado" };
  if (porEmail.googleSub !== null) throw outraContaGoogle();

  // Fora do Gmail e do Workspace, o Google não prova a posse do e-mail
  // de hoje: um endereço reaproveitado (o da ex-funcionária) deixaria
  // quem guardou a conta Google antiga entrar. Confirma uma vez — com a
  // senha, ou com o código do e-mail quando é convite (decisão do dono,
  // 21/12).
  const convite = porEmail.senhaHash === null;
  if (!emailConfiavel(identidade, email)) return { tipo: "confirmar", email, comSenha: !convite };

  // O convidado: o Google prova a posse do e-mail do convite, como o
  // código provaria. Não há senha a confirmar.
  if (convite) {
    if (!(await ligar(porEmail, identidade.sub))) throw outraContaGoogle();
    return { tipo: "entrou", barbeiro: porEmail, aviso: "convite_aceito" };
  }

  if (!(await ligar(porEmail, identidade.sub))) throw outraContaGoogle();
  return { tipo: "entrou", barbeiro: porEmail };
}

function responder(
  app: App,
  request: FastifyRequest,
  reply: FastifyReply,
  desfecho: Desfecho,
  codigo = 200
) {
  switch (desfecho.tipo) {
    case "recusado":
      return reply.code(401).send({ erro: "credenciais_invalidas" });
    // Dizer que o e-mail não tem conta não entrega nada: quem recebe a
    // resposta acabou de provar ao Google que o e-mail é dele.
    case "sem_conta":
      return reply.code(404).send({ erro: "sem_conta", email: desfecho.email, nome: desfecho.nome });
    case "confirmar":
      return reply.code(403).send({ erro: "confirmar_vinculo", email: desfecho.email, comSenha: desfecho.comSenha });
    case "entrou": {
      const { barbeiro, aviso } = desfecho;
      const token = assinarSessao(app, {
        tipo: "barbeiro",
        barbeiroId: barbeiro.id,
        barbeariaId: barbeiro.barbeariaId,
      });
      gravarSessao(request, reply, "painel", token);
      // O formato do login, campo a campo: senhaHash e googleSub não saem.
      return reply.code(codigo).send({
        token,
        barbeiro: { id: barbeiro.id, nome: barbeiro.nome, email: barbeiro.email, papel: barbeiro.papel },
        barbearia: { id: barbeiro.barbearia.id, nome: barbeiro.barbearia.nome, slug: barbeiro.barbearia.slug },
        ...(aviso ? { aviso } : {}),
      });
    }
  }
}

export function registrarRotasAuthGoogle(app: App, limites: LimitesDeAuth): void {
  app.post(
    "/auth/google",
    { schema: { body: corpoEntrar }, preHandler: limites.googleDoBarbeiro },
    async (request, reply) => {
      const prova = await provar(app, request.body.credencial);
      if (!prova) return responder(app, request, reply, { tipo: "recusado" });
      return responder(app, request, reply, await entrarPeloGoogle(prova));
    }
  );

  // A conta tem senha e o e-mail não é do Gmail nem do Workspace: a
  // pessoa confirma a senha (ou um código) uma vez, e o Google fica
  // ligado. É um login por senha por outro caminho: o mesmo custo no
  // e-mail sem conta, e o limite por conta.
  app.post(
    "/auth/google/vincular",
    { schema: { body: corpoVincular }, preHandler: limites.googleDoBarbeiro },
    async (request, reply) => {
      const prova = await provar(app, request.body.credencial);
      if (!prova) return responder(app, request, reply, { tipo: "recusado" });

      // O mesmo orçamento por conta do login e do "Esqueci a senha", e
      // não um próprio: chave nova daria a quem chuta mais 10 senhas da
      // mesma conta a cada janela (SEC-002).
      const { senha, codigo } = request.body;
      let barbeiro: BarbeiroComBarbearia | null = null;
      if (senha !== undefined) {
        await gastarTentativaDaConta(reply, `login-barbeiro:${prova.email}`);
        const achado = await prisma.barbeiro.findUnique({
          where: { email: prova.email },
          include: { barbearia: true },
        });
        const autorizado = achado?.ativo && achado.senhaHash ? achado : null;
        const confere = await conferirSenha(senha, autorizado?.senhaHash ?? (await obterHashDescartavel()));
        barbeiro = autorizado && confere ? autorizado : null;
      } else if (codigo !== undefined) {
        await gastarTentativaDaConta(reply, `senha-barbeiro:${prova.email}`);
        const provado = await consumirCodigo(
          { finalidade: "senha_barbeiro", destino: prova.email, barbeariaId: null },
          codigo
        );
        const achado = provado
          ? await prisma.barbeiro.findUnique({ where: { email: prova.email }, include: { barbearia: true } })
          : null;
        barbeiro = achado?.ativo ? achado : null;
      }
      if (!barbeiro) return responder(app, request, reply, { tipo: "recusado" });

      // Ligada a esta mesma conta Google, é só entrar; a outra, não.
      if (barbeiro.googleSub === prova.identidade.sub) {
        return responder(app, request, reply, { tipo: "entrou", barbeiro });
      }
      if (barbeiro.googleSub !== null) throw outraContaGoogle();
      // A conta Google já é de outra conta do BarChop.
      const dona = await prisma.barbeiro.findUnique({
        where: { googleSub: prova.identidade.sub },
        select: { id: true },
      });
      if (dona) throw outraContaGoogle();
      const convite = barbeiro.senhaHash === null;
      if (!(await ligar(barbeiro, prova.identidade.sub))) throw outraContaGoogle();
      return responder(app, request, reply, {
        tipo: "entrou",
        barbeiro,
        ...(convite ? { aviso: "convite_aceito" as const } : {}),
      });
    }
  );

  // Criar a barbearia pelo Google: o signup sem senha e sem código.
  app.post(
    "/auth/signup/google",
    { schema: { body: corpoCriar }, preHandler: limites.signupGoogleDoBarbeiro },
    async (request, reply) => {
      const prova = await provar(app, request.body.credencial);
      if (!prova) return responder(app, request, reply, { tipo: "recusado" });
      const { identidade, email } = prova;
      const { barbearia } = request.body;

      // Já tem conta (ligada, ou com senha): entra nela, sem barbearia
      // nova (decisão do dono). Convite pendente não é conta: segue o
      // signup, que solta o convite.
      const porSub = await prisma.barbeiro.findUnique({
        where: { googleSub: identidade.sub },
        select: { id: true },
      });
      const porEmail = await prisma.barbeiro.findUnique({
        where: { email },
        select: { senhaHash: true },
      });
      if (porSub || porEmail?.senhaHash) {
        const desfecho = await entrarPeloGoogle(prova);
        return responder(
          app,
          request,
          reply,
          desfecho.tipo === "entrou" ? { ...desfecho, aviso: "ja_tinha_conta" } : desfecho
        );
      }

      if (slugReservado(barbearia.slug)) {
        throw new ErroDeNegocio("esse endereço é reservado pelo sistema", "slug_reservado");
      }
      const nome = (identidade.nome ?? email.slice(0, email.indexOf("@"))).slice(0, 120);
      const senhaHash = await hashSorteado();

      // A mesma transação do signup (routers/auth.ts), sem o código: o
      // Google já provou o e-mail.
      const criado = await prisma.$transaction(async (tx) => {
        await garantirSlugLivre(tx, barbearia.slug, null);
        const convites = await tx.barbeiro.updateMany({
          where: { email, senhaHash: null },
          data: { email: null },
        });
        if (convites.count > 0) {
          await tx.codigoVerificacao.updateMany({
            where: { finalidade: "convite_profissional", destino: email, usadoEm: null },
            data: { usadoEm: new Date() },
          });
        }
        const novaBarbearia = await tx.barbearia.create({
          data: {
            nome: barbearia.nome,
            slug: barbearia.slug,
            assinatura: { create: { testeTerminaEm: fimDoTeste(new Date()) } },
          },
        });
        return tx.barbeiro.create({
          data: {
            barbeariaId: novaBarbearia.id,
            nome,
            email,
            senhaHash,
            googleSub: identidade.sub,
            papel: "dono",
          },
          include: { barbearia: true },
        });
      });

      await contar("cadastro", { log: request.log });
      if (request.body.origem === "home") await contar("cadastro_da_home", { log: request.log });

      return responder(app, request, reply, { tipo: "entrou", barbeiro: criado }, 201);
    }
  );
}
