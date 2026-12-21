import { describe, expect, it, vi } from "vitest";
import { criarApiClient, criarApiClientFalso, ErroDaApi } from "../src/index";

// O login com Google do painel (plano login-com-google): as três rotas
// da API (#496), sem token, abrindo a sessão como o login.

function respostaJson(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const SESSAO = {
  token: "jwt",
  barbeiro: { id: "b1", nome: "Gustavo", email: "gu@gmail.com", papel: "dono" },
  barbearia: { id: "ba1", nome: "GR Barber", slug: "gr-barber" },
};

function client(fetchFalso: ReturnType<typeof vi.fn>) {
  return criarApiClient({
    baseUrl: "https://api.exemplo.br",
    fetch: fetchFalso as unknown as typeof globalThis.fetch,
  });
}

function chamada(fetchFalso: ReturnType<typeof vi.fn>) {
  const [url, init] = fetchFalso.mock.calls[0] as [string, RequestInit];
  return { url, metodo: init.method, corpo: JSON.parse(String(init.body)) as unknown };
}

describe("login com Google no api-client", () => {
  it("entrarComGoogle manda a credencial pra /auth/google e devolve a sessão com o aviso", async () => {
    const fetchFalso = vi.fn(async () => respostaJson({ ...SESSAO, aviso: "convite_aceito" }));

    const sessao = await client(fetchFalso).barbeiro.entrarComGoogle("comprovante");

    expect(chamada(fetchFalso)).toEqual({
      url: "https://api.exemplo.br/auth/google",
      metodo: "POST",
      corpo: { credencial: "comprovante" },
    });
    expect(sessao.aviso).toBe("convite_aceito");
    expect(sessao.barbearia.slug).toBe("gr-barber");
  });

  it("vincularGoogle manda a senha ou o código", async () => {
    const fetchFalso = vi.fn(async () => respostaJson(SESSAO));

    await client(fetchFalso).barbeiro.vincularGoogle({ credencial: "c", senha: "segredo123" });

    expect(chamada(fetchFalso)).toEqual({
      url: "https://api.exemplo.br/auth/google/vincular",
      metodo: "POST",
      corpo: { credencial: "c", senha: "segredo123" },
    });
  });

  it("criarComGoogle manda a barbearia e a origem pra /auth/signup/google", async () => {
    const fetchFalso = vi.fn(async () => respostaJson(SESSAO, 201));

    await client(fetchFalso).barbeiro.criarComGoogle({
      credencial: "c",
      barbearia: { nome: "GR Barber", slug: "gr-barber" },
      origem: "home",
    });

    expect(chamada(fetchFalso)).toEqual({
      url: "https://api.exemplo.br/auth/signup/google",
      metodo: "POST",
      corpo: { credencial: "c", barbearia: { nome: "GR Barber", slug: "gr-barber" }, origem: "home" },
    });
  });

  // O 404 sem_conta e o 403 confirmar_vinculo trazem o que a tela usa
  // (o e-mail, o nome, se pede a senha): o erro guarda o corpo inteiro.
  it("o erro guarda os dados do corpo, além do código", async () => {
    const fetchFalso = vi.fn(async () =>
      respostaJson({ erro: "confirmar_vinculo", email: "gu@grbarber.com.br", comSenha: false }, 403)
    );

    const erro = await client(fetchFalso)
      .barbeiro.entrarComGoogle("c")
      .catch((causa: unknown) => causa);

    expect(erro).toBeInstanceOf(ErroDaApi);
    expect((erro as ErroDaApi).codigo).toBe("confirmar_vinculo");
    expect((erro as ErroDaApi).dados).toEqual({ erro: "confirmar_vinculo", email: "gu@grbarber.com.br", comSenha: false });
  });

  it("erro sem corpo legível tem dados vazios", async () => {
    const fetchFalso = vi.fn(async () => new Response("<html>502</html>", { status: 502 }));
    const erro = (await client(fetchFalso).barbeiro.entrarComGoogle("c").catch((c: unknown) => c)) as ErroDaApi;
    expect(erro.dados).toEqual({});
  });

  it("o dublê entra, vincula e cria", async () => {
    const falso = criarApiClientFalso();
    expect((await falso.barbeiro.entrarComGoogle("c")).barbearia.slug).toBeTruthy();
    expect((await falso.barbeiro.vincularGoogle({ credencial: "c", codigo: "123456" })).token).toBeTruthy();
    const criada = await falso.barbeiro.criarComGoogle({ credencial: "c", barbearia: { nome: "Nova", slug: "nova" } });
    expect(criada.barbearia.slug).toBe("nova");
  });
});
