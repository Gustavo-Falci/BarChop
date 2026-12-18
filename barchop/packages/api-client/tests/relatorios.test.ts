import { describe, expect, it, vi } from "vitest";
import { criarApiClient, criarApiClientFalso } from "../src/index";

// Os relatórios de dinheiro (PRD relatorios, marco 1). As rotas são as de
// apps/api/src/routers/relatorios.ts.

function respostaJson(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function cliente(fetchFalso: ReturnType<typeof vi.fn>) {
  return criarApiClient({
    baseUrl: "https://api.exemplo.br",
    obterToken: () => "jwt",
    fetch: fetchFalso as unknown as typeof globalThis.fetch,
  });
}

describe("api dos relatórios", () => {
  it("lê o faturamento e o histórico pelo período na query", async () => {
    const fetchFalso = vi
      .fn()
      .mockResolvedValueOnce(respostaJson({ de: "2026-12-01", ate: "2026-12-31" }))
      .mockResolvedValueOnce(respostaJson({ de: "2026-12-01", ate: "2026-12-31", dias: [] }));
    const api = cliente(fetchFalso);

    await api.barbeiro.faturamento("2026-12-01", "2026-12-31");
    await api.barbeiro.historicoDoCaixa("2026-12-01", "2026-12-31");

    expect(fetchFalso.mock.calls.map(([url]) => url)).toEqual([
      "https://api.exemplo.br/barbearias/me/relatorios/faturamento?de=2026-12-01&ate=2026-12-31",
      "https://api.exemplo.br/barbearias/me/relatorios/caixa?de=2026-12-01&ate=2026-12-31",
    ]);
  });

  it("lê os atendimentos e os clientes pelo período na query (marco 2)", async () => {
    const fetchFalso = vi
      .fn()
      .mockResolvedValueOnce(respostaJson({ de: "2026-12-01", ate: "2026-12-31", pessoas: [] }))
      .mockResolvedValueOnce(respostaJson({ de: "2026-12-01", ate: "2026-12-31", sumiram: [] }));
    const api = cliente(fetchFalso);

    await api.barbeiro.atendimentos("2026-12-01", "2026-12-31");
    await api.barbeiro.clientesDoPeriodo("2026-12-01", "2026-12-31");

    expect(fetchFalso.mock.calls.map(([url]) => url)).toEqual([
      "https://api.exemplo.br/barbearias/me/relatorios/atendimentos?de=2026-12-01&ate=2026-12-31",
      "https://api.exemplo.br/barbearias/me/relatorios/clientes?de=2026-12-01&ate=2026-12-31",
    ]);
  });
});

describe("dublê — relatórios", () => {
  function semear(papel: "dono" | "profissional" | "recepcao" = "dono") {
    const membro = (id: string, nome: string, papelDele: "dono" | "profissional" | "recepcao") => ({
      id,
      nome,
      email: `${id}@gr.com`,
      telefone: null,
      papel: papelDele,
      atende: true,
      ativo: true,
      fotoUrl: null,
      convitePendente: false,
      podeVenderPlanos: false,
      aguardaPagamento: false,
    });
    const agendamento = (id: string, data: string, horaInicio: string, barbeiro: { id: string; nome: string }) => ({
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
    });
    return criarApiClientFalso({
      papel,
      clientes: [{ id: "c1", nome: "João", telefone: "(11) 99999-0001", email: null, temConta: false }],
      equipe: [membro("bb1", "Rafael", papel), membro("bb0", "Gustavo", papel === "dono" ? "profissional" : "dono")],
      agendamentos: [
        agendamento("a1", "2026-09-08", "09:00", { id: "bb1", nome: "Rafael" }),
        agendamento("a2", "2026-09-08", "10:00", { id: "bb0", nome: "Gustavo" }),
        agendamento("a3", "2026-09-09", "10:00", { id: "bb0", nome: "Gustavo" }),
      ],
      divisao: { parteDaCasa: {}, matriz: [{ donoDoCliente: "bb1", atendente: "bb0", percentual: 60 }] },
      donosDosClientes: { c1: "bb1" },
    });
  }

  async function pagarTudo(falso: ReturnType<typeof semear>) {
    await falso.barbeiro.registrarPagamento("a1", { forma: "pix" });
    await falso.barbeiro.registrarPagamento("a2", { forma: "dinheiro", servicosCentavos: 10000 });
    await falso.barbeiro.registrarPagamento("a3", { forma: "credito", servicosCentavos: 5000 });
  }

  it("o faturamento soma o período, como a API", async () => {
    const falso = semear();
    await pagarTudo(falso);

    const faturamento = await falso.barbeiro.faturamento("2026-09-08", "2026-09-09");

    expect(faturamento.totalCentavos).toBe(4000 + 10000 + 5000);
    expect(faturamento.atendimentos).toBe(3);
    expect(faturamento.pessoas.map((l) => [l.pessoa?.nome, l.atendimentos, l.cabeCentavos])).toEqual([
      ["Rafael", 1, 4000 + 6000 + 3000],
      ["Gustavo", 2, 4000 + 2000],
    ]);
    // Um dia só é o total do caixa do dia.
    const dia = await falso.barbeiro.faturamento("2026-09-08", "2026-09-08");
    expect(dia.totalCentavos).toBe((await falso.barbeiro.caixaDoDia("2026-09-08")).totais.totalCentavos);
  });

  it("o histórico traz os dias com movimento, do mais recente, com o acerto do caixa", async () => {
    const falso = semear();
    await pagarTudo(falso);
    await falso.barbeiro.fecharODia("2026-09-08");

    const historico = await falso.barbeiro.historicoDoCaixa("2026-09-01", "2026-09-30");

    expect(historico.dias.map((d) => [d.data, d.entrouCentavos, d.fechamento?.fechadoPor.nome ?? null])).toEqual([
      ["2026-09-09", 5000, null],
      ["2026-09-08", 14000, "Rafael"],
    ]);
    expect(historico.dias[1].acerto).toEqual((await falso.barbeiro.caixaDoDia("2026-09-08")).acerto);
  });

  it("o profissional recebe só o dele", async () => {
    const falso = semear("profissional");
    await pagarTudo(falso);

    // Rafael (bb1) é o profissional aqui: atendeu o a1 e leva a parte
    // do cliente no a2 e no a3.
    const faturamento = await falso.barbeiro.faturamento("2026-09-08", "2026-09-09");
    expect(faturamento.pessoas.map((l) => l.pessoa?.id)).toEqual(["bb1"]);
    expect(faturamento.atendimentos).toBe(1);
  });

  it("recepção é 403 sem_permissao; plano sem relatórios é 403 recurso_do_plano; período inválido é 422", async () => {
    const recepcao = semear("recepcao");
    await expect(recepcao.barbeiro.faturamento("2026-09-08", "2026-09-08")).rejects.toMatchObject({
      status: 403,
      codigo: "sem_permissao",
    });

    const gratis = semear();
    gratis.estado.assinatura = { ...gratis.estado.assinatura!, situacao: "gratis", planoEfetivo: "gratis" };
    await expect(gratis.barbeiro.historicoDoCaixa("2026-09-08", "2026-09-08")).rejects.toMatchObject({
      status: 403,
      codigo: "recurso_do_plano",
    });

    const dono = semear();
    await expect(dono.barbeiro.faturamento("2026-09-09", "2026-09-08")).rejects.toMatchObject({
      status: 422,
      codigo: "periodo_invalido",
    });
  });
});

describe("dublê — relatórios de agenda e cliente (marco 2)", () => {
  type Status = "pendente" | "confirmado" | "concluido" | "cancelado" | "no_show";
  const RAFAEL = { id: "bb1", nome: "Rafael" };
  const GUSTAVO = { id: "bb0", nome: "Gustavo" };

  function semear(papel: "dono" | "profissional" = "dono") {
    const membro = (id: string, nome: string, papelDele: "dono" | "profissional") => ({
      id,
      nome,
      email: `${id}@gr.com`,
      telefone: null,
      papel: papelDele,
      atende: true,
      ativo: true,
      fotoUrl: null,
      convitePendente: false,
      podeVenderPlanos: false,
      aguardaPagamento: false,
    });
    let n = 0;
    const agendamento = (clienteId: string, data: string, status: Status, barbeiro: { id: string; nome: string }) => ({
      id: `a${++n}`,
      clienteId,
      data,
      horaInicio: "10:00",
      horaFim: "10:45",
      status,
      origem: "barbeiro" as const,
      observacoes: null,
      barbeiro,
      servicos: [{ servicoId: "s1", nome: "Corte", precoNoMomento: "40.00", duracaoNoMomento: 45 }],
    });
    const cliente = (id: string, nome: string) => ({ id, nome, telefone: "(11) 99999-0001", email: null, temConta: false });
    return criarApiClientFalso({
      papel,
      hoje: "2026-12-18",
      clientes: [cliente("c1", "Ana"), cliente("c2", "Bruno"), cliente("c3", "Davi")],
      equipe: [membro("bb1", "Rafael", papel), membro("bb0", "Gustavo", papel === "dono" ? "profissional" : "dono")],
      agendamentos: [
        agendamento("c1", "2026-10-01", "concluido", RAFAEL),
        agendamento("c1", "2026-12-10", "concluido", RAFAEL),
        agendamento("c2", "2026-12-10", "concluido", GUSTAVO),
        agendamento("c2", "2026-12-11", "no_show", GUSTAVO),
        agendamento("c1", "2026-12-12", "cancelado", RAFAEL),
        agendamento("c2", "2026-12-15", "confirmado", GUSTAVO),
        agendamento("c3", "2026-11-01", "concluido", RAFAEL),
      ],
      donosDosClientes: { c1: "bb1", c2: "bb0", c3: "bb1" },
    });
  }

  it("os atendimentos contam como a API: por quem atendeu, com 'sem marcar'", async () => {
    const atendimentos = await semear().barbeiro.atendimentos("2026-12-01", "2026-12-31");

    expect(atendimentos).toMatchObject({ atendidos: 2, faltas: 1, cancelados: 1, semMarcar: 1 });
    expect(atendimentos.pessoas.map((l) => [l.pessoa.nome, l.atendidos, l.faltas, l.cancelados, l.semMarcar])).toEqual([
      ["Rafael", 1, 0, 1, 0],
      ["Gustavo", 1, 1, 0, 1],
    ]);
  });

  it("os clientes: novos, recorrentes e quem sumiu", async () => {
    const clientes = await semear().barbeiro.clientesDoPeriodo("2026-12-01", "2026-12-31");

    expect(clientes).toMatchObject({ novos: 1, recorrentes: 1, maisSumiram: 0 });
    expect(clientes.sumiram.map((c) => [c.nome, c.ultimaVisita, c.visitas])).toEqual([["Davi", "2026-11-01", 1]]);
  });

  it("o profissional vê só a linha dele e os clientes dele", async () => {
    const falso = semear("profissional");

    const atendimentos = await falso.barbeiro.atendimentos("2026-12-01", "2026-12-31");
    const clientes = await falso.barbeiro.clientesDoPeriodo("2026-12-01", "2026-12-31");

    expect(atendimentos.pessoas.map((l) => l.pessoa.id)).toEqual(["bb1"]);
    expect(clientes).toMatchObject({ novos: 0, recorrentes: 1 });
    expect(clientes.sumiram.map((c) => c.id)).toEqual(["c3"]);
  });

  it("as mesmas travas do marco 1", async () => {
    const dono = semear();
    await expect(dono.barbeiro.clientesDoPeriodo("2026-12-31", "2026-12-01")).rejects.toMatchObject({
      status: 422,
      codigo: "periodo_invalido",
    });
    dono.estado.assinatura = { ...dono.estado.assinatura!, situacao: "gratis", planoEfetivo: "gratis" };
    await expect(dono.barbeiro.atendimentos("2026-12-01", "2026-12-31")).rejects.toMatchObject({
      status: 403,
      codigo: "recurso_do_plano",
    });
  });
});

describe("relatórios completos (marco 3)", () => {
  it("lê a comparação, os serviços e os planos pelo período na query", async () => {
    const fetchFalso = vi
      .fn()
      .mockResolvedValueOnce(respostaJson({ atual: {}, anterior: {} }))
      .mockResolvedValueOnce(respostaJson({ servicos: [] }))
      .mockResolvedValueOnce(respostaJson({ planos: [] }));
    const api = cliente(fetchFalso);

    await api.barbeiro.comparacao("2026-12-01", "2026-12-31");
    await api.barbeiro.servicosDoPeriodo("2026-12-01", "2026-12-31");
    await api.barbeiro.planosDoPeriodo("2026-12-01", "2026-12-31");

    expect(fetchFalso.mock.calls.map(([url]) => url)).toEqual([
      "https://api.exemplo.br/barbearias/me/relatorios/comparacao?de=2026-12-01&ate=2026-12-31",
      "https://api.exemplo.br/barbearias/me/relatorios/servicos?de=2026-12-01&ate=2026-12-31",
      "https://api.exemplo.br/barbearias/me/relatorios/planos?de=2026-12-01&ate=2026-12-31",
    ]);
  });

  const RAFAEL = { id: "bb1", nome: "Rafael" };
  const GUSTAVO = { id: "bb0", nome: "Gustavo" };
  const membro = (id: string, nome: string, papel: "dono" | "profissional") => ({
    id,
    nome,
    email: `${id}@gr.com`,
    telefone: null,
    papel,
    atende: true,
    ativo: true,
    fotoUrl: null,
    convitePendente: false,
    podeVenderPlanos: true,
    aguardaPagamento: false,
  });
  const plano = (id: string, nome: string, vendedor: { id: string; nome: string } | null) => ({
    id,
    daCasa: vendedor === null,
    vendedor,
    nome,
    descricao: null,
    ciclo: "mensal" as const,
    precoCentavos: 9900,
    diasDeTeste: 0,
    fixoPorAtendimentoCentavos: vendedor === null ? 0 : null,
    aceitaOnline: false,
    aceitaNoBalcao: true,
    onlineIndisponivel: false,
    ativo: true,
    servicos: [],
    assinantes: 0,
  });
  const assinatura = (
    id: string,
    planoDela: ReturnType<typeof plano>,
    situacao: "ativa" | "teste" | "cancelada",
    criadoEm: string,
    canceladaEm: string | null = null
  ) => ({
    id,
    situacao,
    forma: "no_balcao" as const,
    precoCentavos: 9900,
    ciclo: "mensal" as const,
    cicloComecaEm: null,
    cicloTerminaEm: null,
    pagoAte: null,
    canceladaEm,
    linkDoCiclo: null,
    provedor: null,
    criadoEm,
    cliente: { id: "c1", nome: "Ana", telefone: "11999990001" },
    plano: { id: planoDela.id, nome: planoDela.nome, daCasa: planoDela.daCasa, vendedor: planoDela.vendedor },
  });

  function semear(papel: "dono" | "profissional" = "dono") {
    let n = 0;
    const agendamento = (
      data: string,
      status: "confirmado" | "no_show",
      barbeiro: { id: string; nome: string },
      servicos: [string, string, string][]
    ) => ({
      id: `a${++n}`,
      clienteId: "c1",
      data,
      horaInicio: "10:00",
      horaFim: "10:45",
      status,
      origem: "barbeiro" as const,
      observacoes: null,
      barbeiro,
      servicos: servicos.map(([servicoId, nome, preco]) => ({
        servicoId,
        nome,
        precoNoMomento: preco,
        duracaoNoMomento: 30,
      })),
    });
    const mensal = plano("pl1", "Mensal", null);
    const doRafael = plano("pl2", "Do Rafael", RAFAEL);
    return criarApiClientFalso({
      papel,
      hoje: "2026-12-18",
      clientes: [{ id: "c1", nome: "Ana", telefone: "(11) 99999-0001", email: null, temConta: false }],
      equipe: [membro("bb1", "Rafael", papel), membro("bb0", "Gustavo", papel === "dono" ? "profissional" : "dono")],
      agendamentos: [
        agendamento("2026-12-03", "confirmado", RAFAEL, [["s1", "Corte", "40.00"]]),
        agendamento("2026-12-14", "confirmado", RAFAEL, [
          ["s1", "Corte", "50.00"],
          ["s2", "Barba", "30.00"],
        ]),
        agendamento("2026-12-15", "confirmado", GUSTAVO, [["s1", "Corte", "50.00"]]),
        agendamento("2026-12-16", "no_show", GUSTAVO, [["s2", "Barba", "30.00"]]),
      ],
      donosDosClientes: { c1: "bb1" },
      planos: [mensal, doRafael],
      assinaturas: [
        assinatura("as1", mensal, "ativa", "2026-06-01T12:00:00.000Z"),
        assinatura("as2", mensal, "cancelada", "2026-06-01T12:00:00.000Z", "2026-12-05T12:00:00.000Z"),
        assinatura("as3", doRafael, "teste", "2026-12-12T12:00:00.000Z"),
      ],
    });
  }

  async function pagarTudo(falso: ReturnType<typeof semear>) {
    await falso.barbeiro.registrarPagamento("a1", { forma: "pix" });
    await falso.barbeiro.registrarPagamento("a2", { forma: "pix" });
    await falso.barbeiro.registrarPagamento("a3", { forma: "dinheiro" });
  }

  it("dublê: a comparação com os mesmos dias logo antes", async () => {
    const falso = semear();
    await pagarTudo(falso);

    const { atual, anterior } = await falso.barbeiro.comparacao("2026-12-12", "2026-12-18");

    expect(atual).toMatchObject({
      de: "2026-12-12",
      ate: "2026-12-18",
      faturamentoCentavos: 13000,
      atendidos: 2,
      ticketMedioCentavos: 6500,
      clientesNovos: 0,
    });
    expect(atual.taxaDeFalta).toBeCloseTo(1 / 3);
    expect(anterior).toEqual({
      de: "2026-12-05",
      ate: "2026-12-11",
      faturamentoCentavos: 0,
      atendidos: 0,
      ticketMedioCentavos: null,
      taxaDeFalta: null,
      clientesNovos: 0,
    });
  });

  it("dublê: serviços dos concluídos, maior valor primeiro; o profissional só os dele", async () => {
    const falso = semear();
    await pagarTudo(falso);

    const servicos = await falso.barbeiro.servicosDoPeriodo("2026-12-01", "2026-12-31");

    expect(servicos).toMatchObject({ quantidade: 4, valorCentavos: 17000 });
    expect(servicos.servicos.map((s) => [s.servico.nome, s.quantidade, s.valorCentavos, s.peloPlano])).toEqual([
      ["Corte", 3, 14000, 0],
      ["Barba", 1, 3000, 0],
    ]);

    const doRafael = semear("profissional");
    await pagarTudo(doRafael);
    expect((await doRafael.barbeiro.servicosDoPeriodo("2026-12-01", "2026-12-31")).quantidade).toBe(3);
  });

  it("dublê: planos com ativos, novos e cancelados; o profissional só os que vende", async () => {
    const planos = await semear().barbeiro.planosDoPeriodo("2026-12-01", "2026-12-31");

    expect(planos).toMatchObject({ ativos: 2, novos: 1, cancelados: 1 });
    expect(planos.planos.map((p) => [p.plano.nome, p.vendedor?.nome ?? null, p.ativos, p.novos, p.cancelados])).toEqual([
      ["Mensal", null, 1, 0, 1],
      ["Do Rafael", "Rafael", 1, 1, 0],
    ]);

    const doRafael = await semear("profissional").barbeiro.planosDoPeriodo("2026-12-01", "2026-12-31");
    expect(doRafael.planos.map((p) => p.plano.id)).toEqual(["pl2"]);
  });

  it("dublê: só no Completo — no Essencial é 403 recurso_do_plano", async () => {
    const falso = semear();
    falso.estado.assinatura = { ...falso.estado.assinatura!, situacao: "ativa", planoEfetivo: "essencial" };

    for (const ler of [falso.barbeiro.comparacao, falso.barbeiro.servicosDoPeriodo, falso.barbeiro.planosDoPeriodo]) {
      await expect(ler("2026-12-01", "2026-12-31")).rejects.toMatchObject({ status: 403, codigo: "recurso_do_plano" });
    }
    await expect(falso.barbeiro.faturamento("2026-12-01", "2026-12-31")).resolves.toBeDefined();
  });
});
