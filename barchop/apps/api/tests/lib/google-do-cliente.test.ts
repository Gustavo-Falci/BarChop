import { afterEach, describe, expect, it, vi } from "vitest";
import {
  googleDoCliente,
  googleDoClienteDoAmbiente,
  ocultarRetornoDoGoogle,
} from "../../src/lib/google-do-cliente";

const CONFIG = { clienteId: "id", segredo: "segredo-do-google", urlDaApi: "https://api.teste" };

function responder(status: number, corpo: unknown) {
  const fetchFalso = vi.fn(async (_url: string, _opcoes: RequestInit) => new Response(JSON.stringify(corpo), { status }));
  vi.stubGlobal("fetch", fetchFalso);
  return fetchFalso;
}

afterEach(() => vi.unstubAllGlobals());

describe("a troca do código", () => {
  it("manda o segredo no corpo e confere o comprovante com o nonce", async () => {
    const fetchFalso = responder(200, { id_token: "comprovante" });
    const conferir = vi.fn(async () => null);
    await googleDoCliente(CONFIG, undefined, { conferir }).trocar("abc", "nonce-1");
    expect(conferir).toHaveBeenCalledWith("comprovante", "nonce-1");
    const [url, opcoes] = fetchFalso.mock.calls[0]!;
    expect(url).toBe("https://oauth2.googleapis.com/token");
    expect(Object.fromEntries(opcoes.body as URLSearchParams)).toEqual({
      code: "abc",
      client_id: "id",
      client_secret: "segredo-do-google",
      redirect_uri: "https://api.teste/auth/google/cliente/retorno",
      grant_type: "authorization_code",
    });
  });

  it("código velho ou repetido → null", async () => {
    responder(400, { error: "invalid_grant" });
    expect(await googleDoCliente(CONFIG).trocar("abc", "n")).toBeNull();
  });

  it("configuração errada ou rede fora → 503, com log sem o segredo nem o código", async () => {
    const log = { error: vi.fn() };
    responder(401, { error: "invalid_client" });
    await expect(googleDoCliente(CONFIG, log).trocar("abc-123", "n")).rejects.toMatchObject({ status: 503 });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    await expect(googleDoCliente(CONFIG, log).trocar("abc-123", "n")).rejects.toMatchObject({ status: 503 });
    expect(log.error).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(log.error.mock.calls)).not.toMatch(/segredo-do-google|abc-123/);
  });
});

it("só liga com o ID, o segredo e o endereço da API", () => {
  const tudo = { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "s", URL_DA_API: "https://api.teste" };
  expect(googleDoClienteDoAmbiente(tudo)).not.toBeNull();
  for (const falta of Object.keys(tudo)) {
    expect(googleDoClienteDoAmbiente({ ...tudo, [falta]: " " })).toBeNull();
  }
});

it("o log não leva o código nem o estado da volta", () => {
  expect(ocultarRetornoDoGoogle("/auth/google/cliente/retorno?state=a&code=b")).toBe("/auth/google/cliente/retorno?***");
  expect(ocultarRetornoDoGoogle("/barbearias/me?x=1")).toBe("/barbearias/me?x=1");
});
