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
