import { describe, expect, it } from "vitest";
import {
  periodoAnterior,
  resumirPlanos,
  somarServicos,
  variacao,
  type AssinaturaDoRelatorio,
  type ItemDoServico,
  type PlanoDoRelatorio,
} from "../src/relatorios";

// Os relatórios completos (PRD relatorios, marco 3, plano
// relatorios-completos): o período anterior da comparação, a variação,
// os serviços mais vendidos e o resumo dos planos de assinatura.

describe("periodoAnterior", () => {
  it("mês inteiro compara com o mês anterior inteiro", () => {
    expect(periodoAnterior("2026-12-01", "2026-12-31")).toEqual({ de: "2026-11-01", ate: "2026-11-30" });
    expect(periodoAnterior("2026-03-01", "2026-03-31")).toEqual({ de: "2026-02-01", ate: "2026-02-28" });
    expect(periodoAnterior("2026-01-01", "2026-01-31")).toEqual({ de: "2025-12-01", ate: "2025-12-31" });
  });

  it("qualquer outro período: o mesmo número de dias logo antes", () => {
    expect(periodoAnterior("2026-12-14", "2026-12-20")).toEqual({ de: "2026-12-07", ate: "2026-12-13" });
    expect(periodoAnterior("2026-12-18", "2026-12-18")).toEqual({ de: "2026-12-17", ate: "2026-12-17" });
    expect(periodoAnterior("2026-12-01", "2026-12-15")).toEqual({ de: "2026-11-16", ate: "2026-11-30" });
  });
});

describe("variacao", () => {
  it("relativa: quanto mudou sobre o anterior", () => {
    expect(variacao(120, 100, "relativa")).toBeCloseTo(0.2);
    expect(variacao(80, 100, "relativa")).toBeCloseTo(-0.2);
  });

  it("relativa sem base: null", () => {
    expect(variacao(50, 0, "relativa")).toBeNull();
    expect(variacao(50, null, "relativa")).toBeNull();
  });

  it("em pontos: a diferença entre as frações", () => {
    expect(variacao(0.3, 0.25, "pontos")).toBeCloseTo(0.05);
    expect(variacao(null, 0.25, "pontos")).toBeNull();
  });
});

describe("somarServicos", () => {
  const item = (servico: string, profissional: string, precoCentavos: number, peloPlano = false): ItemDoServico => ({
    servico,
    profissional,
    precoCentavos,
    peloPlano,
  });

  it("por serviço: quantidade, valor e quantos pelo plano; maior valor primeiro", () => {
    const resultado = somarServicos([
      item("barba", "rafael", 3000),
      item("corte", "rafael", 4500),
      item("corte", "gustavo", 4500, true),
      item("barba", "gustavo", 3000),
      item("sobrancelha", "rafael", 1500),
    ]);

    expect(resultado).toEqual({
      quantidade: 5,
      valorCentavos: 16500,
      servicos: [
        { servico: "corte", quantidade: 2, valorCentavos: 9000, peloPlano: 1 },
        { servico: "barba", quantidade: 2, valorCentavos: 6000, peloPlano: 0 },
        { servico: "sobrancelha", quantidade: 1, valorCentavos: 1500, peloPlano: 0 },
      ],
    });
  });

  it("mesmo valor: mais vendido primeiro", () => {
    const resultado = somarServicos([item("a", "r", 3000), item("b", "r", 1500), item("b", "r", 1500)]);

    expect(resultado.servicos.map((s) => s.servico)).toEqual(["b", "a"]);
  });

  it("o profissional: só o que ele atendeu", () => {
    const resultado = somarServicos([item("corte", "rafael", 4500), item("corte", "gustavo", 4500)], "gustavo");

    expect(resultado).toMatchObject({ quantidade: 1, valorCentavos: 4500 });
  });
});

describe("resumirPlanos", () => {
  const periodo = { de: "2026-12-01", ate: "2026-12-31" };
  const planos: PlanoDoRelatorio[] = [
    { id: "mensal", vendedor: null, ativo: true },
    { id: "do-rafael", vendedor: "rafael", ativo: true },
    { id: "velho", vendedor: null, ativo: false },
  ];
  const assinatura = (parcial: Partial<AssinaturaDoRelatorio> & { plano: string }): AssinaturaDoRelatorio => ({
    situacao: "ativa",
    criadaEm: "2026-06-01",
    canceladaEm: null,
    ...parcial,
  });

  it("por plano: ativos hoje, novos e cancelados no período, mensalidades e usos", () => {
    const resultado = resumirPlanos(
      planos,
      [
        assinatura({ plano: "mensal" }),
        assinatura({ plano: "mensal", situacao: "teste", criadaEm: "2026-12-10" }),
        assinatura({ plano: "mensal", situacao: "cancelada", canceladaEm: "2026-12-05" }),
        assinatura({ plano: "mensal", situacao: "pendente", criadaEm: "2026-12-12" }),
        assinatura({ plano: "do-rafael", situacao: "em_atraso" }),
        assinatura({ plano: "mensal", situacao: "cancelada", canceladaEm: "2026-10-05" }),
      ],
      [
        { plano: "mensal", data: "2026-12-02", valorCentavos: 9900 },
        { plano: "mensal", data: "2026-11-30", valorCentavos: 9900 },
        { plano: "do-rafael", data: "2026-12-03", valorCentavos: 5000 },
      ],
      [
        { plano: "mensal", data: "2026-12-04" },
        { plano: "mensal", data: "2026-12-11" },
      ],
      periodo
    );

    expect(resultado.planos).toEqual([
      {
        plano: "mensal",
        ativos: 2,
        novos: 1,
        cancelados: 1,
        mensalidades: { quantidade: 1, valorCentavos: 9900 },
        usos: 2,
      },
      {
        plano: "do-rafael",
        ativos: 0,
        novos: 0,
        cancelados: 0,
        mensalidades: { quantidade: 1, valorCentavos: 5000 },
        usos: 0,
      },
    ]);
    expect(resultado).toMatchObject({
      ativos: 2,
      novos: 1,
      cancelados: 1,
      mensalidades: { quantidade: 2, valorCentavos: 14900 },
      usos: 2,
    });
  });

  it("plano desativado só aparece se teve movimento", () => {
    const resultado = resumirPlanos(
      planos,
      [assinatura({ plano: "velho" })],
      [],
      [],
      periodo
    );

    expect(resultado.planos.map((p) => p.plano)).toEqual(["mensal", "do-rafael", "velho"]);
    expect(resumirPlanos(planos, [], [], [], periodo).planos.map((p) => p.plano)).toEqual(["mensal", "do-rafael"]);
  });

  it("o profissional: só os planos que ele vende", () => {
    const resultado = resumirPlanos(planos, [assinatura({ plano: "mensal" })], [], [], periodo, "rafael");

    expect(resultado.planos.map((p) => p.plano)).toEqual(["do-rafael"]);
    expect(resultado.ativos).toBe(0);
  });
});
