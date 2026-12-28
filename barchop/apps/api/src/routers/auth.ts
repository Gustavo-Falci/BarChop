import { prisma } from "@barchop/database";
import { normalizarEmail, slugReservado } from "@barchop/formato";
import { fimDoTeste } from "../lib/assinatura";
import { consumirCodigo, emitirCodigo } from "../lib/codigos";
import { contar } from "../lib/contagem-do-site";
import { ErroDeNegocio } from "../lib/erro-negocio";
import { garantirSlugLivreNoSete } from "../lib/slug";
import type { LimitesDeAuth } from "../lib/limites";
import { PADRAO_EMAIL, PADRAO_SLUG } from "../lib/padroes";
import {
  conferirSenha,
  gerarHashSenha,
  obterHashDescartavel,
  regravarSeMaisFraco,
} from "../lib/senha";
import { apagarSessao, gravarSessao } from "../lib/sessao-por-cookie";
import { assinarSessao } from "../plugins/auth";
import type { App } from "../tipos";

const corpoSignup = {
  type: "object",
  required: ["barbearia", "barbeiro", "codigo"],
  additionalProperties: false,
  properties: {
    // O código que chegou no e-mail do dono (POST /auth/cadastro/codigo):
    // a barbearia só nasce com o e-mail provado (Onda 1, F3).
    codigo: { type: "string", pattern: "^[0-9]{6}$" },
    barbearia: {
      type: "object",
      required: ["nome", "slug"],
      additionalProperties: false,
      properties: {
        nome: { type: "string", minLength: 2, maxLength: 120 },
        // o slug forma o link público que o barbeiro manda no WhatsApp
        slug: { type: "string", pattern: PADRAO_SLUG },
      },
    },
    barbeiro: {
      type: "object",
      required: ["nome", "email", "senha"],
      additionalProperties: false,
      properties: {
        nome: { type: "string", minLength: 2, maxLength: 120 },
        email: { type: "string", pattern: PADRAO_EMAIL, maxLength: 160 },
        senha: { type: "string", minLength: 8, maxLength: 200 },
      },
    },
    // De onde o dono veio (home nova, marco 1): o link "Criar barbearia"
    // da home leva ?origem=home, e o cadastro conta à parte. Fechado: é
    // contagem, não rastreio.
    origem: { type: "string", enum: ["home"] },
  },
} as const;

export function registrarRotasAuth(app: App, limites: LimitesDeAuth): void {
  // O "Sair" do painel. O cookie é httpOnly: só a API consegue apagá-lo.
  // Sem exigir sessão, pra que um token já vencido também saia do
  // navegador; o pior que um site de fora consegue é deslogar alguém.
  app.post("/auth/sair", async (_request, reply) => {
    apagarSessao(reply, "painel");
    return reply.code(204).send();
  });

  app.post(
    "/auth/signup",
    { schema: { body: corpoSignup }, preHandler: limites.signupDoBarbeiro },
    async (request, reply) => {
      const { barbearia, barbeiro } = request.body;

      // Passa no pattern, mas é nome do próprio sistema: aceito, o link
      // público da barbearia ficaria sombreado por uma rota nossa. É
      // regra de domínio, não de formato — daí 422, e antes de gastar o
      // hash da senha.
      if (slugReservado(barbearia.slug)) {
        throw new ErroDeNegocio(
          "esse endereço é reservado pelo sistema",
          "slug_reservado"
        );
      }
      // `!`: o schema exige `email` como string obrigatória e não vazia
      // (PADRAO_EMAIL casa só com algo antes e depois do "@"), então
      // `normalizarEmail` nunca devolve null aqui — o `null` do retorno
      // existe pra chamador que aceita email ausente, como o de
      // clientes-me.ts.
      const email = normalizarEmail(barbeiro.email)!;
      const senhaHash = await gerarHashSenha(barbeiro.senha);

      // Transação: uma barbearia sem barbeiro seria inacessível pra
      // sempre, já que o login é por email de barbeiro.
      //
      // O código é consumido aqui dentro: um 409 do slug desfaz tudo e o
      // código volta a valer, pra o dono só trocar o link. Código que não
      // confere NÃO lança dentro da transação — devolve null, a transação
      // grava a tentativa gasta, e o erro sai depois.
      const criado = await prisma.$transaction(async (tx) => {
        const provado = await consumirCodigo(
          { finalidade: "cadastro_dono", destino: email, barbeariaId: null },
          request.body.codigo,
          new Date(),
          tx
        );
        if (!provado) return null;

        // O link é único pra sempre (F4): um nome que outra barbearia já
        // teve continua dela. Lança aqui dentro de propósito — o rollback
        // devolve o código, e o dono só escolhe outro link.
        await garantirSlugLivreNoSete(tx, barbearia.slug);

        // Convite nunca aceito não prende o e-mail de ninguém (auditoria
        // de 15/11, SEC-011): qualquer dono convidava o endereço de um
        // terceiro, e o terceiro não conseguia mais criar a própria
        // barbearia. Quem chegou aqui provou o e-mail: o convite perde o
        // endereço e o código dele deixa de valer. O membro convidado
        // continua na equipe de quem convidou — pode ter agenda marcada —
        // e o dono de lá convida de novo, com outro e-mail, se quiser.
        // Conta com senha não entra: o create de baixo bate no e-mail
        // único e vira 409.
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

        // Nasce com a assinatura em teste (Onda 2): 14 dias com tudo
        // liberado, sem cartão.
        const novaBarbearia = await tx.barbearia.create({
          data: {
            nome: barbearia.nome,
            slug: barbearia.slug,
            assinatura: { create: { testeTerminaEm: fimDoTeste(new Date()) } },
          },
        });

        const novoBarbeiro = await tx.barbeiro.create({
          data: {
            barbeariaId: novaBarbearia.id,
            nome: barbeiro.nome,
            email,
            senhaHash,
            // Quem cria a barbearia é o dono, e atende (default).
            papel: "dono",
          },
        });

        return { barbearia: novaBarbearia, barbeiro: novoBarbeiro };
      });

      if (!criado) {
        throw new ErroDeNegocio("código inválido ou vencido", "codigo_invalido");
      }

      // Depois do commit: só conta barbearia que nasceu. contar() não
      // lança — o cadastro já está feito e não volta atrás por causa disso.
      await contar("cadastro", { log: request.log });
      if (request.body.origem === "home") await contar("cadastro_da_home", { log: request.log });

      const token = assinarSessao(app, {
        tipo: "barbeiro",
        barbeiroId: criado.barbeiro.id,
        barbeariaId: criado.barbearia.id,
      });
      gravarSessao(request, reply, "painel", token);

      // Campos listados um a um, nunca spread do registro: é o que
      // garante que senhaHash não escape.
      return reply.code(201).send({
        token,
        barbeiro: {
          id: criado.barbeiro.id,
          nome: criado.barbeiro.nome,
          email: criado.barbeiro.email,
          papel: criado.barbeiro.papel,
        },
        barbearia: {
          id: criado.barbearia.id,
          nome: criado.barbearia.nome,
          slug: criado.barbearia.slug,
        },
      });
    }
  );

  const corpoLogin = {
    type: "object",
    required: ["email", "senha"],
    additionalProperties: false,
    properties: {
      email: { type: "string", pattern: PADRAO_EMAIL, maxLength: 160 },
      senha: { type: "string", minLength: 1, maxLength: 200 },
    },
  } as const;

  app.post(
    "/auth/login",
    // Dois contadores: um por e-mail, que é o alvo de quem adivinha
    // senha, e um por IP, que é a rede de arrasto. Ver lib/limites.ts.
    { schema: { body: corpoLogin }, preHandler: limites.loginDoBarbeiro },
    async (request, reply) => {
      const { email, senha } = request.body;

      const barbeiro = await prisma.barbeiro.findUnique({
        // `!`: mesmo motivo do signup — o schema exige email não vazio.
        where: { email: normalizarEmail(email)! },
        include: { barbearia: true },
      });

      // Email inexistente e senha errada dão exatamente a mesma
      // resposta — confirmar qual dos dois falhou entregaria quais
      // emails existem na plataforma.
      //
      // Responder igual não basta: se o email não existe e a gente
      // pulasse o conferirSenha, essa resposta voltaria muito mais
      // rápido que a de senha errada, porque o scrypt é lento de
      // propósito. O relógio entregaria o que o corpo esconde. Por
      // isso o caminho sem barbeiro confere contra um hash descartável
      // — o resultado é sempre falso, mas custa o mesmo.
      //
      // Barbeiro desativado é tratado como inexistente: mesma resposta,
      // mesmo custo. `ativo` existe no schema desde a migration inicial;
      // sem esta linha, desativar alguém no futuro não tiraria o acesso
      // dele, e a falha seria silenciosa — ninguém testa o login de uma
      // conta que acabou de ser desligada.
      //
      // Membro convidado que ainda não definiu a senha também: a conta
      // existe, mas não tem senha pra conferir. Cai no hash descartável,
      // com a mesma resposta e o mesmo custo — o login não diz quem foi
      // convidado.
      const autorizado = barbeiro?.ativo && barbeiro.senhaHash ? barbeiro : null;

      const hashParaConferir =
        autorizado?.senhaHash ?? (await obterHashDescartavel());
      const senhaConfere = await conferirSenha(senha, hashParaConferir);

      if (!autorizado || !senhaConfere) {
        return reply.code(401).send({ erro: "credenciais_invalidas" });
      }

      // A senha conferiu: se o hash guardado é do custo antigo, migra
      // agora (lib/senha.ts). As sessões abertas não caem.
      await regravarSeMaisFraco(
        hashParaConferir,
        senha,
        (senhaHash) => prisma.barbeiro.update({ where: { id: autorizado.id }, data: { senhaHash } }),
        request.log
      );

      const token = assinarSessao(app, {
        tipo: "barbeiro",
        barbeiroId: autorizado.id,
        barbeariaId: autorizado.barbeariaId,
      });
      gravarSessao(request, reply, "painel", token);

      return reply.code(200).send({
        token,
        barbeiro: {
          id: autorizado.id,
          nome: autorizado.nome,
          email: autorizado.email,
          papel: autorizado.papel,
        },
        barbearia: {
          id: autorizado.barbearia.id,
          nome: autorizado.barbearia.nome,
          slug: autorizado.barbearia.slug,
        },
      });
    }
  );

  const corpoCodigo = {
    type: "object",
    required: ["email"],
    additionalProperties: false,
    properties: {
      email: { type: "string", pattern: PADRAO_EMAIL, maxLength: 160 },
      // Só muda o texto do e-mail: o código é o mesmo (senha_barbeiro) e
      // vale pras mesmas rotas. Quem liga o Google ou aceita convite com
      // ele pode nunca ter tido senha.
      motivo: { type: "string", enum: ["senha", "google"] },
    },
  } as const;

  const corpoSenha = {
    type: "object",
    required: ["email", "codigo", "senha"],
    additionalProperties: false,
    properties: {
      email: { type: "string", pattern: PADRAO_EMAIL, maxLength: 160 },
      codigo: { type: "string", pattern: "^[0-9]{6}$" },
      senha: { type: "string", minLength: 8, maxLength: 200 },
    },
  } as const;

  // Esqueci a senha do barbeiro: o código vai pro e-mail da conta.
  //
  // A resposta é a mesma tendo ou não conta, e o custo também: o código
  // é emitido (e guardado) nos dois casos, e só o envio depende de a
  // conta existir. O envio não é aguardado — com o provedor real ele é
  // uma ida à rede, e esperar por ela só no caso "tem conta" deixaria o
  // relógio dizer o que o corpo esconde. Um código emitido pra e-mail
  // sem conta nunca chega a ninguém, e a confirmação recusa do mesmo
  // jeito.
  // O código do cadastro do dono. Responde igual com o e-mail livre ou
  // tomado: é o que fecha a sondagem que o 409 do signup permitia. Livre
  // (ou só convidado, sem ter aceitado) recebe o código; quem já tem
  // conta recebe um aviso pra entrar ou recuperar a senha — e o código
  // dele não sai do servidor, então nenhum código digitado cadastra de
  // novo um e-mail que já existe.
  app.post(
    "/auth/cadastro/codigo",
    { schema: { body: corpoCodigo }, preHandler: limites.codigoDoCadastro },
    async (request, reply) => {
      const email = normalizarEmail(request.body.email)!;

      const existente = await prisma.barbeiro.findUnique({
        where: { email },
        select: { senhaHash: true },
      });
      // Conta é quem já definiu a senha. Convite nunca aceito não é: o
      // dono do e-mail recebe o código e, provando o endereço, cria a
      // própria barbearia por cima do convite (ver o signup).
      const temConta = Boolean(existente?.senhaHash);

      // Emitido nos dois ramos, pra que os dois façam o mesmo trabalho no
      // banco e o relógio não diga qual foi (auditoria de 15/11,
      // SEC-021). O do e-mail com conta não vai pra ninguém, e não
      // cadastra nada mesmo que alguém o acerte: o e-mail é único.
      const codigo = await emitirCodigo({
        finalidade: "cadastro_dono",
        destino: email,
        barbeariaId: null,
      });

      const mensagem = temConta
        ? {
            para: email,
            assunto: "Você já tem uma conta no BarChop",
            texto:
              "Alguém tentou criar uma barbearia no BarChop com este e-mail, mas você já tem uma conta. " +
              "Entre pelo painel ou use \"Esqueci a senha\". Se não foi você, ignore este e-mail.",
          }
        : {
            para: email,
            assunto: "Seu código para criar a barbearia no BarChop",
            texto:
              `BarChop: seu código pra criar a barbearia é ${codigo}. ` +
              "Vale 10 minutos. Se não foi você que pediu, ignore este e-mail.",
          };

      // Sem esperar o envio: o tempo de resposta não pode dizer qual dos
      // dois e-mails saiu.
      void app.canal
        .enviar(mensagem)
        .catch((erro: unknown) =>
          request.log.error({ erro }, "falha ao enviar o e-mail do cadastro")
        );

      return reply.code(202).send({ enviado: true });
    }
  );

  app.post(
    "/auth/codigo",
    { schema: { body: corpoCodigo }, preHandler: limites.codigoDoBarbeiro },
    async (request, reply) => {
      // `!`: o schema exige e-mail não vazio, como no login.
      const email = normalizarEmail(request.body.email)!;

      const barbeiro = await prisma.barbeiro.findUnique({
        where: { email },
        select: { ativo: true },
      });

      const codigo = await emitirCodigo({
        finalidade: "senha_barbeiro",
        destino: email,
        barbeariaId: null,
      });

      if (barbeiro?.ativo) {
        const pelaContaGoogle = request.body.motivo === "google";
        void app.canal
          .enviar({
            para: email,
            assunto: pelaContaGoogle
              ? "Seu código para entrar com o Google no BarChop"
              : "Seu código para redefinir a senha do BarChop",
            texto:
              (pelaContaGoogle
                ? `BarChop: seu código pra entrar no painel com o Google é ${codigo}. `
                : `BarChop: seu código pra redefinir a senha do painel é ${codigo}. `) +
              "Vale 10 minutos. Se não foi você que pediu, ignore este e-mail.",
          })
          .catch((erro: unknown) =>
            request.log.error({ erro }, "falha ao enviar o código do barbeiro")
          );
      }

      return reply.code(202).send({ enviado: true });
    }
  );

  app.post(
    "/auth/senha",
    { schema: { body: corpoSenha }, preHandler: limites.senhaDoBarbeiro },
    async (request, reply) => {
      const { codigo, senha } = request.body;
      const email = normalizarEmail(request.body.email)!;

      // O código antes de tudo, como no do cliente: sem prova de posse
      // do e-mail, nada sobre a conta é lido nem respondido.
      const provado = await consumirCodigo(
        { finalidade: "senha_barbeiro", destino: email, barbeariaId: null },
        codigo
      );
      const barbeiro = provado
        ? await prisma.barbeiro.findUnique({ where: { email } })
        : null;

      // Conta inexistente ou desativada responde igual a código errado:
      // com código válido em mãos, só o dono da caixa chega até aqui.
      if (!barbeiro?.ativo) {
        throw new ErroDeNegocio("código inválido ou vencido", "codigo_invalido");
      }

      const atualizado = await prisma.barbeiro.update({
        where: { id: barbeiro.id },
        // O carimbo derruba as sessões abertas (plugins/auth.ts).
        data: {
          senhaHash: await gerarHashSenha(senha),
          senhaAlteradaEm: new Date(),
        },
        include: { barbearia: true },
      });

      const token = assinarSessao(app, {
        tipo: "barbeiro",
        barbeiroId: atualizado.id,
        barbeariaId: atualizado.barbeariaId,
      });
      gravarSessao(request, reply, "painel", token);

      // O mesmo formato do login: a tela grava a sessão do mesmo jeito.
      return reply.code(200).send({
        token,
        barbeiro: { id: atualizado.id, nome: atualizado.nome, email: atualizado.email },
        barbearia: {
          id: atualizado.barbearia.id,
          nome: atualizado.barbearia.nome,
          slug: atualizado.barbearia.slug,
        },
      });
    }
  );

  // O membro convidado pela equipe define a primeira senha e já entra.
  // Mesmo desenho do /auth/senha — código antes de tudo, toda falha com
  // a mesma resposta —, com uma guarda a mais: só vale pra quem ainda
  // não tem senha. O código do convite vive 7 dias; aceitar que ele
  // trocasse uma senha existente faria dele um esqueci-a-senha folgado.
  app.post(
    "/auth/convite/aceitar",
    { schema: { body: corpoSenha }, preHandler: limites.conviteDoBarbeiro },
    async (request, reply) => {
      const { codigo, senha } = request.body;
      const email = normalizarEmail(request.body.email)!;

      const provado = await consumirCodigo(
        { finalidade: "convite_profissional", destino: email, barbeariaId: null },
        codigo
      );
      const membro = provado
        ? await prisma.barbeiro.findUnique({ where: { email } })
        : null;

      if (!membro?.ativo || membro.senhaHash !== null) {
        throw new ErroDeNegocio("código inválido ou vencido", "codigo_invalido");
      }

      // `senhaHash: null` no where: dois aceites simultâneos com códigos
      // diferentes (o dono reenviou) não podem, os dois, definir a senha.
      const definido = await prisma.barbeiro.updateMany({
        where: { id: membro.id, senhaHash: null },
        data: { senhaHash: await gerarHashSenha(senha), senhaAlteradaEm: new Date() },
      });
      if (definido.count !== 1) {
        throw new ErroDeNegocio("código inválido ou vencido", "codigo_invalido");
      }

      const barbearia = await prisma.barbearia.findUniqueOrThrow({
        where: { id: membro.barbeariaId },
      });

      const token = assinarSessao(app, {
        tipo: "barbeiro",
        barbeiroId: membro.id,
        barbeariaId: membro.barbeariaId,
      });
      gravarSessao(request, reply, "painel", token);

      // O formato do login, com o papel: o painel decide o que mostrar
      // a partir dele desde a primeira tela.
      return reply.code(200).send({
        token,
        barbeiro: { id: membro.id, nome: membro.nome, email: membro.email, papel: membro.papel },
        barbearia: { id: barbearia.id, nome: barbearia.nome, slug: barbearia.slug },
      });
    }
  );
}
