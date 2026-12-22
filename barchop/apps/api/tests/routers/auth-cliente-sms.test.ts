import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@barchop/database";
import { buildApp } from "../../src/app";
import type { CanalDeMemoria } from "../../src/lib/canal";
import { emitirCodigo } from "../../src/lib/codigos";
import { assinarProvaDoEmail } from "../../src/lib/prova-do-email";
import { smsDeMemoria, type EmissorDeSms, type SmsDeMemoria } from "../../src/lib/sms";
import type { App } from "../../src/tipos";
import { auth, criarBarbeariaComToken } from "../helpers/barbearia";

// Criar conta com um número que já tem cadastro sem conta: o SMS prova
// que o número é da pessoa, e o cadastro vira a conta dela (ADR-0014).
const SENHA = "senha-forte-123";
const EMAIL = "joao@exemplo.com";
const TELEFONE = "(11) 99999-8888";

async function preparar(sms: EmissorDeSms | null = smsDeMemoria(), cadastro: object = {}) {
  const app = buildApp({ sms });
  const barbearia = await criarBarbeariaComToken(app, "um");
  // Cadastro do balcão: sem prova nenhuma pela página.
  const cliente = await prisma.cliente.create({
    data: { barbeariaId: barbearia.barbeariaId, nome: "João", telefone: TELEFONE, ...cadastro },
  });
  return { app, ...barbearia, cliente };
}

function post(app: App, slug: string, caminho: string, payload: object) {
  return app.inject({ method: "POST", url: `/barbearias/${slug}/auth/cliente/${caminho}`, payload });
}

async function criarConta(app: App, slug: string, telefone = TELEFONE, email = EMAIL) {
  await post(app, slug, "codigo", { email });
  const texto = (app.canal as CanalDeMemoria).enviadas.filter((m) => m.para === email).at(-1)!.texto;
  const codigo = texto.match(/\b\d{6}\b/)![0];
  return post(app, slug, "senha", { email, codigo, senha: SENHA, nome: "Outro nome", telefone });
}

async function comProva(sms?: EmissorDeSms, cadastro?: object) {
  const tudo = await preparar(sms, cadastro);
  const resposta = await criarConta(tudo.app, tudo.slug);
  expect(resposta.statusCode).toBe(202);
  return { ...tudo, prova: resposta.json().prova as string };
}

function codigoDoSms(app: App): string {
  return (app.sms as SmsDeMemoria).enviados.at(-1)!.texto.match(/\b\d{6}\b/)![0];
}

const outroCodigo = (codigo: string) => (codigo === "000000" ? "111111" : "000000");

describe("quando o SMS entra", () => {
  it("prova o número e o cadastro do balcão vira a conta, com o nome dele", async () => {
    const { app, slug, prova, cliente } = await comProva();
    // Só a prova: nada de sessão nem de dado do cadastro antes do SMS.
    expect((await post(app, slug, "telefone/codigo", { prova })).statusCode).toBe(202);
    expect((app.sms as SmsDeMemoria).enviados).toEqual([
      { telefone: TELEFONE, texto: expect.stringMatching(/\b\d{6}\b/) },
    ]);

    const resposta = await post(app, slug, "telefone/confirmar", { prova, codigo: codigoDoSms(app), senha: SENHA });

    expect(resposta.statusCode).toBe(200);
    expect(resposta.json().cliente).toMatchObject({ id: cliente.id, nome: "João" });
    const meus = await app.inject({
      method: "GET",
      url: "/clientes/me/agendamentos",
      headers: auth(resposta.json().token),
    });
    expect(meus.statusCode).toBe(200);
    expect((await post(app, slug, "login", { email: EMAIL, senha: SENHA })).statusCode).toBe(200);
  });

  it("desligado, a recusa é a de antes", async () => {
    const { app, slug } = await preparar(null);
    const resposta = await criarConta(app, slug);
    expect(resposta.statusCode).toBe(422);
    expect(resposta.json().erro).toBe("telefone_ja_cadastrado");
  });

  it.each([
    ["com senha", { senhaHash: "x" }, "telefone_com_conta"],
    ["com outro e-mail", { email: "outro@exemplo.com" }, "telefone_ja_cadastrado"],
  ])("cadastro %s não é juntado", async (_nome, cadastro, erro) => {
    const { app, slug } = await preparar(smsDeMemoria(), cadastro);
    expect((await criarConta(app, slug)).json().erro).toBe(erro);
  });

  it("telefone fixo segue pela barbearia", async () => {
    const { app, slug } = await preparar(smsDeMemoria(), { telefone: "(11) 3333-4444" });
    expect((await criarConta(app, slug, "(11) 3333-4444")).json().erro).toBe("telefone_ja_cadastrado");
  });
});

describe("o que a prova e o código não deixam", () => {
  it("o código do SMS não define senha pelo caminho do telefone", async () => {
    const { app, slug, prova, cliente } = await comProva();
    await post(app, slug, "telefone/codigo", { prova });
    const resposta = await post(app, slug, "senha", {
      telefone: TELEFONE, codigo: codigoDoSms(app), senha: SENHA, nome: "João",
    });
    expect(resposta.json().erro).toBe("codigo_invalido");
    expect((await prisma.cliente.findUniqueOrThrow({ where: { id: cliente.id } })).senhaHash).toBeNull();
  });

  it("recusa prova de outra barbearia, vencida, de outro tipo ou lixo", async () => {
    const { app, slug, barbeariaId, token, prova } = await comProva();
    const outra = await criarBarbeariaComToken(app, "dois");
    const vencida = assinarProvaDoEmail(app, { barbeariaId, email: EMAIL, telefone: TELEFONE }, new Date(Date.now() - 3_600_000));
    for (const [onde, qual] of [[outra.slug, prova], [slug, vencida], [slug, token], [slug, "lixo"]]) {
      for (const [caminho, extra] of [["telefone/codigo", {}], ["telefone/confirmar", { codigo: "123456", senha: SENHA }]] as const) {
        expect((await post(app, onde!, caminho, { prova: qual, ...extra })).json().erro).toBe("prova_vencida");
      }
    }
    expect((app.sms as SmsDeMemoria).enviados).toHaveLength(0);
  });

  it("sem senha, só quando a prova veio do Google", async () => {
    const { app, slug, prova } = await comProva();
    await post(app, slug, "telefone/codigo", { prova });
    const resposta = await post(app, slug, "telefone/confirmar", { prova, codigo: codigoDoSms(app) });
    expect(resposta.statusCode).toBe(400);
  });

  it("a prova não abre a conta nem o painel", async () => {
    const { app, prova } = await comProva();
    for (const url of ["/clientes/me/agendamentos", "/barbearias/me"]) {
      expect((await app.inject({ method: "GET", url, headers: auth(prova) })).statusCode).toBe(401);
    }
  });

  it("código errado gasta tentativa: na sexta, nem o certo vale", async () => {
    const { app, slug, prova } = await comProva();
    await post(app, slug, "telefone/codigo", { prova });
    const certo = codigoDoSms(app);
    for (let i = 0; i < 5; i++) {
      const errado = await post(app, slug, "telefone/confirmar", { prova, codigo: outroCodigo(certo), senha: SENHA });
      expect(errado.json().erro).toBe("codigo_invalido");
    }
    expect((await post(app, slug, "telefone/confirmar", { prova, codigo: certo, senha: SENHA })).json().erro).toBe("codigo_invalido");
  });

  it("cadastro que ganhou senha no meio não é sobrescrito", async () => {
    const { app, slug, prova, cliente } = await comProva();
    await post(app, slug, "telefone/codigo", { prova });
    await prisma.cliente.update({ where: { id: cliente.id }, data: { senhaHash: "de-outra-pessoa" } });

    const resposta = await post(app, slug, "telefone/confirmar", { prova, codigo: codigoDoSms(app), senha: SENHA });

    expect(resposta.json().erro).toBe("telefone_com_conta");
    expect((await prisma.cliente.findUniqueOrThrow({ where: { id: cliente.id } })).senhaHash).toBe("de-outra-pessoa");
    expect((await post(app, slug, "telefone/codigo", { prova })).json().erro).toBe("telefone_com_conta");
  });

  it("e-mail que virou conta em outro cadastro no meio: recomeça, sem 500", async () => {
    const { app, slug, prova, barbeariaId } = await comProva();
    await post(app, slug, "telefone/codigo", { prova });
    await prisma.cliente.create({ data: { barbeariaId, nome: "Outro", telefone: "(11) 98888-7777", email: EMAIL } });
    const resposta = await post(app, slug, "telefone/confirmar", { prova, codigo: codigoDoSms(app), senha: SENHA });
    expect(resposta.json().erro).toBe("prova_vencida");
  });
});

describe("o gasto", () => {
  afterEach(() => {
    delete process.env.SMS_TETO_POR_DIA;
  });

  it("o mesmo número recebe 3 em 15 minutos", async () => {
    const { app, slug, prova } = await comProva();
    for (let i = 0; i < 3; i++) await post(app, slug, "telefone/codigo", { prova });
    const quarto = await post(app, slug, "telefone/codigo", { prova });
    expect(quarto.statusCode).toBe(429);
    expect(quarto.headers["retry-after"]).toBeDefined();
    expect((app.sms as SmsDeMemoria).enviados).toHaveLength(3);
  });

  it("no teto do dia só o SMS para: o código por e-mail continua", async () => {
    process.env.SMS_TETO_POR_DIA = "1";
    const { app, slug, prova } = await comProva();
    expect((await post(app, slug, "telefone/codigo", { prova })).statusCode).toBe(202);
    expect((await post(app, slug, "telefone/codigo", { prova })).json().erro).toBe("sms_indisponivel");
    expect((app.sms as SmsDeMemoria).enviados).toHaveLength(1);
    expect((await post(app, slug, "codigo", { email: "outra@exemplo.com" })).statusCode).toBe(202);
  });

  it("envio que falha responde sms_indisponivel, não 500", async () => {
    const quebrado: EmissorDeSms = { nome: "x", enviar: async () => Promise.reject(new Error("Comtele respondeu 503")) };
    const { app, slug, prova } = await comProva(quebrado);
    const resposta = await post(app, slug, "telefone/codigo", { prova });
    expect(resposta.statusCode).toBe(422);
    expect(resposta.json().erro).toBe("sms_indisponivel");
  });

  it("código de acesso do telefone não confirma o cadastro", async () => {
    const { app, slug, prova, barbeariaId } = await comProva();
    const codigo = await emitirCodigo({ finalidade: "senha_cliente", destino: TELEFONE, barbeariaId });
    expect((await post(app, slug, "telefone/confirmar", { prova, codigo, senha: SENHA })).json().erro).toBe("codigo_invalido");
  });
});
