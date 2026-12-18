import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { criarApiClientFalso, type SementeFalsa } from "@barchop/api-client";
import type { MembroDaEquipe } from "@barchop/types";
import { Relatorios } from "../../../src/telas/painel/Relatorios";
import { navegacaoFalsa } from "../../ajudantes/navegacao";
import { montarPainel } from "../../ajudantes/painel";

// A tela de Relatórios (PRD relatorios, marco 1, PR 2 do plano
// relatorios-dinheiro): o período na URL, o faturamento e o histórico do
// caixa. Dono vê tudo; profissional só o dele; Grátis vê o convite.

// 2026-09-10 é uma quinta: "este mês" é setembro.
const AGORA = new Date(2026, 8, 10, 12);

const RAFAEL: MembroDaEquipe = {
  id: "bb1",
  nome: "Rafael",
  email: "rafael@gr.com",
  telefone: null,
  papel: "dono",
  atende: true,
  ativo: true,
  fotoUrl: null,
  convitePendente: false,
  podeVenderPlanos: false,
  aguardaPagamento: false,
};
const GUSTAVO: MembroDaEquipe = { ...RAFAEL, id: "bb0", nome: "Gustavo", email: "gustavo@gr.com", papel: "profissional" };

function agendamento(id: string, data: string, horaInicio: string, barbeiro: { id: string; nome: string }) {
  return {
    id,
    clienteId: "c1",
    data,
    horaInicio,
    horaFim: `${horaInicio.slice(0, 2)}:45`,
    status: "confirmado" as const,
    origem: "barbeiro" as const,
    observacoes: null,
    barbeiro,
    servicos: [{ servicoId: "s1", nome: "Corte", precoNoMomento: "40.00", duracaoNoMomento: 45 }],
  };
}

// Setembro: dia 8, Rafael atende (R$ 40, pix) e Gustavo atende cliente
// do Rafael (R$ 100, dinheiro; 60% ao Rafael). Dia 9, Gustavo de novo
// (R$ 50, crédito). Dia 8 fechado.
async function semear(extra: SementeFalsa = {}) {
  const falso = criarApiClientFalso({
    clientes: [{ id: "c1", nome: "João Silva", telefone: "(11) 99999-0001", email: null, temConta: false }],
    equipe: [RAFAEL, GUSTAVO],
    agendamentos: [
      agendamento("a1", "2026-09-08", "09:00", { id: "bb1", nome: "Rafael" }),
      agendamento("a2", "2026-09-08", "10:00", { id: "bb0", nome: "Gustavo" }),
      agendamento("a3", "2026-09-09", "10:00", { id: "bb0", nome: "Gustavo" }),
    ],
    divisao: { parteDaCasa: {}, matriz: [{ donoDoCliente: "bb1", atendente: "bb0", percentual: 60 }] },
    donosDosClientes: { c1: "bb1" },
    ...extra,
  });
  const papel = falso.estado.papel;
  falso.estado.papel = "dono";
  await falso.barbeiro.registrarPagamento("a1", { forma: "pix" });
  await falso.barbeiro.registrarPagamento("a2", { forma: "dinheiro", servicosCentavos: 10000 });
  await falso.barbeiro.registrarPagamento("a3", { forma: "credito", servicosCentavos: 5000 });
  await falso.barbeiro.fecharODia("2026-09-08");
  falso.estado.papel = papel;
  return falso;
}

describe("tela de Relatórios", () => {
  beforeEach(() => {
    localStorage.clear();
    navegacaoFalsa.redefinir({ pathname: "/painel/relatorios" });
  });

  it("sem período na URL, mostra este mês, com o atalho marcado", async () => {
    montarPainel(<Relatorios agora={AGORA} />, await semear());

    const faturamento = await screen.findByRole("region", { name: /faturamento/i });
    expect(within(faturamento).getByText(/R\$\s190,00/)).toBeInTheDocument();
    const periodo = screen.getByRole("navigation", { name: /período/i });
    expect(within(periodo).getByRole("link", { name: "Este mês" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByText(/1 a 30 de setembro/)).toBeInTheDocument();
  });

  it("os atalhos levam ao período na URL", async () => {
    montarPainel(<Relatorios agora={AGORA} />, await semear());

    const periodo = await screen.findByRole("navigation", { name: /período/i });
    const href = (nome: string) => within(periodo).getByRole("link", { name: nome }).getAttribute("href");
    expect(href("Hoje")).toBe("/painel/relatorios?de=2026-09-10&ate=2026-09-10");
    expect(href("Esta semana")).toBe("/painel/relatorios?de=2026-09-07&ate=2026-09-13");
    expect(href("Este mês")).toBe("/painel/relatorios?de=2026-09-01&ate=2026-09-30");
    expect(href("Mês passado")).toBe("/painel/relatorios?de=2026-08-01&ate=2026-08-31");
  });

  it("lê o período da URL", async () => {
    navegacaoFalsa.redefinir({ pathname: "/painel/relatorios", query: { de: "2026-09-09", ate: "2026-09-09" } });
    montarPainel(<Relatorios agora={AGORA} />, await semear());

    const faturamento = await screen.findByRole("region", { name: /faturamento/i });
    expect(within(faturamento).getByText(/R\$\s50,00/, { selector: "p" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Este mês", current: "true" })).not.toBeInTheDocument();
  });

  it("escolher um intervalo vai pra URL dele", async () => {
    montarPainel(<Relatorios agora={AGORA} />, await semear());

    const de = await screen.findByLabelText("De");
    await userEvent.clear(de);
    await userEvent.type(de, "2026-08-15");
    const ate = screen.getByLabelText("Até");
    await userEvent.clear(ate);
    await userEvent.type(ate, "2026-09-05");
    await userEvent.click(screen.getByRole("button", { name: "Ver" }));

    expect(navegacaoFalsa.push).toHaveBeenCalledWith("/painel/relatorios?de=2026-08-15&ate=2026-09-05");
  });

  it("intervalo inválido avisa e não navega", async () => {
    montarPainel(<Relatorios agora={AGORA} />, await semear());

    const de = await screen.findByLabelText("De");
    await userEvent.clear(de);
    await userEvent.type(de, "2026-09-20");
    const ate = screen.getByLabelText("Até");
    await userEvent.clear(ate);
    await userEvent.type(ate, "2026-09-05");
    await userEvent.click(screen.getByRole("button", { name: "Ver" }));

    expect(await screen.findByText(/o fim vem depois do começo/i)).toBeInTheDocument();
    expect(navegacaoFalsa.push).not.toHaveBeenCalled();
  });

  it("o faturamento: formas de pagamento e cada profissional, a casa por último", async () => {
    montarPainel(<Relatorios agora={AGORA} />, await semear());

    const faturamento = await screen.findByRole("region", { name: /faturamento/i });
    expect(within(faturamento).getByText("Pix")).toBeInTheDocument();
    expect(within(faturamento).getByText("Crédito")).toBeInTheDocument();
    expect(within(faturamento).getByText(/3 atendimentos/)).toBeInTheDocument();

    const tabela = within(faturamento).getByRole("table", { name: /por profissional/i });
    const linhas = within(tabela).getAllByRole("row").slice(1);
    expect(linhas.map((l) => within(l).getByRole("rowheader").textContent)).toEqual([
      expect.stringContaining("Rafael"),
      expect.stringContaining("Gustavo"),
    ]);
    // Rafael: R$ 40 dele + 60% dos R$ 150 do Gustavo = R$ 130.
    expect(linhas[0]).toHaveTextContent(/R\$\s130,00/);
  });

  it("o histórico: um dia por linha, do mais recente, levando ao caixa do dia", async () => {
    montarPainel(<Relatorios agora={AGORA} />, await semear());

    const historico = await screen.findByRole("region", { name: /histórico do caixa/i });
    const links = within(historico).getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/painel/caixa?data=2026-09-09",
      "/painel/caixa?data=2026-09-08",
    ]);
    expect(links[0]).toHaveTextContent(/Quarta, 9 de setembro/);
    expect(links[0]).toHaveTextContent(/aberto/i);
    expect(links[1]).toHaveTextContent(/fechado por Rafael/i);
    expect(links[1]).toHaveTextContent(/R\$\s140,00/);
    // O dono vê quem repassa quanto a quem.
    expect(within(historico).getByText(/Gustavo repassa R\$\s60,00 para Rafael\./)).toBeInTheDocument();
  });

  it("o profissional vê só o dele: sem a casa nem colegas", async () => {
    const falso = await semear({
      papel: "profissional",
      equipe: [{ ...RAFAEL, papel: "profissional" }, { ...GUSTAVO, papel: "dono" }],
    });
    montarPainel(<Relatorios agora={AGORA} />, falso);

    const faturamento = await screen.findByRole("region", { name: /faturamento/i });
    const tabela = within(faturamento).getByRole("table", { name: /por profissional/i });
    expect(within(tabela).getAllByRole("row")).toHaveLength(2);
    expect(within(tabela).queryByText("Gustavo")).not.toBeInTheDocument();
    expect(within(tabela).queryByText(/a casa/i)).not.toBeInTheDocument();
  });

  it("período sem movimento diz que não há nada", async () => {
    navegacaoFalsa.redefinir({ pathname: "/painel/relatorios", query: { de: "2026-07-01", ate: "2026-07-31" } });
    montarPainel(<Relatorios agora={AGORA} />, await semear());

    const historico = await screen.findByRole("region", { name: /histórico do caixa/i });
    expect(within(historico).getByText(/nada registrado neste período/i)).toBeInTheDocument();
  });

  it("no Grátis, o convite; o botão dos planos só pro dono", async () => {
    const falso = await semear();
    falso.estado.assinatura = { ...falso.estado.assinatura!, situacao: "gratis", plano: "gratis", planoEfetivo: "gratis" };
    montarPainel(<Relatorios agora={AGORA} />, falso);

    expect(await screen.findByText(/relatórios são dos planos Essencial e Completo/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver os planos" })).toHaveAttribute("href", "/painel/faturas");
    expect(screen.queryByRole("navigation", { name: /período/i })).not.toBeInTheDocument();
  });

  it("a recepção vê um aviso curto, sem números", async () => {
    const falso = await semear({ papel: "recepcao", equipe: [{ ...RAFAEL, papel: "recepcao" }, { ...GUSTAVO, papel: "dono" }] });
    montarPainel(<Relatorios agora={AGORA} />, falso);

    expect(await screen.findByText(/relatórios são do dono e dos profissionais/i)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /faturamento/i })).not.toBeInTheDocument();
  });
});

// Marco 2 (PR 2 do plano relatorios-agenda-e-clientes): a segunda faixa,
// com os atendimentos e faltas e os clientes. "Hoje" do dublê = o AGORA.
describe("tela de Relatórios — atendimentos e clientes", () => {
  type Status = "pendente" | "confirmado" | "concluido" | "cancelado" | "no_show";

  beforeEach(() => {
    localStorage.clear();
    navegacaoFalsa.redefinir({ pathname: "/painel/relatorios" });
  });

  function marcado(id: string, clienteId: string, data: string, status: Status, barbeiro: { id: string; nome: string }) {
    return { ...agendamento(id, data, "10:00", barbeiro), clienteId, status };
  }

  const cliente = (id: string, nome: string, telefone: string) => ({ id, nome, telefone, email: null, temConta: false });
  const RAFA = { id: "bb1", nome: "Rafael" };
  const GUS = { id: "bb0", nome: "Gustavo" };

  // Setembro: Rafael atende o João (que vem desde março) e deixa um
  // horário do dia 9 sem marcar; Gustavo atende o Bruno pela 1ª vez e ele
  // falta no dia seguinte. Davi (do Rafael) e Edu (do Gustavo) sumiram.
  function semearAgenda(extra: SementeFalsa = {}) {
    return criarApiClientFalso({
      hoje: "2026-09-10",
      clientes: [
        cliente("c1", "João Silva", "(11) 99999-0001"),
        cliente("c2", "Bruno Costa", "(11) 99999-0002"),
        cliente("c3", "Davi Souza", "(11) 99999-0003"),
        cliente("c4", "Edu Lima", "(11) 99999-0004"),
      ],
      equipe: [RAFAEL, GUSTAVO],
      agendamentos: [
        marcado("a1", "c1", "2026-03-01", "concluido", RAFA),
        marcado("a2", "c1", "2026-09-08", "concluido", RAFA),
        marcado("a3", "c2", "2026-09-08", "concluido", GUS),
        marcado("a4", "c2", "2026-09-09", "no_show", GUS),
        marcado("a5", "c1", "2026-09-09", "confirmado", RAFA),
        marcado("a6", "c3", "2026-07-01", "concluido", RAFA),
        marcado("a7", "c4", "2026-07-20", "concluido", GUS),
      ],
      donosDosClientes: { c1: "bb1", c2: "bb0", c3: "bb1", c4: "bb0" },
      ...extra,
    });
  }

  it("os atendimentos: atendidos, taxa de falta e cada profissional com o que ficou sem marcar", async () => {
    montarPainel(<Relatorios agora={AGORA} />, semearAgenda());

    const atendimentos = await screen.findByRole("region", { name: /atendimentos e faltas/i });
    expect(within(atendimentos).getByText(/33%/)).toBeInTheDocument();
    const tabela = within(atendimentos).getByRole("table", { name: /por profissional/i });
    const linhas = within(tabela)
      .getAllByRole("row")
      .slice(1)
      .map((linha) => within(linha).getAllByRole("cell").map((celula) => celula.textContent));
    expect(within(tabela).getAllByRole("rowheader").map((c) => c.textContent)).toEqual(["Rafael", "Gustavo"]);
    expect(linhas).toEqual([
      ["1", "0", "0", "1", "0%"],
      ["1", "1", "0", "0", "50%"],
    ]);
    expect(within(atendimentos).getByText(/marque na agenda/i)).toBeInTheDocument();
  });

  it("os clientes: novos, que voltaram e quem sumiu, com o WhatsApp e o cadastro", async () => {
    montarPainel(<Relatorios agora={AGORA} />, semearAgenda());

    const clientes = await screen.findByRole("region", { name: /^clientes$/i });
    expect(within(clientes).getByText("Novos").previousSibling).toHaveTextContent("1");
    expect(within(clientes).getByText("Voltaram").previousSibling).toHaveTextContent("1");

    const sumiram = within(clientes).getByRole("list", { name: /sumiram/i });
    const itens = within(sumiram).getAllByRole("listitem");
    expect(itens.map((item) => within(item).getAllByRole("link")[0].textContent)).toEqual(["Edu Lima", "Davi Souza"]);
    expect(within(itens[0]).getByRole("link", { name: "Edu Lima" })).toHaveAttribute("href", "/painel/clientes/c4");
    expect(within(itens[0]).getByRole("link", { name: /whatsapp/i })).toHaveAttribute(
      "href",
      "https://wa.me/5511999990004"
    );
    expect(itens[0]).toHaveTextContent(/última visita em 20 de julho · 1 visita/i);
  });

  it("o profissional vê só a linha dele e os clientes dele", async () => {
    montarPainel(
      <Relatorios agora={AGORA} />,
      semearAgenda({ papel: "profissional", equipe: [{ ...RAFAEL, papel: "profissional" }, { ...GUSTAVO, papel: "dono" }] })
    );

    const atendimentos = await screen.findByRole("region", { name: /atendimentos e faltas/i });
    expect(within(atendimentos).getAllByRole("rowheader").map((c) => c.textContent)).toEqual(["Rafael"]);
    const clientes = screen.getByRole("region", { name: /^clientes$/i });
    const sumiram = within(clientes).getByRole("list", { name: /sumiram/i });
    expect(within(sumiram).getAllByRole("listitem")).toHaveLength(1);
    expect(within(sumiram).getByText("Davi Souza")).toBeInTheDocument();
  });

  it("sem atendimento no período e ninguém sumido, diz isso", async () => {
    navegacaoFalsa.redefinir({ pathname: "/painel/relatorios", query: { de: "2026-08-01", ate: "2026-08-31" } });
    montarPainel(
      <Relatorios agora={AGORA} />,
      semearAgenda({ agendamentos: [marcado("a1", "c1", "2026-09-08", "concluido", RAFA)] })
    );

    const atendimentos = await screen.findByRole("region", { name: /atendimentos e faltas/i });
    expect(within(atendimentos).getByText(/nenhum atendimento neste período/i)).toBeInTheDocument();
    const clientes = screen.getByRole("region", { name: /^clientes$/i });
    expect(within(clientes).getByText(/ninguém sumiu/i)).toBeInTheDocument();
  });

  it("mais de 50 sumidos: mostra 50 e conta o resto", async () => {
    const muitos = Array.from({ length: 53 }, (_, i) => cliente(`m${i}`, `Cliente ${i}`, "(11) 99999-0009"));
    montarPainel(
      <Relatorios agora={AGORA} />,
      semearAgenda({
        clientes: muitos,
        agendamentos: muitos.map((c, i) => marcado(`a${i}`, c.id, "2026-06-01", "concluido", RAFA)),
        donosDosClientes: {},
      })
    );

    const clientes = await screen.findByRole("region", { name: /^clientes$/i });
    expect(within(within(clientes).getByRole("list", { name: /sumiram/i })).getAllByRole("listitem")).toHaveLength(50);
    expect(within(clientes).getByText(/e mais 3/i)).toBeInTheDocument();
  });
});
