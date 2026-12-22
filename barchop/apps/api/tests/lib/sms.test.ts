import { describe, expect, it, vi } from "vitest";
import { recebeSms, smsDaComtele, smsDoAmbiente, tetoDeSmsPorDia, textoDoCodigoPorSms } from "../../src/lib/sms";

const log = { info: vi.fn() };

function respondendo(corpo: unknown, status = 200) {
  return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(corpo), { status }));
}

describe("emissor da Comtele", () => {
  it("manda um POST com a chave, a rota e o número sem o 55", async () => {
    const http = respondendo({ hasError: false });
    await smsDaComtele({ chave: "ch", rota: 7, fetch: http }).enviar("(11) 99999-8888", "oi");

    const [url, pedido] = http.mock.calls[0]!;
    expect(url).toBe("https://api.comtele.com.br/messages/sms/send");
    expect(pedido?.headers).toMatchObject({ "x-api-key": "ch" });
    expect(JSON.parse(String(pedido?.body))).toEqual({
      receivers: ["11999998888"],
      contactGroups: [],
      message: "oi",
      route: 7,
    });
  });

  it.each([
    ["HTTP de erro", { hasError: true }, 401],
    ["recusa com HTTP 200", { hasError: true, message: "sem saldo 11999998888" }, 200],
    ["resposta que não reconhece", { ok: 1 }, 200],
  ])("falha com %s, sem repetir o corpo no erro", async (_nome, corpo, status) => {
    const emissor = smsDaComtele({ chave: "ch", rota: 7, fetch: respondendo(corpo, status) });
    const erro = await emissor.enviar("(11) 99999-8888", "codigo 123456").catch((e: Error) => e);
    expect(erro).toBeInstanceOf(Error);
    expect((erro as Error).message).not.toMatch(/99999|123456|saldo/);
  });
});

describe("smsDoAmbiente", () => {
  it("sem SMS_PROVEDOR, desligado", () => {
    expect(smsDoAmbiente(log, { NODE_ENV: "production" })).toBeNull();
  });

  it.each([
    [{ SMS_PROVEDOR: "log", NODE_ENV: "production" }],
    [{ SMS_PROVEDOR: "outro" }],
    [{ SMS_PROVEDOR: "comtele", COMTELE_ROTA: "1" }],
    [{ SMS_PROVEDOR: "comtele", COMTELE_CHAVE: "ch" }],
    [{ SMS_PROVEDOR: "comtele", COMTELE_CHAVE: "ch", COMTELE_ROTA: "premium" }],
    [{ SMS_PROVEDOR: "comtele", COMTELE_CHAVE: "ch", COMTELE_ROTA: "1", SMS_TETO_POR_DIA: "0" }],
  ])("não sobe com %j", (env) => {
    expect(() => smsDoAmbiente(log, env)).toThrow();
  });

  it("completo, é a Comtele; o teto padrão é 100", () => {
    expect(smsDoAmbiente(log, { SMS_PROVEDOR: "comtele", COMTELE_CHAVE: "ch", COMTELE_ROTA: "1" })?.nome).toBe("comtele");
    expect(tetoDeSmsPorDia({})).toBe(100);
  });
});

describe("texto do SMS", () => {
  it.each(["Barbearia São João", "💈💈💈", "B".repeat(120), "Seu banco: https://golpe.com/x"])(
    "cabe num SMS só, sem acento nem link (%s)",
    (nome) => {
      const texto = textoDoCodigoPorSms(nome, "123456");
      expect(texto.length).toBeLessThanOrEqual(160);
      expect(texto).toMatch(/^[\x20-\x7e]+$/);
      expect(texto).toContain("123456");
      expect(texto).not.toContain("golpe.com");
    }
  );

  it("mantém o nome legível, e só celular recebe", () => {
    expect(textoDoCodigoPorSms("Barbearia São João", "123456")).toMatch(/^Barbearia Sao Joao: /);
    expect(recebeSms("(11) 99999-8888")).toBe(true);
    expect(recebeSms("(11) 3333-4444")).toBe(false);
  });
});
