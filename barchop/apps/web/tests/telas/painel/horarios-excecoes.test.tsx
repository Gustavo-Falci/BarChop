import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarApiClientFalso } from "@barchop/api-client";
import { HorariosDaBarbearia } from "../../../src/telas/painel/configuracoes/HorariosDaBarbearia";
import { navegacaoFalsa } from "../../ajudantes/navegacao";
import { montarPainel } from "../../ajudantes/painel";

// Painel v2, marco 3 (3d): as exceções por data em Horários — fechar num
// feriado ou mudar o horário de um dia, pra toda a equipe.

const NATAL = { data: "2037-12-25", fechado: true, horaAbertura: null, horaFechamento: null, motivo: "Natal" };

function datas() {
  return screen.getByRole("region", { name: "Datas especiais" });
}

// Redesenho (01/11): o formulário da data nova fica fechado atrás de
// "Nova data" — aberto sempre, eram cinco campos empilhados no celular.
async function abrir(falso = criarApiClientFalso()) {
  montarPainel(<HorariosDaBarbearia />, falso);
  await screen.findByRole("region", { name: "Datas especiais" });
  await userEvent.click(within(datas()).getByRole("button", { name: "Nova data" }));
  return falso;
}

describe("datas especiais em Horários", () => {
  beforeEach(() => {
    localStorage.clear();
    navegacaoFalsa.redefinir({ pathname: "/painel/configuracoes/horarios" });
  });

  it("lista as datas salvas com o que vale em cada uma", async () => {
    await abrir(
      criarApiClientFalso({
        excecoesDeHorario: [
          NATAL,
          { data: "2037-12-31", fechado: false, horaAbertura: "09:00", horaFechamento: "13:00", motivo: null },
        ],
      })
    );

    expect(await within(datas()).findByText(/25 de dezembro/)).toBeInTheDocument();
    expect(within(datas()).getByText(/Fechado · Natal/)).toBeInTheDocument();
    expect(within(datas()).getByText(/31 de dezembro/)).toBeInTheDocument();
    expect(within(datas()).getByText(/09:00–13:00/)).toBeInTheDocument();
  });

  it("sem nenhuma data, diz que não há", async () => {
    await abrir();

    expect(await within(datas()).findByText(/nenhuma data especial/i)).toBeInTheDocument();
  });

  it("fecha uma data com motivo", async () => {
    const falso = criarApiClientFalso();
    const salvar = vi.spyOn(falso.barbeiro, "salvarExcecaoDeHorario");
    await abrir(falso);

    fireEvent.change(within(datas()).getByLabelText("Data"), { target: { value: "2037-12-25" } });
    await userEvent.type(within(datas()).getByLabelText(/motivo/i), "Natal");
    await userEvent.click(within(datas()).getByRole("button", { name: "Adicionar data" }));

    await waitFor(() => expect(salvar).toHaveBeenCalled());
    expect(salvar).toHaveBeenCalledWith("2037-12-25", { fechado: true, motivo: "Natal" });
    expect(await within(datas()).findByText(/25 de dezembro/)).toBeInTheDocument();
  });

  it("muda o horário de uma data", async () => {
    const falso = criarApiClientFalso();
    const salvar = vi.spyOn(falso.barbeiro, "salvarExcecaoDeHorario");
    await abrir(falso);

    fireEvent.change(within(datas()).getByLabelText("Data"), { target: { value: "2037-12-31" } });
    await userEvent.click(within(datas()).getByRole("checkbox", { name: "Fechado o dia todo" }));
    fireEvent.change(within(datas()).getByLabelText("Abre na data"), { target: { value: "09:00" } });
    fireEvent.change(within(datas()).getByLabelText("Fecha na data"), { target: { value: "13:00" } });
    await userEvent.click(within(datas()).getByRole("button", { name: "Adicionar data" }));

    await waitFor(() => expect(salvar).toHaveBeenCalled());
    expect(salvar).toHaveBeenCalledWith("2037-12-31", {
      fechado: false,
      horaAbertura: "09:00",
      horaFechamento: "13:00",
      porChegada: false,
      motivo: null,
    });
  });

  it("avisa quantos agendamentos já marcados ficam fora", async () => {
    const falso = criarApiClientFalso();
    vi.spyOn(falso.barbeiro, "salvarExcecaoDeHorario").mockResolvedValue({ excecao: NATAL, foraDoHorario: 2, marcadosPeloLink: 0 });
    await abrir(falso);

    fireEvent.change(within(datas()).getByLabelText("Data"), { target: { value: "2037-12-25" } });
    await userEvent.click(within(datas()).getByRole("button", { name: "Adicionar data" }));

    expect(await within(datas()).findByText(/2 agendamentos já marcados/i)).toBeInTheDocument();
  });

  it("sem data, ou com o horário invertido, para na tela sem chamar a API", async () => {
    const falso = criarApiClientFalso();
    const salvar = vi.spyOn(falso.barbeiro, "salvarExcecaoDeHorario");
    await abrir(falso);

    await userEvent.click(within(datas()).getByRole("button", { name: "Adicionar data" }));
    expect(await within(datas()).findByText(/escolha a data/i)).toBeInTheDocument();

    fireEvent.change(within(datas()).getByLabelText("Data"), { target: { value: "2037-12-31" } });
    await userEvent.click(within(datas()).getByRole("checkbox", { name: "Fechado o dia todo" }));
    fireEvent.change(within(datas()).getByLabelText("Abre na data"), { target: { value: "13:00" } });
    fireEvent.change(within(datas()).getByLabelText("Fecha na data"), { target: { value: "09:00" } });
    await userEvent.click(within(datas()).getByRole("button", { name: "Adicionar data" }));

    expect(await within(datas()).findByText(/fechar depois de abrir/i)).toBeInTheDocument();
    expect(salvar).not.toHaveBeenCalled();
  });

  it("remove uma data", async () => {
    const falso = criarApiClientFalso({ excecoesDeHorario: [NATAL] });
    const apagar = vi.spyOn(falso.barbeiro, "apagarExcecaoDeHorario");
    await abrir(falso);

    await userEvent.click(await within(datas()).findByRole("button", { name: /remover.*25 de dezembro/i }));

    await waitFor(() => expect(apagar).toHaveBeenCalledWith("2037-12-25"));
    expect(await within(datas()).findByText(/nenhuma data especial/i)).toBeInTheDocument();
  });

  it("o formulário da data nova abre por Nova data e fecha ao salvar", async () => {
    montarPainel(<HorariosDaBarbearia />, criarApiClientFalso());
    await screen.findByRole("region", { name: "Datas especiais" });

    expect(within(datas()).queryByLabelText("Data")).not.toBeInTheDocument();
    await userEvent.click(within(datas()).getByRole("button", { name: "Nova data" }));
    fireEvent.change(within(datas()).getByLabelText("Data"), { target: { value: "2037-12-25" } });
    await userEvent.click(within(datas()).getByRole("button", { name: "Adicionar data" }));

    expect(await within(datas()).findByText(/25 de dezembro/)).toBeInTheDocument();
    expect(within(datas()).queryByLabelText("Data")).not.toBeInTheDocument();
  });

  it("cancelar fecha o formulário sem salvar", async () => {
    const falso = criarApiClientFalso();
    const salvar = vi.spyOn(falso.barbeiro, "salvarExcecaoDeHorario");
    await abrir(falso);

    await userEvent.click(within(datas()).getByRole("button", { name: "Cancelar" }));

    expect(within(datas()).queryByLabelText("Data")).not.toBeInTheDocument();
    expect(salvar).not.toHaveBeenCalled();
  });
});

// Dia por ordem de chegada (PRD ordem-de-chegada, marco 2): a data aberta
// pode ser por ordem de chegada — abre, mas o link não agenda.
describe("datas especiais por ordem de chegada", () => {
  beforeEach(() => {
    localStorage.clear();
    navegacaoFalsa.redefinir({ pathname: "/painel/configuracoes/horarios" });
  });

  it("a marca só aparece com a data aberta, e salvar manda a ordem de chegada", async () => {
    const falso = criarApiClientFalso();
    const salvar = vi.spyOn(falso.barbeiro, "salvarExcecaoDeHorario");
    await abrir(falso);

    expect(within(datas()).queryByRole("checkbox", { name: "Por ordem de chegada" })).not.toBeInTheDocument();
    fireEvent.change(within(datas()).getByLabelText("Data"), { target: { value: "2037-12-24" } });
    await userEvent.click(within(datas()).getByRole("checkbox", { name: "Fechado o dia todo" }));
    await userEvent.click(within(datas()).getByRole("checkbox", { name: "Por ordem de chegada" }));
    await userEvent.click(within(datas()).getByRole("button", { name: "Adicionar data" }));

    await waitFor(() =>
      expect(salvar).toHaveBeenCalledWith("2037-12-24", expect.objectContaining({ fechado: false, porChegada: true }))
    );
  });

  it("a lista mostra a data por ordem de chegada", async () => {
    await abrir(
      criarApiClientFalso({
        excecoesDeHorario: [
          {
            data: "2037-12-24",
            fechado: false,
            horaAbertura: "09:00",
            horaFechamento: "18:00",
            motivo: "Véspera",
            porChegada: true,
          },
        ],
      })
    );

    expect(await within(datas()).findByText("09:00–18:00 · ordem de chegada · Véspera")).toBeInTheDocument();
  });

  it("avisa quantos do link já estão na data por ordem de chegada", async () => {
    const falso = criarApiClientFalso();
    vi.spyOn(falso.barbeiro, "salvarExcecaoDeHorario").mockResolvedValue({
      excecao: {
        data: "2037-12-24",
        fechado: false,
        horaAbertura: "09:00",
        horaFechamento: "18:00",
        motivo: null,
        porChegada: true,
      },
      foraDoHorario: 0,
      marcadosPeloLink: 1,
    });
    await abrir(falso);

    fireEvent.change(within(datas()).getByLabelText("Data"), { target: { value: "2037-12-24" } });
    await userEvent.click(within(datas()).getByRole("checkbox", { name: "Fechado o dia todo" }));
    await userEvent.click(within(datas()).getByRole("checkbox", { name: "Por ordem de chegada" }));
    await userEvent.click(within(datas()).getByRole("button", { name: "Adicionar data" }));

    expect(
      await within(datas()).findByText(
        /1 agendamento feito pelo link já está em dia por ordem de chegada.*continua na agenda/
      )
    ).toBeInTheDocument();
  });
});
