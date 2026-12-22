import { randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { prisma } from "@barchop/database";
import { buildApp } from "../../src/app";
import { assinarTokenDaConta } from "../../src/lib/conta-do-agendamento";
import { ErroHttp } from "../../src/lib/erro-http";
import type { IdentidadeDoGoogle } from "../../src/lib/google";
import {
  assinarEntrega,
  assinarEstado,
  assinarProvaDoGoogle,
  desafioDe,
  googleDoCliente,
  type GoogleDoCliente,
} from "../../src/lib/google-do-cliente";
import { smsDeMemoria, type SmsDeMemoria } from "../../src/lib/sms";
import { anonimizarCliente } from "../../src/lib/titular";
import type { App } from "../../src/tipos";
import { auth, criarBarbeariaComToken } from "../helpers/barbearia";

// O login com Google do cliente (ADR-0015), do botão à sessão.
const TELEFONE = "(11) 99999-8888";
const EMAIL = "joao@gmail.com";
const RETORNO = "/auth/google/cliente/retorno";

function googleFalso(quem: Partial<IdentidadeDoGoogle> = {}) {
  const real = googleDoCliente({ clienteId: "id-de-teste", segredo: "segredo", urlDaApi: "https://api.teste/" });
  const trocar = vi.fn<GoogleDoCliente["trocar"]>(async () => ({
    sub: "sub-joao",
    email: EMAIL,
    emailVerificado: true,
    nome: "João do Google",
    dominio: null,
    ...quem,
  }));
  return { enderecoDeEntrada: real.enderecoDeEntrada, trocar };
}

async function preparar(quem?: Partial<IdentidadeDoGoogle>, sms: SmsDeMemoria | null = null) {
  const google = googleFalso(quem);
  const app = buildApp({
    googleDoCliente: google,
    sms,
    ambiente: { ...process.env, URL_DAS_BARBEARIAS: "https://{slug}.teste" },
  });
  return { app, google, ...(await criarBarbeariaComToken(app, "um")) };
}

const novoVerificador = () => randomBytes(32).toString("base64url");

function iniciar(app: App, slug: string, desafio: string) {
  return app.inject({ method: "GET", url: `/barbearias/${slug}/auth/cliente/google/iniciar?desafio=${desafio}` });
}

function retorno(app: App, query: Record<string, string>) {
  return app.inject({ method: "GET", url: `${RETORNO}?${new URLSearchParams(query)}` });
}

function fragmento(resposta: { headers: Record<string, unknown> }) {
  return new URLSearchParams(new URL(String(resposta.headers.location)).hash.slice(1));
}

function post(app: App, slug: string, caminho: string, payload: object) {
  return app.inject({ method: "POST", url: `/barbearias/${slug}/auth/cliente/${caminho}`, payload });
}

// O caminho inteiro, como o navegador faz.
async function entrar(app: App, slug: string) {
  const verificador = novoVerificador();
  const ida = await iniciar(app, slug, desafioDe(verificador));
  const state = new URL(String(ida.headers.location)).searchParams.get("state")!;
  const volta = await retorno(app, { state, code: "codigo" });
  return post(app, slug, "google", { entrega: fragmento(volta).get("google"), verificador });
}

async function comProva(sms: SmsDeMemoria | null = null, cadastro?: object) {
  const tudo = await preparar({}, sms);
  const cliente = cadastro
    ? await prisma.cliente.create({
        data: { barbeariaId: tudo.barbeariaId, nome: "João", telefone: TELEFONE, ...cadastro },
      })
    : null;
  const resposta = await entrar(tudo.app, tudo.slug);
  expect(resposta.statusCode).toBe(202);
  return { ...tudo, cliente, prova: resposta.json().prova as string };
}

describe("a ida e a volta", () => {
  it("a ida leva ao Google, com o retorno do ambiente e um nonce", async () => {
    const { app, slug } = await preparar();
    const resposta = await iniciar(app, slug, desafioDe(novoVerificador()));
    expect(resposta.statusCode).toBe(302);
    const url = new URL(String(resposta.headers.location));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "id-de-teste",
      redirect_uri: `https://api.teste${RETORNO}`,
      response_type: "code",
      scope: "openid email profile",
      nonce: expect.stringMatching(/.{16,}/),
      state: expect.any(String),
    });
  });

  it("a volta confere o nonce da ida e entrega na página da barbearia", async () => {
    const { app, slug, google } = await preparar();
    const ida = new URL(String((await iniciar(app, slug, desafioDe(novoVerificador()))).headers.location));
    const volta = await retorno(app, { state: ida.searchParams.get("state")!, code: "abc", scope: "email", authuser: "0" });
    expect(google.trocar).toHaveBeenCalledWith("abc", ida.searchParams.get("nonce"));
    expect(volta.statusCode).toBe(302);
    expect(String(volta.headers.location)).toMatch(new RegExp(`^https://${slug}\\.teste/entrar#google=`));
    expect(volta.headers["cache-control"]).toBe("no-store");
    expect(volta.headers["set-cookie"]).toBeUndefined();
  });

  it("desistir, falhar e Google fora do ar voltam à página com o motivo", async () => {
    const { app, slug, google, barbeariaId } = await preparar();
    const state = assinarEstado(app, { barbeariaId, desafio: desafioDe(novoVerificador()), nonce: "n" });
    const motivo = async (query: Record<string, string>) => {
      const resposta = await retorno(app, { state, ...query });
      expect(String(resposta.headers.location)).toContain(`https://${slug}.teste/entrar#`);
      return fragmento(resposta).get("google_erro");
    };
    expect(await motivo({ error: "access_denied" })).toBe("cancelado");
    expect(await motivo({})).toBe("falhou");
    google.trocar.mockResolvedValueOnce(null);
    expect(await motivo({ code: "velho" })).toBe("falhou");
    google.trocar.mockRejectedValueOnce(new ErroHttp(503, "google_indisponivel", "x"));
    expect(await motivo({ code: "a" })).toBe("indisponivel");
    google.trocar.mockRejectedValueOnce(new Error("bug"));
    expect(await motivo({ code: "a" })).toBe("falhou");
  });

  it("e-mail que o Google não verificou não vira entrega", async () => {
    const { app, barbeariaId } = await preparar({ emailVerificado: false });
    const state = assinarEstado(app, { barbeariaId, desafio: desafioDe(novoVerificador()), nonce: "n" });
    expect(fragmento(await retorno(app, { state, code: "a" })).get("google_erro")).toBe("falhou");
  });

  it("estado vencido, de outro tipo ou lixo: não redireciona nem fala com o Google", async () => {
    const { app, google, barbeariaId, token } = await preparar();
    const vencido = assinarEstado(app, { barbeariaId, desafio: "d", nonce: "n" }, new Date(Date.now() - 3_600_000));
    for (const state of [vencido, token, "lixo"]) {
      const resposta = await retorno(app, { state, code: "a" });
      expect(resposta.statusCode).toBe(400);
      expect(resposta.headers.location).toBeUndefined();
    }
    expect(google.trocar).not.toHaveBeenCalled();
  });

  it("no limite, a pessoa volta à página em vez de ver um JSON", async () => {
    const { app, slug } = await preparar();
    const desafio = desafioDe(novoVerificador());
    let ultima = await iniciar(app, slug, desafio);
    for (let i = 0; i < 200 && String(ultima.headers.location).includes("google.com"); i++) {
      ultima = await iniciar(app, slug, desafio);
    }
    expect(fragmento(ultima).get("google_erro")).toBe("limite");
  });

  it("desligado: volta à página, sem quebrar", async () => {
    const app = buildApp({
      googleDoCliente: null,
      ambiente: { ...process.env, URL_DAS_BARBEARIAS: "https://{slug}.teste" },
    });
    const { slug } = await criarBarbeariaComToken(app, "um");
    expect(fragmento(await iniciar(app, slug, desafioDe(novoVerificador()))).get("google_erro")).toBe("indisponivel");
  });
});

describe("a entrega", () => {
  const dados = { sub: "sub-joao", email: EMAIL, nome: "João", confiavel: true };

  it("só vale com o verificador de quem começou, na barbearia dela e no prazo", async () => {
    const { app, slug, barbeariaId, token } = await preparar();
    const outra = await criarBarbeariaComToken(app, "dois");
    const verificador = novoVerificador();
    const desafio = desafioDe(verificador);
    const boa = assinarEntrega(app, { barbeariaId, desafio, ...dados });
    const vencida = assinarEntrega(app, { barbeariaId, desafio, ...dados }, new Date(Date.now() - 300_000));
    for (const [onde, entrega, chave] of [
      [slug, boa, novoVerificador()],
      [outra.slug, boa, verificador],
      [slug, vencida, verificador],
      [slug, token, verificador],
    ] as const) {
      const resposta = await post(app, onde, "google", { entrega, verificador: chave });
      expect(resposta.json().erro).toBe("google_vencido");
    }
    expect((await post(app, slug, "google", { entrega: boa, verificador })).statusCode).toBe(202);
  });

  it("nenhum dos bilhetes abre a conta nem o painel", async () => {
    const { app, barbeariaId } = await preparar();
    const bilhetes = [
      assinarEstado(app, { barbeariaId, desafio: "d", nonce: "n" }),
      assinarEntrega(app, { barbeariaId, desafio: "d", ...dados }),
      assinarProvaDoGoogle(app, { barbeariaId, sub: "s", email: EMAIL, nome: null }),
    ];
    for (const bilhete of bilhetes) {
      for (const url of ["/clientes/me/agendamentos", "/barbearias/me"]) {
        expect((await app.inject({ method: "GET", url, headers: auth(bilhete) })).statusCode).toBe(401);
      }
    }
  });
});

describe("a conta", () => {
  it("cria com o telefone, e da segunda vez entra direto", async () => {
    const { app, slug, prova } = await comProva();
    const criada = await post(app, slug, "google/telefone", { prova, telefone: "11999998888" });
    expect(criada.statusCode).toBe(201);
    expect(criada.json().cliente).toMatchObject({ nome: "João do Google", telefone: TELEFONE, email: EMAIL, temConta: true });
    expect(criada.body).not.toContain("sub-joao");
    const meus = await app.inject({ method: "GET", url: "/clientes/me/agendamentos", headers: auth(criada.json().token) });
    expect(meus.statusCode).toBe(200);

    const deNovo = await entrar(app, slug);
    expect(deNovo.statusCode).toBe(200);
    expect(deNovo.json().cliente.id).toBe(criada.json().cliente.id);
    // Toque repetido no botão do telefone: a mesma conta.
    const repetido = await post(app, slug, "google/telefone", { prova, telefone: "11999998888" });
    expect(repetido.json().cliente.id).toBe(criada.json().cliente.id);
  });

  it("liga à conta com senha do mesmo Gmail, e a senha e as sessões continuam", async () => {
    const { app, slug, barbeariaId } = await preparar();
    const conta = await prisma.cliente.create({
      data: { barbeariaId, nome: "João", telefone: TELEFONE, email: EMAIL, senhaHash: "hash-antigo" },
    });
    expect((await entrar(app, slug)).json().cliente.id).toBe(conta.id);
    expect(await prisma.cliente.findUniqueOrThrow({ where: { id: conta.id } })).toMatchObject({
      googleSub: "sub-joao", senhaHash: "hash-antigo", senhaAlteradaEm: null,
    });
  });

  it("cadastro em que a barbearia anotou o e-mail vira a conta", async () => {
    const { app, slug, barbeariaId } = await preparar();
    const cadastro = await prisma.cliente.create({
      data: { barbeariaId, nome: "João", telefone: TELEFONE, email: EMAIL },
    });
    const resposta = await entrar(app, slug);
    expect(resposta.statusCode).toBe(200);
    expect(resposta.json().cliente).toMatchObject({ id: cadastro.id, nome: "João", temConta: true });
  });

  it("e-mail de outro provedor não liga nem cria: segue pelo código", async () => {
    const { app, slug, barbeariaId } = await preparar({ email: "joao@provedor.com" });
    await prisma.cliente.create({
      data: { barbeariaId, nome: "João", telefone: TELEFONE, email: "joao@provedor.com", senhaHash: "x" },
    });
    const resposta = await entrar(app, slug);
    expect(resposta.statusCode).toBe(403);
    expect(resposta.json()).toMatchObject({ erro: "google_sem_prova_do_email", email: "joao@provedor.com" });
    expect(await prisma.cliente.count({ where: { googleSub: { not: null } } })).toBe(0);
  });

  it("conta já ligada a outro Google → 409", async () => {
    const { app, slug, barbeariaId } = await preparar();
    await prisma.cliente.create({
      data: { barbeariaId, nome: "João", telefone: TELEFONE, email: EMAIL, senhaHash: "x", googleSub: "outro" },
    });
    const resposta = await entrar(app, slug);
    expect(resposta.statusCode).toBe(409);
    expect(resposta.json().erro).toBe("google_de_outra_conta");
  });

  it("a mesma conta Google tem um cadastro em cada barbearia", async () => {
    const { app, slug, prova } = await comProva();
    const primeira = await post(app, slug, "google/telefone", { prova, telefone: TELEFONE });
    const outra = await criarBarbeariaComToken(app, "dois");
    const naOutra = await entrar(app, outra.slug);
    expect(naOutra.statusCode).toBe(202);
    const segunda = await post(app, outra.slug, "google/telefone", { prova: naOutra.json().prova, telefone: TELEFONE });
    expect(segunda.statusCode).toBe(201);
    expect(segunda.json().cliente.id).not.toBe(primeira.json().cliente.id);
    // A prova de uma não vale na outra.
    expect((await post(app, slug, "google/telefone", { prova: naOutra.json().prova, telefone: TELEFONE })).json().erro).toBe("google_vencido");
  });

  it("dois pedidos ao mesmo tempo criam uma conta só", async () => {
    const { app, slug, prova } = await comProva();
    const respostas = await Promise.all(
      [1, 2, 3].map(() => post(app, slug, "google/telefone", { prova, telefone: TELEFONE }))
    );
    expect(respostas.every((r) => r.statusCode < 500)).toBe(true);
    expect(await prisma.cliente.count()).toBe(1);
  });
});

describe("o telefone que já tem cadastro", () => {
  it("SMS desligado: pede ajuda à barbearia, e nada muda no cadastro", async () => {
    const { app, slug, prova, cliente } = await comProva(null, {});
    const resposta = await post(app, slug, "google/telefone", { prova, telefone: TELEFONE });
    expect(resposta.json().erro).toBe("telefone_ja_cadastrado");
    expect(await prisma.cliente.findUniqueOrThrow({ where: { id: cliente!.id } })).toMatchObject({
      googleSub: null, senhaHash: null, email: null,
    });
  });

  it("com o SMS, o cadastro vira a conta ligada ao Google, sem senha", async () => {
    const { app, slug, prova, cliente } = await comProva(smsDeMemoria(), {});
    const falta = await post(app, slug, "google/telefone", { prova, telefone: TELEFONE });
    expect(falta.statusCode).toBe(202);
    expect(falta.json().telefoneAConfirmar).toBe(true);
    const provaDoSms = falta.json().prova;
    await post(app, slug, "telefone/codigo", { prova: provaDoSms });
    const codigo = (app.sms as SmsDeMemoria).enviados.at(-1)!.texto.match(/\b\d{6}\b/)![0];
    const resposta = await post(app, slug, "telefone/confirmar", { prova: provaDoSms, codigo });
    expect(resposta.statusCode).toBe(200);
    expect(resposta.json().cliente).toMatchObject({ id: cliente!.id, nome: "João", temConta: true });
    expect((await entrar(app, slug)).json().cliente.id).toBe(cliente!.id);
  });

  // Quem acabou de marcar não recebe SMS (decisão do dono): o token da
  // tela de sucesso, ou o mesmo e-mail no horário, já provam.
  it.each([
    ["com o token do horário", null, true],
    ["com o horário marcado no mesmo Gmail", EMAIL, false],
    ["sem prova nenhuma", null, false],
  ])("horário da página %s", async (_nome, emailLembrete, comToken) => {
    const { app, slug, barbeiroId, barbeariaId, prova, cliente } = await comProva(smsDeMemoria(), {});
    const agendamento = await prisma.agendamento.create({
      data: {
        barbeariaId,
        barbeiroId,
        clienteId: cliente!.id,
        data: new Date("2030-01-10T00:00:00Z"),
        horaInicio: new Date("1970-01-01T10:00:00Z"),
        horaFim: new Date("1970-01-01T10:45:00Z"),
        origem: "cliente",
        emailLembrete,
      },
    });
    const resposta = await post(app, slug, "google/telefone", {
      prova,
      telefone: TELEFONE,
      ...(comToken ? { tokenDaConta: assinarTokenDaConta(app, agendamento.id) } : {}),
    });
    const provou = comToken || emailLembrete !== null;
    expect(resposta.statusCode).toBe(provou ? 200 : 202);
    expect((await prisma.cliente.findUniqueOrThrow({ where: { id: cliente!.id } })).googleSub).toBe(
      provou ? "sub-joao" : null
    );
    if (provou) expect(resposta.json().cliente.id).toBe(cliente!.id);
    expect((app.sms as SmsDeMemoria).enviados).toHaveLength(0);
  });

  it("número que já é de uma conta → telefone_com_conta", async () => {
    const { app, slug, prova } = await comProva(smsDeMemoria(), { senhaHash: "x" });
    expect((await post(app, slug, "google/telefone", { prova, telefone: TELEFONE })).json().erro).toBe("telefone_com_conta");
  });

  it("a mesma conta Google não testa números à vontade", async () => {
    const { app, slug, prova } = await comProva(null, {});
    const status: number[] = [];
    for (let i = 0; i < 11; i++) {
      status.push((await post(app, slug, "google/telefone", { prova, telefone: TELEFONE })).statusCode);
    }
    expect(status.at(-1)).toBe(429);
  });
});

describe("o Google desligado do cadastro", () => {
  async function comConta() {
    const tudo = await comProva();
    const criada = await post(tudo.app, tudo.slug, "google/telefone", { prova: tudo.prova, telefone: TELEFONE });
    return { ...tudo, id: criada.json().cliente.id as string };
  }

  it("o dono troca o e-mail: a conta Google de antes não entra mais", async () => {
    const { app, slug, token, id } = await comConta();
    const troca = await app.inject({
      method: "PATCH", url: `/clientes/${id}`, headers: auth(token), payload: { email: "outro@gmail.com" },
    });
    expect(troca.statusCode).toBe(200);
    expect((await entrar(app, slug)).statusCode).toBe(202);
  });

  it("salvar com o mesmo e-mail não desliga", async () => {
    const { app, slug, token, id } = await comConta();
    await app.inject({ method: "PATCH", url: `/clientes/${id}`, headers: auth(token), payload: { nome: "João S", email: EMAIL } });
    expect((await entrar(app, slug)).statusCode).toBe(200);
  });

  it("a exclusão a pedido do titular apaga a ligação", async () => {
    const { id } = await comConta();
    await anonimizarCliente(id);
    expect((await prisma.cliente.findUniqueOrThrow({ where: { id } })).googleSub).toBeNull();
  });
});
