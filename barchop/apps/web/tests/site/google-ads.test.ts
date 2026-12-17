import { afterEach, describe, expect, it } from "vitest";
import {
  ID_DO_GOOGLE_ADS,
  ROTULO_DO_CADASTRO,
  carregarGoogleAds,
  registrarCadastroNoGoogleAds,
} from "../../src/site/googleAds";

// A tag do Google Ads (12/2026): carrega só depois do aceite no aviso de
// cookies, e o cadastro concluído vira a conversão da campanha.

type JanelaComTag = Window & { dataLayer?: unknown[][]; gtag?: (...args: unknown[]) => void };

function janela(): JanelaComTag {
  return window as JanelaComTag;
}

function scriptsDoGoogle() {
  return document.querySelectorAll('script[src^="https://www.googletagmanager.com/gtag/js"]');
}

afterEach(() => {
  for (const script of scriptsDoGoogle()) script.remove();
  delete janela().dataLayer;
  delete janela().gtag;
});

describe("tag do Google Ads", () => {
  it("põe o script da tag uma vez só e configura a conta", () => {
    carregarGoogleAds({ ativo: true });
    carregarGoogleAds({ ativo: true });

    const scripts = scriptsDoGoogle();
    expect(scripts).toHaveLength(1);
    expect(scripts[0]).toHaveAttribute("src", `https://www.googletagmanager.com/gtag/js?id=${ID_DO_GOOGLE_ADS}`);
    expect(scripts[0]).toHaveProperty("async", true);
    expect(janela().dataLayer).toContainEqual(expect.objectContaining({ 0: "config", 1: ID_DO_GOOGLE_ADS }));
  });

  it("fora da produção, não carrega nada", () => {
    carregarGoogleAds({ ativo: false });

    expect(scriptsDoGoogle()).toHaveLength(0);
    expect(janela().gtag).toBeUndefined();
  });

  it("o cadastro concluído vira conversão, com o rótulo da ação", () => {
    carregarGoogleAds({ ativo: true });

    registrarCadastroNoGoogleAds({ rotulo: "AbC123" });

    expect(janela().dataLayer).toContainEqual(
      expect.objectContaining({ 0: "event", 1: "conversion", 2: { send_to: `${ID_DO_GOOGLE_ADS}/AbC123` } })
    );
  });

  it("por padrão, manda pra ação Cadastro concluído", () => {
    carregarGoogleAds({ ativo: true });

    registrarCadastroNoGoogleAds();

    expect(ROTULO_DO_CADASTRO).toBe("Hf2MCIy-xM4dEI7C4K5F");
    expect(janela().dataLayer).toContainEqual(
      expect.objectContaining({ 2: { send_to: "AW-18620096782/Hf2MCIy-xM4dEI7C4K5F" } })
    );
  });

  it("sem a tag (recusou ou nunca escolheu), o cadastro não manda nada", () => {
    expect(() => registrarCadastroNoGoogleAds({ rotulo: "AbC123" })).not.toThrow();
    expect(janela().dataLayer).toBeUndefined();
  });

  it("sem rótulo configurado, não manda conversão", () => {
    carregarGoogleAds({ ativo: true });
    const antes = janela().dataLayer?.length;

    registrarCadastroNoGoogleAds({ rotulo: "" });

    expect(janela().dataLayer?.length).toBe(antes);
  });
});
