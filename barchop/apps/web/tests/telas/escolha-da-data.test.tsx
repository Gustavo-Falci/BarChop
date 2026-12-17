import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarApiClientFalso, ErroDaApi } from "@barchop/api-client";
import { ProvedorDaApi } from "../../src/api/ProvedorDaApi";
import { EscolhaDaData } from "../../src/telas/EscolhaDaData";
import { navegacaoFalsa } from "../ajudantes/navegacao";

// Manhã do dia 9. O instante é prop, não relógio global: user-event
// trava sob fake timers, e estes testes clicam.
const MANHA = new Date("2026-09-09T10:00:00-03:00");

// O dublê devolve os mesmos horários pra qualquer dia, e o padrão dele
// (09:00 a 10:00) já passou na MANHA — por isso o "15:00" de sempre.
function montar(
  diasComVaga: Record<string, boolean>,
  { agora = MANHA, horariosLivres = ["15:00"] } = {}
) {
  const cliente = criarApiClientFalso({ diasComVaga, horariosLivres });
  render(
    <ProvedorDaApi valor={cliente}>
      <EscolhaDaData agora={agora} />
    </ProvedorDaApi>
  );
  return cliente;
}

function faixa() {
  return within(screen.getByRole("group", { name: "Próximos dias" }));
}

// Data e horário numa tela só: o fluxo tinha uma tela pra cada, e a de
// horário podia abrir vazia depois de a pessoa já ter gastado um toque
// escolhendo o dia.
describe("escolha do dia e do horário", () => {
  beforeEach(() => {
    navegacaoFalsa.redefinir({ query: { servicos: "s1" } });
  });

  it("mostra os próximos 14 dias a partir de hoje, sem vaga desabilitado", async () => {
    montar({ "2026-09-10": true, "2026-09-11": false });
    await screen.findByRole("group", { name: "Próximos dias" });

    const dias = faixa().getAllByRole("button");
    expect(dias).toHaveLength(14);
    expect(dias[0]).toHaveAccessibleName("quarta, 9 de setembro");
    expect(dias[13]).toHaveAccessibleName("terça, 22 de setembro");
    expect(faixa().getByRole("button", { name: /11 de setembro/ })).toBeDisabled();
    expect(faixa().getByRole("button", { name: /10 de setembro/ })).toBeEnabled();
  });

  it("título curto, resumo do pedido e o dia escolhido como título dos horários (onda B)", async () => {
    montar({ "2026-09-10": true });

    expect(await screen.findByRole("heading", { level: 1, name: "Dia e horário" })).toBeInTheDocument();
    const resumo = await screen.findByLabelText("Sua escolha");
    expect(resumo).toHaveTextContent("Corte");
    expect(resumo).toHaveTextContent("30 min");
    expect(await screen.findByRole("heading", { level: 2, name: "quinta, 10 de setembro" })).toBeInTheDocument();
  });

  it("com uma pessoa só na equipe, volta direto pros serviços (o passo do profissional pula)", async () => {
    montar({ "2026-09-10": true });

    expect(await screen.findByRole("link", { name: /serviços/i })).toHaveAttribute(
      "href",
      "/gr-barber/agendar?servicos=s1"
    );
  });

  it("com mais de uma pessoa, volta pro profissional sem perder os serviços", async () => {
    const cliente = criarApiClientFalso({ diasComVaga: { "2026-09-10": true }, horariosLivres: ["15:00"] });
    cliente.estado.perfil = {
      ...cliente.estado.perfil,
      barbeiros: [
        { id: "bb1", nome: "Rafael", servicoIds: ["s1"], fotoUrl: null },
        { id: "bb2", nome: "Ana", servicoIds: ["s1"], fotoUrl: null },
      ],
    };
    render(
      <ProvedorDaApi valor={cliente}>
        <EscolhaDaData agora={MANHA} />
      </ProvedorDaApi>
    );

    expect(await screen.findByRole("link", { name: /com quem/i })).toHaveAttribute(
      "href",
      "/gr-barber/agendar/profissional?servicos=s1"
    );
  });

  it("sem data na URL, já mostra os horários do primeiro dia com vaga", async () => {
    // Um toque a menos: quem só quer "o quanto antes" não precisa
    // escolher o dia pra ver se tem horário.
    montar({ "2026-09-10": true, "2026-09-12": true });

    expect(await screen.findByText("quinta, 10 de setembro")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "15:00" })).toBeInTheDocument();
    expect(faixa().getByRole("button", { name: /10 de setembro/ })).toHaveAttribute(
      "aria-current",
      "date"
    );
  });

  it("desabilita hoje quando todos os horários do dia já passaram", async () => {
    // Visto no app rodando: às 22h, com a barbearia fechando às 18h, o
    // mês dizia que hoje tinha vaga (a API não sabe que horas são) e o
    // passo seguinte abria em "nenhum horário" — um beco sem saída.
    const NOITE = new Date("2026-09-09T20:00:00-03:00");
    montar(
      { "2026-09-09": true, "2026-09-10": true },
      { agora: NOITE, horariosLivres: ["09:00", "17:00"] }
    );
    await screen.findByRole("group", { name: "Próximos dias" });

    await waitFor(() =>
      expect(faixa().getByRole("button", { name: /, 9 de setembro/ })).toBeDisabled()
    );
    expect(faixa().getByRole("button", { name: /10 de setembro/ })).toBeEnabled();
  });

  it("não pede os horários de hoje quando o mês já diz que não tem vaga", async () => {
    const cliente = montar({ "2026-09-09": false, "2026-09-10": true });
    const doDia = vi.spyOn(cliente.publico, "disponibilidadeDoDia");

    await screen.findByRole("button", { name: "15:00" });

    const diasPedidos = doDia.mock.calls.map(([, filtro]) => filtro.data);
    expect(diasPedidos).not.toContain("2026-09-09");
  });

  it("tocar num dia troca a data na URL sem empilhar histórico nem rolar a tela", async () => {
    // replace, e não push: o "voltar" do celular deve sair do passo, não
    // desfazer cada dia tocado.
    montar({ "2026-09-10": true, "2026-09-12": true });
    await screen.findByRole("button", { name: "15:00" });

    await userEvent.click(faixa().getByRole("button", { name: /12 de setembro/ }));

    expect(navegacaoFalsa.replace).toHaveBeenCalledWith(
      "/gr-barber/agendar/data?servicos=s1&data=2026-09-12",
      { scroll: false }
    );
    expect(navegacaoFalsa.push).not.toHaveBeenCalled();
  });

  it("usa a data da URL quando ela vem", async () => {
    navegacaoFalsa.redefinir({ query: { servicos: "s1", data: "2026-09-12" } });
    montar({ "2026-09-10": true, "2026-09-12": true });

    expect(await screen.findByText("sábado, 12 de setembro")).toBeInTheDocument();
  });

  it("ignora data passada na URL e cai no primeiro dia com vaga", async () => {
    navegacaoFalsa.redefinir({ query: { servicos: "s1", data: "2026-09-01" } });
    montar({ "2026-09-10": true });

    expect(await screen.findByText("quinta, 10 de setembro")).toBeInTheDocument();
  });

  it("escolher o horário leva pra confirmação com o dia e a hora", async () => {
    montar({ "2026-09-10": true });

    await userEvent.click(await screen.findByRole("button", { name: "15:00" }));

    expect(navegacaoFalsa.push).toHaveBeenCalledWith(
      "/gr-barber/agendar/confirmar?servicos=s1&data=2026-09-10&hora=15%3A00"
    );
  });

  it("no remarcar leva o id do agendamento até a confirmação", async () => {
    navegacaoFalsa.redefinir({ query: { servicos: "s1", remarcar: "a1" } });
    montar({ "2026-09-10": true });

    await userEvent.click(await screen.findByRole("button", { name: "15:00" }));

    expect(navegacaoFalsa.push).toHaveBeenCalledWith(
      "/gr-barber/agendar/confirmar?servicos=s1&data=2026-09-10&hora=15%3A00&remarcar=a1"
    );
  });

  it("no remarcar, pede a agenda com o id do agendamento e o login, mesmo com o profissional fora da lista pública", async () => {
    // No Grátis acima do limite, o profissional do agendamento pode ter
    // saído do link: o perfil não o traz, mas a API abre a agenda dele
    // pra quem remarca (com o login do cliente dono do agendamento).
    navegacaoFalsa.redefinir({
      query: { servicos: "s1", remarcar: "a1", profissional: "bb-fora-do-link" },
    });
    const cliente = criarApiClientFalso({ diasComVaga: { "2026-09-10": true }, horariosLivres: ["15:00"] });
    const doMes = vi.spyOn(cliente.publico, "diasDoMes");
    const doDia = vi.spyOn(cliente.publico, "disponibilidadeDoDia");
    render(
      <ProvedorDaApi valor={cliente}>
        <EscolhaDaData agora={MANHA} />
      </ProvedorDaApi>
    );

    expect(await screen.findByRole("button", { name: "15:00" })).toBeInTheDocument();
    expect(navegacaoFalsa.replace).not.toHaveBeenCalled();
    expect(doMes).toHaveBeenCalledWith(
      "gr-barber",
      expect.objectContaining({ barbeiroId: "bb-fora-do-link", remarcar: "a1" }),
      { comToken: true }
    );
    expect(doDia).toHaveBeenCalledWith(
      "gr-barber",
      expect.objectContaining({ barbeiroId: "bb-fora-do-link", remarcar: "a1" }),
      { comToken: true }
    );
  });

  it("mostra o recado de horário ocupado que a confirmação mandou", async () => {
    navegacaoFalsa.redefinir({
      query: { servicos: "s1", data: "2026-09-10", aviso: "horario_ocupado" },
    });
    montar({ "2026-09-10": true });

    expect(await screen.findByText(/acabou de ser ocupado/i)).toBeInTheDocument();
  });

  it("dia sem horário aponta o próximo dia com vaga, em vez de virar beco", async () => {
    // O mês diz que o 11 tem vaga, mas o dia escolhido veio vazio (a
    // última vaga foi ocupada entre um toque e outro).
    navegacaoFalsa.redefinir({ query: { servicos: "s1", data: "2026-09-10" } });
    montar({ "2026-09-10": true, "2026-09-11": true }, { horariosLivres: [] });

    await userEvent.click(
      await screen.findByRole("button", { name: "Ver sexta, 11 de setembro" })
    );

    expect(navegacaoFalsa.replace).toHaveBeenCalledWith(
      "/gr-barber/agendar/data?servicos=s1&data=2026-09-11",
      { scroll: false }
    );
  });

  it("'Outra data' abre o calendário pra ir além dos 14 dias", async () => {
    montar({ "2026-09-10": true, "2026-10-15": true });
    await screen.findByRole("button", { name: "15:00" });

    await userEvent.click(screen.getByRole("button", { name: "Outra data" }));
    await userEvent.click(screen.getByRole("button", { name: "Próximo mês" }));
    await userEvent.click(
      await screen.findByRole("button", { name: "15 de outubro" })
    );

    expect(navegacaoFalsa.replace).toHaveBeenCalledWith(
      "/gr-barber/agendar/data?servicos=s1&data=2026-10-15",
      { scroll: false }
    );
  });

  it("quando os 14 dias da faixa atravessam o mês, pede os dois meses", async () => {
    // Visto no app: no dia 28 a faixa é quase toda do mês seguinte, e a
    // rota de disponibilidade é por mês.
    const cliente = criarApiClientFalso({
      diasComVaga: { "2026-10-02": true },
      horariosLivres: ["15:00"],
    });
    const original = cliente.publico.diasDoMes;
    const mesesPedidos: string[] = [];
    cliente.publico.diasDoMes = vi.fn((slug, filtro) => {
      mesesPedidos.push(filtro.mes);
      return original(slug, filtro);
    });

    render(
      <ProvedorDaApi valor={cliente}>
        <EscolhaDaData agora={new Date("2026-09-28T10:00:00-03:00")} />
      </ProvedorDaApi>
    );

    expect(await screen.findByText("sexta, 2 de outubro")).toBeInTheDocument();
    expect([...mesesPedidos].sort()).toEqual(["2026-09", "2026-10"]);
  });

  it("sem vaga nos próximos 14 dias, abre o calendário direto", async () => {
    montar({});

    expect(
      await screen.findByText(/nenhum horário livre nos próximos 14 dias/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Próximo mês" })).toBeInTheDocument();
  });

  it("falha ao buscar os horários do dia avisa e deixa tentar de novo, em vez de carregar pra sempre", async () => {
    // A tela de horário antiga tinha esta mensagem; na fusão, a lista
    // do dia só olhava os dados, e um 500 deixava "Carregando horários…"
    // na tela sem saída nenhuma.
    const cliente = criarApiClientFalso({
      diasComVaga: { "2026-09-10": true },
      horariosLivres: ["15:00"],
    });
    const original = cliente.publico.disponibilidadeDoDia;
    let falhar = true;
    cliente.publico.disponibilidadeDoDia = async (slug, filtro) => {
      if (falhar) throw new ErroDaApi(500, "erro_interno", "");
      return original(slug, filtro);
    };
    render(
      <ProvedorDaApi valor={cliente}>
        <EscolhaDaData agora={MANHA} />
      </ProvedorDaApi>
    );

    expect(
      await screen.findByText(/não foi possível carregar os horários/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/carregando horários/i)).toBeNull();

    falhar = false;
    await userEvent.click(screen.getByRole("button", { name: /tentar de novo/i }));

    expect(await screen.findByRole("button", { name: "15:00" })).toBeInTheDocument();
  });

  it("volta pro passo de serviços quando a URL não traz nenhum", async () => {
    navegacaoFalsa.redefinir({ query: {} });
    montar({});

    await waitFor(() =>
      expect(navegacaoFalsa.replace).toHaveBeenCalledWith("/gr-barber/agendar")
    );
  });

  it("avisa quando não consegue carregar a agenda, em vez de desenhar tudo indisponível", async () => {
    // Slug diferente do da barbearia semeada: o dublê responde 404,
    // igual à API real com um slug que sumiu.
    navegacaoFalsa.redefinir({ slug: "outra", query: { servicos: "s1" } });
    montar({});

    await screen.findByRole("heading", { name: /não foi possível carregar a agenda/i });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

// Dia por ordem de chegada (PRD ordem-de-chegada, marco 3): o dia não
// tem horário pelo link, mas a barbearia abre. Ele fica tocável, com
// outra cor, e tocado diz isso no lugar dos horários (decisão do dono,
// 17/12). Sábado, 12 de setembro, das 9 às 13.
describe("dia por ordem de chegada", () => {
  const CHEGADA = [{ data: "2026-09-12", horaAbertura: "09:00", horaFechamento: "13:00" }];

  beforeEach(() => {
    navegacaoFalsa.redefinir({ query: { servicos: "s1" } });
  });

  function montarComChegada() {
    const cliente = criarApiClientFalso({
      diasComVaga: { "2026-09-10": true, "2026-09-12": false },
      horariosLivres: ["15:00"],
      diasPorChegada: CHEGADA,
    });
    render(
      <ProvedorDaApi valor={cliente}>
        <EscolhaDaData agora={MANHA} />
      </ProvedorDaApi>
    );
    return cliente;
  }

  it("abre no primeiro dia com vaga, e o dia por chegada fica tocável e com o nome dizendo isso", async () => {
    montarComChegada();

    expect(await screen.findByRole("heading", { level: 2, name: "quinta, 10 de setembro" })).toBeInTheDocument();
    expect(faixa().getByRole("button", { name: "sábado, 12 de setembro, ordem de chegada" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "12 de setembro, ordem de chegada" })).toBeEnabled();
  });

  it("tocar o dia por chegada leva a ele", async () => {
    const usuario = userEvent.setup();
    montarComChegada();
    await screen.findByRole("button", { name: "15:00" });

    await usuario.click(faixa().getByRole("button", { name: "sábado, 12 de setembro, ordem de chegada" }));

    expect(navegacaoFalsa.replace).toHaveBeenCalledWith(
      "/gr-barber/agendar/data?servicos=s1&data=2026-09-12",
      { scroll: false }
    );
  });

  it("no dia por chegada, mostra o recado com o horário do dia no lugar dos horários", async () => {
    // O roteador do teste não navega: o dia chega pela URL, como depois
    // do toque.
    navegacaoFalsa.redefinir({ query: { servicos: "s1", data: "2026-09-12" } });
    montarComChegada();

    expect(
      await screen.findByText("Nesse dia o atendimento é por ordem de chegada, das 09:00 às 13:00. Não precisa agendar.")
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "sábado, 12 de setembro" })).toBeInTheDocument();
    // O dublê devolve "15:00" pra qualquer dia; a tela não mostra
    // horário nenhum no dia por chegada (a API também devolve vazio).
    expect(screen.queryByRole("button", { name: "15:00" })).toBeNull();
  });

  it("o calendário explica a cor com uma legenda escrita", async () => {
    montarComChegada();
    await screen.findByRole("button", { name: "12 de setembro, ordem de chegada" });

    expect(screen.getByText("Ordem de chegada")).toBeInTheDocument();
  });
});
