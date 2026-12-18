import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// `next/font/local` só existe dentro do build do Next: o dublê devolve o
// `.variable`, que é o que o topo põe na seção.
vi.mock("next/font/local", () => ({
  default: ({ variable }: { variable: string }) => ({ variable }),
}));

import { TopoDaHome } from "../../src/site/TopoDaHome";

// Home nova, marco 2: o topo do protótipo, parado. Fundo escuro, "Bar"
// fino atrás da cadeira e "Chop" pesado na frente, a promessa como
// título, o status de exemplo, o apoio e os convites. Tudo no HTML do
// servidor: nada aqui depende de JavaScript.
function topo() {
  render(<TopoDaHome />);
  return screen.getByRole("region", { name: "Sua barbearia agenda sozinha." });
}

describe("topo da home", () => {
  it("o título é a promessa, e o nome gigante fica fora da leitura", () => {
    const secao = topo();
    expect(within(secao).getByRole("heading", { level: 1 }).textContent).toBe(
      "Sua barbearia agenda sozinha."
    );
    // "Bar" e "Chop" são desenho: o leitor de tela não soletra o nome.
    const nome = within(secao).getByText("Bar").parentElement!;
    expect(nome).toHaveAttribute("aria-hidden", "true");
    expect(nome).toHaveTextContent("BarChop");
  });

  it("serve de âncora pro cabeçalho da home", () => {
    expect(topo()).toHaveAttribute("id", "topo-da-home");
  });

  it("carrega os pesos leves da Clash só aqui, do pacote do repositório", () => {
    expect(topo()).toHaveClass("--fonte-display-leve");
    const fontes = join(__dirname, "../../../../font/ClashGrotesk_Complete/Fonts/WEB/fonts");
    expect(readFileSync(join(fontes, "ClashGrotesk-Extralight.woff2")).length).toBeGreaterThan(0);
    expect(readFileSync(join(fontes, "ClashGrotesk-Light.woff2")).length).toBeGreaterThan(0);
  });

  it("o convite leva ao cadastro marcado como vindo da home", () => {
    within(topo())
      .getAllByRole("link", { name: "Criar minha barbearia grátis" })
      .forEach((convite) => expect(convite).toHaveAttribute("href", "/painel/cadastro?origem=home"));
  });

  it("o segundo botão leva a como funciona, na própria home", () => {
    expect(within(topo()).getByRole("link", { name: "Ver como funciona" })).toHaveAttribute(
      "href",
      "#como-funciona"
    );
  });

  it("o status diz que é exemplo, com a conta pela hora de agora", () => {
    // A conta mora no statusDoTopo (status-do-topo.test.ts); aqui, só que
    // ele aparece e se diz exemplo.
    expect(topo()).toHaveTextContent(
      /Exemplo · (próximo horário livre \d{1,2}:\d{2}|abre (hoje|amanhã|na \S+) às \d{1,2}:\d{2})/
    );
  });

  it("promete o teste de 14 dias, sem cartão, e diz o que o produto é", () => {
    const secao = topo();
    expect(secao).toHaveTextContent(/14 dias com tudo liberado/);
    expect(secao).toHaveTextContent(/sem cartão/i);
    expect(secao).toHaveTextContent("Agenda online para barbearias");
    expect(secao).toHaveTextContent(/link da sua barbearia/);
  });

  it("a cadeira é imagem decorativa, pronta na primeira pintura", () => {
    const html = renderToString(<TopoDaHome />);
    const secao = topo();
    // alt vazio: some da árvore de acessibilidade.
    const imagem = secao.querySelector("picture img")!;
    expect(imagem).toHaveAttribute("alt", "");
    expect(imagem).toHaveAttribute("src", "/assets/home/cadeira-1280.webp");
    // Largura e altura reservam o lugar (sem pulo de layout).
    expect(imagem).toHaveAttribute("width");
    expect(imagem).toHaveAttribute("height");
    expect(html).toMatch(/fetchPriority="high"|fetchpriority="high"/);
    // AVIF e WebP, e o recorte do celular até 760px.
    const fontes = [...secao.querySelectorAll("picture source")];
    expect(fontes.map((f) => f.getAttribute("type"))).toEqual([
      "image/avif",
      "image/webp",
      "image/avif",
      "image/webp",
    ]);
    expect(fontes[0]).toHaveAttribute("media", "(max-width: 760px)");
    expect(fontes[0].getAttribute("srcset")).toContain("/assets/home/cadeira-celular-640.avif 640w");
    // Marco 6: um degrau no meio. O celular médio (DPR ~1,75, 52vh ≈ 430 px)
    // pedia ~750 px e levava a de 1280 (42 kB); a de 960 basta.
    expect(fontes[0].getAttribute("srcset")).toContain("/assets/home/cadeira-celular-960.avif 960w");
    expect(fontes[1].getAttribute("srcset")).toContain("/assets/home/cadeira-celular-960.webp 960w");
    expect(fontes[2].getAttribute("srcset")).toContain("/assets/home/cadeira-2200.avif 2200w");
  });

  // O jsdom não faz layout: os testes de CSS leem as regras.
  const css = () =>
    readFileSync(join(__dirname, "../../src/site/TopoDaHome.module.css"), "utf8").replace(
      /\r\n/g,
      "\n"
    );

  it("no celular baixo, o apoio e a nota saem pra não cobrir o Chop", () => {
    expect(css()).toMatch(
      /@media \(max-width: 760px\) and \(max-height: 760px\)\s*\{[^}]*\.apoio[^{]*\.nota[^{]*\{[^}]*display:\s*none/
    );
  });

  it("com reduzir movimento, o ponto do status para", () => {
    expect(css()).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.ponto\s*\{[^}]*animation:\s*none/
    );
  });

  // O foco de um clique (num convite, ou no "Pular", que leva o foco pra
  // promessa) ficava no topo e prendia a interface na tela durante a névoa.
  it("a interface fica na rolagem só pro foco do teclado, não pro de um clique", () => {
    expect(css()).toMatch(/\.topo:has\(:focus-visible\) \.base\s*\{[^}]*opacity:\s*1/);
    expect(css()).not.toMatch(/\.topo:focus-within/);
  });

  it("ocupa a tela inteira, medida pela tela com as barras do navegador", () => {
    expect(css()).toMatch(/\.topo\s*\{[^}]*height:\s*100svh/);
  });

  // Marco 3: a cadeira 3D por cima da imagem, presa na rolagem.
  it("o topo mora num trilho, e a cadeira 3D fica junto da imagem parada", () => {
    const secao = topo();
    expect(secao).toHaveAttribute("data-topo");
    expect(secao.parentElement).toHaveAttribute("data-trilho");
    // A imagem continua no HTML do servidor; o canvas entra ao lado dela.
    expect(secao.querySelector("picture img")).not.toBeNull();
    expect(secao.querySelector("canvas")).toHaveAttribute("aria-hidden", "true");
  });

  it("sem o 3D o trilho tem a altura do topo; com ele, alonga e prende o topo", () => {
    expect(css()).toMatch(/\.topo\s*\{[^}]*position:\s*sticky[^}]*top:\s*0/);
    expect(css()).toMatch(/\.trilho\[data-vivo\]\s*\{[^}]*height:\s*calc\(100svh \+ 135svh\)/);
    expect(css()).toMatch(
      /@media \(max-width: 760px\)\s*\{[\s\S]*?\.trilho\[data-vivo\]\s*\{[^}]*height:\s*calc\(100svh \+ 120svh\)/
    );
  });

  it("com o 3D vivo, as seções de baixo sobem por cima do fim da névoa", () => {
    // O último quarto do trilho (a partir de 0,75 da rolagem) as seções
    // já entram por cima do topo ainda preso, em vez de esperar ele soltar.
    expect(css()).toMatch(/\.trilho\[data-vivo\]\s*\{[^}]*margin-bottom:\s*-34svh/);
    expect(css()).toMatch(
      /@media \(max-width: 760px\)\s*\{[\s\S]*?\.trilho\[data-vivo\]\s*\{[^}]*margin-bottom:\s*-30svh/
    );
    expect(css()).toMatch(/\.trilho\[data-vivo\]\s*~\s*\*\s*\{[^}]*position:\s*relative;[^}]*z-index:\s*1/);
  });

  it("com o 3D vivo, o canvas aparece e a imagem sai", () => {
    expect(css()).toMatch(/\.gl\s*\{[^}]*opacity:\s*0/);
    expect(css()).toMatch(/\.topo\[data-vivo\]\s+\.gl\s*\{[^}]*opacity:\s*var\(--canvas,\s*1\)/);
    expect(css()).toMatch(/\.topo\[data-vivo\]\s+\.cadeira\s+img\s*\{[^}]*opacity:\s*0/);
  });

  it("a rolagem mexe no topo só por variáveis, com o repouso de padrão", () => {
    const regras = css();
    // A camada escura some e deixa o papel do site.
    expect(regras).toMatch(/\.fundo\s*\{[^}]*opacity:\s*var\(--escuro,\s*1\)/);
    expect(regras).toMatch(/\.foco\s*\{[^}]*opacity:\s*var\(--foco,\s*1\)/);
    expect(regras).toMatch(/\.grade\s*\{[^}]*opacity:\s*calc\(0\.14 \* var\(--grade,\s*1\)\)/);
    expect(regras).toMatch(/\.metade\s*\{[^}]*opacity:\s*var\(--nome,\s*1\)/);
    expect(regras).toMatch(/\.bar\s*\{[^}]*translate:[^;]*var\(--afastamento,\s*0\)/);
    expect(regras).toMatch(/\.chop\s*\{[^}]*translate:[^;]*var\(--afastamento,\s*0\)/);
    // A interface sai de uma vez quando a rolagem começa.
    expect(regras).toMatch(/\.topo\[data-ui="fora"\]\s+\.promessa[^{]*\{[^}]*opacity:\s*0/);
  });

  it("a camada escura vem do HTML, antes de tudo", () => {
    const secao = topo();
    const fundo = secao.firstElementChild!;
    expect(fundo).toHaveAttribute("aria-hidden", "true");
    expect(fundo.className).toMatch(/fundo/);
  });
});
