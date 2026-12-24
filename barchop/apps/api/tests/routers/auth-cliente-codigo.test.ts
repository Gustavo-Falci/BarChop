import { afterEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@barchop/database";
import { buildApp } from "../../src/app";
import type { CanalDeMemoria } from "../../src/lib/canal";
import { assinarProvaDoCodigo } from "../../src/lib/prova-do-email";
import { smsDeMemoria, type EmissorDeSms, type SmsDeMemoria } from "../../src/lib/sms";
import type { App } from "../../src/tipos";
import { auth, criarBarbeariaComToken } from "../helpers/barbearia";

// Entrar só com o código do e-mail, sem senha (ADR-0016): é a entrada de
// quem está no navegador do Instagram, onde o Google não abre.
const EMAIL = "joao@exemplo.com";
const TELEFONE = "(11) 99999-8888";
const SENHA = "senha-forte-123";

async function preparar(sms: EmissorDeSms | null = smsDeMemoria()) {
  const app = buildApp({ sms });
  return { app, ...(await criarBarbeariaComToken(app, "um")) };
}

function post(app: App, slug: string, caminho: string, payload: object) {
  return app.inject({ method: "POST", url: `/barbearias/${slug}/auth/cliente/${caminho}`, payload });
}

async function pedirCodigo(app: App, slug: string, email = EMAIL): Promise<string> {
  expect((await post(app, slug, "codigo", { email })).statusCode).toBe(202);
  const texto = (app.canal as CanalDeMemoria).enviadas.filter((m) => m.para === email).at(-1)!.texto;
  return texto.match(/\b\d{6}\b/)![0];
}

async function entrar(app: App, slug: string, email = EMAIL) {
  return post(app, slug, "entrar-com-codigo", { email, codigo: await pedirCodigo(app, slug, email.toLowerCase()) });
}

async function comProva(sms?: EmissorDeSms | null) {
  const tudo = await preparar(sms);
  const resposta = await entrar(tudo.app, tudo.slug);
  expect(resposta.statusCode).toBe(202);
  return { ...tudo, prova: resposta.json().prova as string };
}

const cadastrar = (app: App, slug: string, prova: string, extra: object = {}) =>
  post(app, slug, "entrar-com-codigo/cadastro", { prova, nome: "João Pedro", telefone: TELEFONE, ...extra });

const outroCodigo = (codigo: string) => (codigo === "000000" ? "111111" : "000000");

afterEach(() => {
  vi.useRealTimers();
});

describe("quem já tem cadastro", () => {
  it("entra na conta com senha, sem mexer na senha nem nas outras sessões", async () => {
    const { app, slug, barbeariaId } = await preparar();
    const codigo = await pedirCodigo(app, slug);
    const criada = await post(app, slug, "senha", { email: EMAIL, codigo, senha: SENHA, nome: "João", telefone: TELEFONE });
    const antes = await prisma.cliente.findUniqueOrThrow({ where: { id: criada.json().cliente.id } });

    const resposta = await entrar(app, slug, "Joao@Exemplo.com");

    expect(resposta.statusCode).toBe(200);
    expect(resposta.json().cliente.id).toBe(antes.id);
    const depois = await prisma.cliente.findUniqueOrThrow({ where: { id: antes.id } });
    expect(depois).toMatchObject({ barbeariaId, senhaHash: antes.senhaHash, senhaAlteradaEm: antes.senhaAlteradaEm });
    const sessaoAntiga = await app.inject({
      method: "GET", url: "/clientes/me/agendamentos", headers: auth(criada.json().token),
    });
    expect(sessaoAntiga.statusCode).toBe(200);
  });

  it("e-mail anotado pela barbearia vira conta, e o telefone fica protegido", async () => {
    const { app, slug, barbeariaId } = await preparar();
    const cliente = await prisma.cliente.create({
      data: { barbeariaId, nome: "João", telefone: TELEFONE, email: EMAIL },
    });
    const resposta = await entrar(app, slug);
    expect(resposta.statusCode).toBe(200);
    expect(resposta.json().cliente).toMatchObject({ id: cliente.id, nome: "João" });
    expect((await prisma.cliente.findUniqueOrThrow({ where: { id: cliente.id } })).senhaHash).not.toBeNull();
    const meus = await app.inject({
      method: "GET", url: "/clientes/me/agendamentos", headers: auth(resposta.json().token),
    });
    expect(meus.statusCode).toBe(200);
  });
});

describe("a primeira vez", () => {
  it("o código não basta: falta nome e telefone, e com eles a conta nasce", async () => {
    const { app, slug, prova } = await comProva();
    expect(await prisma.cliente.count()).toBe(0);

    const resposta = await cadastrar(app, slug, prova);

    expect(resposta.statusCode).toBe(201);
    expect(resposta.json().cliente).toMatchObject({ nome: "João Pedro", telefone: TELEFONE, email: EMAIL });
    expect((await entrar(app, slug)).json().cliente.id).toBe(resposta.json().cliente.id);
  });

  it("tocar duas vezes abre a mesma conta", async () => {
    const { app, slug, prova } = await comProva();
    const primeira = await cadastrar(app, slug, prova);
    const segunda = await cadastrar(app, slug, prova);
    expect(segunda.statusCode).toBe(200);
    expect(segunda.json().cliente.id).toBe(primeira.json().cliente.id);
  });

  it("número com histórico: o SMS confirma, sem pedir senha", async () => {
    const { app, slug, barbeariaId, prova } = await comProva();
    const balcao = await prisma.cliente.create({ data: { barbeariaId, nome: "João do balcão", telefone: TELEFONE } });

    const falta = await cadastrar(app, slug, prova);
    expect(falta.statusCode).toBe(202);
    expect(falta.json()).toEqual({ telefoneAConfirmar: true, prova: expect.any(String) });
    const doSms = falta.json().prova as string;
    await post(app, slug, "telefone/codigo", { prova: doSms });
    const codigo = (app.sms as SmsDeMemoria).enviados.at(-1)!.texto.match(/\b\d{6}\b/)![0];
    const resposta = await post(app, slug, "telefone/confirmar", { prova: doSms, codigo });

    expect(resposta.statusCode).toBe(200);
    expect(resposta.json().cliente).toMatchObject({ id: balcao.id, nome: "João do balcão" });
    expect((await prisma.cliente.findUniqueOrThrow({ where: { id: balcao.id } })).senhaHash).not.toBeNull();
  });

  it("número que é a conta de outra pessoa não é tomado", async () => {
    const { app, slug, barbeariaId, prova } = await comProva();
    const dono = await prisma.cliente.create({
      data: { barbeariaId, nome: "Outro", telefone: TELEFONE, email: "outro@exemplo.com", senhaHash: "x" },
    });
    expect((await cadastrar(app, slug, prova)).json().erro).toBe("telefone_com_conta");
    expect(await prisma.cliente.findUniqueOrThrow({ where: { id: dono.id } })).toMatchObject({
      email: "outro@exemplo.com", senhaHash: "x",
    });
  });
});

describe("o que o código e a prova não deixam", () => {
  it("código errado, usado, ou de outra barbearia não entra", async () => {
    const { app, slug } = await preparar();
    const outra = await criarBarbeariaComToken(app, "dois");
    const codigo = await pedirCodigo(app, slug);
    expect((await post(app, slug, "entrar-com-codigo", { email: EMAIL, codigo: outroCodigo(codigo) })).json().erro).toBe("codigo_invalido");
    expect((await post(app, outra.slug, "entrar-com-codigo", { email: EMAIL, codigo })).json().erro).toBe("codigo_invalido");
    expect((await post(app, slug, "entrar-com-codigo", { email: EMAIL, codigo })).statusCode).toBe(202);
    expect((await post(app, slug, "entrar-com-codigo", { email: EMAIL, codigo })).json().erro).toBe("codigo_invalido");
  });

  it("sem o código, ter ou não conta responde igual", async () => {
    const { app, slug, barbeariaId } = await preparar();
    await prisma.cliente.create({ data: { barbeariaId, nome: "João", telefone: TELEFONE, email: EMAIL, senhaHash: "x" } });
    const comConta = await post(app, slug, "entrar-com-codigo", { email: EMAIL, codigo: "123456" });
    const semConta = await post(app, slug, "entrar-com-codigo", { email: "nada@exemplo.com", codigo: "123456" });
    expect([comConta.statusCode, comConta.json()]).toEqual([semConta.statusCode, semConta.json()]);
  });

  it("recusa prova vencida, de outra barbearia, de outro tipo ou lixo", async () => {
    const { app, slug, barbeariaId, token, prova } = await comProva();
    const outra = await criarBarbeariaComToken(app, "dois");
    const vencida = assinarProvaDoCodigo(app, { barbeariaId, email: EMAIL }, new Date(Date.now() - 3_600_000));
    for (const [onde, qual] of [[outra.slug, prova], [slug, vencida], [slug, token], [slug, "lixo"]]) {
      expect((await cadastrar(app, onde!, qual!)).json().erro).toBe("prova_vencida");
    }
    // Nem serve no lugar da prova do SMS, que já leva o telefone.
    expect((await post(app, slug, "telefone/codigo", { prova })).json().erro).toBe("prova_vencida");
    expect((await app.inject({ method: "GET", url: "/clientes/me/agendamentos", headers: auth(prova) })).statusCode).toBe(401);
  });

  it("a prova não testa uma lista de telefones", async () => {
    const { app, slug, barbeariaId, prova } = await comProva(null);
    await prisma.cliente.create({ data: { barbeariaId, nome: "Outro", telefone: TELEFONE, senhaHash: "x" } });
    for (let i = 0; i < 10; i++) expect((await cadastrar(app, slug, prova)).statusCode).toBe(422);
    expect((await cadastrar(app, slug, prova)).statusCode).toBe(429);
  });
});

describe("a duração da sessão", () => {
  const dias = (token: string) => {
    const { iat, exp } = JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString());
    return (exp - iat) / 86_400;
  };

  it("a do cliente dura 90 dias; a do painel segue em 7", async () => {
    const { app, slug, prova, token } = await comProva();
    expect(dias((await cadastrar(app, slug, prova)).json().token)).toBe(90);
    expect(dias(token)).toBe(7);
  });
});
