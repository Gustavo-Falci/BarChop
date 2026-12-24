import { cleanup } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { afterEach } from "vitest";
import { vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { navegacaoFalsa } from "./ajudantes/navegacao";

// O auto-cleanup do Testing Library se pendura num afterEach global, e
// esta suíte roda sem `globals: true` — os imports são explícitos, como
// nos outros pacotes. Sem esta linha o DOM de um teste sobrevive no
// seguinte, e a segunda busca por role acha dois botões.
afterEach(cleanup);

// A agenda guarda a última vista no aparelho (agenda no celular, PR 2):
// sem limpar, a vista escolhida num teste viraria o padrão do seguinte, e
// o resultado dependeria da ordem. Os testes em ambiente node (proxy,
// imagem do site) não têm `localStorage`.
afterEach(() => {
  if (typeof localStorage !== "undefined") localStorage.clear();
});

// Toda animação da lib `motion` termina na hora (ADR-0011). Sem isto, o
// que sai com `exit` continua no DOM até a animação acabar — e o jsdom
// não anda o relógio de animação —, então todo teste que espera um menu
// ou aviso sumir passaria a falhar.
MotionGlobalConfig.skipAnimations = true;

// next/navigation só funciona dentro do roteador do Next. O mock vive
// aqui, e não em cada arquivo de teste, porque o vi.mock é içado pro
// topo do módulo em que aparece.
const rotadorFalso = {
  push: navegacaoFalsa.push,
  replace: navegacaoFalsa.replace,
  refresh: vi.fn(),
  prefetch: vi.fn(),
  back: navegacaoFalsa.back,
  forward: vi.fn(),
};

vi.mock("next/navigation", () => ({
  useParams: () => ({ slug: navegacaoFalsa.slug, ...navegacaoFalsa.params }),
  useSearchParams: () => navegacaoFalsa.query,
  usePathname: () => navegacaoFalsa.pathname,
  useRouter: () => rotadorFalso,
}));

// O jsdom não tem canvas: o getContext devolve null (como um navegador
// sem WebGL) e avisa "Not implemented" no console. A home nova (marco 3)
// pergunta pelo WebGL2 em todo teste que a monta; o dublê dá a mesma
// resposta, calado. Quem precisa de WebGL espia o protótipo no teste.
if (typeof HTMLCanvasElement !== "undefined") {
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
}

// O jsdom não implementa o <dialog> modal: sem `showModal` e `close`, a
// janela de compartilhar (painel v2, marco 4) quebraria em todo teste.
// O dublê só abre e fecha — foco preso e Esc são do navegador.
if (typeof HTMLDialogElement !== "undefined" && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
}

// O jsdom passou a ter `matchMedia` na 31.3, e a tela simulada dele cai
// nas consultas de celular e liga a rolagem da home, que pede o
// ResizeObserver que ele não tem. Sem ele, todo teste parte do
// computador, como antes; quem precisa de outra tela põe o seu dublê
// (tests/ajudantes/tela.ts).
if (typeof window !== "undefined") {
  Object.defineProperty(window, "matchMedia", { configurable: true, writable: true, value: undefined });
}
