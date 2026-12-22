import { describe, expect, it, vi } from "vitest";
import { createLocalJWKSet, errors, exportJWK, generateKeyPair, SignJWT, type JWTPayload } from "jose";
import { emailConfiavel, googleDoAmbiente, verificadorDoGoogle } from "../../src/lib/google";

const CLIENTE = "barchop-teste.apps.googleusercontent.com";

// Um par de chaves feito na hora faz as vezes do Google: o verificador
// recebe a pública como se viesse dos certificados dele.
async function googleFalso() {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "chave-1", alg: "RS256" };
  const chaves = createLocalJWKSet({ keys: [jwk] });
  async function assinar(payload: JWTPayload, opcoes: { aud?: string; iss?: string; exp?: string | number; chave?: CryptoKey } = {}) {
    return new SignJWT({ email: "gu@gmail.com", email_verified: true, name: "Gustavo Falci", ...payload })
      .setProtectedHeader({ alg: "RS256", kid: "chave-1" })
      .setSubject("1234567890")
      .setAudience(opcoes.aud ?? CLIENTE)
      .setIssuer(opcoes.iss ?? "https://accounts.google.com")
      .setIssuedAt()
      .setExpirationTime(opcoes.exp ?? "1h")
      .sign(opcoes.chave ?? privateKey);
  }
  return { chaves, assinar };
}

describe("verificadorDoGoogle", () => {
  it("confere o comprovante e devolve a identidade", async () => {
    const google = await googleFalso();
    const verificador = verificadorDoGoogle(CLIENTE, google.chaves);

    const identidade = await verificador.conferir(await google.assinar({ hd: "GRBarber.com.br" }));

    expect(identidade).toEqual({
      sub: "1234567890",
      email: "gu@gmail.com",
      emailVerificado: true,
      nome: "Gustavo Falci",
      dominio: "grbarber.com.br",
    });
  });

  it("aceita o emissor sem https, que o Google também usa", async () => {
    const google = await googleFalso();
    const verificador = verificadorDoGoogle(CLIENTE, google.chaves);
    expect(await verificador.conferir(await google.assinar({}, { iss: "accounts.google.com" }))).not.toBeNull();
  });

  it("recusa comprovante emitido pra outro site (aud)", async () => {
    const google = await googleFalso();
    const verificador = verificadorDoGoogle(CLIENTE, google.chaves);
    expect(await verificador.conferir(await google.assinar({}, { aud: "outro.apps.googleusercontent.com" }))).toBeNull();
  });

  it("com nonce pedido, recusa o comprovante de outro pedido ou sem nonce", async () => {
    const google = await googleFalso();
    const verificador = verificadorDoGoogle(CLIENTE, google.chaves);
    expect(await verificador.conferir(await google.assinar({ nonce: "a" }), "a")).not.toBeNull();
    expect(await verificador.conferir(await google.assinar({ nonce: "b" }), "a")).toBeNull();
    expect(await verificador.conferir(await google.assinar({}), "a")).toBeNull();
  });

  it("recusa outro emissor", async () => {
    const google = await googleFalso();
    const verificador = verificadorDoGoogle(CLIENTE, google.chaves);
    expect(await verificador.conferir(await google.assinar({}, { iss: "https://falso.example.com" }))).toBeNull();
  });

  it("recusa comprovante vencido", async () => {
    const google = await googleFalso();
    const verificador = verificadorDoGoogle(CLIENTE, google.chaves);
    const vencido = Math.floor(Date.now() / 1000) - 120;
    expect(await verificador.conferir(await google.assinar({}, { exp: vencido }))).toBeNull();
  });

  it("recusa comprovante assinado com outra chave", async () => {
    const google = await googleFalso();
    const intruso = await generateKeyPair("RS256");
    const verificador = verificadorDoGoogle(CLIENTE, google.chaves);
    expect(await verificador.conferir(await google.assinar({}, { chave: intruso.privateKey }))).toBeNull();
  });

  it("recusa texto que não é JWT", async () => {
    const google = await googleFalso();
    const verificador = verificadorDoGoogle(CLIENTE, google.chaves);
    expect(await verificador.conferir("nao-e-um-jwt")).toBeNull();
  });

  it("recusa comprovante sem e-mail", async () => {
    const google = await googleFalso();
    const verificador = verificadorDoGoogle(CLIENTE, google.chaves);
    expect(await verificador.conferir(await google.assinar({ email: undefined }))).toBeNull();
  });

  it("lê email_verified em string, como contas antigas mandam", async () => {
    const google = await googleFalso();
    const verificador = verificadorDoGoogle(CLIENTE, google.chaves);
    const identidade = await verificador.conferir(await google.assinar({ email_verified: "true" }));
    expect(identidade?.emailVerificado).toBe(true);
  });

  it("e-mail não verificado chega como false", async () => {
    const google = await googleFalso();
    const verificador = verificadorDoGoogle(CLIENTE, google.chaves);
    const identidade = await verificador.conferir(await google.assinar({ email_verified: false }));
    expect(identidade?.emailVerificado).toBe(false);
  });
});

describe("verificadorDoGoogle sem caminho até o Google", () => {
  // A VM sem saída pro Google não pode parecer "credencial errada": vira
  // 503 e uma linha de erro no log.
  for (const [caso, falha] of [
    ["fetch sem rede", () => new TypeError("fetch failed")],
    ["tempo esgotado", () => new errors.JWKSTimeout()],
  ] as const) {
    it(`${caso} → 503 google_indisponivel, com log`, async () => {
      const google = await googleFalso();
      const log = { error: vi.fn() };
      const verificador = verificadorDoGoogle(
        CLIENTE,
        async () => {
          throw falha();
        },
        log
      );
      await expect(verificador.conferir(await google.assinar({}))).rejects.toMatchObject({
        status: 503,
        codigo: "google_indisponivel",
      });
      expect(log.error).toHaveBeenCalledOnce();
    });
  }

  it("chave que não está no conjunto (kid desconhecido) é recusa do comprovante, não 503", async () => {
    const google = await googleFalso();
    const outro = await googleFalso();
    const log = { error: vi.fn() };
    const verificador = verificadorDoGoogle(CLIENTE, outro.chaves, log);
    const token = await google.assinar({});
    // Mesmo kid, chave diferente: assinatura não confere.
    expect(await verificador.conferir(token)).toBeNull();
    expect(log.error).not.toHaveBeenCalled();
  });
});

describe("googleDoAmbiente", () => {
  it("sem GOOGLE_CLIENT_ID fica desligado", () => {
    expect(googleDoAmbiente({})).toBeNull();
    expect(googleDoAmbiente({ GOOGLE_CLIENT_ID: "  " })).toBeNull();
  });

  it("com GOOGLE_CLIENT_ID liga", () => {
    expect(googleDoAmbiente({ GOOGLE_CLIENT_ID: CLIENTE })).not.toBeNull();
  });
});

describe("emailConfiavel", () => {
  const base = { sub: "1", email: "", emailVerificado: true, nome: null, dominio: null };

  it("Gmail é confiável", () => {
    expect(emailConfiavel(base, "gu@gmail.com")).toBe(true);
    expect(emailConfiavel(base, "gu@googlemail.com")).toBe(true);
  });

  it("Workspace é confiável quando o hd é o domínio do e-mail", () => {
    expect(emailConfiavel({ ...base, dominio: "grbarber.com.br" }, "gu@grbarber.com.br")).toBe(true);
  });

  it("hd de outro domínio não é", () => {
    expect(emailConfiavel({ ...base, dominio: "outra.com.br" }, "gu@grbarber.com.br")).toBe(false);
  });

  it("e-mail de outro provedor, sem hd, não é", () => {
    expect(emailConfiavel(base, "gu@hotmail.com")).toBe(false);
  });

  it("não verificado nunca é, nem no Gmail", () => {
    expect(emailConfiavel({ ...base, emailVerificado: false }, "gu@gmail.com")).toBe(false);
  });
});
