import { afterEach, describe, expect, it } from "vitest";
import {
  COOKIE_DO_CONSENTIMENTO,
  apagarCookiesDoGoogle,
  cookieDoConsentimento,
  dominioDoConsentimento,
  lerConsentimento,
} from "../../src/site/consentimento";

// O aviso de cookies (Google Ads, 12/2026): a escolha de quem visita
// mora num cookie do domínio inteiro, pra valer no site e no
// painel.<site>, onde fica o cadastro. Sem escolha, nada do Google
// carrega.

function apagarTudo() {
  for (const par of document.cookie.split(";")) {
    const nome = par.split("=")[0]?.trim();
    if (nome) document.cookie = `${nome}=; Max-Age=0; Path=/`;
  }
}

afterEach(apagarTudo);

describe("consentimento de cookies", () => {
  it("vale pro domínio do site e os subdomínios dele", () => {
    expect(dominioDoConsentimento("https://barchop.com.br")).toBe(".barchop.com.br");
  });

  it("sem o site configurado (desenvolvimento), fica no host da página", () => {
    expect(dominioDoConsentimento(undefined)).toBeUndefined();
  });

  it("lê o aceite e a recusa; qualquer outra coisa é sem escolha", () => {
    expect(lerConsentimento(`a=1; ${COOKIE_DO_CONSENTIMENTO}=aceito; b=2`)).toBe("aceito");
    expect(lerConsentimento(`${COOKIE_DO_CONSENTIMENTO}=recusado`)).toBe("recusado");
    expect(lerConsentimento(`${COOKIE_DO_CONSENTIMENTO}=talvez`)).toBeUndefined();
    expect(lerConsentimento("")).toBeUndefined();
  });

  it("guarda a escolha por 6 meses, no domínio do site e só por HTTPS", () => {
    const cookie = cookieDoConsentimento("aceito", "https://barchop.com.br");

    expect(cookie).toContain(`${COOKIE_DO_CONSENTIMENTO}=aceito`);
    expect(cookie).toContain("Domain=.barchop.com.br");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain(`Max-Age=${60 * 60 * 24 * 180}`);
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Secure");
  });

  it("no desenvolvimento, sem Domain e sem Secure (http://localhost)", () => {
    const cookie = cookieDoConsentimento("recusado", undefined);

    expect(cookie).toContain(`${COOKIE_DO_CONSENTIMENTO}=recusado`);
    expect(cookie).not.toContain("Domain=");
    expect(cookie).not.toContain("Secure");
  });

  it("recusar depois de aceitar apaga os cookies que o Google já gravou", () => {
    document.cookie = "_gcl_au=1.1.123; Path=/";
    document.cookie = "_gcl_aw=GCL.1.abc; Path=/";
    document.cookie = "outro=fica; Path=/";

    apagarCookiesDoGoogle(undefined);

    expect(document.cookie).not.toContain("_gcl_");
    expect(document.cookie).toContain("outro=fica");
  });
});
