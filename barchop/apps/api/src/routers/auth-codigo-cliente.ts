import { type Cliente, prisma } from "@barchop/database";
import { normalizarEmail } from "@barchop/formato";
import { consumirCodigo } from "../lib/codigos";
import { sqlstate } from "../lib/erro-do-banco";
import { ErroDeNegocio } from "../lib/erro-negocio";
import { tratarTelefone } from "../lib/juntar-cadastro";
import { gastarTentativaDaConta, type LimitesDeAuth } from "../lib/limites";
import { PADRAO_EMAIL, PADRAO_SLUG, PADRAO_TELEFONE } from "../lib/padroes";
import { assinarProvaDoCodigo, lerProvaDoCodigo, provaVencida } from "../lib/prova-do-email";
import { hashSorteado } from "../lib/senha";
import { abrirSessaoDoCliente } from "../lib/sessao-do-cliente";
import { normalizarTelefoneObrigatorio } from "../lib/telefone";
import type { App } from "../tipos";

// Entrar só com o código do e-mail, sem senha (ADR-0016). Nasceu pro
// navegador embutido do Instagram, onde o Google recusa a entrada. O
// código é o mesmo de `/auth/cliente/codigo`, que já define senha: quem o
// tem já podia entrar, só que trocando a senha no caminho.

const paramsSlug = {
  type: "object",
  required: ["slug"],
  additionalProperties: false,
  properties: { slug: { type: "string", pattern: PADRAO_SLUG } },
} as const;

const corpoEntrar = {
  type: "object",
  required: ["email", "codigo"],
  additionalProperties: false,
  properties: {
    email: { type: "string", pattern: PADRAO_EMAIL, maxLength: 160 },
    codigo: { type: "string", pattern: "^[0-9]{6}$" },
  },
} as const;

const corpoCadastro = {
  type: "object",
  required: ["prova", "nome", "telefone"],
  additionalProperties: false,
  properties: {
    prova: { type: "string", minLength: 1, maxLength: 2000 },
    nome: { type: "string", minLength: 2, maxLength: 120 },
    telefone: { type: "string", pattern: PADRAO_TELEFONE, maxLength: 20 },
    // Quem acabou de agendar fica com aquele horário sem SMS.
    tokenDaConta: { type: "string", minLength: 1, maxLength: 2000 },
  },
} as const;

// A conta do e-mail provado. Sem senha, o e-mail foi anotado pela
// barbearia: provado, o cadastro vira conta. Com senha, nada muda nela —
// trocar o carimbo derrubaria as outras sessões da pessoa.
async function contaDoEmail(barbeariaId: string, email: string): Promise<Cliente | null> {
  const onde = { barbeariaId_email: { barbeariaId, email } };
  const cadastro = await prisma.cliente.findUnique({ where: onde });
  if (!cadastro || cadastro.senhaHash !== null) return cadastro;

  await prisma.cliente.updateMany({
    // O e-mail no where: o dono pode tê-lo trocado depois da leitura.
    where: { id: cadastro.id, email, senhaHash: null },
    data: { senhaHash: await hashSorteado(), senhaAlteradaEm: new Date() },
  });
  // Relido pelo e-mail: se outro pedido virou a conta antes, é a mesma.
  const conta = await prisma.cliente.findUnique({ where: onde });
  if (!conta?.senhaHash) throw provaVencida();
  return conta;
}

// Dois pedidos ao mesmo tempo disputam o telefone ou o e-mail. O que
// perdeu começa de novo e cai na conta que o outro criou.
async function semCorrida<T>(gravar: () => Promise<T>): Promise<T> {
  try {
    return await gravar();
  } catch (erro) {
    if (sqlstate(erro) === "23505") throw provaVencida();
    throw erro;
  }
}

export function registrarRotasAuthCodigoCliente(app: App, limites: LimitesDeAuth): void {
  app.post(
    "/barbearias/:slug/auth/cliente/entrar-com-codigo",
    // O orçamento da definição de senha, na mesma chave: os dois conferem
    // o mesmo código, e chutar por um não pode renovar o outro.
    { schema: { params: paramsSlug, body: corpoEntrar }, preHandler: limites.senhaDoCliente },
    async (request, reply) => {
      const email = normalizarEmail(request.body.email)!;
      const barbearia = await prisma.barbearia.findUniqueOrThrow({
        where: { slug: request.params.slug },
        select: { id: true },
      });

      // Antes de ler qualquer cadastro: sem a prova, nada sobre ele deve
      // ser respondido.
      const provado = await consumirCodigo(
        { finalidade: "senha_cliente", destino: email, barbeariaId: barbearia.id },
        request.body.codigo
      );
      if (!provado) throw new ErroDeNegocio("código inválido ou vencido", "codigo_invalido");

      const conta = await contaDoEmail(barbearia.id, email);
      if (conta) return abrirSessaoDoCliente(app, request, reply, conta);

      return reply.code(202).send({
        faltaCadastro: true,
        prova: assinarProvaDoCodigo(app, { barbeariaId: barbearia.id, email }),
      });
    }
  );

  // A primeira vez: o cadastro precisa de nome e telefone.
  app.post(
    "/barbearias/:slug/auth/cliente/entrar-com-codigo/cadastro",
    { schema: { params: paramsSlug, body: corpoCadastro }, preHandler: limites.juntarCadastro },
    async (request, reply) => {
      const telefone = normalizarTelefoneObrigatorio(request.body.telefone);
      const barbearia = await prisma.barbearia.findUniqueOrThrow({
        where: { slug: request.params.slug },
        select: { id: true },
      });
      const prova = lerProvaDoCodigo(app, request.body.prova, barbearia.id);
      if (!prova) throw provaVencida();
      const { barbeariaId, email } = prova;
      // A resposta diz se o número tem cadastro: sem teto por e-mail, a
      // prova serviria pra testar uma lista.
      await gastarTentativaDaConta(reply, `codigo-telefone:${barbeariaId}:${email}`);

      // Toque repetido, ou a barbearia incluiu o e-mail neste meio-tempo.
      const jaTem = await contaDoEmail(barbeariaId, email);
      if (jaTem) return abrirSessaoDoCliente(app, request, reply, jaTem);

      const desfecho = await semCorrida(() =>
        tratarTelefone(app, {
          barbeariaId,
          telefone,
          email,
          semSenha: true,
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
          data: { barbeariaId, nome: request.body.nome, telefone, email, senhaHash },
        })
      );
      return abrirSessaoDoCliente(app, request, reply, cliente, 201);
    }
  );
}
