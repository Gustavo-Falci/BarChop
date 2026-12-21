import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { criarApiClientFalso } from "@barchop/api-client";
import type { BloqueioSerializado } from "@barchop/types";
import { Agenda } from "../../../src/telas/painel/Agenda";
import { navegacaoFalsa } from "../../ajudantes/navegacao";
import { montarPainel } from "../../ajudantes/painel";
import { comTelaDeCelular } from "../../ajudantes/tela";

// Bloqueio na equipe toda (21/12): na semana e nos 3 dias, a coluna do
// dia junta a equipe, e o bloqueio de cada um não aparecia em lugar
// nenhum. Agora ele vai pro cabeçalho do dia e abre a mesma folha.

// 2026-09-08 é uma terça-feira; oito da manhã, antes de abrir.
const AGORA = new Date("2026-09-08T08:00:00-03:00");

const MEDICO_DA_ANA: BloqueioSerializado = {
  id: "x1",
  barbeiroId: "m2",
  dataInicio: "2026-09-08",
  dataFim: "2026-09-08",
  horaInicio: "15:00",
  horaFim: "16:00",
  motivo: "Médico",
};
const FERIAS_DO_RAFAEL: BloqueioSerializado = {
  id: "x2",
  barbeiroId: "bb1",
  dataInicio: "2026-09-08",
  dataFim: "2026-09-10",
  horaInicio: null,
  horaFim: null,
  motivo: "Férias",
};
const CURSO_DA_LIA: BloqueioSerializado = {
  id: "x3",
  barbeiroId: "m3",
  dataInicio: "2026-09-08",
  dataFim: "2026-09-08",
  horaInicio: null,
  horaFim: null,
  motivo: "Curso",
};

function membro(id: string, nome: string) {
  return {
    id,
    nome,
    email: `${id}@gr.com`,
    telefone: null,
    papel: "profissional" as const,
    atende: true,
    ativo: true,
    fotoUrl: null,
    convitePendente: false,
    podeVenderPlanos: false,
    aguardaPagamento: false,
  };
}

function semear(bloqueios: BloqueioSerializado[]) {
  const falso = criarApiClientFalso({ bloqueios });
  falso.estado.equipe!.push(membro("m2", "Ana"), membro("m3", "Lia"));
  return falso;
}

function irPara(query: Record<string, string>) {
  navegacaoFalsa.redefinir({ pathname: "/painel/agenda", query: { data: "2026-09-08", ...query } });
}

beforeEach(() => {
  localStorage.clear();
});

describe("agenda — bloqueio na equipe toda, no computador", () => {
  it("na semana com Todos, o bloqueio da Ana fica no cabeçalho do dia e Remover tira", async () => {
    irPara({ vista: "semana" });
    const falso = semear([MEDICO_DA_ANA]);
    const apagar = vi.fn(falso.barbeiro.apagarBloqueio);
    falso.barbeiro.apagarBloqueio = apagar;
    montarPainel(<Agenda agora={AGORA} />, falso);

    const cabecalho = await screen.findByTestId("cabecalho-da-grade");
    const pilula = await within(cabecalho).findByRole("button", { name: "Bloqueio: 15:00 – 16:00 · Médico · Ana" });
    expect(pilula).toHaveTextContent("Médico · Ana");

    await userEvent.click(pilula);
    const folha = await screen.findByRole("dialog", { name: "Médico" });
    expect(folha).toHaveTextContent("Ana");
    await userEvent.click(within(folha).getByRole("button", { name: "Remover bloqueio" }));

    await waitFor(() => expect(apagar).toHaveBeenCalledWith("x1"));
    expect(await screen.findByText("Bloqueio removido. Das 15:00 às 16:00 voltou a ficar livre.")).toBeInTheDocument();
    expect(within(cabecalho).queryByRole("button", { name: /^Bloqueio:/ })).not.toBeInTheDocument();
  });

  it("o bloqueio de vários dias aparece em cada dia que ele cobre", async () => {
    irPara({ vista: "semana" });
    montarPainel(<Agenda agora={AGORA} />, semear([FERIAS_DO_RAFAEL]));

    const cabecalho = await screen.findByTestId("cabecalho-da-grade");
    await waitFor(() =>
      expect(within(cabecalho).getAllByRole("button", { name: "Bloqueio: Dia inteiro · Férias · Rafael" })).toHaveLength(3)
    );
  });

  it("três no mesmo dia: uma pílula e \"+2 bloqueios\", que abre a lista do dia", async () => {
    irPara({ vista: "semana" });
    montarPainel(<Agenda agora={AGORA} />, semear([MEDICO_DA_ANA, FERIAS_DO_RAFAEL, CURSO_DA_LIA]));

    const cabecalho = await screen.findByTestId("cabecalho-da-grade");
    await userEvent.click(await within(cabecalho).findByRole("button", { name: "+2 bloqueios" }));

    const lista = await screen.findByRole("dialog", { name: "Bloqueios de 8 de setembro" });
    const itens = within(lista).getAllByRole("button", { name: /^Bloqueio:/ });
    expect(itens.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Bloqueio: Dia inteiro · Curso · Lia",
      "Bloqueio: Dia inteiro · Férias · Rafael",
      "Bloqueio: 15:00 – 16:00 · Médico · Ana",
    ]);

    await userEvent.click(itens[2]);
    expect(await screen.findByRole("dialog", { name: "Médico" })).toHaveTextContent("Ana");
    expect(screen.queryByRole("dialog", { name: "Bloqueios de 8 de setembro" })).not.toBeInTheDocument();
  });

  it("filtrado só na Ana, o bloqueio fica no corpo, como antes, e não se repete no cabeçalho", async () => {
    irPara({ vista: "semana", profissionais: "m2" });
    montarPainel(<Agenda agora={AGORA} />, semear([MEDICO_DA_ANA]));

    expect(await screen.findByRole("button", { name: "Bloqueio: Médico" })).toBeInTheDocument();
    const cabecalho = screen.getByTestId("cabecalho-da-grade");
    expect(within(cabecalho).queryByRole("button", { name: /^Bloqueio:/ })).not.toBeInTheDocument();
  });

  it("filtrado só na Ana, antes da ocupação chegar, o bloqueio já nasce no corpo", async () => {
    irPara({ vista: "semana", profissionais: "m2" });
    const falso = semear([MEDICO_DA_ANA]);
    falso.barbeiro.ocupacaoDoDia = () => new Promise(() => {});
    montarPainel(<Agenda agora={AGORA} />, falso);

    expect(await screen.findByRole("button", { name: "Bloqueio: Médico" })).toBeInTheDocument();
    const cabecalho = screen.getByTestId("cabecalho-da-grade");
    expect(within(cabecalho).queryByRole("button", { name: /^Bloqueio:/ })).not.toBeInTheDocument();
  });

  it("com o Rafael e a Lia marcados, o bloqueio da Ana não aparece", async () => {
    irPara({ vista: "semana", profissionais: "bb1,m3" });
    montarPainel(<Agenda agora={AGORA} />, semear([MEDICO_DA_ANA, CURSO_DA_LIA]));

    const cabecalho = await screen.findByTestId("cabecalho-da-grade");
    expect(await within(cabecalho).findByRole("button", { name: "Bloqueio: Dia inteiro · Curso · Lia" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Médico/ })).not.toBeInTheDocument();
  });
});

describe("agenda — bloqueio na equipe toda, no celular", () => {
  let desfazer: () => void;
  beforeEach(() => {
    desfazer = comTelaDeCelular();
  });
  afterEach(() => desfazer());

  it("nos 3 dias, um bloqueio só mostra o motivo, e o nome fica pro leitor de tela", async () => {
    irPara({ vista: "3dias" });
    montarPainel(<Agenda agora={AGORA} />, semear([MEDICO_DA_ANA]));

    const cabecalho = await screen.findByTestId("cabecalho-da-grade");
    const pilula = await within(cabecalho).findByRole("button", { name: "Bloqueio: 15:00 – 16:00 · Médico · Ana" });
    expect(pilula).toHaveTextContent(/^Médico$/);
  });

  it("dois ou mais no dia: o cadeado com o número abre a lista", async () => {
    irPara({ vista: "3dias" });
    montarPainel(<Agenda agora={AGORA} />, semear([MEDICO_DA_ANA, FERIAS_DO_RAFAEL]));

    const cabecalho = await screen.findByTestId("cabecalho-da-grade");
    const numero = await within(cabecalho).findByRole("button", { name: "2 bloqueios neste dia" });
    expect(numero).toHaveTextContent(/^2$/);

    await userEvent.click(numero);
    const lista = await screen.findByRole("dialog", { name: "Bloqueios de 8 de setembro" });
    expect(within(lista).getAllByRole("button", { name: /^Bloqueio:/ })).toHaveLength(2);
  });
});
