import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CODIGO_DO_CLIENTE_FALSO,
  CODIGO_DO_SMS_FALSO,
  criarApiClientFalso,
  ErroDaApi,
  type DefinicaoDeSenhaDoCliente,
  type DestinoDoCodigo,
} from "@barchop/api-client";
import { ProvedorDaApi } from "../../src/api/ProvedorDaApi";
import { Entrar } from "../../src/telas/Entrar";
import { sessaoDoCliente } from "../../src/sessao/armazenamento";
import { navegacaoFalsa } from "../ajudantes/navegacao";

// Criar conta (06/11): antes ficava escondido atrás do "Receber um
// código no e-mail", junto com o esqueci a senha. Agora tem botão
// próprio no Entrar e uma chamada na tela de sucesso do agendamento,
// que chega aqui com o formulário preenchido e o token do agendamento.

function montar(falso = criarApiClientFalso()) {
  render(
    <ProvedorDaApi valor={falso}>
      <Entrar />
    </ProvedorDaApi>
  );
  return falso;
}

// O que a tela de sucesso grava na aba depois de agendar sem conta.
function gravarAgendamentoRecente(extra: Record<string, unknown> = {}) {
  sessionStorage.setItem(
    "agendamento.confirmado",
    JSON.stringify({
      slug: "gr-barber",
      agendamento: {
        id: "a9",
        data: "2026-11-06",
        horaInicio: "14:30",
        horaFim: "15:15",
        status: "pendente",
        origem: "cliente",
        observacoes: null,
        servicos: [],
        barbeiro: { id: "bb1", nome: "Rafael" },
        presencaConfirmadaEm: null,
      },
      linkDoHorario: "https://gr-barber.barchop.com.br/lembrete/x",
      telefone: "(11) 99999-8888",
      nome: "Lucas Andrade",
      email: "lucas@exemplo.com",
      tokenDaConta: "conta-a9",
      ...extra,
    })
  );
}

function espiarCriacao(falso: ReturnType<typeof criarApiClientFalso>) {
  const pedidos: DefinicaoDeSenhaDoCliente[] = [];
  const original = falso.publico.definirSenhaDoCliente;
  falso.publico.definirSenhaDoCliente = async (slug, definicao) => {
    pedidos.push(definicao);
    return original(slug, definicao);
  };
  return pedidos;
}

async function preencherDados({
  nome = "Maria Souza",
  telefone = "11988887777",
  email = "maria@exemplo.com",
  senha = "segredo123",
  confirmacao = senha,
}: { nome?: string; telefone?: string; email?: string; senha?: string; confirmacao?: string } = {}) {
  if (nome) await userEvent.type(screen.getByLabelText(/^nome$/i), nome);
  if (telefone) await userEvent.type(screen.getByLabelText(/telefone/i), telefone);
  if (email) await userEvent.type(screen.getByLabelText(/e-mail/i), email);
  await preencherSenhas(senha, confirmacao);
}

// Os campos de senha moram na 1ª etapa (11/12): quem chega preenchido
// do agendamento ainda precisa criar a senha.
async function preencherSenhas(senha = "segredo123", confirmacao = senha) {
  if (senha) await userEvent.type(screen.getByLabelText(/^senha$/i), senha);
  if (confirmacao) await userEvent.type(screen.getByLabelText(/^confirmar senha$/i), confirmacao);
}

async function confirmarCodigo(codigo = CODIGO_DO_CLIENTE_FALSO) {
  await userEvent.type(await screen.findByLabelText(/^código$/i), codigo);
  await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
}

function etapaAtual() {
  const etapas = screen.getByRole("list", { name: "Etapas" });
  return within(etapas)
    .getAllByRole("listitem")
    .find((item) => item.getAttribute("aria-current") === "step")?.textContent;
}

describe("criar conta", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    navegacaoFalsa.redefinir();
  });

  it("o Criar conta do Entrar abre o formulário; Já tenho conta volta", async () => {
    montar();

    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));

    expect(screen.getByRole("heading", { level: 1, name: "Criar conta" })).toBeInTheDocument();
    expect(screen.getByLabelText(/telefone/i)).toHaveAttribute("autocomplete", "tel");
    await userEvent.click(screen.getByRole("button", { name: "Já tenho conta" }));
    expect(screen.getByRole("heading", { level: 1, name: "Entrar" })).toBeInTheDocument();
  });

  it("?criar=1 abre direto no Criar conta", () => {
    navegacaoFalsa.redefinir({ query: { criar: "1" } });
    montar();

    expect(screen.getByRole("heading", { level: 1, name: "Criar conta" })).toBeInTheDocument();
  });

  it("confere nome, telefone e e-mail antes de mandar o código", async () => {
    const falso = montar();
    const pedidos: DestinoDoCodigo[] = [];
    falso.publico.pedirCodigoDoCliente = async (_slug, destino) => {
      pedidos.push(destino);
    };
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await preencherDados({ nome: "", telefone: "9999", email: "nao-e-email" });

    await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));

    expect(screen.getByText("Informe seu nome")).toBeInTheDocument();
    expect(screen.getByText(/informe o ddd e o número/i)).toBeInTheDocument();
    expect(screen.getByText(/informe um e-mail válido/i)).toBeInTheDocument();
    expect(pedidos).toEqual([]);
  });

  it("senhas diferentes: acusa a confirmação e não manda o código", async () => {
    const falso = montar();
    const pedidos: DestinoDoCodigo[] = [];
    falso.publico.pedirCodigoDoCliente = async (_slug, destino) => {
      pedidos.push(destino);
    };
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await preencherDados({ senha: "segredo123", confirmacao: "segredo124" });

    await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));

    expect(screen.getByText("As senhas não conferem")).toBeInTheDocument();
    expect(screen.getByLabelText(/^confirmar senha$/i)).toHaveAttribute("aria-invalid", "true");
    expect(pedidos).toEqual([]);
  });

  it("senha curta ou sem confirmação acusa na etapa dos dados", async () => {
    const falso = montar();
    const pedidos: DestinoDoCodigo[] = [];
    falso.publico.pedirCodigoDoCliente = async (_slug, destino) => {
      pedidos.push(destino);
    };
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await preencherDados({ senha: "curta", confirmacao: "" });

    await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));

    expect(screen.getByText(/a senha deve ter pelo menos 8 caracteres/i)).toBeInTheDocument();
    expect(screen.getByText("Repita a senha")).toBeInTheDocument();
    expect(pedidos).toEqual([]);
  });

  it("as etapas acompanham: dados, código, pronto", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    expect(etapaAtual()).toMatch(/seus dados/i);

    await preencherDados();
    await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));
    await screen.findByRole("heading", { level: 1, name: "Confirme seu e-mail" });
    expect(etapaAtual()).toMatch(/código/i);
    // A etapa do código só pede o código: a senha já veio da anterior.
    expect(screen.queryByLabelText(/senha/i)).not.toBeInTheDocument();

    await confirmarCodigo();
    await screen.findByRole("heading", { level: 1, name: "Conta criada" });
    expect(etapaAtual()).toMatch(/pronto/i);
  });

  it("corrigir os dados volta com as senhas preenchidas", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await preencherDados();
    await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));
    await screen.findByRole("heading", { level: 1, name: "Confirme seu e-mail" });

    await userEvent.click(screen.getByRole("button", { name: "Corrigir os dados" }));

    expect(screen.getByLabelText(/^senha$/i)).toHaveValue("segredo123");
    expect(screen.getByLabelText(/^confirmar senha$/i)).toHaveValue("segredo123");
  });

  it("cria a conta: código pro e-mail, senha, sessão gravada e a conta pronta", async () => {
    const falso = montar();
    const pedidos = espiarCriacao(falso);
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await preencherDados();
    await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));
    expect(await screen.findByText("maria@exemplo.com")).toBeInTheDocument();

    await confirmarCodigo();

    expect(await screen.findByRole("heading", { level: 1, name: "Conta criada" })).toBeInTheDocument();
    expect(sessaoDoCliente("gr-barber").ler()).toBe("cookie");
    expect(pedidos).toEqual([
      {
        email: "maria@exemplo.com",
        telefone: "(11) 98888-7777",
        nome: "Maria Souza",
        codigo: CODIGO_DO_CLIENTE_FALSO,
        senha: "segredo123",
      },
    ]);
    expect(screen.getByRole("link", { name: "Ver meus horários" })).toHaveAttribute(
      "href",
      "/gr-barber/minha-conta"
    );
  });

  it("a conta pronta lista os horários marcados que vieram junto", async () => {
    const falso = criarApiClientFalso();
    const [servico] = await falso.publico.servicos("gr-barber");
    await falso.publico.agendar("gr-barber", {
      servicoIds: [servico.id],
      data: "2026-12-01",
      horaInicio: "10:00",
      cliente: { nome: "Maria", telefone: "(11) 98888-7777" },
    });
    montar(falso);
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await preencherDados();
    await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));

    await confirmarCodigo();

    expect(await screen.findByText(/10:00 · terça, 1 de dezembro/i)).toBeInTheDocument();
    expect(screen.getByText(/já estão nela/i)).toBeInTheDocument();
  });

  it("sem horário marcado, a conta pronta só confirma, sem mandar entrar de novo", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await preencherDados();
    await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));

    await confirmarCodigo();

    expect(await screen.findByText("Sua conta está pronta.")).toBeInTheDocument();
    expect(screen.queryByText(/já estão nela/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: /horários/i })).not.toBeInTheDocument();
  });

  it("vindo do agendamento: chega preenchido, manda o token e apaga o cartão salvo", async () => {
    gravarAgendamentoRecente();
    navegacaoFalsa.redefinir({ query: { criar: "1" } });
    const falso = montar();
    const pedidos = espiarCriacao(falso);

    expect(screen.getByText(/trouxemos o que você digitou no agendamento/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^nome$/i)).toHaveValue("Lucas Andrade");
    expect(screen.getByLabelText(/telefone/i)).toHaveValue("(11) 99999-8888");
    expect(screen.getByLabelText(/e-mail/i)).toHaveValue("lucas@exemplo.com");

    await preencherSenhas();
    await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));
    await confirmarCodigo();

    await screen.findByRole("heading", { level: 1, name: "Conta criada" });
    expect(pedidos[0]).toMatchObject({
      email: "lucas@exemplo.com",
      telefone: "(11) 99999-8888",
      tokenDaConta: "conta-a9",
    });
    // Com a conta, o cartão do link na tela de sucesso perdeu a razão.
    expect(sessionStorage.getItem("agendamento.confirmado")).toBeNull();
  });

  it("trocou o telefone do agendamento: não manda o token", async () => {
    gravarAgendamentoRecente();
    navegacaoFalsa.redefinir({ query: { criar: "1" } });
    const falso = montar();
    const pedidos = espiarCriacao(falso);
    const telefone = screen.getByLabelText(/telefone/i);
    await userEvent.clear(telefone);
    await userEvent.type(telefone, "11977776666");
    await preencherSenhas();

    await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));
    await confirmarCodigo();

    await screen.findByRole("heading", { level: 1, name: "Conta criada" });
    expect(pedidos[0]).not.toHaveProperty("tokenDaConta");
  });

  it("o cartão de outra barbearia não preenche nada", () => {
    gravarAgendamentoRecente({ slug: "outra-barbearia" });
    navegacaoFalsa.redefinir({ query: { criar: "1" } });
    montar();

    expect(screen.queryByText(/trouxemos o que você digitou/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^nome$/i)).toHaveValue("");
  });

  it("código errado acusa o campo do código, sem sair da etapa", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await preencherDados();
    await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));

    await confirmarCodigo("000000");

    expect(await screen.findByText(/código inválido ou vencido/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Confirme seu e-mail" })).toBeInTheDocument();
  });

  it("telefone com histórico: explica, pede pela barbearia no WhatsApp e deixa trocar o telefone", async () => {
    // Uma cópia do perfil: o padrão do dublê é compartilhado entre testes.
    const perfil = { ...criarApiClientFalso().estado.perfil, whatsapp: "(11) 98765-0000" };
    const falso = criarApiClientFalso({ telefonesComHistorico: ["11988887777"], perfil });
    montar(falso);
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await preencherDados();
    await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));

    await confirmarCodigo();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Esse telefone já tem histórico aqui" })
    ).toBeInTheDocument();
    expect(sessaoDoCliente("gr-barber").ler()).toBeNull();
    const pedir = await screen.findByRole("link", { name: "Pedir pelo WhatsApp" });
    expect(pedir.getAttribute("href")).toContain("https://wa.me/5511987650000?text=");
    expect(decodeURIComponent(pedir.getAttribute("href")!)).toContain("maria@exemplo.com");

    await userEvent.click(screen.getByRole("button", { name: "Usar outro telefone" }));
    expect(screen.getByRole("heading", { level: 1, name: "Criar conta" })).toBeInTheDocument();
    expect(screen.getByLabelText(/telefone/i)).toHaveValue("(11) 98888-7777");
  });

  it("telefone com histórico e barbearia sem WhatsApp: oferece ligar", async () => {
    const falso = criarApiClientFalso();
    falso.publico.definirSenhaDoCliente = async () => {
      throw new ErroDaApi(422, "telefone_ja_cadastrado", "");
    };
    montar(falso);
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await preencherDados();
    await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));

    await confirmarCodigo();

    const ligar = await screen.findByRole("link", { name: "Ligar pra barbearia" });
    expect(ligar).toHaveAttribute("href", "tel:1133334444");
  });

  // O número já tem cadastro sem conta: o SMS prova que é da pessoa
  // (22/12, ADR-0014).
  describe("confirmar o número por SMS", () => {
    async function chegarNoSms(falso = criarApiClientFalso({ telefonesPorSms: ["11988887777"] })) {
      const pedirSms = vi.spyOn(falso.publico, "pedirSmsDoCadastro");
      const confirmar = vi.spyOn(falso.publico, "confirmarTelefoneDoCadastro");
      montar(falso);
      await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
      await preencherDados();
      await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));
      await confirmarCodigo();
      return { falso, pedirSms, confirmar };
    }

    const tela = () => screen.findByRole("heading", { level: 1, name: "Confirme seu número" });

    async function digitar(codigo: string) {
      await userEvent.type(screen.getByLabelText("Código do SMS"), codigo);
      await userEvent.click(screen.getByRole("button", { name: "Confirmar número" }));
    }

    it("manda o SMS sozinho, e o código cria a conta", async () => {
      const { pedirSms, confirmar } = await chegarNoSms();
      await tela();
      expect(pedirSms).toHaveBeenCalledExactlyOnceWith("gr-barber", "prova-11988887777");
      expect(screen.getByText("(11) 98888-7777")).toBeInTheDocument();
      // Ainda não é conta: nada de sessão antes do número provado.
      expect(sessaoDoCliente("gr-barber").ler()).toBeNull();

      await digitar(CODIGO_DO_SMS_FALSO);

      await screen.findByRole("heading", { level: 1, name: "Conta criada" });
      expect(confirmar).toHaveBeenCalledWith("gr-barber", {
        prova: "prova-11988887777",
        codigo: CODIGO_DO_SMS_FALSO,
        senha: "segredo123",
      });
      expect(sessaoDoCliente("gr-barber").ler()).not.toBeNull();
    });

    it("código errado fica na tela, e dá pra mandar outro SMS", async () => {
      const { pedirSms } = await chegarNoSms();
      await tela();
      await digitar("000000");
      expect(await screen.findByText(/código inválido ou vencido/i)).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Mandar outro SMS" }));
      expect(await screen.findByText("Mandamos outro código.")).toBeInTheDocument();
      expect(pedirSms).toHaveBeenCalledTimes(2);
    });

    it("sem SMS disponível, segue pela barbearia", async () => {
      const falso = criarApiClientFalso({ telefonesPorSms: ["11988887777"] });
      falso.publico.pedirSmsDoCadastro = async () => {
        throw new ErroDaApi(422, "sms_indisponivel", "Não foi possível mandar o SMS agora.");
      };
      await chegarNoSms(falso);
      await screen.findByRole("heading", { level: 1, name: "Esse telefone já tem histórico aqui" });
    });

    it("com o limite do número, a tela do código abre e diz quanto esperar", async () => {
      // Um SMS de antes pode ainda valer: não é caso de desistir.
      const falso = criarApiClientFalso({ telefonesPorSms: ["11988887777"] });
      falso.publico.pedirSmsDoCadastro = async () => {
        throw new ErroDaApi(429, "tentativas_excedidas", "Muitas tentativas. Tente de novo em 9 minutos.");
      };
      await chegarNoSms(falso);
      await tela();
      expect(screen.getByText(/tente de novo em 9 minutos/i)).toBeInTheDocument();
    });

    it("quem não recebe pede ajuda à barbearia; quem errou o número corrige", async () => {
      await chegarNoSms();
      await tela();
      await userEvent.click(screen.getByRole("button", { name: "Pedir ajuda à barbearia" }));
      await userEvent.click(await screen.findByRole("button", { name: "Usar outro telefone" }));
      expect(screen.getByLabelText(/telefone/i)).toHaveValue("(11) 98888-7777");
    });

    it("prova vencida volta pros dados, dizendo por quê", async () => {
      const { confirmar } = await chegarNoSms();
      await tela();
      confirmar.mockRejectedValue(new ErroDaApi(422, "prova_vencida", "A confirmação venceu. Comece de novo."));
      await digitar(CODIGO_DO_SMS_FALSO);
      expect(await screen.findByText("A confirmação venceu. Comece de novo.")).toBeInTheDocument();
      expect(screen.getByRole("heading", { level: 1, name: "Criar conta" })).toBeInTheDocument();
    });
  });

  it("número que já tem conta: explica e leva pro login", async () => {
    const falso = criarApiClientFalso();
    falso.publico.definirSenhaDoCliente = async () => {
      throw new ErroDaApi(422, "telefone_com_conta", "");
    };
    montar(falso);
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await preencherDados();
    await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));
    await confirmarCodigo();

    await screen.findByRole("heading", { level: 1, name: "Esse número já tem conta aqui" });
    expect(screen.getByText("(11) 98888-7777")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Entrar na minha conta" }));
    expect(screen.getByRole("heading", { level: 1, name: "Entrar" })).toBeInTheDocument();
  });

  // Vindo do convite da confirmação (22/12): o horário ainda não foi
  // marcado, e a conta não pode virar um desvio sem volta.
  describe("no meio de um agendamento", () => {
    const VOLTA =
      "/gr-barber/agendar/confirmar?servicos=s1&data=2026-09-10&hora=09%3A00&profissional=bb1";

    beforeEach(() => {
      navegacaoFalsa.redefinir({
        query: { voltar: "confirmar", servicos: "s1", data: "2026-09-10", hora: "09:00", profissional: "bb1" },
      });
      sessionStorage.setItem(
        "agendamento.cliente",
        JSON.stringify({ nome: "Maria Souza", telefone: "(11) 98888-7777", email: "maria@exemplo.com" })
      );
    });

    async function criarConta() {
      await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
      await userEvent.type(screen.getByLabelText(/^senha$/i), "segredo123");
      await userEvent.type(screen.getByLabelText(/confirmar senha/i), "segredo123");
      await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));
      await confirmarCodigo();
    }

    it("chega preenchido, e a conta pronta leva de volta pro horário que falta confirmar", async () => {
      montar();
      await criarConta();

      await screen.findByRole("heading", { level: 1, name: "Conta criada" });
      expect(screen.getByText("Falta confirmar este horário")).toBeInTheDocument();
      expect(screen.getByText(/09:00 · quinta/)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Voltar e confirmar" })).toHaveAttribute(
        "href",
        VOLTA.replace("&profissional", "&aviso=entrou&profissional")
      );
    });

    it("telefone com histórico ainda deixa voltar e agendar sem conta", async () => {
      montar(criarApiClientFalso({ telefonesComHistorico: ["11988887777"] }));
      await criarConta();

      await screen.findByRole("heading", { level: 1, name: "Esse telefone já tem histórico aqui" });
      expect(screen.getByRole("link", { name: "Voltar ao agendamento" })).toHaveAttribute("href", VOLTA);
      expect(screen.queryByText(/seus horários continuam marcados/i)).toBeNull();

      // O número pode já ter senha, e a API não diz: aí só entrando.
      await userEvent.click(screen.getByRole("button", { name: "Entre com o e-mail dela" }));
      expect(screen.getByRole("heading", { level: 1, name: "Entrar" })).toBeInTheDocument();
    });
  });

  it("mandar outro código vai pro mesmo e-mail", async () => {
    const falso = montar();
    const pedidos: DestinoDoCodigo[] = [];
    falso.publico.pedirCodigoDoCliente = async (_slug, destino) => {
      pedidos.push(destino);
    };
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await preencherDados();
    await userEvent.click(screen.getByRole("button", { name: "Mandar o código" }));
    await screen.findByRole("heading", { level: 1, name: "Confirme seu e-mail" });

    await userEvent.click(screen.getByRole("button", { name: "Mandar outro código" }));

    await waitFor(() =>
      expect(pedidos).toEqual([{ email: "maria@exemplo.com" }, { email: "maria@exemplo.com" }])
    );
  });
});
