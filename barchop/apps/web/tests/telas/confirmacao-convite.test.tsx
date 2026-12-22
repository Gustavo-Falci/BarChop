import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarApiClientFalso, ErroDaApi } from "@barchop/api-client";
import { ProvedorDaApi } from "../../src/api/ProvedorDaApi";
import { gravarDadosDoCliente, lerDadosDoCliente } from "../../src/fluxo/dadosDoCliente";
import { sessaoDoCliente } from "../../src/sessao/armazenamento";
import { Confirmacao } from "../../src/telas/Confirmacao";
import { confirmarSemEntrar } from "../ajudantes/confirmar-sem-entrar";
import { navegacaoFalsa } from "../ajudantes/navegacao";

// O convite pra entrar ao finalizar sem conta (22/12, canvas "Cliente:
// entrar ao agendar"). Quem não quer entrar segue como antes.
const MANHA = new Date("2026-09-10T08:00:00-03:00");
const QUERY = { servicos: "s1,s2", data: "2026-09-10", hora: "09:00", profissional: "bb1" };
const LOGIN =
  "/gr-barber/entrar?servicos=s1%2Cs2&data=2026-09-10&hora=09%3A00&profissional=bb1&voltar=confirmar";

function montar(falso = criarApiClientFalso()) {
  render(
    <ProvedorDaApi valor={falso}>
      <Confirmacao agora={MANHA} />
    </ProvedorDaApi>
  );
  return falso;
}

const confirmar = async () =>
  userEvent.click(await screen.findByRole("button", { name: /confirmar agendamento/i }));
const convite = () => screen.findByRole("dialog", { name: "Entre pra cuidar do seu horário" });

describe("confirmação: convite pra entrar", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    navegacaoFalsa.redefinir({ query: QUERY });
    gravarDadosDoCliente({ nome: "João", telefone: "(11) 99999-8888" });
  });

  it("sem conta, confirmar abre o convite e ainda não agenda", async () => {
    const falso = montar();
    await confirmar();

    const janela = await convite();
    expect(within(janela).getByRole("button", { name: "Entrar ou criar conta" })).toHaveFocus();
    expect(within(janela).getByRole("button", { name: "Continuar sem entrar" })).toBeInTheDocument();
    expect(falso.estado.agendamentos).toHaveLength(0);
  });

  it("com o formulário errado, mostra o erro e não abre o convite", async () => {
    sessionStorage.clear();
    montar();
    await confirmar();

    expect(screen.getByText("Informe seu nome")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("'Continuar sem entrar' agenda como antes, uma vez só", async () => {
    const falso = montar();
    await confirmarSemEntrar();

    await screen.findByText(/agendamento confirmado/i);
    expect(falso.estado.agendamentos).toHaveLength(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("fechar volta pra confirmação sem marcar nada", async () => {
    const falso = montar();
    await confirmar();
    await userEvent.click(within(await convite()).getByRole("button", { name: "Fechar" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByLabelText(/nome/i)).toHaveValue("João");
    expect(falso.estado.agendamentos).toHaveLength(0);
  });

  it("'Entrar ou criar conta' leva pro login com o profissional escolhido", async () => {
    montar();
    await confirmar();
    await userEvent.click(within(await convite()).getByRole("button", { name: "Entrar ou criar conta" }));

    expect(navegacaoFalsa.push).toHaveBeenCalledWith(LOGIN);
  });

  it("o 'Já tem conta? Entrar' também leva o profissional, e guarda o que foi digitado", async () => {
    montar();
    await userEvent.type(await screen.findByLabelText(/e-mail/i), "joao@exemplo.com");
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));

    expect(navegacaoFalsa.push).toHaveBeenCalledWith(LOGIN);
    expect(lerDadosDoCliente()).toEqual({
      nome: "João",
      telefone: "(11) 99999-8888",
      email: "joao@exemplo.com",
    });
  });

  it("o e-mail digitado volta preenchido", async () => {
    gravarDadosDoCliente({ nome: "João", telefone: "(11) 99999-8888", email: "joao@exemplo.com" });
    montar();

    expect(await screen.findByLabelText(/e-mail/i)).toHaveValue("joao@exemplo.com");
  });

  it("logada, confirma direto, sem convite", async () => {
    sessaoDoCliente("gr-barber").gravar("token");
    montar();
    await screen.findByLabelText("Quem vai ser atendido");
    await confirmar();

    await screen.findByText(/agendamento confirmado/i);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  // O campo está escondido pra quem entrou: o e-mail do rascunho não pode
  // travar a confirmação nem desviar o lembrete do e-mail do cadastro.
  it.each(["joao@exemplo.com", "joao@"])("logada, o e-mail do rascunho (%s) não vai pra API", async (email) => {
    sessaoDoCliente("gr-barber").gravar("token");
    gravarDadosDoCliente({ nome: "João", telefone: "(11) 99999-8888", email });
    const falso = criarApiClientFalso();
    const agendar = vi.spyOn(falso.publico, "agendar");
    montar(falso);
    await screen.findByLabelText("Quem vai ser atendido");
    await confirmar();

    await screen.findByText(/agendamento confirmado/i);
    expect(agendar.mock.calls[0]?.[1].cliente).not.toHaveProperty("email");
  });

  it("de volta do login, diz que entrou e pede pra confirmar", async () => {
    sessaoDoCliente("gr-barber").gravar("token");
    navegacaoFalsa.redefinir({ query: { ...QUERY, aviso: "entrou" } });
    montar();

    expect(await screen.findByText("Você entrou. Confira o horário e confirme.")).toBeInTheDocument();
  });

  it("o aviso de entrou não aparece pra quem não está na conta", async () => {
    navegacaoFalsa.redefinir({ query: { ...QUERY, aviso: "entrou" } });
    montar();

    await screen.findByLabelText(/nome/i);
    expect(screen.queryByText(/você entrou/i)).toBeNull();
  });

  describe("número que já tem conta", () => {
    async function recusado() {
      const falso = criarApiClientFalso();
      vi.spyOn(falso.publico, "agendar").mockRejectedValue(
        new ErroDaApi(422, "telefone_com_conta", "Esse telefone já tem conta nesta barbearia. Entre para agendar.")
      );
      montar(falso);
      await confirmarSemEntrar();
      return screen.findByRole("dialog", { name: "Esse número já tem conta aqui" });
    }

    it("explica e leva pro login, sem oferecer seguir sem entrar", async () => {
      const janela = await recusado();

      expect(within(janela).getByText("(11) 99999-8888")).toBeInTheDocument();
      expect(within(janela).queryByRole("button", { name: "Continuar sem entrar" })).toBeNull();
      await userEvent.click(within(janela).getByRole("button", { name: "Entrar na minha conta" }));
      expect(navegacaoFalsa.push).toHaveBeenCalledWith(LOGIN);
    });

    it("'Usar outro número' fecha e põe o foco no telefone", async () => {
      const janela = await recusado();
      await userEvent.click(within(janela).getByRole("button", { name: "Usar outro número" }));

      expect(screen.queryByRole("dialog")).toBeNull();
      await waitFor(() => expect(screen.getByLabelText(/telefone/i)).toHaveFocus());
    });
  });
});
