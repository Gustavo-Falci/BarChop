import { readFileSync } from "node:fs";
import { join } from "node:path";
import { formatarReais, precoDoPlano } from "@barchop/formato";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TabelaDePrecos } from "../../src/site/TabelaDePrecos";

// O formatarReais separa "R$" do valor com espaço rígido (160), e o
// toHaveTextContent normaliza só o texto da página, não o esperado.
function reais(centavos: number): string {
  return formatarReais(centavos).replaceAll(String.fromCharCode(160), " ");
}

// A tabela dos três planos do site (Onda 2, PR 6 da cobrança). Os preços
// saem de planos.ts, como no painel e na Stripe: ninguém escreve um
// preço à mão. Os testes calculam o esperado pelo mesmo módulo.
function plano(nome: string) {
  return screen.getByRole("listitem", { name: nome });
}

describe("tabela de preços do site", () => {
  it("mostra os três planos, na ordem: Grátis, Essencial, Completo", () => {
    render(<TabelaDePrecos />);
    const nomes = within(screen.getByRole("list", { name: "Planos" }))
      .getAllByRole("heading", { level: 3 })
      .map((titulo) => titulo.textContent);
    expect(nomes).toEqual(["Grátis", "Essencial", "Completo"]);
  });

  it("em /precos (cartões) os convites ficam sem o efeito da home", () => {
    render(<TabelaDePrecos />);
    for (const convite of within(screen.getByRole("list", { name: "Planos" })).getAllByRole("link")) {
      expect(convite).not.toHaveAttribute("data-rotulo");
    }
  });

  it("o preço mensal de cada plano vem de planos.ts", () => {
    render(<TabelaDePrecos />);
    expect(plano("Grátis")).toHaveTextContent(reais(0));
    expect(plano("Essencial")).toHaveTextContent(reais(precoDoPlano("essencial", "mensal", 1)));
    expect(plano("Completo")).toHaveTextContent(reais(precoDoPlano("completo", "mensal", 1)));
  });

  it("os pagos dizem o anual, o extra por profissional e o limite", () => {
    render(<TabelaDePrecos />);
    const essencial = plano("Essencial");
    expect(essencial).toHaveTextContent(reais(precoDoPlano("essencial", "anual", 1)));
    expect(essencial).toHaveTextContent(`+ ${reais(1500)} por profissional a mais`);
    expect(essencial).toHaveTextContent("Até 2 profissionais");

    const completo = plano("Completo");
    expect(completo).toHaveTextContent(reais(precoDoPlano("completo", "anual", 1)));
    expect(completo).toHaveTextContent(`+ ${reais(2000)} por profissional a mais`);
    expect(completo).toHaveTextContent("Profissionais sem limite");

    expect(plano("Grátis")).toHaveTextContent("1 profissional");
  });

  // 12/12: o Caixa e os planos de assinatura já existem; só os
  // relatórios e o WhatsApp seguem em breve.
  it("o que ainda não existe aparece como em breve; Caixa e planos dos clientes, não", () => {
    render(<TabelaDePrecos />);
    const essencial = within(plano("Essencial")).getAllByRole("listitem").map((li) => li.textContent);
    expect(essencial).toContain("Caixa");
    expect(essencial).toContain("Relatórios (em breve)");
    const completo = within(plano("Completo")).getAllByRole("listitem").map((li) => li.textContent);
    expect(completo).toContain("Planos de assinatura para os seus clientes");
    expect(completo).toContain("Relatórios completos (em breve)");
    expect(completo).toContain("WhatsApp (em breve)");
    expect([...essencial, ...completo].filter((item) => /caixa|planos de assinatura/i.test(item ?? "") && /em breve/.test(item ?? ""))).toEqual([]);
  });

  it("todo plano leva ao cadastro, que começa com o teste de 14 dias", () => {
    render(<TabelaDePrecos />);
    for (const nome of ["Grátis", "Essencial", "Completo"]) {
      const convite = within(plano(nome)).getByRole("link", { name: /começar grátis|testar 14 dias/i });
      expect(convite).toHaveAttribute("href", "/painel/cadastro");
    }
  });

  it("o Grátis leva à página dele, /gratis", () => {
    render(<TabelaDePrecos />);
    expect(within(plano("Grátis")).getByRole("link", { name: "Saiba mais sobre o Grátis" })).toHaveAttribute(
      "href",
      "/gratis"
    );
  });

  // Home nova, marco 4: na home os planos ficam sem cartão (fio em cima,
  // como as outras seções); em /precos continuam os cartões.
  it("sem variante, os planos são cartões, como em /precos", () => {
    render(<TabelaDePrecos />);
    expect(screen.getByRole("list", { name: "Planos" })).toHaveAttribute("data-variante", "cartoes");
  });

  it("em linhas, os planos ficam sem borda, fundo e raio, só com o fio em cima", () => {
    render(<TabelaDePrecos variante="linhas" />);
    expect(screen.getByRole("list", { name: "Planos" })).toHaveAttribute("data-variante", "linhas");

    const css = readFileSync(join(__dirname, "../../src/site/TabelaDePrecos.module.css"), "utf8");
    const regra = css.match(/\.planos\[data-variante="linhas"\] \.plano\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(regra).toMatch(/border:\s*0/);
    expect(regra).toMatch(/border-top:/);
    expect(regra).toMatch(/background:\s*none/);
    expect(regra).toMatch(/border-radius:\s*0/);
  });
});
