import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RetomarSessao } from "../../src/fluxo/RetomarSessao";
import { sessaoDoCliente } from "../../src/sessao/armazenamento";
import { retomandoSessao, retomarSessaoDoCliente } from "../../src/sessao/retomarSessao";
import { useTemSessaoDoCliente } from "../../src/sessao/useSessaoDoCliente";
import { navegacaoFalsa } from "../ajudantes/navegacao";

// O Safari apaga o localStorage antes de o cookie de 90 dias vencer.
const responde = (status: number, corpo: object = {}) =>
  vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(corpo), { status }));
const comoFetch = (falso: ReturnType<typeof responde>) => falso as unknown as typeof globalThis.fetch;
const sessao = sessaoDoCliente("gr-barber");

describe("retomar a sessão do cliente", () => {
  beforeEach(() => {
    localStorage.clear();
    navegacaoFalsa.redefinir();
  });

  it("sem a marca e com o cookie valendo, volta logado", async () => {
    const buscar = responde(200, { cliente: { id: "c1", nome: "Ana" } });
    await retomarSessaoDoCliente("gr-barber", comoFetch(buscar));
    expect(sessao.ler()).toBe("cookie");
    expect(buscar.mock.calls[0]![1]).toMatchObject({ credentials: "include" });
  });

  it("quem nunca entrou é perguntado uma vez só", async () => {
    const buscar = responde(401, { erro: "nao_autenticado" });
    await retomarSessaoDoCliente("gr-barber", comoFetch(buscar));
    await retomarSessaoDoCliente("gr-barber", comoFetch(buscar));
    expect(sessao.ler()).toBeNull();
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  it("quem saiu não volta sozinho, mesmo que o cookie tenha ficado", async () => {
    sessao.gravar("jwt");
    sessao.limpar();
    const buscar = responde(200);
    await retomarSessaoDoCliente("gr-barber", comoFetch(buscar));
    expect(buscar).not.toHaveBeenCalled();
    expect(sessao.ler()).toBeNull();
  });

  it("com a API fora do ar, não conclui nada", async () => {
    await retomarSessaoDoCliente("gr-barber", comoFetch(responde(500)));
    const depois = responde(200);
    await retomarSessaoDoCliente("gr-barber", comoFetch(depois));
    expect(depois).toHaveBeenCalledTimes(1);
    expect(sessao.ler()).toBe("cookie");
  });

  it("o 401 atrasado não apaga o login feito enquanto perguntava", async () => {
    let responder!: (r: Response) => void;
    const buscar = vi.fn(() => new Promise<Response>((r) => (responder = r)));
    const correndo = retomarSessaoDoCliente("gr-barber", buscar as unknown as typeof globalThis.fetch);
    await waitFor(() => expect(buscar).toHaveBeenCalled());
    sessao.gravar("jwt");
    responder(new Response("{}", { status: 401 }));
    await correndo;
    expect(sessao.ler()).toBe("cookie");
  });

  it("a tela espera a resposta em vez de se dizer sem sessão", async () => {
    let responder!: (r: Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((r) => (responder = r))));
    const vistos: (boolean | undefined)[] = [];
    function Tela() {
      const tem = useTemSessaoDoCliente("gr-barber");
      vistos.push(tem);
      return <p>{String(tem)}</p>;
    }
    const { hydrateRoot } = await import("react-dom/client");
    const { renderToString } = await import("react-dom/server");
    const { act } = await import("react");
    const arvore = (
      <>
        <RetomarSessao />
        <Tela />
      </>
    );
    const caixa = document.body.appendChild(document.createElement("div"));
    caixa.innerHTML = renderToString(arvore);
    vistos.length = 0;
    const raiz = await act(async () => hydrateRoot(caixa, arvore));
    await waitFor(() => expect(retomandoSessao("gr-barber")).toBe(true));
    await act(async () => responder(new Response("{}", { status: 200 })));
    expect(await screen.findByText("true")).toBeInTheDocument();
    expect(vistos).not.toContain(false);
    await act(async () => raiz.unmount());
    caixa.remove();
    vi.unstubAllGlobals();
  });
});
