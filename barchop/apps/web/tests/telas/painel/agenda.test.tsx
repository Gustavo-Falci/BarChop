import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { criarApiClientFalso, ErroDaApi } from "@barchop/api-client";
import { Agenda } from "../../../src/telas/painel/Agenda";
import { navegacaoFalsa } from "../../ajudantes/navegacao";
import { montarPainel } from "../../ajudantes/painel";

// 2026-09-08 é uma terça-feira.
const AGORA = new Date("2026-09-08T10:00:00-03:00");

function semear() {
  return criarApiClientFalso({
    clientes: [
      { id: "c1", nome: "João Silva", telefone: "(11) 99999-0001", email: null, temConta: false },
    ],
    agendamentos: [
      {
        id: "a1",
        clienteId: "c1",
        data: "2026-09-08",
        horaInicio: "11:00",
        horaFim: "11:30",
        status: "confirmado",
        origem: "cliente",
        observacoes: null,
        servicos: [
          { servicoId: "s1", nome: "Corte", precoNoMomento: "40.00", duracaoNoMomento: 30 },
        ],
      },
    ],
  });
}

describe("agenda", () => {
  beforeEach(() => {
    localStorage.clear();
    navegacaoFalsa.redefinir({
      pathname: "/painel/agenda",
      query: { data: "2026-09-08" },
    });
  });

  it("sem ?vista= na URL, abre na semana", async () => {
    montarPainel(<Agenda agora={AGORA} />, semear());

    expect(await screen.findByRole("button", { name: "Semana" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    // Sete colunas: a semana de 2026-09-08 vai de domingo 06 a sábado 12.
    expect(screen.getByRole("button", { name: "6 de setembro" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "12 de setembro" })).toBeInTheDocument();
  });

  it("pede largura cheia, em vez da medida das telas de leitura", async () => {
    // A agenda é grade, não texto: a medida de 1180px do container serve
    // lista e formulário, e aqui só espreme as sete colunas. O atributo
    // é o que o container lê para abrir mão do limite — sem ele a tela
    // volta a estreitar sem nada quebrar.
    montarPainel(<Agenda agora={AGORA} />, semear());

    await screen.findByRole("button", { name: "Semana" });

    expect(screen.getByTestId("agenda").dataset.largura).toBe("cheia");
  });

  it("sem ?data= na URL, mostra hoje", async () => {
    // Herdado da tela antiga: a data padrão sai do relógio, não de uma
    // constante — e `agora` é parâmetro justamente pra isso ser testável.
    navegacaoFalsa.redefinir({ pathname: "/painel/agenda" });

    montarPainel(<Agenda agora={AGORA} />, semear());

    // A semana de hoje (08/09) começa no domingo 06.
    expect(
      await screen.findByRole("button", { name: "6 de setembro" })
    ).toBeInTheDocument();
  });

  it("mostra o agendamento na vista de dia", async () => {
    navegacaoFalsa.redefinir({
      pathname: "/painel/agenda",
      query: { data: "2026-09-08", vista: "dia" },
    });

    montarPainel(<Agenda agora={AGORA} />, semear());

    expect(await screen.findByRole("button", { name: /João Silva/ })).toBeInTheDocument();
  });

  it("clicar numa faixa livre leva ao novo agendamento com data e hora", async () => {
    navegacaoFalsa.redefinir({
      pathname: "/painel/agenda",
      query: { data: "2026-09-08", vista: "dia" },
    });

    montarPainel(<Agenda agora={AGORA} />, semear());

    await userEvent.click(await screen.findByRole("button", { name: "14:00" }));

    expect(navegacaoFalsa.push).toHaveBeenCalledWith(
      "/painel/agendamentos/novo?data=2026-09-08&hora=14%3A00"
    );
  });

  it("trocar de vista preserva a data", async () => {
    montarPainel(<Agenda agora={AGORA} />, semear());

    await userEvent.click(await screen.findByRole("button", { name: "Mês" }));

    // Setembro, não o mês corrente do relógio da máquina.
    expect(navegacaoFalsa.push).toHaveBeenCalledWith(
      "/painel/agenda?vista=mes&data=2026-09-08"
    );
  });

  it("andar na vista de semana pula sete dias", async () => {
    montarPainel(<Agenda agora={AGORA} />, semear());

    await userEvent.click(
      await screen.findByRole("button", { name: "Próximo período" })
    );

    expect(navegacaoFalsa.push).toHaveBeenCalledWith(
      "/painel/agenda?vista=semana&data=2026-09-15"
    );
  });

  it("andar na vista de mês pula um mês", async () => {
    navegacaoFalsa.redefinir({
      pathname: "/painel/agenda",
      query: { data: "2026-09-08", vista: "mes" },
    });

    montarPainel(<Agenda agora={AGORA} />, semear());

    await userEvent.click(
      await screen.findByRole("button", { name: "Período anterior" })
    );

    expect(navegacaoFalsa.push).toHaveBeenCalledWith(
      "/painel/agenda?vista=mes&data=2026-08-08"
    );
  });

  it("clicar num dia do mês abre aquele dia", async () => {
    navegacaoFalsa.redefinir({
      pathname: "/painel/agenda",
      query: { data: "2026-09-08", vista: "mes" },
    });

    montarPainel(<Agenda agora={AGORA} />, semear());

    await userEvent.click(
      await screen.findByRole("button", { name: "15 de setembro" })
    );

    expect(navegacaoFalsa.push).toHaveBeenCalledWith(
      "/painel/agenda?vista=dia&data=2026-09-15"
    );
  });

  it("clicar no cabeçalho de um dia da semana abre aquele dia", async () => {
    // Herdado da faixa de dias da tela antiga, que trocava a data na URL:
    // a coluna da semana faz o mesmo papel, indo para a vista de dia.
    montarPainel(<Agenda agora={AGORA} />, semear());

    await userEvent.click(
      await screen.findByRole("button", { name: "9 de setembro" })
    );

    expect(navegacaoFalsa.push).toHaveBeenCalledWith(
      "/painel/agenda?vista=dia&data=2026-09-09"
    );
  });

  it("vista inválida na URL cai na semana, sem quebrar", async () => {
    navegacaoFalsa.redefinir({
      pathname: "/painel/agenda",
      query: { data: "2026-09-08", vista: "banana" },
    });

    montarPainel(<Agenda agora={AGORA} />, semear());

    expect(await screen.findByRole("button", { name: "Semana" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("erro ao carregar horários avisa, em vez de ficar carregando pra sempre", async () => {
    const falso = semear();
    falso.barbeiro.horarios = async () => {
      throw new ErroDaApi(500, "erro_interno", "Falha ao buscar horários.");
    };

    montarPainel(<Agenda agora={AGORA} />, falso);

    expect(await screen.findByText("Falha ao buscar horários.")).toBeInTheDocument();
  });
});

// O resto da suíte passa `agora` fixo e nunca toca o relógio. Aqui o
// assunto É o relógio: a régua tem que andar sozinha com a aba aberta,
// e isso só se prova com tempo que passa. Fake timers ficam presos a
// este bloco; `shouldAdvanceTime` deixa as promessas do dublê da API
// resolverem sem que cada teste precise empurrar o tempo à mão.
describe("agenda — régua do agora com o relógio de verdade", () => {
  beforeEach(() => {
    localStorage.clear();
    navegacaoFalsa.redefinir({
      pathname: "/painel/agenda",
      query: { data: "2026-09-08" },
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-09-08T10:02:30-03:00"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("anda a cada minuto, sem recarregar a tela", async () => {
    montarPainel(<Agenda />, semear());

    const regua = await screen.findByTestId("regua-do-agora");
    expect(regua.style.getPropertyValue("--linha")).toBe("13");
    expect(regua.style.getPropertyValue("--fracao")).toBe("0.4");

    // 10:02:30 + 3 min = 10:05:30: a régua cruza para a linha seguinte.
    act(() => {
      vi.advanceTimersByTime(3 * 60_000);
    });

    const depois = screen.getByTestId("regua-do-agora");
    expect(depois.style.getPropertyValue("--linha")).toBe("14");
    expect(depois.style.getPropertyValue("--fracao")).toBe("0");
  });
});

// Painel v2, marco 6: a faixa de resumo e o botão "Agora".
describe("agenda — resumo e agora", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function resumo() {
    return screen.findByRole("list", { name: /resumo/i });
  }

  it("o dia de hoje resume agendamentos, o que falta, o previsto e a ocupação", async () => {
    // Um corte das 11:00 (R$ 40) às 10:00: ainda vem. Ocupação: 30 min
    // de 540 de trabalho no dublê → 6%.
    navegacaoFalsa.redefinir({ pathname: "/painel/agenda", query: { data: "2026-09-08", vista: "dia" } });
    montarPainel(<Agenda agora={AGORA} />, semear());

    const itens = (await resumo()).textContent?.replace(/\s/g, " ");
    expect(itens).toContain("1 agendamento");
    expect(itens).toContain("1 ainda hoje");
    expect(itens).toContain("Previsto R$ 40,00");
    expect(await screen.findByText("Ocupação 6%")).toBeInTheDocument();
  });

  it("outro dia não diz 'ainda hoje'", async () => {
    navegacaoFalsa.redefinir({ pathname: "/painel/agenda", query: { data: "2026-09-09", vista: "dia" } });
    montarPainel(<Agenda agora={AGORA} />, semear());

    const lista = await resumo();
    expect(lista.textContent).toContain("Nenhum agendamento");
    expect(lista.textContent).not.toMatch(/ainda hoje/);
  });

  it("a semana resume agendamentos e previsto, sem ocupação", async () => {
    navegacaoFalsa.redefinir({ pathname: "/painel/agenda", query: { data: "2026-09-08", vista: "semana" } });
    montarPainel(<Agenda agora={AGORA} />, semear());

    const lista = await screen.findByRole("list", { name: "Resumo da semana" });
    expect(lista.textContent?.replace(/\s/g, " ")).toContain("Previsto R$ 40,00");
    expect(lista.textContent).not.toMatch(/ocupação/i);
  });

  it("Agora, já em hoje, rola até a régua do agora", async () => {
    const rolar = vi.fn();
    Element.prototype.scrollIntoView = rolar;
    navegacaoFalsa.redefinir({ pathname: "/painel/agenda", query: { data: "2026-09-08", vista: "dia" } });
    montarPainel(<Agenda agora={AGORA} />, semear());

    await screen.findByTestId("regua-do-agora");
    await userEvent.click(screen.getByRole("button", { name: "Agora" }));

    expect(rolar).toHaveBeenCalledWith({ block: "center", behavior: "smooth" });
  });

  it("Agora, em outro dia, volta pra hoje na mesma vista", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    navegacaoFalsa.redefinir({ pathname: "/painel/agenda", query: { data: "2026-09-20", vista: "dia" } });
    montarPainel(<Agenda agora={AGORA} />, semear());

    await userEvent.click(await screen.findByRole("button", { name: "Agora" }));

    expect(navegacaoFalsa.push).toHaveBeenCalledWith("/painel/agenda?vista=dia&data=2026-09-08");
  });

  it("no mês não há Agora", async () => {
    navegacaoFalsa.redefinir({ pathname: "/painel/agenda", query: { data: "2026-09-08", vista: "mes" } });
    montarPainel(<Agenda agora={AGORA} />, semear());

    await screen.findByRole("button", { name: "Mês" });
    expect(screen.queryByRole("button", { name: "Agora" })).not.toBeInTheDocument();
  });
});

// Painel v2, marco 6: bloquear sem sair da agenda. A janela usa o
// mesmo formulário de Folgas, já com a data à vista.
describe("agenda — bloquear", () => {
  beforeEach(() => {
    localStorage.clear();
    navegacaoFalsa.redefinir({ pathname: "/painel/agenda", query: { data: "2026-09-08", vista: "dia" } });
  });

  async function abrirJanela() {
    await userEvent.click(await screen.findByRole("button", { name: "Bloquear horário" }));
    return screen.findByRole("dialog", { name: "Bloquear horário" });
  }

  it("abre a janela com a data à vista e bloqueia", async () => {
    const falso = semear();
    const original = falso.barbeiro.criarBloqueio;
    const criar = vi.fn(original);
    falso.barbeiro.criarBloqueio = criar;
    montarPainel(<Agenda agora={AGORA} />, falso);

    const janela = await abrirJanela();
    expect(within(janela).getByLabelText("De")).toHaveValue("2026-09-08");
    expect(within(janela).getByLabelText("Até")).toHaveValue("2026-09-08");

    await userEvent.click(within(janela).getByRole("radio", { name: "Só algumas horas" }));
    await userEvent.type(within(janela).getByLabelText("Das"), "15:00");
    await userEvent.type(within(janela).getByLabelText("Às"), "16:00");
    await userEvent.type(within(janela).getByLabelText("Motivo (opcional)"), "Médico");
    await userEvent.click(within(janela).getByRole("button", { name: "Bloquear" }));

    await waitFor(() =>
      expect(criar).toHaveBeenCalledWith({
        barbeiroId: "bb1",
        dataInicio: "2026-09-08",
        dataFim: "2026-09-08",
        horaInicio: "15:00",
        horaFim: "16:00",
        motivo: "Médico",
      })
    );
    // Fecha e a faixa aparece na grade, sem recarregar a tela.
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Médico")).toBeInTheDocument();
  });

  it("Cancelar fecha sem bloquear", async () => {
    const falso = semear();
    const criar = vi.fn(falso.barbeiro.criarBloqueio);
    falso.barbeiro.criarBloqueio = criar;
    montarPainel(<Agenda agora={AGORA} />, falso);

    const janela = await abrirJanela();
    await userEvent.click(within(janela).getByRole("button", { name: "Cancelar" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(criar).not.toHaveBeenCalled();
  });

  it("erro de validação fica na janela", async () => {
    // O mesmo formulário de Folgas: horário invertido não vai à API.
    montarPainel(<Agenda agora={AGORA} />, semear());

    const janela = await abrirJanela();
    await userEvent.click(within(janela).getByRole("radio", { name: "Só algumas horas" }));
    await userEvent.type(within(janela).getByLabelText("Das"), "16:00");
    await userEvent.type(within(janela).getByLabelText("Às"), "15:00");
    await userEvent.click(within(janela).getByRole("button", { name: "Bloquear" }));

    expect(await within(janela).findByText("O horário bloqueado termina antes de começar.")).toBeInTheDocument();
  });

  it("na semana também", async () => {
    navegacaoFalsa.redefinir({ pathname: "/painel/agenda", query: { data: "2026-09-08", vista: "semana" } });
    montarPainel(<Agenda agora={AGORA} />, semear());
    expect(await screen.findByRole("button", { name: "Bloquear horário" })).toBeInTheDocument();
  });

  it("no mês não há Bloquear", async () => {
    navegacaoFalsa.redefinir({ pathname: "/painel/agenda", query: { data: "2026-09-08", vista: "mes" } });
    montarPainel(<Agenda agora={AGORA} />, semear());

    await screen.findByRole("button", { name: "Mês" });
    expect(screen.queryByRole("button", { name: "Bloquear horário" })).not.toBeInTheDocument();
  });
});

// Tirar um bloqueio pela agenda (canvas Blq-, aprovado 21/12): o bloqueio
// era só desenho, e o "Remover" morava só em Folgas.
describe("agenda — tirar um bloqueio", () => {
  const MEDICO = {
    id: "x1",
    barbeiroId: "bb1",
    dataInicio: "2026-09-08",
    dataFim: "2026-09-08",
    horaInicio: "15:00",
    horaFim: "16:00",
    motivo: "Médico",
  };
  const FERIAS = {
    id: "x2",
    barbeiroId: "bb1",
    dataInicio: "2026-09-07",
    dataFim: "2026-09-12",
    horaInicio: null,
    horaFim: null,
    motivo: "Férias",
  };

  function comBloqueios(bloqueios: (typeof MEDICO | typeof FERIAS)[]) {
    return criarApiClientFalso({ bloqueios });
  }

  beforeEach(() => {
    localStorage.clear();
    navegacaoFalsa.redefinir({ pathname: "/painel/agenda", query: { data: "2026-09-08", vista: "dia" } });
  });

  it("na grade, o bloqueio abre a folha e Remover tira", async () => {
    const falso = comBloqueios([MEDICO]);
    const apagar = vi.fn(falso.barbeiro.apagarBloqueio);
    falso.barbeiro.apagarBloqueio = apagar;
    montarPainel(<Agenda agora={AGORA} />, falso);

    await userEvent.click(await screen.findByRole("button", { name: "Bloqueio: Médico" }));
    const folha = await screen.findByRole("dialog", { name: "Médico" });
    expect(folha).toHaveTextContent("8 de setembro · 15:00 às 16:00");
    expect(folha).toHaveTextContent("Rafael");

    await userEvent.click(within(folha).getByRole("button", { name: "Remover bloqueio" }));

    await waitFor(() => expect(apagar).toHaveBeenCalledWith("x1"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Bloqueio removido. Das 15:00 às 16:00 voltou a ficar livre.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Bloqueio: Médico" })).not.toBeInTheDocument();
  });

  it("vários dias: a folha avisa que tira o período inteiro", async () => {
    const falso = comBloqueios([FERIAS]);
    const apagar = vi.fn(falso.barbeiro.apagarBloqueio);
    falso.barbeiro.apagarBloqueio = apagar;
    montarPainel(<Agenda agora={AGORA} />, falso);

    await userEvent.click(await screen.findByRole("button", { name: "Bloqueio: Férias" }));
    const folha = await screen.findByRole("dialog", { name: "Férias" });
    expect(folha).toHaveTextContent("7 a 12 de setembro · dia inteiro");
    expect(folha).toHaveTextContent("Remover tira os 6 dias, de 7 a 12 de setembro, não só o dia que você abriu.");

    await userEvent.click(within(folha).getByRole("button", { name: "Remover os 6 dias" }));

    await waitFor(() => expect(apagar).toHaveBeenCalledWith("x2"));
    expect(await screen.findByText("Bloqueio removido. De 7 a 12 de setembro voltou pra agenda.")).toBeInTheDocument();
  });

  it("Voltar fecha sem remover", async () => {
    const falso = comBloqueios([MEDICO]);
    const apagar = vi.fn(falso.barbeiro.apagarBloqueio);
    falso.barbeiro.apagarBloqueio = apagar;
    montarPainel(<Agenda agora={AGORA} />, falso);

    await userEvent.click(await screen.findByRole("button", { name: "Bloqueio: Médico" }));
    const folha = await screen.findByRole("dialog", { name: "Médico" });
    await userEvent.click(within(folha).getByRole("button", { name: "Voltar" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(apagar).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Bloqueio: Médico" })).toBeInTheDocument();
  });

  it("erro da API fica na folha", async () => {
    const falso = comBloqueios([MEDICO]);
    falso.barbeiro.apagarBloqueio = vi.fn().mockRejectedValue(
      new ErroDaApi(404, "nao_encontrado", "bloqueio não encontrado")
    );
    montarPainel(<Agenda agora={AGORA} />, falso);

    await userEvent.click(await screen.findByRole("button", { name: "Bloqueio: Médico" }));
    const folha = await screen.findByRole("dialog", { name: "Médico" });
    await userEvent.click(within(folha).getByRole("button", { name: "Remover bloqueio" }));

    expect(await within(folha).findByText("bloqueio não encontrado")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Médico" })).toBeInTheDocument();
  });

  it("na lista também", async () => {
    navegacaoFalsa.redefinir({ pathname: "/painel/agenda", query: { data: "2026-09-08", vista: "lista" } });
    const falso = comBloqueios([MEDICO]);
    const apagar = vi.fn(falso.barbeiro.apagarBloqueio);
    falso.barbeiro.apagarBloqueio = apagar;
    montarPainel(<Agenda agora={AGORA} />, falso);

    await userEvent.click(await screen.findByRole("button", { name: /^Bloqueio: 15:00 – 16:00 · Médico/ }));
    const folha = await screen.findByRole("dialog", { name: "Médico" });
    await userEvent.click(within(folha).getByRole("button", { name: "Remover bloqueio" }));

    await waitFor(() => expect(apagar).toHaveBeenCalledWith("x1"));
    expect(await screen.findByText("Bloqueio removido. Das 15:00 às 16:00 voltou a ficar livre.")).toBeInTheDocument();
  });
});
