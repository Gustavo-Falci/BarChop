import { type Prisma, prisma } from "@barchop/database";
import { normalizarEmail } from "@barchop/formato";
import { consumirCodigo, emitirCodigo } from "../lib/codigos";
import { lerTokenDaConta } from "../lib/conta-do-agendamento";
import { ErroDeNegocio } from "../lib/erro-negocio";
import { gastarTentativaDaConta, reservarSms, type LimitesDeAuth } from "../lib/limites";
import { PADRAO_EMAIL, PADRAO_SLUG, PADRAO_TELEFONE } from "../lib/padroes";
import {
  conferirSenha,
  gerarHashSenha,
  obterHashDescartavel,
  regravarSeMaisFraco,
} from "../lib/senha";
import { serializarCliente } from "../lib/serializar";
import { contarEnvioNaoProvado } from "../lib/envios-nao-provados";
import { sqlstate } from "../lib/erro-do-banco";
import { assinarProvaDoEmail, lerProvaDoEmail, type ProvaDoEmail } from "../lib/prova-do-email";
import { recebeSms, tetoDeSmsPorDia, textoDoCodigoPorSms } from "../lib/sms";
import { nomeParaEmail } from "../lib/texto-de-email";
import { normalizarTelefoneObrigatorio } from "../lib/telefone";
import { apagarSessao, gravarSessao } from "../lib/sessao-por-cookie";
import { assinarSessao } from "../plugins/auth";
import type { App } from "../tipos";

const paramsSlug = {
  type: "object",
  required: ["slug"],
  additionalProperties: false,
  properties: { slug: { type: "string", pattern: PADRAO_SLUG } },
} as const;

const campoTelefone = { type: "string", pattern: PADRAO_TELEFONE, maxLength: 20 } as const;
const campoEmail = { type: "string", pattern: PADRAO_EMAIL, maxLength: 160 } as const;

// Telefone OU e-mail, nunca os dois: é por ele que o código sai, e com
// os dois a rota teria que escolher em silêncio. No piloto o canal só
// entrega e-mail (plano da Onda 1); o telefone fica pronto pro WhatsApp.
const corpoCodigo = {
  type: "object",
  additionalProperties: false,
  properties: { telefone: campoTelefone, email: campoEmail },
  oneOf: [{ required: ["telefone"] }, { required: ["email"] }],
} as const;

// `nome` obrigatório mesmo pra quem já tem cadastro (e lá ele é
// ignorado). Exigido só no cadastro novo, "falta o nome" e "código
// inválido" responderiam diferente — e a diferença diria quem tem
// cadastro antes de qualquer prova de posse do telefone.
//
// Com `email`, a prova é do e-mail, e o telefone vai junto pelo mesmo
// motivo do nome: o cadastro novo precisa dele (a coluna é obrigatória),
// e exigi-lo só ali diria quem já tem conta.
const corpoSenha = {
  type: "object",
  required: ["telefone", "codigo", "senha", "nome"],
  additionalProperties: false,
  properties: {
    telefone: campoTelefone,
    email: campoEmail,
    codigo: { type: "string", pattern: "^[0-9]{6}$" },
    senha: { type: "string", minLength: 8, maxLength: 200 },
    nome: { type: "string", minLength: 2, maxLength: 120 },
    // O token que a criação do agendamento devolveu (06/11): com ele, a
    // conta nova pode ficar com o cadastro que nasceu naquele horário.
    tokenDaConta: { type: "string", minLength: 1, maxLength: 2000 },
  },
} as const;

const campoProva = { type: "string", minLength: 1, maxLength: 2000 } as const;

const corpoSmsDoCadastro = {
  type: "object",
  required: ["prova"],
  additionalProperties: false,
  properties: { prova: campoProva },
} as const;

const corpoJuntar = {
  type: "object",
  required: ["prova", "codigo", "senha"],
  additionalProperties: false,
  properties: {
    prova: campoProva,
    codigo: { type: "string", pattern: "^[0-9]{6}$" },
    senha: { type: "string", minLength: 8, maxLength: 200 },
  },
} as const;

const corpoLogin = {
  type: "object",
  required: ["senha"],
  additionalProperties: false,
  properties: {
    telefone: campoTelefone,
    email: campoEmail,
    senha: { type: "string", minLength: 1, maxLength: 200 },
  },
  oneOf: [{ required: ["telefone"] }, { required: ["email"] }],
} as const;

type Identidade = { tipo: "email" | "telefone"; valor: string };

// O valor que identifica o cliente nas três rotas, já normalizado: é o
// destino do código e a chave da busca, e os dois têm que ser o mesmo
// valor pra confirmação achar o código. Com e-mail no corpo, é ele.
function identidade(corpo: { telefone?: string; email?: string }): Identidade {
  const email = normalizarEmail(corpo.email);
  if (email) return { tipo: "email", valor: email };
  return { tipo: "telefone", valor: normalizarTelefoneObrigatorio(corpo.telefone ?? "") };
}

function ondeEstaOCliente(barbeariaId: string, quem: Identidade) {
  return quem.tipo === "email"
    ? { barbeariaId_email: { barbeariaId, email: quem.valor } }
    : { barbeariaId_telefone: { barbeariaId, telefone: quem.valor } };
}

// O cadastro do telefone pode virar a conta de quem provou o e-mail?
// O telefone nunca é provado (o código só sai por e-mail), então juntar
// pelo número sozinho entregaria o histórico de outra pessoa a quem
// soubesse o número dela. Junta só um cadastro que é, por inteiro, de
// quem marcou pela página (06/11):
//   - sem senha e sem e-mail (ninguém entrou nele ainda);
//   - sem assinatura (plano é coisa do balcão ou de quem tem conta);
//   - com ao menos um horário — o "todos batem" de um conjunto vazio é
//     verdade à toa, e cadastro sem horário é do balcão;
//   - e uma das provas:
//     A) todos os horários marcados pela página com o e-mail provado;
//     B) o token da criação do agendamento, e o cadastro nasceu nele
//        (é o único horário).
// O painel remarcando grava origem "barbeiro" e derruba a A: na dúvida,
// a barbearia junta.
async function podeJuntar(
  tx: Prisma.TransactionClient,
  clienteId: string,
  email: string,
  agendamentoDoToken: string | null
): Promise<boolean> {
  const cadastro = await tx.cliente.findUnique({
    where: { id: clienteId },
    select: {
      senhaHash: true,
      email: true,
      _count: { select: { assinaturas: true } },
      agendamentos: { select: { id: true, origem: true, emailLembrete: true } },
    },
  });
  if (!cadastro || cadastro.senhaHash || cadastro.email || cadastro._count.assinaturas > 0) {
    return false;
  }
  const { agendamentos } = cadastro;
  if (agendamentos.length === 0) return false;

  const provaDoEmail = agendamentos.every(
    (a) => a.origem === "cliente" && normalizarEmail(a.emailLembrete) === email
  );
  const provaDoToken =
    agendamentoDoToken !== null &&
    agendamentos.length === 1 &&
    agendamentos[0].id === agendamentoDoToken &&
    agendamentos[0].origem === "cliente";
  return provaDoEmail || provaDoToken;
}

// Por que o cadastro do telefone não pode ser juntado nem com o número
// provado, ou null se pode (ADR-0014). Com senha, já é a conta de
// alguém: entra-se nela, nunca se sobrescreve. Com outro e-mail, foi a
// barbearia que o pôs lá, e é ela quem troca.
function recusaDeJuntar(cadastro: { senhaHash: string | null; email: string | null }) {
  if (cadastro.senhaHash) {
    return new ErroDeNegocio(
      "Esse telefone já tem conta nesta barbearia. Entre com o e-mail dela.",
      "telefone_com_conta"
    );
  }
  return cadastro.email ? telefoneJaCadastrado() : null;
}

function telefoneJaCadastrado() {
  return new ErroDeNegocio(
    "este telefone já tem cadastro na barbearia; peça pra incluírem seu e-mail nele",
    "telefone_ja_cadastrado"
  );
}

// O cadastro da prova, conferido de novo: entre uma etapa e outra ele
// pode ter ganhado senha ou e-mail, ou ter sido removido.
async function cadastroParaJuntar({ barbeariaId, telefone }: ProvaDoEmail) {
  const cadastro = await prisma.cliente.findUnique({
    where: { barbeariaId_telefone: { barbeariaId, telefone } },
    select: { id: true, senhaHash: true, email: true },
  });
  if (!cadastro) throw provaVencida();
  const recusa = recusaDeJuntar(cadastro);
  if (recusa) throw recusa;
  return cadastro;
}

function provaVencida() {
  return new ErroDeNegocio("A confirmação venceu. Comece de novo.", "prova_vencida");
}

// Públicas: são as telas de criar conta e entrar, abertas pelo link do
// WhatsApp. Ficam fora dos dois escopos protegidos do app.ts.
export function registrarRotasAuthCliente(
  app: App,
  limites: LimitesDeAuth
): void {
  // O "Sair" e o "Não é você?" do cliente: apaga o cookie desta
  // barbearia, e só o dela. Sem exigir sessão, como o do painel.
  app.post(
    "/barbearias/:slug/auth/cliente/sair",
    { schema: { params: paramsSlug } },
    async (request, reply) => {
      apagarSessao(reply, "cliente", request.params.slug);
      return reply.code(204).send();
    }
  );

  // Primeiro acesso e esqueci a senha são, pro cliente, a mesma coisa:
  // provar que o telefone é dele e definir a senha. Esta rota manda o
  // código; a de baixo confere e define.
  //
  // A resposta é igual tendo ou não cadastro, e o código vai nos dois
  // casos: o signup antigo respondia 409 pra telefone com conta, e isso
  // dizia a quem sondasse quem é cliente de qual barbearia.
  app.post(
    "/barbearias/:slug/auth/cliente/codigo",
    {
      schema: { params: paramsSlug, body: corpoCodigo },
      preHandler: limites.codigoDoCliente,
    },
    async (request, reply) => {
      const destino = identidade(request.body);

      // Antes do banco e antes de emitir: um código que não tem por onde
      // sair não deve existir, e o envio falharia com 500 lá embaixo.
      // Não diz nada sobre contas — depende só da configuração da API.
      if (!app.canal.destinos.includes(destino.tipo)) {
        throw new ErroDeNegocio(
          "a barbearia ainda não envia código por este meio",
          "destino_indisponivel"
        );
      }

      // findUniqueOrThrow: slug inexistente vira P2025 -> 404, antes de
      // mandar qualquer coisa.
      const barbearia = await prisma.barbearia.findUniqueOrThrow({
        where: { slug: request.params.slug },
        select: { id: true, nome: true },
      });

      const codigo = await emitirCodigo({
        finalidade: "senha_cliente",
        destino: destino.valor,
        barbeariaId: barbearia.id,
      });

      // O nome da barbearia na mensagem: sem ele, é um código solto no
      // WhatsApp, igual ao de um golpe pedindo "me passa o código".
      //
      // Só no corpo, e limpo: o destino é qualquer endereço digitado, e o
      // nome é texto livre de quem cadastrou a barbearia. No assunto ele
      // era a isca pronta ("Seu banco: confirme em …"), assinada pelo
      // BarChop (auditoria de 15/11, SEC-012).
      const nome = nomeParaEmail(barbearia.nome);
      await app.canal.enviar({
        para: destino.valor,
        assunto: "Seu código de acesso",
        texto:
          `${nome}: seu código de acesso é ${codigo}. ` +
          "Vale 10 minutos. Não passe este código pra ninguém. " +
          "Se não foi você que pediu, ignore esta mensagem.",
      });
      await contarEnvioNaoProvado(request.log);

      return reply.code(202).send({ enviado: true });
    }
  );

  app.post(
    "/barbearias/:slug/auth/cliente/senha",
    {
      schema: { params: paramsSlug, body: corpoSenha },
      preHandler: limites.senhaDoCliente,
    },
    async (request, reply) => {
      const { nome, senha, codigo } = request.body;
      const telefone = normalizarTelefoneObrigatorio(request.body.telefone);
      const provar = identidade(request.body);

      const barbearia = await prisma.barbearia.findUniqueOrThrow({
        where: { slug: request.params.slug },
        select: { id: true },
      });

      // O código antes de tudo: é a prova de posse do telefone (ou do
      // e-mail), e sem ela nada sobre o cadastro deve ser lido nem
      // respondido.
      const provado = await consumirCodigo(
        { finalidade: "senha_cliente", destino: provar.valor, barbeariaId: barbearia.id },
        codigo
      );
      if (!provado) {
        throw new ErroDeNegocio("código inválido ou vencido", "codigo_invalido");
      }

      const existente = await prisma.cliente.findUnique({
        where: ondeEstaOCliente(barbearia.id, provar),
      });

      // E-mail provado, sem cadastro com ele, e o telefone já é de outro
      // cadastro: recusa em vez de vincular. Vincular seria tomar a
      // conta — quem controla um e-mail qualquer e sabe o telefone de um
      // cliente do balcão herdaria o histórico dele. O caminho seguro é
      // a barbearia incluir o e-mail no cadastro, e aí o `existente`
      // acima acha. Dizer que o telefone tem cadastro, depois da prova
      // do e-mail, é o preço aceito disso.
      if (!existente && provar.tipo === "email") {
        const outro = await prisma.cliente.findUnique({
          where: ondeEstaOCliente(barbearia.id, { tipo: "telefone", valor: telefone }),
          select: { id: true, senhaHash: true, email: true },
        });
        // Juntar e recusar respondem igual pra qualquer motivo: dizer
        // por que não juntou ensinaria a contornar. A conferência e a
        // gravação na mesma transação: um horário que entre no meio
        // não escapa da conferência.
        const agendamentoDoToken = lerTokenDaConta(app, request.body.tokenDaConta);
        // O hash antes: é lento de propósito, e não deve segurar a
        // transação aberta.
        const hashDaJuncao = outro ? await gerarHashSenha(senha) : null;
        const juntado = outro && hashDaJuncao
          ? await prisma.$transaction(async (tx) => {
              if (!(await podeJuntar(tx, outro.id, provar.valor, agendamentoDoToken))) return null;
              return tx.cliente.update({
                where: { id: outro.id },
                // O nome do cadastro fica, como em todo cadastro que já
                // existe; o carimbo segue a regra da troca de senha.
                data: {
                  email: provar.valor,
                  senhaHash: hashDaJuncao,
                  senhaAlteradaEm: new Date(),
                },
              });
            })
          : null;
        if (juntado) {
          const token = assinarSessao(app, {
            tipo: "cliente",
            clienteId: juntado.id,
            barbeariaId: barbearia.id,
          });
          gravarSessao(request, reply, "cliente", token, request.params.slug);
          return reply.code(200).send({ token, cliente: serializarCliente(juntado) });
        }
        if (outro) {
          // Com o SMS ligado, dá pra provar o número em vez de pedir à
          // barbearia. Desligado, tudo responde como antes.
          if (!app.sms) throw telefoneJaCadastrado();
          const recusa = recusaDeJuntar(outro);
          if (recusa) throw recusa;
          if (!recebeSms(telefone)) throw telefoneJaCadastrado();
          return reply.code(202).send({
            telefoneAConfirmar: true,
            prova: assinarProvaDoEmail(app, {
              barbeariaId: barbearia.id,
              email: provar.valor,
              telefone,
            }),
          });
        }
      }

      const senhaHash = await gerarHashSenha(senha);

      // `nome` só entra na criação. Num cadastro que já existe, o nome
      // daqui é ignorado de propósito: mesma regra do `update: {}`
      // vazio do upsert público — quem digita o nome abreviado no
      // celular não renomeia o cadastro que o barbeiro ajustou. Com
      // senha ou sem, o cadastro existente recebe a senha nova: com o
      // telefone provado, é o dono definindo ou recuperando a dele.
      const cliente = existente
        ? await prisma.cliente.update({
            where: { id: existente.id },
            // O carimbo derruba as sessões abertas: o hook recusa token
            // emitido antes dele. Quem esqueceu a senha porque o celular
            // foi roubado não pode deixar o ladrão logado por 7 dias.
            data: { senhaHash, senhaAlteradaEm: new Date() },
          })
        : await prisma.cliente.create({
            data: {
              barbeariaId: barbearia.id,
              nome,
              telefone,
              email: provar.tipo === "email" ? provar.valor : null,
              senhaHash,
            },
          });

      const token = assinarSessao(app, {
        tipo: "cliente",
        clienteId: cliente.id,
        barbeariaId: barbearia.id,
      });
      gravarSessao(request, reply, "cliente", token, request.params.slug);

      return reply
        .code(existente ? 200 : 201)
        .send({ token, cliente: serializarCliente(cliente) });
    }
  );

  // Manda (e reenvia) o SMS pro telefone da prova — nunca pra um número
  // do corpo: só recebe quem passou pelo código do e-mail e digitou um
  // telefone que tem cadastro.
  app.post(
    "/barbearias/:slug/auth/cliente/telefone/codigo",
    {
      schema: { params: paramsSlug, body: corpoSmsDoCadastro },
      preHandler: limites.smsDoCliente,
    },
    async (request, reply) => {
      const barbearia = await prisma.barbearia.findUniqueOrThrow({
        where: { slug: request.params.slug },
        select: { id: true, nome: true },
      });
      const prova = lerProvaDoEmail(app, request.body.prova, barbearia.id);
      if (!prova) throw provaVencida();
      await cadastroParaJuntar(prova);

      const indisponivel = () =>
        new ErroDeNegocio("Não foi possível mandar o SMS agora.", "sms_indisponivel");
      if (!app.sms) throw indisponivel();
      const alvo = {
        telefone: prova.telefone,
        barbeariaId: barbearia.id,
        tetoDoDia: tetoDeSmsPorDia(),
      };
      if (!(await reservarSms(reply, alvo, request.log))) throw indisponivel();

      const codigo = await emitirCodigo({
        finalidade: "juntar_cadastro",
        destino: prova.telefone,
        barbeariaId: barbearia.id,
      });
      try {
        await app.sms.enviar(prova.telefone, textoDoCodigoPorSms(barbearia.nome, codigo));
      } catch (erro) {
        // Só a mensagem, que o emissor escreve sem número nem código.
        request.log.error(
          { motivo: erro instanceof Error ? erro.message : "desconhecido" },
          "o SMS do código não saiu"
        );
        throw indisponivel();
      }
      return reply.code(202).send({ enviado: true });
    }
  );

  // Com o e-mail (a prova) e o número (o código) provados, o cadastro
  // vira a conta, com histórico e plano.
  app.post(
    "/barbearias/:slug/auth/cliente/telefone/confirmar",
    {
      schema: { params: paramsSlug, body: corpoJuntar },
      preHandler: limites.juntarCadastro,
    },
    async (request, reply) => {
      const barbearia = await prisma.barbearia.findUniqueOrThrow({
        where: { slug: request.params.slug },
        select: { id: true },
      });
      const prova = lerProvaDoEmail(app, request.body.prova, barbearia.id);
      if (!prova) throw provaVencida();
      await gastarTentativaDaConta(reply, `juntar-cadastro:${barbearia.id}:${prova.telefone}`);

      // Fora de transação: o rollback devolveria a tentativa gasta.
      const provado = await consumirCodigo(
        { finalidade: "juntar_cadastro", destino: prova.telefone, barbeariaId: barbearia.id },
        request.body.codigo
      );
      if (!provado) throw new ErroDeNegocio("código inválido ou vencido", "codigo_invalido");

      const cadastro = await cadastroParaJuntar(prova);
      const senhaHash = await gerarHashSenha(request.body.senha);
      try {
        // O predicado decide a corrida com quem definiu senha ou e-mail
        // no meio: conta existente nunca é sobrescrita.
        const { count } = await prisma.cliente.updateMany({
          where: { id: cadastro.id, telefone: prova.telefone, senhaHash: null, email: null },
          data: { email: prova.email, senhaHash, senhaAlteradaEm: new Date() },
        });
        if (count !== 1) throw provaVencida();
      } catch (erro) {
        // O e-mail virou conta em outro cadastro enquanto o SMS chegava.
        if (sqlstate(erro) === "23505") throw provaVencida();
        throw erro;
      }

      const cliente = await prisma.cliente.findUniqueOrThrow({ where: { id: cadastro.id } });
      const token = assinarSessao(app, {
        tipo: "cliente",
        clienteId: cliente.id,
        barbeariaId: barbearia.id,
      });
      gravarSessao(request, reply, "cliente", token, request.params.slug);
      return reply.code(200).send({ token, cliente: serializarCliente(cliente) });
    }
  );

  app.post(
    "/barbearias/:slug/auth/cliente/login",
    // A chave por conta leva o slug junto: o mesmo telefone em duas
    // barbearias são duas contas, e uma não gasta o limite da outra.
    { schema: { params: paramsSlug, body: corpoLogin }, preHandler: limites.loginDoCliente },
    async (request, reply) => {
      const { senha } = request.body;
      // Mesma normalização da gravação. Sem ela, quem se cadastrou por
      // um formato não entraria digitando outro.
      const quem = identidade(request.body);

      const barbearia = await prisma.barbearia.findUniqueOrThrow({
        where: { slug: request.params.slug },
        select: { id: true },
      });

      const cliente = await prisma.cliente.findUnique({
        where: ondeEstaOCliente(barbearia.id, quem),
      });

      // Telefone inexistente e cadastro sem senha (walk-in feito pelo
      // barbeiro) são tratados como "sem conta pra entrar": mesma
      // resposta, mesmo custo de uma senha errada.
      const autorizado = cliente?.senhaHash ? cliente : null;

      // Resolver o hash pra conferir num valor só, e chamar
      // conferirSenha exatamente uma vez pra qualquer ramo, é o que
      // garante que os três casos custem o mesmo: pular o
      // conferirSenha quando não há cliente faria essa resposta voltar
      // muito mais rápido, porque o scrypt é lento de propósito, e o
      // relógio entregaria o que o corpo esconde. Mesmo raciocínio do
      // login do barbeiro, em routers/auth.ts.
      const hashParaConferir =
        autorizado?.senhaHash ?? (await obterHashDescartavel());
      const senhaConfere = await conferirSenha(senha, hashParaConferir);

      // `credenciais_invalidas`, o mesmo do login do barbeiro. Esta rota
      // respondia `nao_autenticado`, que é o código de PROBLEMA COM O
      // TOKEN — é nele que o tratador central normaliza todo 401 que
      // passa por ele (plugins/erros.ts). Usar o mesmo código pras duas
      // coisas apagava a diferença entre "sua senha está errada" e "seu
      // token expirou", que pedem reações opostas de quem consome: uma
      // é digitar de novo, a outra é entrar de novo.
      //
      // Isso já custou um bug: a tela do painel ramificava só em
      // `nao_autenticado`, e senha errada caía no aviso genérico.
      if (!autorizado || !senhaConfere) {
        return reply.code(401).send({ erro: "credenciais_invalidas" });
      }

      // A senha conferiu: se o hash guardado é do custo antigo, migra
      // agora (lib/senha.ts). As sessões abertas não caem.
      await regravarSeMaisFraco(
        hashParaConferir,
        senha,
        (senhaHash) => prisma.cliente.update({ where: { id: autorizado.id }, data: { senhaHash } }),
        request.log
      );

      const token = assinarSessao(app, {
        tipo: "cliente",
        clienteId: autorizado.id,
        barbeariaId: barbearia.id,
      });
      gravarSessao(request, reply, "cliente", token, request.params.slug);

      return reply.send({ token, cliente: serializarCliente(autorizado) });
    }
  );
}
