import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { criarApiClientFalso, ErroDaApi } from "@barchop/api-client";
import { guardarCredencialPendente, lerAvisoDoGoogle } from "../../../src/painel/google/passagem";
import { ProvedorDoPainel } from "../../../src/painel/ProvedorDoPainel";
import { sessaoDaBarbearia, sessaoDoBarbeiro } from "../../../src/sessao/armazenamento";
import { registrarCadastroNoGoogleAds } from "../../../src/site/googleAds";
import { CadastroDoDono } from "../../../src/telas/painel/CadastroDoDono";
import { credencialDe, desinstalarGoogleFalso, instalarGoogleFalso } from "../../ajudantes/google";
import { navegacaoFalsa } from "../../ajudantes/navegacao";

vi.mock("../../../src/site/googleAds", () => ({ registrarCadastroNoGoogleAds: vi.fn() }));

// Criar a barbearia com o Google (canvas "Entrar com Google"): depois do
// Google, só falta a barbearia — sem senha e sem código.

function montar(falso = criarApiClientFalso()) {
  render(
    <ProvedorDoPainel valor={{ barbeiro: falso.barbeiro, publico: falso.publico }}>
      <CadastroDoDono />
    </ProvedorDoPainel>
  );
  return falso;
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "");
  localStorage.clear();
  sessionStorage.clear();
  vi.mocked(registrarCadastroNoGoogleAds).mockClear();
  navegacaoFalsa.redefinir({ pathname: "/painel/cadastro" });
});

afterEach(() => {
  desinstalarGoogleFalso();
});

async function tocarNoGoogle() {
  await userEvent.click(await screen.findByRole("button", { name: "Continuar com o Google" }));
}

describe("criar a barbearia com o Google", () => {
  it("sem o client id, o cadastro segue como era", () => {
    montar();
    expect(screen.queryByRole("button", { name: "Continuar com o Google" })).toBeNull();
    expect(screen.getByLabelText(/^senha/i)).toBeInTheDocument();
  });

  it("depois do Google, só a barbearia: cria, guarda a sessão e conta a conversão", async () => {
    const google = instalarGoogleFalso({ email: "gu@gmail.com", name: "Gustavo Falci" });
    const falso = criarApiClientFalso();
    const criar = vi.spyOn(falso.barbeiro, "criarComGoogle");
    montar(falso);

    await tocarNoGoogle();

    expect(await screen.findByText(/falta só a barbearia/i)).toBeInTheDocument();
    expect(screen.getByText("Gustavo Falci")).toBeInTheDocument();
    expect(screen.getByText("gu@gmail.com")).toBeInTheDocument();
    expect(screen.queryByLabelText(/^senha/i)).toBeNull();
    expect(screen.queryByLabelText(/seu nome/i)).toBeNull();

    await userEvent.type(screen.getByLabelText(/nome da barbearia/i), "GR Barber");
    await userEvent.click(screen.getByRole("button", { name: "Criar barbearia" }));

    await waitFor(() => expect(navegacaoFalsa.push).toHaveBeenCalledWith("/painel"));
    expect(criar).toHaveBeenCalledWith({ credencial: google.credencial, barbearia: { nome: "GR Barber", slug: "gr-barber" } });
    expect(sessaoDoBarbeiro.ler()).toBe("cookie");
    expect(sessaoDaBarbearia.ler()).toBe("gr-barber");
    expect(registrarCadastroNoGoogleAds).toHaveBeenCalledOnce();
  });

  it("e-mail que já tinha conta: entra nela, o Hoje conta, e não é conversão", async () => {
    instalarGoogleFalso({ email: "gu@gmail.com", name: "Gustavo" });
    const falso = criarApiClientFalso();
    falso.barbeiro.criarComGoogle = async () => ({
      token: "jwt",
      barbeiro: { id: "b1", nome: "Gustavo", email: "gu@gmail.com" },
      barbearia: { id: "ba1", nome: "Barbearia Antiga", slug: "antiga" },
      aviso: "ja_tinha_conta",
    });
    montar(falso);
    await tocarNoGoogle();
    await userEvent.type(await screen.findByLabelText(/nome da barbearia/i), "GR Barber");
    await userEvent.click(screen.getByRole("button", { name: "Criar barbearia" }));

    await waitFor(() => expect(navegacaoFalsa.push).toHaveBeenCalledWith("/painel"));
    expect(lerAvisoDoGoogle()).toEqual({ tipo: "ja_tinha_conta", barbearia: "Barbearia Antiga", email: "gu@gmail.com" });
    expect(sessaoDaBarbearia.ler()).toBe("antiga");
    expect(registrarCadastroNoGoogleAds).not.toHaveBeenCalled();
  });

  it("vindo do Entrar (sem conta), abre direto no passo do Google", async () => {
    guardarCredencialPendente(credencialDe({ email: "novo@gmail.com", name: "Novo Dono" }));
    instalarGoogleFalso();
    montar();
    expect(await screen.findByText(/falta só a barbearia/i)).toBeInTheDocument();
    expect(screen.getByText("novo@gmail.com")).toBeInTheDocument();
  });

  it("'Preencher com e-mail e senha' volta pro formulário inteiro", async () => {
    instalarGoogleFalso();
    montar();
    await tocarNoGoogle();
    await userEvent.click(await screen.findByRole("button", { name: "Preencher com e-mail e senha" }));
    expect(await screen.findByLabelText(/^senha/i)).toBeInTheDocument();
  });

  it("link já usado: o erro fica no campo do link", async () => {
    instalarGoogleFalso();
    const falso = criarApiClientFalso();
    falso.barbeiro.criarComGoogle = async () => {
      throw new ErroDaApi(409, "conflito", "esse endereço já está em uso");
    };
    montar(falso);
    await tocarNoGoogle();
    await userEvent.type(await screen.findByLabelText(/nome da barbearia/i), "GR Barber");
    await userEvent.click(screen.getByRole("button", { name: "Criar barbearia" }));
    expect(await screen.findByText("Esse endereço já está em uso. Escolha outro")).toBeInTheDocument();
  });

  it("e-mail com conta fora do Gmail: manda entrar pelo painel", async () => {
    instalarGoogleFalso({ email: "gu@grbarber.com.br" });
    const falso = criarApiClientFalso();
    falso.barbeiro.criarComGoogle = async () => {
      throw new ErroDaApi(403, "confirmar_vinculo", "", { erro: "confirmar_vinculo", email: "gu@grbarber.com.br", comSenha: true });
    };
    montar(falso);
    await tocarNoGoogle();
    await userEvent.type(await screen.findByLabelText(/nome da barbearia/i), "GR Barber");
    await userEvent.click(screen.getByRole("button", { name: "Criar barbearia" }));
    expect(await screen.findByText(/esse e-mail já tem conta no barchop/i)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Entrar" }).length).toBeGreaterThan(0);
  });

  it("a conexão com o Google venceu: pede pra entrar de novo", async () => {
    instalarGoogleFalso();
    const falso = criarApiClientFalso();
    falso.barbeiro.criarComGoogle = async () => {
      throw new ErroDaApi(401, "credenciais_invalidas", "");
    };
    montar(falso);
    await tocarNoGoogle();
    await userEvent.type(await screen.findByLabelText(/nome da barbearia/i), "GR Barber");
    await userEvent.click(screen.getByRole("button", { name: "Criar barbearia" }));
    expect(await screen.findByText(/a conexão com o google venceu/i)).toBeInTheDocument();
  });
});
