import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { criarApiClientFalso, ErroDaApi } from "@barchop/api-client";
import { lerAvisoDoGoogle, tomarCredencialPendente } from "../../../src/painel/google/passagem";
import { ProvedorDoPainel } from "../../../src/painel/ProvedorDoPainel";
import { sessaoDaBarbearia, sessaoDoBarbeiro } from "../../../src/sessao/armazenamento";
import { AceitarConvite } from "../../../src/telas/painel/AceitarConvite";
import { EntrarNoPainel } from "../../../src/telas/painel/EntrarNoPainel";
import { CLIENTE_DO_GOOGLE, desinstalarGoogleFalso, instalarGoogleFalso } from "../../ajudantes/google";
import { navegacaoFalsa } from "../../ajudantes/navegacao";

// O login com Google (canvas "Entrar com Google", aprovado em 21/12):
// o botão do Google em cima, o e-mail e a senha embaixo. Sem conta,
// oferece criar; fora do Gmail/Workspace, confirma uma vez.

function montar(falso = criarApiClientFalso(), tela = <EntrarNoPainel />) {
  render(
    <ProvedorDoPainel valor={{ barbeiro: falso.barbeiro, publico: falso.publico }}>{tela}</ProvedorDoPainel>
  );
  return falso;
}

async function tocarNoGoogle() {
  await userEvent.click(await screen.findByRole("button", { name: "Continuar com o Google" }));
}

beforeEach(() => {
  // Um .env da máquina com o client id não pode ligar o botão nos
  // testes que contam com ele desligado.
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "");
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  navegacaoFalsa.redefinir({ pathname: "/painel/entrar" });
});

afterEach(() => {
  desinstalarGoogleFalso();
});

describe("o botão do Google no Entrar", () => {
  it("sem NEXT_PUBLIC_GOOGLE_CLIENT_ID não aparece, e o login segue como era", () => {
    montar();
    expect(screen.queryByRole("button", { name: "Continuar com o Google" })).toBeNull();
    expect(screen.queryByText(/ou com e-mail e senha/i)).toBeNull();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeInTheDocument();
  });

  it("com o client id, desenha o botão oficial: pílula, continuar com, em português", async () => {
    const google = instalarGoogleFalso();
    montar();

    await screen.findByRole("button", { name: "Continuar com o Google" });
    expect(google.initialize).toHaveBeenCalledWith(expect.objectContaining({ client_id: CLIENTE_DO_GOOGLE }));
    expect(google.renderButton).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ theme: "outline", shape: "pill", text: "continue_with", size: "large", locale: "pt-BR" })
    );
    expect(screen.getByText(/ou com e-mail e senha/i)).toBeInTheDocument();
  });

  it("no tema escuro, o botão preto do Google", async () => {
    document.documentElement.setAttribute("data-theme", "dark");
    const google = instalarGoogleFalso();
    montar();
    await screen.findByRole("button", { name: "Continuar com o Google" });
    expect(google.renderButton).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({ theme: "filled_black" }));
  });
});

describe("entrar com o Google", () => {
  it("conta ligada: entra, guarda a sessão e vai pro painel", async () => {
    const google = instalarGoogleFalso();
    const falso = criarApiClientFalso();
    const entrar = vi.spyOn(falso.barbeiro, "entrarComGoogle");
    montar(falso);

    await tocarNoGoogle();

    await waitFor(() => expect(navegacaoFalsa.push).toHaveBeenCalledWith("/painel"));
    expect(entrar).toHaveBeenCalledWith(google.credencial);
    expect(sessaoDoBarbeiro.ler()).toBe("cookie");
    expect(sessaoDaBarbearia.ler()).toBe("gr-barber");
    expect(lerAvisoDoGoogle()).toBeNull();
  });

  it("sem conta: diz qual e-mail e oferece criar a barbearia com esta conta", async () => {
    const google = instalarGoogleFalso({ email: "novo@gmail.com", name: "Novo Dono" });
    const falso = criarApiClientFalso();
    falso.barbeiro.entrarComGoogle = async () => {
      throw new ErroDaApi(404, "sem_conta", "", { erro: "sem_conta", email: "novo@gmail.com", nome: "Novo Dono" });
    };
    montar(falso);

    await tocarNoGoogle();

    expect(await screen.findByText(/não achamos conta no barchop com/i)).toHaveTextContent("novo@gmail.com");
    await userEvent.click(screen.getByRole("button", { name: "Criar barbearia com esta conta" }));
    expect(navegacaoFalsa.push).toHaveBeenCalledWith("/painel/cadastro");
    // O cadastro abre já no passo do Google, com a mesma credencial.
    expect(tomarCredencialPendente()).toBe(google.credencial);
  });

  it("sem conta: 'Usar outra conta Google' volta pro começo", async () => {
    instalarGoogleFalso();
    const falso = criarApiClientFalso();
    falso.barbeiro.entrarComGoogle = async () => {
      throw new ErroDaApi(404, "sem_conta", "", { erro: "sem_conta", email: "novo@gmail.com" });
    };
    montar(falso);
    await tocarNoGoogle();

    await userEvent.click(await screen.findByRole("button", { name: "Usar outra conta Google" }));

    expect(await screen.findByRole("button", { name: "Continuar com o Google" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Criar barbearia com esta conta" })).toBeNull();
  });

  // Tocar de novo enquanto a API responde não dispara outra entrada: no
  // convite fora do Gmail seriam dois e-mails e o dobro do orçamento.
  it("dois toques seguidos: uma entrada só, e diz que está entrando", async () => {
    instalarGoogleFalso();
    const falso = criarApiClientFalso();
    let responder: (sessao: Awaited<ReturnType<typeof falso.barbeiro.entrarComGoogle>>) => void = () => {};
    const entrar = vi.fn(
      () => new Promise<Awaited<ReturnType<typeof falso.barbeiro.entrarComGoogle>>>((resolver) => (responder = resolver))
    );
    falso.barbeiro.entrarComGoogle = entrar;
    montar(falso);

    await tocarNoGoogle();
    await tocarNoGoogle();

    expect(screen.getByText("Entrando com o Google…")).toBeInTheDocument();
    responder({
      token: "jwt",
      barbeiro: { id: "b1", nome: "Rafael", email: "rafael@gmail.com" },
      barbearia: { id: "ba1", nome: "GR Barber", slug: "gr-barber" },
    });
    await waitFor(() => expect(navegacaoFalsa.push).toHaveBeenCalledWith("/painel"));
    expect(entrar).toHaveBeenCalledOnce();
  });

  it("comprovante recusado: aviso, sem sair da tela", async () => {
    instalarGoogleFalso();
    const falso = criarApiClientFalso();
    falso.barbeiro.entrarComGoogle = async () => {
      throw new ErroDaApi(401, "credenciais_invalidas", "");
    };
    montar(falso);
    await tocarNoGoogle();
    expect(await screen.findByText("Não foi possível entrar com essa conta Google.")).toBeInTheDocument();
    expect(navegacaoFalsa.push).not.toHaveBeenCalled();
  });

  it("conta ligada a outro Google: a mensagem da API", async () => {
    instalarGoogleFalso();
    const falso = criarApiClientFalso();
    falso.barbeiro.entrarComGoogle = async () => {
      throw new ErroDaApi(409, "google_de_outra_conta", "Esta conta do BarChop já está ligada a outra conta Google.");
    };
    montar(falso);
    await tocarNoGoogle();
    expect(await screen.findByText("Esta conta do BarChop já está ligada a outra conta Google.")).toBeInTheDocument();
  });
});

describe("confirmar uma vez (e-mail fora do Gmail e do Workspace)", () => {
  function confirmar(comSenha: boolean) {
    return async () => {
      throw new ErroDaApi(403, "confirmar_vinculo", "", { erro: "confirmar_vinculo", email: "gu@grbarber.com.br", comSenha });
    };
  }

  it("conta com senha: pede a senha, liga e entra", async () => {
    const google = instalarGoogleFalso({ email: "gu@grbarber.com.br", name: "Gustavo" });
    const falso = criarApiClientFalso();
    falso.barbeiro.entrarComGoogle = confirmar(true);
    const vincular = vi.spyOn(falso.barbeiro, "vincularGoogle");
    montar(falso);
    await tocarNoGoogle();

    expect(await screen.findByRole("heading", { name: "Confirme que é você" })).toBeInTheDocument();
    expect(screen.getByText("gu@grbarber.com.br")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/senha do barchop/i), "segredo123");
    await userEvent.click(screen.getByRole("button", { name: "Ligar e entrar" }));

    await waitFor(() => expect(navegacaoFalsa.push).toHaveBeenCalledWith("/painel"));
    expect(vincular).toHaveBeenCalledWith({ credencial: google.credencial, senha: "segredo123" });
  });

  it("senha errada: diz no campo", async () => {
    instalarGoogleFalso({ email: "gu@grbarber.com.br" });
    const falso = criarApiClientFalso();
    falso.barbeiro.entrarComGoogle = confirmar(true);
    falso.barbeiro.vincularGoogle = async () => {
      throw new ErroDaApi(401, "credenciais_invalidas", "");
    };
    montar(falso);
    await tocarNoGoogle();
    await userEvent.type(await screen.findByLabelText(/senha do barchop/i), "errada123");
    await userEvent.click(screen.getByRole("button", { name: "Ligar e entrar" }));
    expect(await screen.findByText("Senha incorreta.")).toBeInTheDocument();
  });

  it("não lembra a senha: recebe um código e liga com ele", async () => {
    const google = instalarGoogleFalso({ email: "gu@grbarber.com.br" });
    const falso = criarApiClientFalso();
    falso.barbeiro.entrarComGoogle = confirmar(true);
    const pedir = vi.spyOn(falso.barbeiro, "pedirCodigo");
    const vincular = vi.spyOn(falso.barbeiro, "vincularGoogle");
    montar(falso);
    await tocarNoGoogle();

    await userEvent.click(await screen.findByRole("button", { name: "Receber um código por e-mail" }));
    expect(pedir).toHaveBeenCalledWith("gu@grbarber.com.br", "google");
    await userEvent.type(await screen.findByLabelText(/^código/i), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Confirmar e entrar" }));

    await waitFor(() => expect(vincular).toHaveBeenCalledWith({ credencial: google.credencial, codigo: "123456" }));
  });

  it("convite fora do Gmail: manda o código sozinho, e o aceite fica pro Hoje contar", async () => {
    instalarGoogleFalso({ email: "ana@barbeariax.com.br", name: "Ana" });
    const falso = criarApiClientFalso();
    falso.barbeiro.entrarComGoogle = async () => {
      throw new ErroDaApi(403, "confirmar_vinculo", "", { erro: "confirmar_vinculo", email: "ana@barbeariax.com.br", comSenha: false });
    };
    const pedir = vi.spyOn(falso.barbeiro, "pedirCodigo");
    falso.barbeiro.vincularGoogle = async () => ({
      token: "jwt",
      barbeiro: { id: "a1", nome: "Ana", email: "ana@barbeariax.com.br" },
      barbearia: { id: "b1", nome: "GR Barber", slug: "gr-barber" },
      aviso: "convite_aceito",
    });
    montar(falso);
    await tocarNoGoogle();

    await waitFor(() => expect(pedir).toHaveBeenCalledWith("ana@barbeariax.com.br", "google"));
    expect(screen.queryByLabelText(/senha do barchop/i)).toBeNull();
    await userEvent.type(await screen.findByLabelText(/^código/i), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Confirmar e entrar" }));

    await waitFor(() => expect(navegacaoFalsa.push).toHaveBeenCalledWith("/painel"));
    expect(lerAvisoDoGoogle()).toEqual({ tipo: "convite_aceito", barbearia: "GR Barber", email: "ana@barbeariax.com.br" });
  });

  it("'Entrar de outro jeito' volta pro começo", async () => {
    instalarGoogleFalso({ email: "gu@grbarber.com.br" });
    const falso = criarApiClientFalso();
    falso.barbeiro.entrarComGoogle = confirmar(true);
    montar(falso);
    await tocarNoGoogle();
    await userEvent.click(await screen.findByRole("button", { name: "Entrar de outro jeito" }));
    expect(await screen.findByRole("heading", { name: "Entrar no painel" })).toBeInTheDocument();
    expect(screen.getByLabelText(/^senha$/i)).toBeInTheDocument();
  });
});

describe("o botão do Google no convite", () => {
  it("o convidado entra pelo Google e o aceite fica pro Hoje contar", async () => {
    instalarGoogleFalso({ email: "ana@gmail.com", name: "Ana" });
    const falso = criarApiClientFalso();
    falso.barbeiro.entrarComGoogle = async () => ({
      token: "jwt",
      barbeiro: { id: "a1", nome: "Ana", email: "ana@gmail.com" },
      barbearia: { id: "b1", nome: "GR Barber", slug: "gr-barber" },
      aviso: "convite_aceito",
    });
    montar(falso, <AceitarConvite />);

    await tocarNoGoogle();

    await waitFor(() => expect(navegacaoFalsa.push).toHaveBeenCalledWith("/painel"));
    expect(lerAvisoDoGoogle()).toMatchObject({ tipo: "convite_aceito", barbearia: "GR Barber" });
  });

  it("convite fora do Gmail: confirma com o código, ali mesmo", async () => {
    instalarGoogleFalso({ email: "ana@barbeariax.com.br", name: "Ana" });
    const falso = criarApiClientFalso();
    falso.barbeiro.entrarComGoogle = async () => {
      throw new ErroDaApi(403, "confirmar_vinculo", "", { erro: "confirmar_vinculo", email: "ana@barbeariax.com.br", comSenha: false });
    };
    const pedir = vi.spyOn(falso.barbeiro, "pedirCodigo");
    montar(falso, <AceitarConvite />);

    await tocarNoGoogle();

    expect(await screen.findByRole("heading", { name: "Confirme que é você" })).toBeInTheDocument();
    expect(pedir).toHaveBeenCalledOnce();
    expect(screen.getByLabelText(/^código/i)).toBeInTheDocument();
  });

  // Conta Google de outro e-mail: no convite, oferecer criar barbearia
  // seria o caminho errado.
  it("conta Google sem convite nem conta: diz pra usar a do e-mail do convite", async () => {
    instalarGoogleFalso({ email: "outra@gmail.com" });
    const falso = criarApiClientFalso();
    falso.barbeiro.entrarComGoogle = async () => {
      throw new ErroDaApi(404, "sem_conta", "", { erro: "sem_conta", email: "outra@gmail.com" });
    };
    montar(falso, <AceitarConvite />);

    await tocarNoGoogle();

    expect(await screen.findByText(/não achamos convite nem conta com/i)).toHaveTextContent("outra@gmail.com");
    expect(screen.queryByRole("button", { name: "Criar barbearia com esta conta" })).toBeNull();
    expect(navegacaoFalsa.push).not.toHaveBeenCalled();
  });
});
