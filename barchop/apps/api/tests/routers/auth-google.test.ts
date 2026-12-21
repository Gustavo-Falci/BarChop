import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@barchop/database";
import { buildApp } from "../../src/app";
import type { CanalDeMemoria } from "../../src/lib/canal";
import type { App } from "../../src/tipos";
import { auth, criarBarbeariaComToken } from "../helpers/barbearia";
import { googleDeTeste } from "../helpers/google";

// O login com Google do painel (plano login-com-google). As decisões do
// dono (21/12): entrar e criar; conta com senha liga sozinha só no Gmail
// e no Workspace; convidado entra direto; "criar" com e-mail que já tem
// conta entra nela.

function montar() {
  const google = googleDeTeste();
  const app = buildApp({ google: google.verificador });
  return { app, google };
}

function entrar(app: App, credencial: string) {
  return app.inject({ method: "POST", url: "/auth/google", payload: { credencial } });
}

function vincular(app: App, corpo: { credencial: string; senha?: string; codigo?: string }) {
  return app.inject({ method: "POST", url: "/auth/google/vincular", payload: corpo });
}

function criar(app: App, corpo: { credencial: string; slug?: string; nome?: string; origem?: string }) {
  return app.inject({
    method: "POST",
    url: "/auth/signup/google",
    payload: {
      credencial: corpo.credencial,
      barbearia: { nome: corpo.nome ?? "GR Barber", slug: corpo.slug ?? "gr-barber" },
      ...(corpo.origem ? { origem: corpo.origem } : {}),
    },
  });
}

// Uma conta de senha com o e-mail dado (o helper cadastra `${sufixo}@exemplo.com`).
async function contaComSenha(app: App, email: string, sufixo = "um") {
  const criada = await criarBarbeariaComToken(app, sufixo);
  await prisma.barbeiro.update({ where: { id: criada.barbeiroId }, data: { email } });
  return criada;
}

function codigoEnviadoPara(app: App, para: string): string {
  const mensagem = (app.canal as CanalDeMemoria).enviadas.filter((m) => m.para === para).at(-1);
  const codigo = mensagem?.texto.match(/\b\d{6}\b/)?.[0];
  if (!codigo) throw new Error(`nenhum código foi enviado pra ${para}`);
  return codigo;
}

describe("login com Google desligado (sem GOOGLE_CLIENT_ID)", () => {
  it("as três rotas respondem 503 google_indisponivel", async () => {
    const app = buildApp();
    for (const [url, payload] of [
      ["/auth/google", { credencial: "x" }],
      ["/auth/google/vincular", { credencial: "x", senha: "qualquer-1" }],
      ["/auth/signup/google", { credencial: "x", barbearia: { nome: "GR Barber", slug: "gr-barber" } }],
    ] as const) {
      const resposta = await app.inject({ method: "POST", url, payload });
      expect(resposta.statusCode, url).toBe(503);
      expect(resposta.json().erro, url).toBe("google_indisponivel");
    }
    await app.close();
  });
});

describe("POST /auth/google", () => {
  it("sem credencial → 400", async () => {
    const { app } = montar();
    const resposta = await app.inject({ method: "POST", url: "/auth/google", payload: {} });
    expect(resposta.statusCode).toBe(400);
    await app.close();
  });

  it("comprovante que não confere → 401 credenciais_invalidas", async () => {
    const { app } = montar();
    const resposta = await entrar(app, "comprovante-falso");
    expect(resposta.statusCode).toBe(401);
    expect(resposta.json()).toEqual({ erro: "credenciais_invalidas" });
    await app.close();
  });

  it("e-mail não verificado pelo Google → 401, mesmo com conta", async () => {
    const { app, google } = montar();
    await contaComSenha(app, "gu@gmail.com");
    const resposta = await entrar(app, google.emitir({ email: "gu@gmail.com", emailVerificado: false }));
    expect(resposta.statusCode).toBe(401);
    expect(resposta.json()).toEqual({ erro: "credenciais_invalidas" });
    await app.close();
  });

  it("sem conta no BarChop → 404 sem_conta, com o e-mail e o nome pra tela oferecer criar", async () => {
    const { app, google } = montar();
    const resposta = await entrar(app, google.emitir({ email: "Novo@Gmail.com", nome: "Novo Dono" }));
    expect(resposta.statusCode).toBe(404);
    expect(resposta.json()).toEqual({ erro: "sem_conta", email: "novo@gmail.com", nome: "Novo Dono" });
    await app.close();
  });

  it("conta de senha no Gmail: liga e entra, no formato do login", async () => {
    const { app, google } = montar();
    const conta = await contaComSenha(app, "gu@gmail.com");

    const resposta = await entrar(app, google.emitir({ email: "GU@gmail.com", sub: "sub-gu" }));

    expect(resposta.statusCode).toBe(200);
    const corpo = resposta.json();
    expect(corpo.token).toEqual(expect.any(String));
    expect(corpo.barbeiro).toEqual({ id: conta.barbeiroId, nome: "Barbeiro um", email: "gu@gmail.com", papel: "dono" });
    expect(corpo.barbearia).toMatchObject({ id: conta.barbeariaId, slug: conta.slug });
    expect(corpo).not.toHaveProperty("aviso");
    const me = await app.inject({ method: "GET", url: "/me", headers: auth(corpo.token) });
    expect(me.statusCode).toBe(200);

    const gravado = await prisma.barbeiro.findUniqueOrThrow({ where: { id: conta.barbeiroId } });
    expect(gravado.googleSub).toBe("sub-gu");
    await app.close();
  });

  it("a senha continua valendo depois de ligar o Google", async () => {
    const { app, google } = montar();
    await contaComSenha(app, "gu@gmail.com");
    await entrar(app, google.emitir({ email: "gu@gmail.com" }));
    const login = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "gu@gmail.com", senha: "senha-forte-123" },
    });
    expect(login.statusCode).toBe(200);
    await app.close();
  });

  it("depois de ligada, acha pela conta Google mesmo se o e-mail dela mudou", async () => {
    const { app, google } = montar();
    const conta = await contaComSenha(app, "gu@gmail.com");
    await entrar(app, google.emitir({ email: "gu@gmail.com", sub: "sub-gu" }));

    const resposta = await entrar(app, google.emitir({ email: "outro@gmail.com", sub: "sub-gu" }));

    expect(resposta.statusCode).toBe(200);
    expect(resposta.json().barbeiro.id).toBe(conta.barbeiroId);
    await app.close();
  });

  it("Workspace com hd do próprio domínio: liga sozinho", async () => {
    const { app, google } = montar();
    await contaComSenha(app, "gu@grbarber.com.br");
    const resposta = await entrar(app, google.emitir({ email: "gu@grbarber.com.br", dominio: "grbarber.com.br" }));
    expect(resposta.statusCode).toBe(200);
    await app.close();
  });

  it("e-mail de outro provedor com senha: 403 confirmar_vinculo, sem ligar", async () => {
    const { app, google } = montar();
    const conta = await contaComSenha(app, "gu@grbarber.com.br");

    const resposta = await entrar(app, google.emitir({ email: "gu@grbarber.com.br" }));

    expect(resposta.statusCode).toBe(403);
    expect(resposta.json()).toEqual({ erro: "confirmar_vinculo", email: "gu@grbarber.com.br", comSenha: true });
    expect(resposta.headers["set-cookie"]).toBeUndefined();
    const gravado = await prisma.barbeiro.findUniqueOrThrow({ where: { id: conta.barbeiroId } });
    expect(gravado.googleSub).toBeNull();
    await app.close();
  });

  it("hd de outro domínio não conta como Workspace do e-mail", async () => {
    const { app, google } = montar();
    await contaComSenha(app, "gu@grbarber.com.br");
    const resposta = await entrar(app, google.emitir({ email: "gu@grbarber.com.br", dominio: "outra.com.br" }));
    expect(resposta.statusCode).toBe(403);
    await app.close();
  });

  it("conta desativada → 401, como o login", async () => {
    const { app, google } = montar();
    const conta = await contaComSenha(app, "gu@gmail.com");
    await prisma.barbeiro.update({ where: { id: conta.barbeiroId }, data: { ativo: false } });
    const resposta = await entrar(app, google.emitir({ email: "gu@gmail.com" }));
    expect(resposta.statusCode).toBe(401);
    expect(resposta.json()).toEqual({ erro: "credenciais_invalidas" });
    await app.close();
  });

  it("conta já ligada a outra conta Google → 409 google_de_outra_conta", async () => {
    const { app, google } = montar();
    const conta = await contaComSenha(app, "gu@gmail.com");
    await prisma.barbeiro.update({ where: { id: conta.barbeiroId }, data: { googleSub: "sub-antigo" } });

    const resposta = await entrar(app, google.emitir({ email: "gu@gmail.com", sub: "sub-novo" }));

    expect(resposta.statusCode).toBe(409);
    expect(resposta.json().erro).toBe("google_de_outra_conta");
    const gravado = await prisma.barbeiro.findUniqueOrThrow({ where: { id: conta.barbeiroId } });
    expect(gravado.googleSub).toBe("sub-antigo");
    await app.close();
  });

  async function convidarAna(app: App, email: string) {
    const dono = await criarBarbeariaComToken(app);
    const convite = await app.inject({
      method: "POST",
      url: "/equipe",
      headers: auth(dono.token),
      payload: { nome: "Ana Souza", email, papel: "profissional" },
    });
    return { dono, anaId: convite.json().id as string };
  }

  it("convidado no Gmail: aceita o convite e entra, com aviso", async () => {
    const { app, google } = montar();
    const { dono, anaId } = await convidarAna(app, "ana@gmail.com");

    // Gmail: o Google prova a posse do e-mail do convite, como o código
    // provaria. Não há senha a confirmar.
    const resposta = await entrar(app, google.emitir({ email: "ana@gmail.com", sub: "sub-ana" }));

    expect(resposta.statusCode).toBe(200);
    expect(resposta.json()).toMatchObject({
      aviso: "convite_aceito",
      barbeiro: { id: anaId, papel: "profissional" },
      barbearia: { id: dono.barbeariaId },
    });
    const ana = await prisma.barbeiro.findUniqueOrThrow({ where: { id: anaId } });
    expect(ana.googleSub).toBe("sub-ana");
    // Com senhaHash, o resto do sistema a vê como conta ativa, e não
    // como convite pendente.
    expect(ana.senhaHash).not.toBeNull();
    const equipe = await app.inject({ method: "GET", url: "/equipe", headers: auth(dono.token) });
    const naEquipe = equipe.json().membros.find((m: { id: string }) => m.id === anaId);
    expect(naEquipe.convitePendente).toBe(false);

    // O código do convite deixa de valer.
    const aceitar = await app.inject({
      method: "POST",
      url: "/auth/convite/aceitar",
      payload: { email: "ana@gmail.com", codigo: codigoEnviadoPara(app, "ana@gmail.com"), senha: "senha-forte-123" },
    });
    expect(aceitar.statusCode).toBe(422);
    await app.close();
  });

  // Decisão do dono (21/12): fora do Gmail e do Workspace, um e-mail
  // reaproveitado (o da ex-funcionária) deixaria quem tem a conta Google
  // antiga entrar na equipe. Pede o código do e-mail uma vez.
  it("convidado fora do Gmail: 403 confirmar_vinculo sem senha, e o código do e-mail aceita", async () => {
    const { app, google } = montar();
    const { anaId } = await convidarAna(app, "ana@barbeariax.com.br");

    const primeira = await entrar(app, google.emitir({ email: "ana@barbeariax.com.br", sub: "sub-ana" }));

    expect(primeira.statusCode).toBe(403);
    expect(primeira.json()).toEqual({ erro: "confirmar_vinculo", email: "ana@barbeariax.com.br", comSenha: false });
    const antes = await prisma.barbeiro.findUniqueOrThrow({ where: { id: anaId } });
    expect(antes.googleSub).toBeNull();
    expect(antes.senhaHash).toBeNull();

    await app.inject({ method: "POST", url: "/auth/codigo", payload: { email: "ana@barbeariax.com.br", motivo: "google" } });
    const resposta = await vincular(app, {
      credencial: google.emitir({ email: "ana@barbeariax.com.br", sub: "sub-ana" }),
      codigo: codigoEnviadoPara(app, "ana@barbeariax.com.br"),
    });

    expect(resposta.statusCode).toBe(200);
    expect(resposta.json()).toMatchObject({ aviso: "convite_aceito", barbeiro: { id: anaId } });
    const depois = await prisma.barbeiro.findUniqueOrThrow({ where: { id: anaId } });
    expect(depois.googleSub).toBe("sub-ana");
    expect(depois.senhaHash).not.toBeNull();

    // Da próxima vez, o botão basta.
    const outra = await entrar(app, google.emitir({ email: "ana@barbeariax.com.br", sub: "sub-ana" }));
    expect(outra.statusCode).toBe(200);
    expect(outra.json()).not.toHaveProperty("aviso");
    await app.close();
  });

  it("convidado fora do Gmail não aceita pela senha (não tem)", async () => {
    const { app, google } = montar();
    await convidarAna(app, "ana@barbeariax.com.br");
    const resposta = await vincular(app, {
      credencial: google.emitir({ email: "ana@barbeariax.com.br" }),
      senha: "qualquer-senha-1",
    });
    expect(resposta.statusCode).toBe(401);
    await app.close();
  });

  it("e-mail com maiúsculas no Google acha a conta normalizada", async () => {
    const { app, google } = montar();
    await contaComSenha(app, "gu@gmail.com");
    const resposta = await entrar(app, google.emitir({ email: "  Gu@GMAIL.com " }));
    expect(resposta.statusCode).toBe(200);
    await app.close();
  });
});

describe("POST /auth/google/vincular", () => {
  it("com a senha certa: liga e entra", async () => {
    const { app, google } = montar();
    const conta = await contaComSenha(app, "gu@grbarber.com.br");

    const resposta = await vincular(app, {
      credencial: google.emitir({ email: "gu@grbarber.com.br", sub: "sub-gu" }),
      senha: "senha-forte-123",
    });

    expect(resposta.statusCode).toBe(200);
    expect(resposta.json().barbeiro).toMatchObject({ id: conta.barbeiroId, papel: "dono" });
    const gravado = await prisma.barbeiro.findUniqueOrThrow({ where: { id: conta.barbeiroId } });
    expect(gravado.googleSub).toBe("sub-gu");

    // Da próxima vez, o botão basta.
    const depois = await entrar(app, google.emitir({ email: "gu@grbarber.com.br", sub: "sub-gu" }));
    expect(depois.statusCode).toBe(200);
    await app.close();
  });

  it("senha errada → 401 credenciais_invalidas, sem ligar", async () => {
    const { app, google } = montar();
    const conta = await contaComSenha(app, "gu@grbarber.com.br");
    const resposta = await vincular(app, {
      credencial: google.emitir({ email: "gu@grbarber.com.br" }),
      senha: "senha-errada-123",
    });
    expect(resposta.statusCode).toBe(401);
    expect(resposta.json()).toEqual({ erro: "credenciais_invalidas" });
    const gravado = await prisma.barbeiro.findUniqueOrThrow({ where: { id: conta.barbeiroId } });
    expect(gravado.googleSub).toBeNull();
    await app.close();
  });

  it("com o código do e-mail (pedido com motivo google): liga e entra", async () => {
    const { app, google } = montar();
    await contaComSenha(app, "gu@grbarber.com.br");
    await app.inject({ method: "POST", url: "/auth/codigo", payload: { email: "gu@grbarber.com.br", motivo: "google" } });

    const resposta = await vincular(app, {
      credencial: google.emitir({ email: "gu@grbarber.com.br" }),
      codigo: codigoEnviadoPara(app, "gu@grbarber.com.br"),
    });

    expect(resposta.statusCode).toBe(200);
    await app.close();
  });

  it("código errado → 401", async () => {
    const { app, google } = montar();
    await contaComSenha(app, "gu@grbarber.com.br");
    const resposta = await vincular(app, { credencial: google.emitir({ email: "gu@grbarber.com.br" }), codigo: "000000" });
    expect(resposta.statusCode).toBe(401);
    await app.close();
  });

  it("sem senha nem código, ou com os dois → 400", async () => {
    const { app, google } = montar();
    const credencial = google.emitir({ email: "gu@grbarber.com.br" });
    expect((await vincular(app, { credencial })).statusCode).toBe(400);
    expect((await vincular(app, { credencial, senha: "senha-forte-123", codigo: "123456" })).statusCode).toBe(400);
    await app.close();
  });

  it("e-mail sem conta → 401, com a mesma resposta", async () => {
    const { app, google } = montar();
    const resposta = await vincular(app, { credencial: google.emitir({ email: "ninguem@x.com.br" }), senha: "senha-forte-123" });
    expect(resposta.statusCode).toBe(401);
    expect(resposta.json()).toEqual({ erro: "credenciais_invalidas" });
    await app.close();
  });

  it("comprovante que não confere → 401", async () => {
    const { app } = montar();
    const resposta = await vincular(app, { credencial: "falso", senha: "senha-forte-123" });
    expect(resposta.statusCode).toBe(401);
    await app.close();
  });

  it("chutar a senha bate no limite por conta (429)", async () => {
    const { app, google } = montar();
    await contaComSenha(app, "gu@grbarber.com.br");
    let ultima = 0;
    for (let i = 0; i < 11; i++) {
      ultima = (
        await vincular(app, { credencial: google.emitir({ email: "gu@grbarber.com.br" }), senha: `chute-${i}-abc` })
      ).statusCode;
    }
    expect(ultima).toBe(429);
    await app.close();
  });
});

describe("POST /auth/signup/google", () => {
  it("cria a barbearia e o dono com o nome do Google, sem senha nem código", async () => {
    const { app, google } = montar();

    const resposta = await criar(app, { credencial: google.emitir({ email: "novo@gmail.com", sub: "sub-novo", nome: "Gustavo Falci" }) });

    expect(resposta.statusCode).toBe(201);
    const corpo = resposta.json();
    expect(corpo.barbeiro).toMatchObject({ nome: "Gustavo Falci", email: "novo@gmail.com", papel: "dono" });
    expect(corpo.barbearia).toMatchObject({ nome: "GR Barber", slug: "gr-barber" });
    const dono = await prisma.barbeiro.findUniqueOrThrow({ where: { id: corpo.barbeiro.id } });
    expect(dono.googleSub).toBe("sub-novo");
    expect(dono.senhaHash).not.toBeNull();
    const assinatura = await prisma.assinatura.findUnique({ where: { barbeariaId: corpo.barbearia.id } });
    expect(assinatura?.testeTerminaEm).toBeTruthy();
    const me = await app.inject({ method: "GET", url: "/me", headers: auth(corpo.token) });
    expect(me.statusCode).toBe(200);
    await app.close();
  });

  it("sem nome no Google, usa o começo do e-mail", async () => {
    const { app, google } = montar();
    const resposta = await criar(app, { credencial: google.emitir({ email: "gustavo.gr@gmail.com", nome: null }) });
    expect(resposta.statusCode).toBe(201);
    expect(resposta.json().barbeiro.nome).toBe("gustavo.gr");
    await app.close();
  });

  it("conta criada pelo Google ganha senha pelo esqueci a senha", async () => {
    const { app, google } = montar();
    await criar(app, { credencial: google.emitir({ email: "novo@gmail.com" }) });
    await app.inject({ method: "POST", url: "/auth/codigo", payload: { email: "novo@gmail.com" } });
    const senha = await app.inject({
      method: "POST",
      url: "/auth/senha",
      payload: { email: "novo@gmail.com", codigo: codigoEnviadoPara(app, "novo@gmail.com"), senha: "minha-senha-123" },
    });
    expect(senha.statusCode).toBe(200);
    const login = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "novo@gmail.com", senha: "minha-senha-123" } });
    expect(login.statusCode).toBe(200);
    await app.close();
  });

  it("e-mail que já tem conta (Gmail): entra nela com aviso, sem barbearia nova", async () => {
    const { app, google } = montar();
    const conta = await contaComSenha(app, "gu@gmail.com");
    const antes = await prisma.barbearia.count();

    const resposta = await criar(app, { credencial: google.emitir({ email: "gu@gmail.com" }), slug: "outra-barbearia" });

    expect(resposta.statusCode).toBe(200);
    expect(resposta.json()).toMatchObject({ aviso: "ja_tinha_conta", barbeiro: { id: conta.barbeiroId } });
    expect(await prisma.barbearia.count()).toBe(antes);
    await app.close();
  });

  it("e-mail que já tem conta fora do Gmail: 403 confirmar_vinculo, sem criar", async () => {
    const { app, google } = montar();
    await contaComSenha(app, "gu@grbarber.com.br");
    const antes = await prisma.barbearia.count();
    const resposta = await criar(app, { credencial: google.emitir({ email: "gu@grbarber.com.br" }), slug: "outra-barbearia" });
    expect(resposta.statusCode).toBe(403);
    expect(resposta.json().erro).toBe("confirmar_vinculo");
    expect(await prisma.barbearia.count()).toBe(antes);
    await app.close();
  });

  it("convite pendente com o e-mail: cria a barbearia e solta o convite, como o signup", async () => {
    const { app, google } = montar();
    const dono = await criarBarbeariaComToken(app);
    const convite = await app.inject({
      method: "POST",
      url: "/equipe",
      headers: auth(dono.token),
      payload: { nome: "Ana Souza", email: "ana@gmail.com", papel: "profissional" },
    });

    const resposta = await criar(app, { credencial: google.emitir({ email: "ana@gmail.com" }), slug: "barbearia-da-ana" });

    expect(resposta.statusCode).toBe(201);
    expect(resposta.json().barbearia.slug).toBe("barbearia-da-ana");
    const convidada = await prisma.barbeiro.findUniqueOrThrow({ where: { id: convite.json().id } });
    expect(convidada.email).toBeNull();
    await app.close();
  });

  it("slug reservado → 422 sem criar", async () => {
    const { app, google } = montar();
    const resposta = await criar(app, { credencial: google.emitir({ email: "novo@gmail.com" }), slug: "painel" });
    expect(resposta.statusCode).toBe(422);
    expect(resposta.json().erro).toBe("slug_reservado");
    expect(await prisma.barbeiro.count({ where: { email: "novo@gmail.com" } })).toBe(0);
    await app.close();
  });

  it("slug já usado → 409 sem criar", async () => {
    const { app, google } = montar();
    await criarBarbeariaComToken(app);
    const resposta = await criar(app, { credencial: google.emitir({ email: "novo@gmail.com" }), slug: "barbearia-um" });
    expect(resposta.statusCode).toBe(409);
    expect(await prisma.barbeiro.count({ where: { email: "novo@gmail.com" } })).toBe(0);
    await app.close();
  });

  it("comprovante que não confere → 401 sem criar", async () => {
    const { app } = montar();
    const resposta = await criar(app, { credencial: "falso" });
    expect(resposta.statusCode).toBe(401);
    expect(await prisma.barbearia.count({ where: { slug: "gr-barber" } })).toBe(0);
    await app.close();
  });

  it("e-mail não verificado → 401 sem criar", async () => {
    const { app, google } = montar();
    const resposta = await criar(app, { credencial: google.emitir({ email: "novo@gmail.com", emailVerificado: false }) });
    expect(resposta.statusCode).toBe(401);
    await app.close();
  });

  it("vindo da home, conta o cadastro da home", async () => {
    const { app, google } = montar();
    await criar(app, { credencial: google.emitir({ email: "novo@gmail.com" }), origem: "home" });
    const linhas = await prisma.contagemDoSite.findMany();
    expect(Object.fromEntries(linhas.map((l) => [l.evento, l.total]))).toEqual({ cadastro: 1, cadastro_da_home: 1 });
    await app.close();
  });
});

// O motivo do desenho (o botão devolve o comprovante pra tela, que faz
// o POST): o pedido sai do painel com Origin, e a sessão vai no cookie
// httpOnly, como no login por senha (sessao-por-cookie.test.ts).
describe("login com Google: a sessão vai no cookie do painel", () => {
  const PAINEL = "https://painel.barchop.com.br";

  beforeEach(() => {
    vi.stubEnv("URL_DO_PAINEL", PAINEL);
    vi.stubEnv("URL_DAS_BARBEARIAS", "https://{slug}.barchop.com.br");
    vi.stubEnv("ORIGENS_PERMITIDAS", `${PAINEL},https://barchop.com.br,https://*.barchop.com.br`);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function cookieDoPainel(resposta: { headers: Record<string, unknown> }): string | undefined {
    const bruto = resposta.headers["set-cookie"];
    const lista = bruto === undefined ? [] : Array.isArray(bruto) ? bruto.map(String) : [String(bruto)];
    return lista.find((c) => c.startsWith("__Host-barchop_painel="));
  }

  function doPainel(app: App, url: string, payload: object) {
    return app.inject({ method: "POST", url, headers: { origin: PAINEL }, payload });
  }

  it("entrar põe o cookie httpOnly", async () => {
    const { app, google } = montar();
    await contaComSenha(app, "gu@gmail.com");
    const resposta = await doPainel(app, "/auth/google", { credencial: google.emitir({ email: "gu@gmail.com" }) });
    expect(resposta.statusCode).toBe(200);
    expect(cookieDoPainel(resposta)).toMatch(/HttpOnly/);
    await app.close();
  });

  it("criar a barbearia põe o cookie httpOnly", async () => {
    const { app, google } = montar();
    const resposta = await doPainel(app, "/auth/signup/google", {
      credencial: google.emitir({ email: "novo@gmail.com" }),
      barbearia: { nome: "GR Barber", slug: "gr-barber" },
    });
    expect(resposta.statusCode).toBe(201);
    expect(cookieDoPainel(resposta)).toMatch(/HttpOnly/);
    await app.close();
  });

  it("vincular põe o cookie httpOnly", async () => {
    const { app, google } = montar();
    await contaComSenha(app, "gu@grbarber.com.br");
    const resposta = await doPainel(app, "/auth/google/vincular", {
      credencial: google.emitir({ email: "gu@grbarber.com.br" }),
      senha: "senha-forte-123",
    });
    expect(resposta.statusCode).toBe(200);
    expect(cookieDoPainel(resposta)).toMatch(/HttpOnly/);
    await app.close();
  });

  it("confirmar_vinculo e sem_conta não põem cookie", async () => {
    const { app, google } = montar();
    await contaComSenha(app, "gu@grbarber.com.br");
    const confirmar = await doPainel(app, "/auth/google", { credencial: google.emitir({ email: "gu@grbarber.com.br" }) });
    const semConta = await doPainel(app, "/auth/google", { credencial: google.emitir({ email: "novo@gmail.com" }) });
    expect(confirmar.statusCode).toBe(403);
    expect(semConta.statusCode).toBe(404);
    expect(confirmar.headers["set-cookie"]).toBeUndefined();
    expect(semConta.headers["set-cookie"]).toBeUndefined();
    await app.close();
  });
});

describe("vincular: o orçamento por conta é o mesmo do login", () => {
  it("senhas chutadas no login gastam o vincular da mesma conta", async () => {
    const { app, google } = montar();
    await contaComSenha(app, "gu@grbarber.com.br");
    for (let i = 0; i < 10; i++) {
      await app.inject({ method: "POST", url: "/auth/login", payload: { email: "gu@grbarber.com.br", senha: `chute-${i}-abc` } });
    }
    const resposta = await vincular(app, { credencial: google.emitir({ email: "gu@grbarber.com.br" }), senha: "senha-forte-123" });
    expect(resposta.statusCode).toBe(429);
    await app.close();
  });
});
