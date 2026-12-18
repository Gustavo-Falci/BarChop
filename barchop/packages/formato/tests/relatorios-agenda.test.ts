import { describe, expect, it } from "vitest";
import {
  DIAS_PARA_SUMIR,
  MAX_QUE_SUMIRAM,
  contarAtendimentos,
  contarClientes,
  quemSumiu,
  type AgendamentoDoRelatorio,
  type ClienteDoRelatorio,
} from "../src/relatorios";

// Os relatórios de agenda e cliente (PRD relatorios, marco 2, plano
// relatorios-agenda-e-clientes): atendimentos e faltas por profissional,
// clientes novos × recorrentes e quem sumiu há mais de 30 dias.

const HOJE = "2026-12-18";
const GUSTAVO = "gustavo";
const RAFAEL = "rafael";

function agendamento(
  profissional: string,
  status: AgendamentoDoRelatorio["status"],
  data = "2026-12-10"
): AgendamentoDoRelatorio {
  return { profissional, status, data };
}

describe("contarAtendimentos", () => {
  it("conta atendidos, faltas e cancelados por quem atendeu, na ordem em que aparecem", () => {
    const resultado = contarAtendimentos(
      [
        agendamento(RAFAEL, "concluido"),
        agendamento(GUSTAVO, "concluido"),
        agendamento(RAFAEL, "concluido"),
        agendamento(RAFAEL, "no_show"),
        agendamento(GUSTAVO, "cancelado"),
      ],
      HOJE
    );

    expect(resultado.pessoas).toEqual([
      { pessoa: RAFAEL, atendidos: 2, faltas: 1, cancelados: 0, semMarcar: 0, taxaDeFalta: 1 / 3 },
      { pessoa: GUSTAVO, atendidos: 1, faltas: 0, cancelados: 1, semMarcar: 0, taxaDeFalta: 0 },
    ]);
    expect(resultado).toMatchObject({ atendidos: 3, faltas: 1, cancelados: 1, semMarcar: 0, taxaDeFalta: 1 / 4 });
  });

  it("dia que passou sem desfecho é 'sem marcar', nunca falta; hoje e futuro não contam", () => {
    const resultado = contarAtendimentos(
      [
        agendamento(RAFAEL, "confirmado", "2026-12-17"),
        agendamento(RAFAEL, "pendente", "2026-12-01"),
        agendamento(RAFAEL, "confirmado", HOJE),
        agendamento(RAFAEL, "pendente", "2026-12-20"),
      ],
      HOJE
    );

    expect(resultado.pessoas).toEqual([
      { pessoa: RAFAEL, atendidos: 0, faltas: 0, cancelados: 0, semMarcar: 2, taxaDeFalta: null },
    ]);
    expect(resultado).toMatchObject({ semMarcar: 2, faltas: 0, taxaDeFalta: null });
  });

  it("quem só tem agendamento por vir fica fora das linhas", () => {
    const resultado = contarAtendimentos(
      [agendamento(RAFAEL, "concluido"), agendamento(GUSTAVO, "confirmado", "2026-12-20")],
      HOJE
    );

    expect(resultado.pessoas.map((l) => l.pessoa)).toEqual([RAFAEL]);
  });

  it("cancelado fica fora da taxa de falta", () => {
    const resultado = contarAtendimentos(
      [agendamento(RAFAEL, "concluido"), agendamento(RAFAEL, "no_show"), agendamento(RAFAEL, "cancelado")],
      HOJE
    );

    expect(resultado.taxaDeFalta).toBe(0.5);
  });

  it("o profissional vê só a linha dele, e os totais são os dele", () => {
    const resultado = contarAtendimentos(
      [agendamento(RAFAEL, "concluido"), agendamento(GUSTAVO, "concluido"), agendamento(GUSTAVO, "no_show")],
      HOJE,
      GUSTAVO
    );

    expect(resultado.pessoas.map((l) => l.pessoa)).toEqual([GUSTAVO]);
    expect(resultado).toMatchObject({ atendidos: 1, faltas: 1, taxaDeFalta: 0.5 });
  });

  it("sem nada, tudo zero e sem taxa", () => {
    expect(contarAtendimentos([], HOJE)).toEqual({
      atendidos: 0,
      faltas: 0,
      cancelados: 0,
      semMarcar: 0,
      taxaDeFalta: null,
      pessoas: [],
    });
  });
});

function cliente(parcial: Partial<ClienteDoRelatorio> & { id: string }): ClienteDoRelatorio {
  return {
    nome: parcial.id,
    telefone: "11999990000",
    primeiraVisita: "2026-01-10",
    ultimaVisita: "2026-12-10",
    visitas: 3,
    visitasNoPeriodo: 0,
    temFuturo: false,
    ...parcial,
  };
}

describe("contarClientes", () => {
  const periodo = { de: "2026-12-01", ate: "2026-12-31" };

  it("novo = a primeira visita caiu no período; recorrente = já tinha vindo antes", () => {
    expect(
      contarClientes(
        [
          cliente({ id: "novo", primeiraVisita: "2026-12-05", visitasNoPeriodo: 1 }),
          cliente({ id: "voltou", primeiraVisita: "2026-03-02", visitasNoPeriodo: 2 }),
          cliente({ id: "voltou-2", primeiraVisita: "2026-11-30", visitasNoPeriodo: 1 }),
          cliente({ id: "nao-veio", primeiraVisita: "2026-03-02", visitasNoPeriodo: 0 }),
        ],
        periodo
      )
    ).toEqual({ novos: 1, recorrentes: 2 });
  });

  it("primeira visita no primeiro dia do período é nova", () => {
    expect(contarClientes([cliente({ id: "a", primeiraVisita: "2026-12-01", visitasNoPeriodo: 1 })], periodo)).toEqual(
      { novos: 1, recorrentes: 0 }
    );
  });
});

describe("quemSumiu", () => {
  it(`mais de ${DIAS_PARA_SUMIR} dias sem vir e nada marcado; quem sumiu há menos tempo primeiro`, () => {
    const resultado = quemSumiu(
      [
        cliente({ id: "faz-tempo", ultimaVisita: "2026-06-01", visitas: 8 }),
        cliente({ id: "30-dias", ultimaVisita: "2026-11-18" }),
        cliente({ id: "31-dias", ultimaVisita: "2026-11-17", visitas: 2 }),
        cliente({ id: "voltou-agora", ultimaVisita: "2026-12-15" }),
        cliente({ id: "marcou", ultimaVisita: "2026-05-01", temFuturo: true }),
      ],
      HOJE
    );

    expect(resultado.sumiram).toEqual([
      { id: "31-dias", nome: "31-dias", telefone: "11999990000", ultimaVisita: "2026-11-17", visitas: 2 },
      { id: "faz-tempo", nome: "faz-tempo", telefone: "11999990000", ultimaVisita: "2026-06-01", visitas: 8 },
    ]);
    expect(resultado.maisSumiram).toBe(0);
  });

  it("mesmo dia: pelo nome", () => {
    const resultado = quemSumiu(
      [
        cliente({ id: "2", nome: "Bruno", ultimaVisita: "2026-10-01" }),
        cliente({ id: "1", nome: "Álvaro", ultimaVisita: "2026-10-01" }),
      ],
      HOJE
    );

    expect(resultado.sumiram.map((c) => c.nome)).toEqual(["Álvaro", "Bruno"]);
  });

  it(`corta em ${MAX_QUE_SUMIRAM} e conta o resto`, () => {
    const muitos = Array.from({ length: MAX_QUE_SUMIRAM + 7 }, (_, i) =>
      cliente({ id: `c${i}`, ultimaVisita: "2026-09-01" })
    );

    const resultado = quemSumiu(muitos, HOJE);

    expect(resultado.sumiram).toHaveLength(MAX_QUE_SUMIRAM);
    expect(resultado.maisSumiram).toBe(7);
  });
});
