import { describe, expect, it } from "vitest";
import {
  MAX_DIAS_DO_PERIODO,
  diasDoPeriodo,
  periodoDoAtalho,
  periodoValido,
  somarFaturamento,
  type MensalidadeDoRelatorio,
  type PagamentoDoRelatorio,
} from "../src/relatorios";

// Os relatórios (PRD relatorios, marco 1, plano relatorios-dinheiro): o
// período escolhido na tela e a soma do faturamento. A soma usa os
// mesmos campos do caixa do dia, pra que o período seja a soma dos dias.

const GUSTAVO = "gustavo";
const PARCEIRO = "parceiro";

function pagamento(parcial: Partial<PagamentoDoRelatorio> & { atendente: string }): PagamentoDoRelatorio {
  const servicos = parcial.servicosCentavos ?? 10000;
  const desconto = parcial.descontoCentavos ?? 0;
  const gorjeta = parcial.gorjetaCentavos ?? 0;
  return {
    forma: "pix",
    recebidoPor: parcial.atendente,
    servicosCentavos: servicos,
    descontoCentavos: desconto,
    gorjetaCentavos: gorjeta,
    partes: [
      { beneficiario: parcial.atendente, motivo: "atendimento", valorCentavos: servicos - desconto },
      ...(gorjeta > 0 ? [{ beneficiario: parcial.atendente, motivo: "gorjeta" as const, valorCentavos: gorjeta }] : []),
    ],
    ...parcial,
  };
}

function mensalidade(parcial: Partial<MensalidadeDoRelatorio> = {}): MensalidadeDoRelatorio {
  return { forma: "dinheiro", recebidoPor: GUSTAVO, vendedor: null, valorCentavos: 8000, casaCentavos: 8000, ...parcial };
}

describe("periodoDoAtalho", () => {
  // 2026-12-18 é uma sexta.
  const HOJE = "2026-12-18";

  it("hoje é o próprio dia", () => {
    expect(periodoDoAtalho("hoje", HOJE)).toEqual({ de: HOJE, ate: HOJE });
  });

  it("a semana vai de segunda a domingo", () => {
    expect(periodoDoAtalho("semana", HOJE)).toEqual({ de: "2026-12-14", ate: "2026-12-20" });
  });

  it("no domingo, a semana é a que termina nele", () => {
    expect(periodoDoAtalho("semana", "2026-12-20")).toEqual({ de: "2026-12-14", ate: "2026-12-20" });
  });

  it("na segunda, a semana começa nela", () => {
    expect(periodoDoAtalho("semana", "2026-12-14")).toEqual({ de: "2026-12-14", ate: "2026-12-20" });
  });

  it("o mês vai do dia 1 ao último dia", () => {
    expect(periodoDoAtalho("mes", HOJE)).toEqual({ de: "2026-12-01", ate: "2026-12-31" });
    expect(periodoDoAtalho("mes", "2028-02-10")).toEqual({ de: "2028-02-01", ate: "2028-02-29" });
  });

  it("o mês passado atravessa a virada do ano", () => {
    expect(periodoDoAtalho("mesPassado", HOJE)).toEqual({ de: "2026-11-01", ate: "2026-11-30" });
    expect(periodoDoAtalho("mesPassado", "2027-01-05")).toEqual({ de: "2026-12-01", ate: "2026-12-31" });
  });
});

describe("periodoValido", () => {
  it("conta os dias com as duas pontas", () => {
    expect(diasDoPeriodo("2026-12-01", "2026-12-01")).toBe(1);
    expect(diasDoPeriodo("2026-12-01", "2026-12-31")).toBe(31);
  });

  it("aceita um dia e até 366 dias", () => {
    expect(periodoValido("2026-12-18", "2026-12-18")).toBe(true);
    expect(MAX_DIAS_DO_PERIODO).toBe(366);
    expect(periodoValido("2027-01-01", "2028-01-01")).toBe(true);
  });

  it("recusa o fim antes do começo e mais de 366 dias", () => {
    expect(periodoValido("2026-12-18", "2026-12-17")).toBe(false);
    expect(periodoValido("2026-01-01", "2027-01-02")).toBe(false);
  });

  it("recusa data que não existe", () => {
    expect(periodoValido("2026-02-30", "2026-03-01")).toBe(false);
  });
});

describe("somarFaturamento", () => {
  it("sem nada no período, tudo zerado e as formas na ordem do caixa", () => {
    const faturamento = somarFaturamento([], []);
    expect(faturamento.totalCentavos).toBe(0);
    expect(faturamento.atendimentos).toBe(0);
    expect(faturamento.porForma.map((f) => f.forma)).toEqual(["pix", "dinheiro", "debito", "credito", "online"]);
    expect(faturamento.pessoas).toEqual([]);
  });

  it("soma por forma, com desconto e gorjeta, como o caixa", () => {
    const faturamento = somarFaturamento(
      [
        pagamento({ atendente: GUSTAVO, servicosCentavos: 4500, forma: "pix" }),
        pagamento({ atendente: PARCEIRO, servicosCentavos: 10000, descontoCentavos: 1000, gorjetaCentavos: 500, forma: "dinheiro" }),
      ],
      [mensalidade({ forma: "dinheiro", valorCentavos: 8000 })]
    );
    expect(faturamento.totalCentavos).toBe(4500 + 9500 + 8000);
    expect(faturamento.porForma.find((f) => f.forma === "pix")).toEqual({ forma: "pix", quantidade: 1, valorCentavos: 4500 });
    expect(faturamento.porForma.find((f) => f.forma === "dinheiro")).toEqual({
      forma: "dinheiro",
      quantidade: 2,
      valorCentavos: 9500 + 8000,
    });
    expect(faturamento.atendimentos).toBe(2);
    expect(faturamento.descontoCentavos).toBe(1000);
    expect(faturamento.gorjetaCentavos).toBe(500);
    expect(faturamento.mensalidades).toEqual({ quantidade: 1, valorCentavos: 8000 });
  });

  it("por pessoa: atendimentos, quanto atendeu, gorjeta e quanto cabe; a casa por último", () => {
    // Cliente do Gustavo atendido pelo parceiro: 60% do resto pro Gustavo,
    // 10% da casa antes.
    const doParceiro = pagamento({
      atendente: PARCEIRO,
      servicosCentavos: 10000,
      gorjetaCentavos: 500,
      partes: [
        { beneficiario: PARCEIRO, motivo: "atendimento", valorCentavos: 3600 },
        { beneficiario: GUSTAVO, motivo: "cliente", valorCentavos: 5400 },
        { beneficiario: null, motivo: "casa", valorCentavos: 1000 },
        { beneficiario: PARCEIRO, motivo: "gorjeta", valorCentavos: 500 },
      ],
    });
    const doGustavo = pagamento({ atendente: GUSTAVO, servicosCentavos: 4500 });
    const faturamento = somarFaturamento([doGustavo, doParceiro], []);
    expect(faturamento.pessoas).toEqual([
      { pessoa: GUSTAVO, atendimentos: 1, atendeuCentavos: 4500, gorjetaCentavos: 0, cabeCentavos: 4500 + 5400 },
      { pessoa: PARCEIRO, atendimentos: 1, atendeuCentavos: 10500, gorjetaCentavos: 500, cabeCentavos: 3600 + 500 },
      { pessoa: null, atendimentos: 0, atendeuCentavos: 0, gorjetaCentavos: 0, cabeCentavos: 1000 },
    ]);
  });

  it("atendimento pelo plano conta como atendimento, sem dinheiro, e o fixo cabe a quem atendeu", () => {
    const peloPlano = pagamento({
      atendente: PARCEIRO,
      forma: "plano",
      servicosCentavos: 0,
      partes: [{ beneficiario: PARCEIRO, motivo: "plano", valorCentavos: 2000 }],
    });
    const faturamento = somarFaturamento([peloPlano], []);
    expect(faturamento.totalCentavos).toBe(0);
    expect(faturamento.atendimentos).toBe(1);
    expect(faturamento.pessoas).toEqual([
      { pessoa: PARCEIRO, atendimentos: 1, atendeuCentavos: 0, gorjetaCentavos: 0, cabeCentavos: 2000 },
    ]);
  });

  it("a mensalidade do plano de barbeiro cabe a ele, menos a parte da casa", () => {
    const faturamento = somarFaturamento(
      [],
      [mensalidade({ recebidoPor: PARCEIRO, vendedor: PARCEIRO, valorCentavos: 10000, casaCentavos: 2000, forma: "online" })]
    );
    expect(faturamento.porForma.find((f) => f.forma === "online")?.valorCentavos).toBe(10000);
    expect(faturamento.pessoas).toEqual([
      { pessoa: PARCEIRO, atendimentos: 0, atendeuCentavos: 0, gorjetaCentavos: 0, cabeCentavos: 8000 },
      { pessoa: null, atendimentos: 0, atendeuCentavos: 0, gorjetaCentavos: 0, cabeCentavos: 2000 },
    ]);
  });

  it("o período é a soma dos dias", () => {
    const dia1 = [pagamento({ atendente: GUSTAVO, servicosCentavos: 4500 })];
    const dia2 = [pagamento({ atendente: PARCEIRO, servicosCentavos: 7000, gorjetaCentavos: 300, forma: "credito" })];
    const mensalidades2 = [mensalidade({ valorCentavos: 8000 })];
    const somaDosDias =
      somarFaturamento(dia1, []).totalCentavos + somarFaturamento(dia2, mensalidades2).totalCentavos;
    expect(somarFaturamento([...dia1, ...dia2], mensalidades2).totalCentavos).toBe(somaDosDias);
  });

  describe("somente um profissional", () => {
    const doParceiro = pagamento({
      atendente: PARCEIRO,
      servicosCentavos: 10000,
      partes: [
        { beneficiario: PARCEIRO, motivo: "atendimento", valorCentavos: 4000 },
        { beneficiario: GUSTAVO, motivo: "cliente", valorCentavos: 6000 },
      ],
    });
    const doGustavo = pagamento({ atendente: GUSTAVO, servicosCentavos: 4500, forma: "dinheiro" });
    const daCasa = mensalidade({ recebidoPor: GUSTAVO, vendedor: null });
    const doPlanoDoParceiro = mensalidade({ recebidoPor: PARCEIRO, vendedor: PARCEIRO, valorCentavos: 5000, casaCentavos: 0 });

    it("vê só a linha dele, sem a casa nem colegas", () => {
      const faturamento = somarFaturamento([doGustavo, doParceiro], [daCasa, doPlanoDoParceiro], PARCEIRO);
      expect(faturamento.pessoas).toEqual([
        { pessoa: PARCEIRO, atendimentos: 1, atendeuCentavos: 10000, gorjetaCentavos: 0, cabeCentavos: 4000 + 5000 },
      ]);
      expect(faturamento.atendimentos).toBe(1);
    });

    it("os totais somam só o dinheiro em que ele entra, como no caixa", () => {
      const faturamento = somarFaturamento([doGustavo, doParceiro], [daCasa, doPlanoDoParceiro], PARCEIRO);
      expect(faturamento.totalCentavos).toBe(10000 + 5000);
      expect(faturamento.mensalidades).toEqual({ quantidade: 1, valorCentavos: 5000 });
    });

    it("o pagamento em que ele só leva a parte do cliente entra nos totais, não nos atendimentos dele", () => {
      const faturamento = somarFaturamento([doParceiro], [], GUSTAVO);
      expect(faturamento.totalCentavos).toBe(10000);
      expect(faturamento.atendimentos).toBe(0);
      expect(faturamento.pessoas).toEqual([
        { pessoa: GUSTAVO, atendimentos: 0, atendeuCentavos: 0, gorjetaCentavos: 0, cabeCentavos: 6000 },
      ]);
    });
  });
});
