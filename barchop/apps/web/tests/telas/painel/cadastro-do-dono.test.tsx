import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CODIGO_DO_CADASTRO_FALSO, criarApiClientFalso, ErroDaApi } from "@barchop/api-client";
import { ProvedorDoPainel } from "../../../src/painel/ProvedorDoPainel";
import { sessaoDaBarbearia, sessaoDoBarbeiro } from "../../../src/sessao/armazenamento";
import { CadastroDoDono } from "../../../src/telas/painel/CadastroDoDono";
import { navegacaoFalsa } from "../../ajudantes/navegacao";
import { registrarCadastroNoGoogleAds } from "../../../src/site/googleAds";

// A conversão do Google Ads (12/2026) é vista aqui só como chamada: o
// que ela manda e quando a tag existe é de tests/site/google-ads.test.ts.
vi.mock("../../../src/site/googleAds", () => ({ registrarCadastroNoGoogleAds: vi.fn() }));

// Onda 1, F1: o cadastro do dono sai do modo "criar" do /painel/entrar
// e vira tela própria, /painel/cadastro — promessa à esquerda,
// formulário à direita, prévia do link. F3: o e-mail é verificado antes
// de a barbearia existir — os dados, depois o código que chegou nele.
function montar(falso = criarApiClientFalso()) {
  render(
    <ProvedorDoPainel valor={{ barbeiro: falso.barbeiro, publico: falso.publico }}>
      <CadastroDoDono />
    </ProvedorDoPainel>
  );
  return falso;
}

async function preencher({
  barbearia = "Barbearia do Zé",
  link,
  nome = "Zé",
  email = "ze@barbearia.com",
  senha = "segredo123",
  confirmacao = senha,
}: {
  barbearia?: string;
  link?: string;
  nome?: string;
  email?: string;
  senha?: string;
  confirmacao?: string;
} = {}) {
  await userEvent.type(screen.getByLabelText(/nome da barbearia/i), barbearia);
  if (link !== undefined) {
    const campo = screen.getByLabelText(/endereço do link/i);
    await userEvent.clear(campo);
    await userEvent.type(campo, link);
  }
  await userEvent.type(screen.getByLabelText(/seu nome/i), nome);
  if (email) await userEvent.type(screen.getByLabelText(/e-mail/i), email);
  if (senha) await userEvent.type(screen.getByLabelText(/^senha/i), senha);
  if (confirmacao) await userEvent.type(screen.getByLabelText(/^confirmar senha/i), confirmacao);
}

describe("aceite dos termos (onda 1s-b)", () => {
  it("o cadastro diz que criar é concordar, com os dois documentos em outra aba", () => {
    montar();

    expect(screen.getByText(/ao criar a barbearia, você concorda com os/i)).toBeInTheDocument();
    const termos = screen.getByRole("link", { name: /termos de uso/i });
    const privacidade = screen.getByRole("link", { name: /política de privacidade/i });
    expect(termos).toHaveAttribute("href", "/termos");
    expect(privacidade).toHaveAttribute("href", "/privacidade");
    // Outra aba: voltar pra cá não pode apagar o que já foi digitado.
    for (const link of [termos, privacidade]) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
    }
  });
});

function continuar() {
  return userEvent.click(screen.getByRole("button", { name: /continuar/i }));
}

async function digitarCodigo(codigo = CODIGO_DO_CADASTRO_FALSO) {
  await userEvent.type(await screen.findByLabelText(/código/i), codigo);
  await userEvent.click(screen.getByRole("button", { name: /criar e entrar/i }));
}

describe("cadastro do dono", () => {
  beforeEach(() => {
    localStorage.clear();
    navegacaoFalsa.redefinir({ pathname: "/painel/cadastro" });
  });

  it("manda o código pro e-mail e cria a barbearia com ele", async () => {
    const falso = criarApiClientFalso();
    const pedidos: string[] = [];
    const pedir = falso.barbeiro.pedirCodigoDeCadastro;
    falso.barbeiro.pedirCodigoDeCadastro = async (email: string) => {
      pedidos.push(email);
      return pedir(email);
    };
    montar(falso);

    await preencher();
    expect(screen.getByLabelText(/endereço do link/i)).toHaveValue("barbearia-do-ze");
    await continuar();

    expect(await screen.findByRole("status")).toHaveTextContent(/enviamos um código para ze@barbearia\.com/i);
    expect(pedidos).toEqual(["ze@barbearia.com"]);
    await digitarCodigo();

    await waitFor(() => expect(sessaoDoBarbeiro.ler()).toBe("cookie"));
    expect(sessaoDaBarbearia.ler()).toBe("barbearia-do-ze");
    expect(navegacaoFalsa.push).toHaveBeenCalledWith("/painel");
  });

  it("a barbearia criada conta como conversão do Google Ads, uma vez", async () => {
    vi.mocked(registrarCadastroNoGoogleAds).mockClear();
    montar();

    await preencher();
    await continuar();
    // Pedir o código é um envio do formulário, mas não é cadastro.
    await screen.findByRole("status");
    expect(registrarCadastroNoGoogleAds).not.toHaveBeenCalled();
    await digitarCodigo();

    await waitFor(() => expect(navegacaoFalsa.push).toHaveBeenCalledWith("/painel"));
    expect(registrarCadastroNoGoogleAds).toHaveBeenCalledTimes(1);
  });

  it("código errado não conta conversão", async () => {
    vi.mocked(registrarCadastroNoGoogleAds).mockClear();
    montar();

    await preencher();
    await continuar();
    await digitarCodigo("000000");

    expect(await screen.findByText(/código inválido ou vencido/i)).toBeInTheDocument();
    expect(registrarCadastroNoGoogleAds).not.toHaveBeenCalled();
  });

  // Home nova, marco 1: quem veio do "Criar barbearia" da home chega com
  // ?origem=home, e o cadastro repassa pra API contar à parte.
  async function cadastrarCom(busca: string) {
    window.history.replaceState({}, "", `/painel/cadastro${busca}`);
    const falso = criarApiClientFalso();
    const recebidos: unknown[] = [];
    const signup = falso.barbeiro.signup;
    falso.barbeiro.signup = async (nova) => {
      recebidos.push(nova);
      return signup(nova);
    };
    montar(falso);
    await preencher();
    await continuar();
    await screen.findByRole("status");
    await digitarCodigo();
    await waitFor(() => expect(recebidos).toHaveLength(1));
    window.history.replaceState({}, "", "/");
    return recebidos[0] as { origem?: string };
  }

  it("vindo da home, o cadastro manda a origem", async () => {
    expect((await cadastrarCom("?origem=home")).origem).toBe("home");
  });

  it("sem origem, o cadastro não manda origem", async () => {
    expect(await cadastrarCom("")).not.toHaveProperty("origem");
  });

  it("origem que não é contada não vai pra API", async () => {
    expect(await cadastrarCom("?origem=instagram")).not.toHaveProperty("origem");
  });

  it("o passo do código começa no campo do código", async () => {
    montar();

    await preencher();
    await continuar();

    expect(await screen.findByLabelText(/código/i)).toHaveFocus();
  });

  it("código errado acusa o campo e não entra", async () => {
    montar();

    await preencher();
    await continuar();
    await digitarCodigo("000000");

    expect(await screen.findByText(/código inválido ou vencido/i)).toBeInTheDocument();
    expect(sessaoDoBarbeiro.ler()).toBeNull();
  });

  it("link já usado volta pros dados com o erro no link, e não pede outro código", async () => {
    const falso = criarApiClientFalso();
    let pedidos = 0;
    falso.barbeiro.pedirCodigoDeCadastro = async () => {
      pedidos += 1;
    };
    const original = falso.barbeiro.signup;
    falso.barbeiro.signup = async (nova) => {
      if (nova.barbearia.slug === "barbearia-do-ze") throw new ErroDaApi(409, "conflito", "");
      return original(nova);
    };
    montar(falso);

    await preencher();
    await continuar();
    await digitarCodigo();

    expect(await screen.findByText(/esse endereço já está em uso/i)).toBeInTheDocument();
    const link = screen.getByLabelText(/endereço do link/i);
    await userEvent.clear(link);
    await userEvent.type(link, "ze-cortes");
    await continuar();
    // O código digitado continua valendo: o 409 desfez a criação inteira.
    await userEvent.click(await screen.findByRole("button", { name: /criar e entrar/i }));

    await waitFor(() => expect(sessaoDaBarbearia.ler()).toBe("ze-cortes"));
    expect(pedidos).toBe(1);
  });

  it("trocar o e-mail volta pros dados e o próximo pedido vai pro novo", async () => {
    const falso = criarApiClientFalso();
    const pedidos: string[] = [];
    falso.barbeiro.pedirCodigoDeCadastro = async (email: string) => {
      pedidos.push(email);
    };
    montar(falso);

    await preencher();
    await continuar();
    await userEvent.click(await screen.findByRole("button", { name: /trocar e-mail/i }));
    const email = screen.getByLabelText(/e-mail/i);
    await userEvent.clear(email);
    await userEvent.type(email, "ze2@barbearia.com");
    await continuar();

    expect(await screen.findByRole("status")).toHaveTextContent(/enviamos um código para ze2@barbearia\.com/i);
    expect(pedidos).toEqual(["ze@barbearia.com", "ze2@barbearia.com"]);
  });

  it("reenviar pede outro código pro mesmo e-mail", async () => {
    const falso = criarApiClientFalso();
    let pedidos = 0;
    falso.barbeiro.pedirCodigoDeCadastro = async () => {
      pedidos += 1;
    };
    montar(falso);

    await preencher();
    await continuar();
    await userEvent.click(await screen.findByRole("button", { name: /reenviar código/i }));

    expect(await screen.findByText(/código reenviado/i)).toBeInTheDocument();
    expect(pedidos).toBe(2);
  });

  it("limite de pedidos de código vira aviso com a mensagem da API", async () => {
    const falso = criarApiClientFalso();
    falso.barbeiro.pedirCodigoDeCadastro = async () => {
      throw new ErroDaApi(429, "tentativas_excedidas", "Muitas tentativas. Tente de novo em 15 minutos.");
    };
    montar(falso);

    await preencher();
    await continuar();

    expect(await screen.findByText(/tente de novo em 15 minutos/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/código/i)).toBeNull();
  });

  it("o nome para de mexer no link depois que o dono edita o link", async () => {
    montar();

    await userEvent.type(screen.getByLabelText(/nome da barbearia/i), "Zé");
    const link = screen.getByLabelText(/endereço do link/i);
    await userEvent.clear(link);
    await userEvent.type(link, "ze-cortes");
    await userEvent.type(screen.getByLabelText(/nome da barbearia/i), " Barbearia");

    expect(link).toHaveValue("ze-cortes");
  });

  it("a prévia do link pertence ao campo e acompanha o que foi digitado", async () => {
    montar();
    const campo = screen.getByLabelText(/endereço do link/i);

    expect(campo).toHaveAccessibleDescription(/sua-barbearia/);
    await userEvent.type(screen.getByLabelText(/nome da barbearia/i), "Barbearia do Zé");
    expect(campo).toHaveAccessibleDescription(/barbearia-do-ze/);
  });

  it("avisa que o link, depois de criado, só muda pelo suporte", () => {
    montar();

    expect(screen.getByLabelText(/endereço do link/i)).toHaveAccessibleDescription(
      /só muda com um pedido ao suporte/i
    );
  });

  it("recusa link fora do formato antes de pedir o código", async () => {
    const falso = criarApiClientFalso();
    let chamou = false;
    falso.barbeiro.pedirCodigoDeCadastro = async () => {
      chamou = true;
    };
    montar(falso);

    await preencher({ link: "Zé Barbearia!" });
    await continuar();

    expect(await screen.findByText(/letras minúsculas, números e hífen/i)).toBeInTheDocument();
    expect(chamou).toBe(false);
  });

  it("recusa link reservado antes de pedir o código", async () => {
    const falso = criarApiClientFalso();
    let chamou = false;
    falso.barbeiro.pedirCodigoDeCadastro = async () => {
      chamou = true;
    };
    montar(falso);

    await preencher({ barbearia: "Painel" });
    await continuar();

    expect(await screen.findByText(/esse link é reservado/i)).toBeInTheDocument();
    expect(chamou).toBe(false);
  });

  it("e-mail em branco e senha curta acusam o campo, sem pedir o código", async () => {
    const falso = criarApiClientFalso();
    let chamou = false;
    falso.barbeiro.pedirCodigoDeCadastro = async () => {
      chamou = true;
    };
    montar(falso);

    await preencher({ email: "", senha: "" });
    await continuar();
    expect(await screen.findByText(/informe seu e-mail/i)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/e-mail/i), "ze@barbearia.com");
    await userEvent.type(screen.getByLabelText(/^senha/i), "curta");
    await continuar();
    expect(await screen.findByText(/pelo menos 8 caracteres/i)).toBeInTheDocument();
    expect(chamou).toBe(false);
  });

  // 12/12: o cadastro do dono ganha Confirmar senha, como o do cliente
  // (#464) — mesmas mensagens, mesma regra: com a senha curta, só o erro
  // dela.
  it("Confirmar senha vem logo abaixo de Senha, também com new-password", () => {
    montar();
    const senha = screen.getByLabelText(/^senha/i);
    const confirmacao = screen.getByLabelText(/^confirmar senha/i);
    expect(confirmacao).toHaveAttribute("type", "password");
    expect(confirmacao).toHaveAttribute("autocomplete", "new-password");
    expect(senha.compareDocumentPosition(confirmacao) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("senhas diferentes acusam a confirmação, sem pedir o código", async () => {
    const falso = criarApiClientFalso();
    let chamou = false;
    falso.barbeiro.pedirCodigoDeCadastro = async () => {
      chamou = true;
    };
    montar(falso);

    await preencher({ confirmacao: "segredo124" });
    await continuar();

    expect(await screen.findByText("As senhas não conferem")).toBeInTheDocument();
    expect(screen.getByLabelText(/^confirmar senha/i)).toHaveAttribute("aria-invalid", "true");
    expect(chamou).toBe(false);

    await userEvent.type(screen.getByLabelText(/^confirmar senha/i), "{backspace}3");
    expect(screen.queryByText("As senhas não conferem")).not.toBeInTheDocument();
    await continuar();
    expect(chamou).toBe(true);
  });

  it("confirmação em branco pede pra repetir a senha", async () => {
    const falso = criarApiClientFalso();
    let chamou = false;
    falso.barbeiro.pedirCodigoDeCadastro = async () => {
      chamou = true;
    };
    montar(falso);

    await preencher({ confirmacao: "" });
    await continuar();

    expect(await screen.findByText("Repita a senha")).toBeInTheDocument();
    expect(chamou).toBe(false);
  });

  it("com a senha curta, só o erro da senha", async () => {
    montar();

    await preencher({ senha: "curta", confirmacao: "outra" });
    await continuar();

    expect(await screen.findByText(/pelo menos 8 caracteres/i)).toBeInTheDocument();
    expect(screen.queryByText("As senhas não conferem")).not.toBeInTheDocument();
  });

  it("traduz tentativas_excedidas no cadastro na mensagem da API", async () => {
    const falso = criarApiClientFalso();
    falso.barbeiro.signup = async () => {
      throw new ErroDaApi(429, "tentativas_excedidas", "Muitas tentativas. Tente de novo em 1 hora.");
    };
    montar(falso);

    await preencher();
    await continuar();
    await digitarCodigo();

    expect(await screen.findByText(/tente de novo em 1 hora/i)).toBeInTheDocument();
  });

  it("anuncia os tokens do gerenciador de senhas e do código", async () => {
    montar();

    expect(screen.getByLabelText(/e-mail/i)).toHaveAttribute("autocomplete", "username");
    expect(screen.getByLabelText(/^senha/i)).toHaveAttribute("autocomplete", "new-password");

    await preencher();
    await continuar();
    expect(await screen.findByLabelText(/código/i)).toHaveAttribute("autocomplete", "one-time-code");
  });

  it("começa no nome da barbearia e leva quem já tem conta pro entrar", () => {
    montar();

    expect(screen.getByLabelText(/nome da barbearia/i)).toHaveFocus();
    expect(screen.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/painel/entrar");
  });

  it("diz o que a barbearia ganha, ao lado do formulário", () => {
    montar();

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/crie sua barbearia/i);
    expect(screen.getByText(/link próprio/i)).toBeInTheDocument();
  });

  // Onda C, PR 2: o formato das entradas.
  it("tem a barra do BarChop e separa a barbearia de você", () => {
    montar();

    expect(screen.getByRole("banner")).toHaveTextContent("BarChop");
    expect(screen.getByRole("heading", { level: 2, name: "A barbearia" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Você" })).toBeInTheDocument();
  });

  it("o endereço do link aparece sem o https://", async () => {
    vi.stubEnv("NEXT_PUBLIC_URL_DO_SITE", "https://barchop.com.br");
    try {
      montar();
      await userEvent.type(screen.getByLabelText(/nome da barbearia/i), "GR Barber");

      expect(screen.getByLabelText(/endereço do link/i)).toHaveAccessibleDescription(
        /o link dos seus clientes: gr-barber\.barchop\.com\.br\./i
      );
      expect(screen.getByLabelText(/endereço do link/i)).not.toHaveAccessibleDescription(/https:/);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("no código: título próprio, trocar e-mail no topo e reenviar embaixo", async () => {
    montar();

    await preencher();
    await continuar();

    expect(await screen.findByRole("heading", { level: 1, name: "Confirme seu e-mail" })).toBeInTheDocument();
    const trocar = screen.getByRole("button", { name: /trocar e-mail/i });
    const codigo = screen.getByLabelText(/código/i);
    expect(trocar.compareDocumentPosition(codigo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const reenviar = screen.getByRole("button", { name: /reenviar código/i });
    expect(codigo.compareDocumentPosition(reenviar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
