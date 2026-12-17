import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AvisoDeCookies, BotaoDosCookies } from "../../src/site/AvisoDeCookies";
import { COOKIE_DO_CONSENTIMENTO } from "../../src/site/consentimento";

// O aviso de cookies (Google Ads, 12/2026): no site e no cadastro. Sem
// escolha, pergunta; aceitar carrega a tag; recusar não carrega nada. A
// escolha pode ser trocada pelo link "Cookies" do rodapé.

function apagarTudo() {
  for (const par of document.cookie.split(";")) {
    const nome = par.split("=")[0]?.trim();
    if (nome) document.cookie = `${nome}=; Max-Age=0; Path=/`;
  }
}

afterEach(apagarTudo);

function aviso() {
  return screen.queryByRole("region", { name: /cookies/i });
}

describe("AvisoDeCookies", () => {
  it("sem escolha, pergunta e não carrega nada", async () => {
    const carregar = vi.fn();
    render(<AvisoDeCookies carregar={carregar} recarregar={vi.fn()} />);

    expect(await screen.findByRole("region", { name: /cookies/i })).toHaveTextContent(/google ads/i);
    expect(screen.getByRole("link", { name: /saiba mais/i })).toHaveAttribute("href", "/privacidade#cookies");
    expect(carregar).not.toHaveBeenCalled();
  });

  it("aberto, reserva espaço no pé da página; fechado, devolve", async () => {
    render(<AvisoDeCookies carregar={vi.fn()} recarregar={vi.fn()} />);

    await screen.findByRole("region", { name: /cookies/i });
    expect(document.body.style.paddingBottom).not.toBe("");

    await userEvent.click(screen.getByRole("button", { name: /recusar/i }));
    expect(document.body.style.paddingBottom).toBe("");
  });

  it("aceitar guarda a escolha, carrega a tag e some", async () => {
    const carregar = vi.fn();
    render(<AvisoDeCookies carregar={carregar} recarregar={vi.fn()} />);

    await userEvent.click(await screen.findByRole("button", { name: /aceitar/i }));

    expect(document.cookie).toContain(`${COOKIE_DO_CONSENTIMENTO}=aceito`);
    expect(carregar).toHaveBeenCalledTimes(1);
    expect(aviso()).not.toBeInTheDocument();
  });

  it("recusar guarda a escolha, não carrega nada e some", async () => {
    const carregar = vi.fn();
    render(<AvisoDeCookies carregar={carregar} recarregar={vi.fn()} />);

    await userEvent.click(await screen.findByRole("button", { name: /recusar/i }));

    expect(document.cookie).toContain(`${COOKIE_DO_CONSENTIMENTO}=recusado`);
    expect(carregar).not.toHaveBeenCalled();
    expect(aviso()).not.toBeInTheDocument();
  });

  it("quem já aceitou não vê o aviso, e a tag carrega sozinha", async () => {
    document.cookie = `${COOKIE_DO_CONSENTIMENTO}=aceito; Path=/`;
    const carregar = vi.fn();
    render(<AvisoDeCookies carregar={carregar} recarregar={vi.fn()} />);

    await vi.waitFor(() => expect(carregar).toHaveBeenCalledTimes(1));
    expect(aviso()).not.toBeInTheDocument();
  });

  it("quem já recusou não vê o aviso nem carrega nada", async () => {
    document.cookie = `${COOKIE_DO_CONSENTIMENTO}=recusado; Path=/`;
    const carregar = vi.fn();
    render(<AvisoDeCookies carregar={carregar} recarregar={vi.fn()} />);

    await new Promise((pronto) => setTimeout(pronto, 20));
    expect(carregar).not.toHaveBeenCalled();
    expect(aviso()).not.toBeInTheDocument();
  });

  it("o link Cookies do rodapé reabre o aviso", async () => {
    document.cookie = `${COOKIE_DO_CONSENTIMENTO}=recusado; Path=/`;
    render(
      <>
        <AvisoDeCookies carregar={vi.fn()} recarregar={vi.fn()} />
        <BotaoDosCookies />
      </>
    );
    expect(aviso()).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /^cookies$/i }));

    expect(await screen.findByRole("region", { name: /cookies/i })).toBeInTheDocument();
  });

  it("recusar depois de ter aceitado recarrega a página, pra tag sair", async () => {
    document.cookie = `${COOKIE_DO_CONSENTIMENTO}=aceito; Path=/`;
    const recarregar = vi.fn();
    render(
      <>
        <AvisoDeCookies carregar={vi.fn()} recarregar={recarregar} />
        <BotaoDosCookies />
      </>
    );

    await userEvent.click(screen.getByRole("button", { name: /^cookies$/i }));
    await userEvent.click(await screen.findByRole("button", { name: /recusar/i }));

    expect(document.cookie).toContain(`${COOKIE_DO_CONSENTIMENTO}=recusado`);
    expect(recarregar).toHaveBeenCalledTimes(1);
  });

  it("aceitar de novo, com a tag já carregada, não recarrega", async () => {
    document.cookie = `${COOKIE_DO_CONSENTIMENTO}=aceito; Path=/`;
    const recarregar = vi.fn();
    render(
      <>
        <AvisoDeCookies carregar={vi.fn()} recarregar={recarregar} />
        <BotaoDosCookies />
      </>
    );

    await userEvent.click(screen.getByRole("button", { name: /^cookies$/i }));
    await act(() => userEvent.click(screen.getByRole("button", { name: /aceitar/i })));

    expect(recarregar).not.toHaveBeenCalled();
  });
});
