import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CODIGO_DO_SMS_FALSO, criarApiClientFalso, ErroDaApi } from "@barchop/api-client";
import { ProvedorDaApi } from "../../src/api/ProvedorDaApi";
import { gravarDadosDoCliente, lerDadosDoCliente } from "../../src/fluxo/dadosDoCliente";
import { aplicativoQueEmbute, navegador } from "../../src/fluxo/entradaPeloGoogle";
import { sessaoDoCliente } from "../../src/sessao/armazenamento";
import { Confirmacao } from "../../src/telas/Confirmacao";
import { Entrar } from "../../src/telas/Entrar";
import { navegacaoFalsa } from "../ajudantes/navegacao";

// O login com Google do cliente (ADR-0015): a ida, a volta no endereço
// da página de entrar, e o telefone na primeira vez.
const QUERY = "servicos=s1&data=2026-09-10&hora=09%3A00&profissional=bb1&voltar=confirmar";
const NA_CONFIRMACAO =
  "/gr-barber/agendar/confirmar?servicos=s1&data=2026-09-10&hora=09%3A00&aviso=entrou&profissional=bb1";
const INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Instagram 350.0";

function montar(falso = criarApiClientFalso()) {
  render(
    <ProvedorDaApi valor={falso}>
      <Entrar />
    </ProvedorDaApi>
  );
  return falso;
}

function voltarDoGoogle(fragmento: string, passagem: object | null = { slug: "gr-barber", verificador: "v1", query: QUERY }) {
  if (passagem) sessionStorage.setItem("google.passagem", JSON.stringify(passagem));
  window.history.replaceState(null, "", `/entrar#${fragmento}`);
}

const botao = () => screen.queryByRole("button", { name: "Continuar com o Google" });
const semConta = (extra = {}) =>
  criarApiClientFalso({ googleSemConta: { email: "ana@gmail.com", nome: "Ana Lima" }, ...extra });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  navegacaoFalsa.redefinir();
  window.history.replaceState(null, "", "/entrar");
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "cliente-de-teste");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("a ida", () => {
  it("sem o Client ID no build, o botão não aparece", () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "");
    montar();
    expect(botao()).toBeNull();
    expect(screen.queryByText("ou com e-mail e senha")).toBeNull();
  });

  it("manda à API só o resumo do verificador, que fica na aba com as escolhas", async () => {
    navegacaoFalsa.redefinir({ query: Object.fromEntries(new URLSearchParams(QUERY)) });
    const abrir = vi.spyOn(navegador, "abrir").mockImplementation(() => {});
    montar();
    await userEvent.click(botao()!);
    await waitFor(() => expect(abrir).toHaveBeenCalled());

    const url = new URL(abrir.mock.calls[0]![0]);
    const passagem = JSON.parse(sessionStorage.getItem("google.passagem")!);
    expect(url.pathname).toBe("/barbearias/gr-barber/auth/cliente/google/iniciar");
    expect(url.searchParams.get("desafio")).toBe(createHash("sha256").update(passagem.verificador).digest("base64url"));
    expect(url.href).not.toContain(passagem.verificador);
    expect(passagem).toMatchObject({ slug: "gr-barber", query: QUERY });
  });

  it("está também no Criar conta", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    expect(botao()).toBeInTheDocument();
  });

  it("dentro do Instagram, explica em vez de mostrar um botão que não funciona", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(INSTAGRAM);
    montar();
    expect(botao()).toBeNull();
    expect(screen.getByText(/não abre dentro do Instagram/)).toBeInTheDocument();
  });

  it("reconhece os navegadores embutidos, e só eles", () => {
    expect(aplicativoQueEmbute(INSTAGRAM)).toBe("do Instagram");
    expect(aplicativoQueEmbute("Mozilla/5.0 [FBAN/FBIOS;FBAV/450.0]")).toBe("do Facebook");
    expect(aplicativoQueEmbute("Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) Chrome/130")).toBe("deste aplicativo");
    expect(aplicativoQueEmbute("Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/130 Mobile Safari/537.36")).toBeNull();
  });
});

describe("no convite da confirmação", () => {
  it("o Google é a primeira opção, guarda o que foi digitado e não agenda", async () => {
    navegacaoFalsa.redefinir({ query: { servicos: "s1", data: "2026-09-10", hora: "09:00", profissional: "bb1" } });
    gravarDadosDoCliente({ nome: "João", telefone: "(11) 99999-8888" });
    const abrir = vi.spyOn(navegador, "abrir").mockImplementation(() => {});
    const falso = criarApiClientFalso();
    render(
      <ProvedorDaApi valor={falso}>
        <Confirmacao agora={new Date("2026-09-10T08:00:00-03:00")} />
      </ProvedorDaApi>
    );
    await userEvent.type(await screen.findByLabelText(/e-mail/i), "joao@gmail.com");
    await userEvent.click(await screen.findByRole("button", { name: /confirmar agendamento/i }));
    const janela = await screen.findByRole("dialog", { name: "Entre pra cuidar do seu horário" });
    const google = within(janela).getByRole("button", { name: "Continuar com o Google" });
    expect(google).toHaveFocus();
    await userEvent.click(google);

    await waitFor(() => expect(abrir).toHaveBeenCalled());
    expect(JSON.parse(sessionStorage.getItem("google.passagem")!).query).toBe(QUERY);
    expect(lerDadosDoCliente()).toMatchObject({ nome: "João", email: "joao@gmail.com" });
    expect(falso.estado.agendamentos).toHaveLength(0);
  });
});

describe("a volta", () => {
  it("com conta: entra, limpa o endereço e volta pro horário escolhido", async () => {
    voltarDoGoogle("google=e1");
    const falso = criarApiClientFalso();
    const entrar = vi.spyOn(falso.publico, "entrarComGoogle");
    montar(falso);

    await waitFor(() => expect(navegacaoFalsa.push).toHaveBeenCalledWith(NA_CONFIRMACAO));
    expect(entrar).toHaveBeenCalledTimes(1);
    expect(entrar).toHaveBeenCalledWith("gr-barber", { entrega: "e1", verificador: "v1" });
    expect(sessaoDoCliente("gr-barber").ler()).toBe("cookie");
    expect(window.location.hash).toBe("");
    expect(sessionStorage.getItem("google.passagem")).toBeNull();
  });

  it.each([
    ["sem o verificador na aba", null],
    ["de outra barbearia", { slug: "outra", verificador: "v1", query: "" }],
  ])("entrega %s não é usada", async (_nome, passagem) => {
    voltarDoGoogle("google=de-outra-pessoa", passagem);
    const falso = criarApiClientFalso();
    const entrar = vi.spyOn(falso.publico, "entrarComGoogle");
    montar(falso);
    expect(await screen.findByRole("alert")).toHaveTextContent(/Não deu pra entrar com o Google/);
    expect(entrar).not.toHaveBeenCalled();
    expect(sessaoDoCliente("gr-barber").ler()).toBeNull();
  });

  it.each([
    ["cancelado", /não terminou a entrada/],
    ["limite", /Muitas tentativas/],
    ["indisponivel", /não está disponível/],
    ["constructor", /Não deu pra entrar/],
  ])("google_erro=%s explica e mantém o horário", async (motivo, texto) => {
    voltarDoGoogle(`google_erro=${motivo}`);
    montar();
    expect(await screen.findByRole("alert")).toHaveTextContent(texto);
    expect(screen.getByText(/Seu horário continua escolhido/)).toBeInTheDocument();
  });

  it("e-mail que o Google não garante: leva ao login com ele preenchido", async () => {
    voltarDoGoogle("google=e1");
    const falso = criarApiClientFalso();
    falso.publico.entrarComGoogle = async () => {
      throw new ErroDaApi(403, "google_sem_prova_do_email", "x", { email: "ana@provedor.com", nome: "Ana Lima" });
    };
    montar(falso);
    expect(await screen.findByRole("alert")).toHaveTextContent(/um código confirma/);
    expect(screen.getByLabelText(/e-mail/i)).toHaveValue("ana@provedor.com");
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    expect(screen.getByLabelText("Nome")).toHaveValue("Ana Lima");
    expect(screen.getByLabelText("E-mail")).toHaveValue("ana@provedor.com");
  });
});

describe("a primeira vez", () => {
  async function informarTelefone(numero = "11988887777") {
    await screen.findByRole("heading", { name: "Falta só o seu telefone" });
    const campo = screen.getByLabelText("Telefone");
    await userEvent.clear(campo);
    await userEvent.type(campo, numero);
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
  }

  it("pede só o telefone, cria a conta e mostra o horário que falta confirmar", async () => {
    voltarDoGoogle("google=e1");
    gravarDadosDoCliente({ nome: "Ana", telefone: "(11) 98888-7777" });
    const falso = semConta();
    const informar = vi.spyOn(falso.publico, "informarTelefoneDoGoogle");
    montar(falso);
    expect(await screen.findByLabelText("Telefone")).toHaveValue("(11) 98888-7777");
    expect(screen.getByText("ana@gmail.com")).toBeInTheDocument();
    expect(screen.queryByLabelText(/senha/i)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(await screen.findByRole("heading", { name: "Conta criada" })).toBeInTheDocument();
    expect(informar).toHaveBeenCalledWith("gr-barber", { prova: "prova-do-google", telefone: "(11) 98888-7777" });
    expect(screen.getByText("Falta confirmar este horário")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voltar e confirmar" })).toHaveAttribute("href", NA_CONFIRMACAO);
  });

  it("telefone torto não vai à API", async () => {
    voltarDoGoogle("google=e1");
    const falso = semConta();
    const informar = vi.spyOn(falso.publico, "informarTelefoneDoGoogle");
    montar(falso);
    await informarTelefone("119");
    expect(screen.getByText(/Informe o DDD e o número/)).toBeInTheDocument();
    expect(informar).not.toHaveBeenCalled();
  });

  it("número com cadastro: confirma por SMS, sem senha, e corrigir volta ao telefone", async () => {
    voltarDoGoogle("google=e1");
    const falso = semConta({ telefonesPorSms: ["11988887777"] });
    const confirmar = vi.spyOn(falso.publico, "confirmarTelefoneDoCadastro");
    montar(falso);
    await informarTelefone();
    await userEvent.click(await screen.findByRole("button", { name: "Corrigir o número" }));
    await informarTelefone();
    await userEvent.type(await screen.findByLabelText("Código do SMS"), CODIGO_DO_SMS_FALSO);
    await userEvent.click(screen.getByRole("button", { name: "Confirmar número" }));

    expect(await screen.findByRole("heading", { name: "Conta criada" })).toBeInTheDocument();
    expect(confirmar).toHaveBeenCalledWith("gr-barber", { prova: "prova-11988887777", codigo: CODIGO_DO_SMS_FALSO });
  });

  it.each([
    ["telefone_ja_cadastrado", "Esse telefone já tem histórico aqui"],
    ["telefone_com_conta", "Esse número já tem conta aqui"],
  ])("%s tem a tela dele, e trocar volta ao telefone", async (codigo, titulo) => {
    voltarDoGoogle("google=e1");
    const falso = semConta();
    falso.publico.informarTelefoneDoGoogle = async () => {
      throw new ErroDaApi(422, codigo, "");
    };
    montar(falso);
    await informarTelefone();
    expect(await screen.findByRole("heading", { name: titulo })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Usar outro telefone" }));
    expect(screen.getByRole("heading", { name: "Falta só o seu telefone" })).toBeInTheDocument();
  });

  it("prova vencida volta ao login com o motivo", async () => {
    voltarDoGoogle("google=e1");
    const falso = semConta();
    falso.publico.informarTelefoneDoGoogle = async () => {
      throw new ErroDaApi(422, "google_vencido", "A entrada com o Google venceu. Tente de novo.");
    };
    montar(falso);
    await informarTelefone();
    expect(await screen.findByRole("alert")).toHaveTextContent("venceu");
    expect(botao()).toBeInTheDocument();
  });

  it("quem acabou de agendar manda a prova daquele horário", async () => {
    voltarDoGoogle("google=e1", { slug: "gr-barber", verificador: "v1", query: "criar=1" });
    sessionStorage.setItem(
      "agendamento.confirmado",
      JSON.stringify({
        slug: "gr-barber",
        agendamento: { id: "a9", data: "2026-11-06", horaInicio: "14:30", servicos: [] },
        linkDoHorario: "x",
        telefone: "(11) 99999-8888",
        tokenDaConta: "conta-a9",
      })
    );
    const falso = semConta();
    const informar = vi.spyOn(falso.publico, "informarTelefoneDoGoogle");
    montar(falso);
    expect(await screen.findByLabelText("Telefone")).toHaveValue("(11) 99999-8888");
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await waitFor(() => expect(informar).toHaveBeenCalledWith("gr-barber", expect.objectContaining({ tokenDaConta: "conta-a9" })));
  });
});
