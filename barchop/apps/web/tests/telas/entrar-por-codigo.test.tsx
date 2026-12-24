import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CODIGO_DO_CLIENTE_FALSO,
  CODIGO_DO_SMS_FALSO,
  criarApiClientFalso,
  ErroDaApi,
} from "@barchop/api-client";
import { ProvedorDaApi } from "../../src/api/ProvedorDaApi";
import { gravarCodigoPedido, lerCodigoPedido } from "../../src/fluxo/codigoPedido";
import { gravarDadosDoCliente } from "../../src/fluxo/dadosDoCliente";
import { sessaoDoCliente } from "../../src/sessao/armazenamento";
import { Confirmacao } from "../../src/telas/Confirmacao";
import { Entrar } from "../../src/telas/Entrar";
import { navegacaoFalsa } from "../ajudantes/navegacao";

// Dentro do Instagram o Google não abre: entra-se com o código do e-mail,
// sem senha (ADR-0016, canvas "Cliente: entrar pelo Instagram").
const INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Instagram 350.0";
const ESCOLHAS = { servicos: "s1", data: "2026-09-10", hora: "09:00", profissional: "bb1" };
const NA_CONFIRMACAO =
  "/gr-barber/agendar/confirmar?servicos=s1&data=2026-09-10&hora=09%3A00&aviso=entrou&profissional=bb1";
const EMAIL = "ana@gmail.com";
const TELEFONE = "(11) 98888-7777";

type Falso = ReturnType<typeof criarApiClientFalso>;
const clicar = async (nome: string) => userEvent.click(await screen.findByRole("button", { name: nome }));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/entrar");
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "cliente-de-teste");
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(INSTAGRAM);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("no popup da confirmação", () => {
  beforeEach(() => {
    navegacaoFalsa.redefinir({ query: ESCOLHAS });
    gravarDadosDoCliente({ nome: "Ana Lima", telefone: TELEFONE });
  });

  async function abrir(falso: Falso = criarApiClientFalso()) {
    render(
      <ProvedorDaApi valor={falso}>
        <Confirmacao agora={new Date("2026-09-10T08:00:00-03:00")} />
      </ProvedorDaApi>
    );
    await clicar("Confirmar agendamento");
    await screen.findByRole("dialog");
    return falso;
  }

  async function ateOCodigo(falso?: Falso) {
    const api = await abrir(falso);
    await userEvent.type(within(screen.getByRole("dialog")).getByLabelText("E-mail"), EMAIL);
    await clicar("Receber código");
    await screen.findByRole("dialog", { name: "Digite o código" });
    return api;
  }

  async function digitarCodigo(codigo = CODIGO_DO_CLIENTE_FALSO) {
    await userEvent.type(await screen.findByLabelText("Código do e-mail"), codigo);
    // O "Já tem conta? Entrar" fica atrás da janela, e o jsdom não o esconde.
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Entrar" }));
  }

  it("com conta: entra sem sair da tela e não agenda sozinho", async () => {
    const falso = await ateOCodigo();
    expect(screen.getByLabelText("Código do e-mail")).toHaveFocus();
    await digitarCodigo();

    expect(await screen.findByText("Você entrou. Confira o horário e confirme.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sessaoDoCliente("gr-barber").ler()).toBe("cookie");
    expect(navegacaoFalsa.push).not.toHaveBeenCalled();
    expect(falso.estado.agendamentos).toHaveLength(0);
    expect(lerCodigoPedido("gr-barber")).toBeNull();

    await clicar("Confirmar agendamento");
    await waitFor(() => expect(falso.estado.agendamentos).toHaveLength(1));
  });

  it("primeira vez: usa o nome e o telefone já digitados", async () => {
    const falso = criarApiClientFalso({ emailsSemConta: [EMAIL] });
    const completar = vi.spyOn(falso.publico, "completarCadastroPorCodigo");
    await ateOCodigo(falso);
    await digitarCodigo();

    expect(await screen.findByText(/Você entrou/)).toBeInTheDocument();
    expect(completar).toHaveBeenCalledWith("gr-barber", {
      prova: "prova-do-codigo",
      nome: "Ana Lima",
      telefone: expect.stringMatching(/98888-?7777/),
    });
  });

  it("número com histórico: confirma por SMS, sem mandar senha", async () => {
    const falso = criarApiClientFalso({ emailsSemConta: [EMAIL], telefonesPorSms: ["11988887777", "5511988887777"] });
    const confirmar = vi.spyOn(falso.publico, "confirmarTelefoneDoCadastro");
    await ateOCodigo(falso);
    await digitarCodigo();

    await screen.findByRole("dialog", { name: "Confirme seu número" });
    await userEvent.type(screen.getByLabelText("Código do SMS"), "000000");
    await clicar("Confirmar número");
    expect(await screen.findByText(/Código inválido ou vencido/)).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Código do SMS"));
    await userEvent.type(screen.getByLabelText("Código do SMS"), CODIGO_DO_SMS_FALSO);
    await clicar("Confirmar número");

    expect(await screen.findByText(/Você entrou/)).toBeInTheDocument();
    expect(confirmar.mock.lastCall![1]).toEqual({
      prova: expect.stringContaining("prova-"),
      codigo: CODIGO_DO_SMS_FALSO,
    });
  });

  it("código errado avisa, e reenviar e trocar o e-mail funcionam", async () => {
    const falso = criarApiClientFalso();
    const pedir = vi.spyOn(falso.publico, "pedirCodigoDoCliente");
    await ateOCodigo(falso);
    await digitarCodigo("999999");
    expect(await screen.findByText("Código inválido ou vencido. Confira ou peça outro.")).toBeInTheDocument();
    expect(sessaoDoCliente("gr-barber").ler()).toBeNull();

    await clicar("Mandar outro código");
    expect(await screen.findByText("Mandamos outro código.")).toBeInTheDocument();
    expect(pedir).toHaveBeenCalledTimes(2);

    await clicar("Trocar e-mail");
    expect(within(screen.getByRole("dialog")).getByLabelText("E-mail")).toHaveValue(EMAIL);
    expect(lerCodigoPedido("gr-barber")).toBeNull();
  });

  it("a página recarregada na volta do e-mail ainda espera o código", async () => {
    await ateOCodigo();
    cleanup();
    await abrir();
    expect(screen.getByRole("dialog", { name: "Digite o código" })).toHaveTextContent(EMAIL);
  });

  it("'Continuar sem entrar' agenda como antes", async () => {
    const falso = await abrir();
    await clicar("Continuar sem entrar");
    await waitFor(() => expect(falso.estado.agendamentos).toHaveLength(1));
  });

  it.each([
    ["telefone_com_conta", "Esse número já tem conta aqui", false],
    ["telefone_ja_cadastrado", "Esse telefone já tem histórico aqui", true],
  ])("%s: explica, e trocar o número volta ao campo", async (codigo, titulo, podeSeguir) => {
    const falso = criarApiClientFalso({ emailsSemConta: [EMAIL] });
    falso.publico.completarCadastroPorCodigo = async () => {
      throw new ErroDaApi(422, codigo, "x");
    };
    await ateOCodigo(falso);
    await digitarCodigo();
    await screen.findByRole("dialog", { name: titulo });
    expect(Boolean(screen.queryByRole("button", { name: "Continuar sem entrar" }))).toBe(podeSeguir);
    await clicar("Usar outro número");
    await waitFor(() => expect(screen.getByLabelText(/telefone/i)).toHaveFocus());
  });

  it("trocar o número não pede outro código do e-mail", async () => {
    const falso = criarApiClientFalso({ emailsSemConta: [EMAIL] });
    const original = falso.publico.completarCadastroPorCodigo;
    falso.publico.completarCadastroPorCodigo = async () => {
      throw new ErroDaApi(422, "telefone_com_conta", "x");
    };
    const pedir = vi.spyOn(falso.publico, "pedirCodigoDoCliente");
    await ateOCodigo(falso);
    await digitarCodigo();
    await clicar("Usar outro número");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const completar = vi.fn(original);
    falso.publico.completarCadastroPorCodigo = completar;
    await userEvent.clear(screen.getByLabelText(/telefone/i));
    await userEvent.type(screen.getByLabelText(/telefone/i), "11966665555");
    await clicar("Confirmar agendamento");
    expect(await screen.findByText(/Você entrou/)).toBeInTheDocument();
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(completar).toHaveBeenCalledTimes(1);
    expect(completar.mock.calls[0]![1]).toMatchObject({
      prova: "prova-do-codigo",
      telefone: expect.stringMatching(/96666-?5555/),
    });
  });

  it("SMS fora do ar: cai no aviso do histórico", async () => {
    const falso = criarApiClientFalso({ emailsSemConta: [EMAIL] });
    falso.publico.completarCadastroPorCodigo = async () => ({ telefoneAConfirmar: true, prova: "p" });
    falso.publico.pedirSmsDoCadastro = async () => {
      throw new ErroDaApi(503, "sms_indisponivel", "x");
    };
    await ateOCodigo(falso);
    await digitarCodigo();
    expect(await screen.findByRole("dialog", { name: "Esse telefone já tem histórico aqui" })).toBeInTheDocument();
  });

  it("prova vencida volta ao e-mail com o motivo", async () => {
    const falso = criarApiClientFalso({ emailsSemConta: [EMAIL] });
    falso.publico.completarCadastroPorCodigo = async () => {
      throw new ErroDaApi(422, "prova_vencida", "A confirmação venceu. Comece de novo.");
    };
    await ateOCodigo(falso);
    await digitarCodigo();
    expect(await screen.findByText("A confirmação venceu. Comece de novo.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Receber código" })).toBeInTheDocument();
  });
});

describe("na página de entrar", () => {
  beforeEach(() => navegacaoFalsa.redefinir({ query: { ...ESCOLHAS, voltar: "confirmar" } }));

  function montar(falso: Falso = criarApiClientFalso()) {
    render(
      <ProvedorDaApi valor={falso}>
        <Entrar />
      </ProvedorDaApi>
    );
    return falso;
  }

  async function entrarComCodigo() {
    await userEvent.type(await screen.findByLabelText("E-mail"), EMAIL);
    await clicar("Receber código");
    await userEvent.type(await screen.findByLabelText("Código do e-mail"), CODIGO_DO_CLIENTE_FALSO);
    await clicar("Entrar");
  }

  it("com conta: entra e volta pro horário escolhido", async () => {
    montar();
    expect(screen.getByText(/Seu horário continua escolhido/)).toBeInTheDocument();
    await entrarComCodigo();
    await waitFor(() => expect(navegacaoFalsa.push).toHaveBeenCalledWith(NA_CONFIRMACAO));
    expect(sessaoDoCliente("gr-barber").ler()).toBe("cookie");
  });

  it("primeira vez: pede nome e telefone, e volta pro horário", async () => {
    const falso = montar(criarApiClientFalso({ emailsSemConta: [EMAIL] }));
    const completar = vi.spyOn(falso.publico, "completarCadastroPorCodigo");
    await entrarComCodigo();
    await screen.findByRole("heading", { name: "Falta só dizer quem é você" });
    await clicar("Criar conta e continuar");
    expect(screen.getByText("Informe seu nome")).toBeInTheDocument();
    expect(completar).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText("Nome"), "Ana Lima");
    await userEvent.type(screen.getByLabelText("Telefone (WhatsApp)"), "11988887777");
    await clicar("Criar conta e continuar");
    await waitFor(() => expect(navegacaoFalsa.push).toHaveBeenCalledWith(NA_CONFIRMACAO));
    expect(completar).toHaveBeenCalledWith("gr-barber", {
      prova: "prova-do-codigo",
      nome: "Ana Lima",
      telefone: TELEFONE,
    });
  });

  it("quem acabou de agendar sem entrar leva o horário pra conta", async () => {
    navegacaoFalsa.redefinir({ query: { criar: "1" } });
    sessionStorage.setItem(
      "agendamento.confirmado",
      JSON.stringify({
        slug: "gr-barber",
        agendamento: { id: "a9", data: "2026-11-06", horaInicio: "14:30", servicos: [] },
        linkDoHorario: "x",
        nome: "Ana Lima",
        telefone: TELEFONE,
        tokenDaConta: "conta-a9",
      })
    );
    const falso = montar(criarApiClientFalso({ emailsSemConta: [EMAIL] }));
    const completar = vi.spyOn(falso.publico, "completarCadastroPorCodigo");
    expect(screen.getByRole("heading", { name: "Criar conta" })).toBeInTheDocument();
    await entrarComCodigo();
    await clicar("Criar conta e continuar");
    expect(await screen.findByRole("heading", { name: "Conta criada" })).toBeInTheDocument();
    expect(completar).toHaveBeenCalledWith("gr-barber", expect.objectContaining({ tokenDaConta: "conta-a9" }));
  });

  it("prova vencida volta ao e-mail com o motivo", async () => {
    const falso = criarApiClientFalso({ emailsSemConta: [EMAIL] });
    falso.publico.completarCadastroPorCodigo = async () => {
      throw new ErroDaApi(422, "prova_vencida", "A confirmação venceu. Comece de novo.");
    };
    gravarDadosDoCliente({ nome: "Ana Lima", telefone: TELEFONE });
    montar(falso);
    await entrarComCodigo();
    await clicar("Criar conta e continuar");
    expect(await screen.findByRole("alert")).toHaveTextContent("venceu");
    expect(screen.getByRole("button", { name: "Receber código" })).toBeInTheDocument();
  });

  it("quem prefere a senha usa a senha, e pode voltar ao código", async () => {
    montar();
    await clicar("Prefiro entrar com senha");
    expect(screen.getByLabelText("Senha")).toBeInTheDocument();
    await clicar("Receber um código no e-mail");
    expect(screen.getByRole("button", { name: "Receber código" })).toBeInTheDocument();
  });

  it("vale também sem o Client ID do Google no build", async () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "");
    montar();
    expect(await screen.findByRole("button", { name: "Receber código" })).toBeInTheDocument();
  });

  it("fora do aplicativo, nada muda", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 Chrome/130 Safari/537.36");
    montar();
    expect(screen.getByLabelText("Senha")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Receber código" })).toBeNull();
  });
});

describe("o código pedido", () => {
  it("vale 10 minutos, só na barbearia dele, e conteúdo torto é ausência", () => {
    gravarCodigoPedido("gr-barber", EMAIL);
    expect(lerCodigoPedido("gr-barber")).toBe(EMAIL);
    expect(lerCodigoPedido("outra")).toBeNull();
    expect(lerCodigoPedido("gr-barber", Date.now() + 10 * 60 * 1000 + 1)).toBeNull();
    sessionStorage.setItem("entrada.codigo", "{torto");
    expect(lerCodigoPedido("gr-barber")).toBeNull();
  });
});
