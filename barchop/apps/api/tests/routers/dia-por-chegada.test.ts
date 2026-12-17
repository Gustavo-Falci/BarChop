import { describe, expect, it } from "vitest";
import { prisma } from "@barchop/database";
import { buildApp } from "../../src/app";
import { agoraNaBarbearia } from "../../src/lib/horas";
import { proximosHorarios } from "../../src/lib/proximos-horarios";
import type { App } from "../../src/tipos";
import { auth, criarBarbeariaComToken, criarMembroComToken } from "../helpers/barbearia";
import { criarClienteComToken } from "../helpers/cliente";
import { proximoDiaDaSemana, QUINTA } from "../helpers/datas";

// Dia por ordem de chegada (PRD ordem-de-chegada, marco 1): a barbearia
// abre, mas o link não agenda. Vale marcado na semana (todo sábado) ou
// numa data (uma terça); a data vence a semana. O painel encaixa livre
// como sempre.
//
// Barbearia de segunda a sábado, 09:00–18:00; Corte de 30 min.

const SABADO = proximoDiaDaSemana(6);
const TERCA = proximoDiaDaSemana(2);
const TELEFONE = "11999997777";

function putSemana(app: App, token: string, porChegada: number[] = []) {
  return app.inject({
    method: "PUT",
    url: "/barbearias/me/horarios",
    headers: auth(token),
    payload: {
      horarios: [1, 2, 3, 4, 5, 6].map((diaSemana) => ({
        diaSemana,
        horaAbertura: "09:00",
        horaFechamento: "18:00",
        porChegada: porChegada.includes(diaSemana),
      })),
    },
  });
}

function putExcecao(app: App, token: string, data: string, corpo: Record<string, unknown>) {
  return app.inject({
    method: "PUT",
    url: `/barbearias/me/horarios/excecoes/${data}`,
    headers: auth(token),
    payload: corpo,
  });
}

async function prepararAgenda(app: App) {
  const dono = await criarBarbeariaComToken(app);
  await putSemana(app, dono.token);
  const corte = (
    await app.inject({
      method: "POST",
      url: "/servicos",
      headers: auth(dono.token),
      payload: { nome: "Corte", duracaoMinutos: 30, preco: "40.00" },
    })
  ).json();
  return { dono, corte };
}

type Agenda = Awaited<ReturnType<typeof prepararAgenda>>;

// Sem token é o link; com o do dono é o painel.
async function horariosDo(app: App, agenda: Agenda, data: string, token?: string): Promise<string[]> {
  const params = new URLSearchParams({ barbeiroId: agenda.dono.barbeiroId, data });
  params.append("servicoIds", agenda.corte.id);
  const resposta = await app.inject({
    method: "GET",
    url: `/barbearias/${agenda.dono.slug}/disponibilidade?${params}`,
    ...(token ? { headers: auth(token) } : {}),
  });
  expect(resposta.statusCode).toBe(200);
  return resposta.json().horarios;
}

async function diasDoMes(app: App, agenda: Agenda, data: string, token?: string): Promise<Record<string, boolean>> {
  const params = new URLSearchParams({ barbeiroId: agenda.dono.barbeiroId, mes: data.slice(0, 7) });
  params.append("servicoIds", agenda.corte.id);
  const resposta = await app.inject({
    method: "GET",
    url: `/barbearias/${agenda.dono.slug}/disponibilidade/mes?${params}`,
    ...(token ? { headers: auth(token) } : {}),
  });
  return resposta.json().dias;
}

function agendarPublico(
  app: App,
  agenda: Agenda,
  data: string,
  horaInicio: string,
  { qualquerUm = false }: { qualquerUm?: boolean } = {}
) {
  return app.inject({
    method: "POST",
    url: `/barbearias/${agenda.dono.slug}/agendamentos`,
    payload: {
      ...(qualquerUm ? {} : { barbeiroId: agenda.dono.barbeiroId }),
      servicoIds: [agenda.corte.id],
      data,
      horaInicio,
      cliente: { nome: "João", telefone: TELEFONE },
    },
  });
}

// Um cliente novo por encaixe: o mesmo telefone duas vezes é recusado.
let encaixes = 0;
async function agendarPeloPainel(app: App, agenda: Agenda, data: string, horaInicio: string) {
  encaixes += 1;
  const cliente = (
    await app.inject({
      method: "POST",
      url: "/clientes",
      headers: auth(agenda.dono.token),
      payload: { nome: "Maria", telefone: `119999900${String(encaixes).padStart(2, "0")}` },
    })
  ).json();
  return app.inject({
    method: "POST",
    url: "/agendamentos",
    headers: auth(agenda.dono.token),
    payload: {
      barbeiroId: agenda.dono.barbeiroId,
      clienteId: cliente.id,
      servicoIds: [agenda.corte.id],
      data,
      horaInicio,
    },
  });
}

describe("PUT dos horários com ordem de chegada", () => {
  it("a semana grava e devolve o dia por ordem de chegada", async () => {
    const app = buildApp();
    const { dono } = await prepararAgenda(app);

    const resposta = await putSemana(app, dono.token, [6]);
    const lida = await app.inject({ method: "GET", url: "/barbearias/me/horarios", headers: auth(dono.token) });

    expect(resposta.statusCode).toBe(200);
    const sabado = lida.json().horarios.find((h: { diaSemana: number }) => h.diaSemana === 6);
    expect(sabado).toMatchObject({ fechado: false, porChegada: true, horaAbertura: "09:00" });
    const sexta = lida.json().horarios.find((h: { diaSemana: number }) => h.diaSemana === 5);
    expect(sexta.porChegada).toBe(false);
    await app.close();
  });

  it("fechado ganha da ordem de chegada, na semana e na data", async () => {
    const app = buildApp();
    const { dono } = await prepararAgenda(app);

    const semana = await app.inject({
      method: "PUT",
      url: "/barbearias/me/horarios",
      headers: auth(dono.token),
      payload: { horarios: [{ diaSemana: 6, fechado: true, porChegada: true }] },
    });
    const excecao = await putExcecao(app, dono.token, TERCA, { fechado: true, porChegada: true });

    expect(semana.json().horarios.find((h: { diaSemana: number }) => h.diaSemana === 6).porChegada).toBe(false);
    expect(excecao.json().excecao).toMatchObject({ fechado: true, porChegada: false });
    await app.close();
  });

  it("a data grava e devolve a ordem de chegada", async () => {
    const app = buildApp();
    const { dono } = await prepararAgenda(app);

    const resposta = await putExcecao(app, dono.token, TERCA, {
      fechado: false,
      horaAbertura: "09:00",
      horaFechamento: "18:00",
      porChegada: true,
    });
    const lidas = await app.inject({
      method: "GET",
      url: "/barbearias/me/horarios/excecoes",
      headers: auth(dono.token),
    });

    expect(resposta.statusCode).toBe(200);
    expect(resposta.json().excecao).toMatchObject({ data: TERCA, porChegada: true });
    expect(lidas.json().excecoes[0].porChegada).toBe(true);
    await app.close();
  });

  it("não mexe nos agendamentos: conta os do link que já estão nos dias por ordem de chegada", async () => {
    const app = buildApp();
    const agenda = await prepararAgenda(app);
    expect((await agendarPublico(app, agenda, SABADO, "10:00")).statusCode).toBe(201);
    expect((await agendarPublico(app, agenda, TERCA, "10:00")).statusCode).toBe(201);
    // Os do painel são encaixe, esperado nesses dias: não entram na conta.
    expect((await agendarPeloPainel(app, agenda, SABADO, "11:00")).statusCode).toBe(201);
    expect((await agendarPeloPainel(app, agenda, TERCA, "11:00")).statusCode).toBe(201);

    const semana = await putSemana(app, agenda.dono.token, [6]);
    const data = await putExcecao(app, agenda.dono.token, TERCA, {
      fechado: false,
      horaAbertura: "09:00",
      horaFechamento: "18:00",
      porChegada: true,
    });

    expect(semana.json().marcadosPeloLink).toBe(1);
    expect(data.json().marcadosPeloLink).toBe(1);
    expect(data.json().foraDoHorario).toBe(0);
    expect(await prisma.agendamento.count({ where: { barbeariaId: agenda.dono.barbeariaId, status: "confirmado" } })).toBe(4);
    await app.close();
  });
});

describe("o link não agenda em dia por ordem de chegada", () => {
  it("semana: o dia fica sem horários e sem vaga no mês, e marcar dá o código próprio", async () => {
    const app = buildApp();
    const agenda = await prepararAgenda(app);
    await putSemana(app, agenda.dono.token, [6]);

    const marcar = await agendarPublico(app, agenda, SABADO, "10:00");

    expect(await horariosDo(app, agenda, SABADO)).toEqual([]);
    expect((await diasDoMes(app, agenda, SABADO))[SABADO]).toBe(false);
    expect(marcar.statusCode).toBe(422);
    expect(marcar.json().erro).toBe("dia_por_ordem_de_chegada");
    await app.close();
  });

  it("data: a terça marcada fica sem horários, as outras seguem", async () => {
    const app = buildApp();
    const agenda = await prepararAgenda(app);
    await putExcecao(app, agenda.dono.token, TERCA, {
      fechado: false,
      horaAbertura: "09:00",
      horaFechamento: "18:00",
      porChegada: true,
    });

    const marcar = await agendarPublico(app, agenda, TERCA, "10:00");

    expect(await horariosDo(app, agenda, TERCA)).toEqual([]);
    expect(await horariosDo(app, agenda, QUINTA)).toContain("10:00");
    expect(marcar.json().erro).toBe("dia_por_ordem_de_chegada");
    await app.close();
  });

  it("a data comum vence o sábado por ordem de chegada da semana", async () => {
    const app = buildApp();
    const agenda = await prepararAgenda(app);
    await putSemana(app, agenda.dono.token, [6]);
    await putExcecao(app, agenda.dono.token, SABADO, {
      fechado: false,
      horaAbertura: "09:00",
      horaFechamento: "12:00",
    });

    expect(await horariosDo(app, agenda, SABADO)).toContain("11:30");
    expect((await agendarPublico(app, agenda, SABADO, "10:00")).statusCode).toBe(201);
    await app.close();
  });

  it("o \"qualquer um\" recusa com o código próprio", async () => {
    const app = buildApp();
    const agenda = await prepararAgenda(app);
    await criarMembroComToken(app, agenda.dono.barbeariaId, "profissional", "a");
    await putSemana(app, agenda.dono.token, [6]);

    const marcar = await agendarPublico(app, agenda, SABADO, "10:00", { qualquerUm: true });

    expect(marcar.statusCode).toBe(422);
    expect(marcar.json().erro).toBe("dia_por_ordem_de_chegada");
    await app.close();
  });

  it("o cliente não remarca pra um dia por ordem de chegada", async () => {
    const app = buildApp();
    const agenda = await prepararAgenda(app);
    const marcado = await agendarPublico(app, agenda, QUINTA, "10:00");
    await putSemana(app, agenda.dono.token, [6]);
    const { token } = await criarClienteComToken(app, agenda.dono.slug, TELEFONE);

    const resposta = await app.inject({
      method: "POST",
      url: `/clientes/me/agendamentos/${marcado.json().id}/remarcar`,
      headers: auth(token),
      payload: { data: SABADO, horaInicio: "14:00" },
    });

    expect(resposta.statusCode).toBe(422);
    expect(resposta.json().erro).toBe("dia_por_ordem_de_chegada");
    await app.close();
  });

  it("os próximos horários da página pulam os dias por ordem de chegada", async () => {
    const app = buildApp();
    const agenda = await prepararAgenda(app);
    await putSemana(app, agenda.dono.token, [1, 2, 3, 4, 5, 6]);

    const [corte] = await proximosHorarios(prisma, {
      barbeariaId: agenda.dono.barbeariaId,
      agora: agoraNaBarbearia(),
    });

    expect(corte!.horarios).toEqual([]);
    await app.close();
  });
});

describe("o painel encaixa livre em dia por ordem de chegada", () => {
  it("vê os horários, o dia com vaga no mês e marca", async () => {
    const app = buildApp();
    const agenda = await prepararAgenda(app);
    await putSemana(app, agenda.dono.token, [6]);

    const marcar = await agendarPeloPainel(app, agenda, SABADO, "10:00");

    expect(await horariosDo(app, agenda, SABADO, agenda.dono.token)).toContain("09:00");
    expect((await diasDoMes(app, agenda, SABADO, agenda.dono.token))[SABADO]).toBe(true);
    expect(marcar.statusCode).toBe(201);
    await app.close();
  });
});

describe("banco", () => {
  it("recusa dia fechado por ordem de chegada", async () => {
    const app = buildApp();
    const { dono } = await prepararAgenda(app);

    await expect(
      prisma.horarioFuncionamento.update({
        where: { barbeariaId_diaSemana: { barbeariaId: dono.barbeariaId, diaSemana: 0 } },
        data: { porChegada: true },
      })
    ).rejects.toThrow();
    await expect(
      prisma.excecaoHorario.create({
        data: { barbeariaId: dono.barbeariaId, data: new Date(`${TERCA}T00:00:00Z`), fechado: true, porChegada: true },
      })
    ).rejects.toThrow();
    await app.close();
  });
});

// Marco 3 (página pública): o cliente vê o dia por ordem de chegada. O
// mês diz quais dias são e o horário de cada um (pro recado do
// calendário); os próximos horários citam o primeiro que cai no meio.
async function mesDoLink(app: App, agenda: Agenda, data: string, token?: string) {
  const params = new URLSearchParams({ barbeiroId: agenda.dono.barbeiroId, mes: data.slice(0, 7) });
  params.append("servicoIds", agenda.corte.id);
  const resposta = await app.inject({
    method: "GET",
    url: `/barbearias/${agenda.dono.slug}/disponibilidade/mes?${params}`,
    ...(token ? { headers: auth(token) } : {}),
  });
  expect(resposta.statusCode).toBe(200);
  return resposta.json() as {
    dias: Record<string, boolean>;
    porChegada: { data: string; horaAbertura: string; horaFechamento: string }[];
  };
}

function diaAntes(data: string): string {
  const dia = new Date(`${data}T12:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() - 1);
  return dia.toISOString().slice(0, 10);
}

describe("a página mostra o dia por ordem de chegada", () => {
  it("o mês lista o sábado da semana com o horário dele", async () => {
    const app = buildApp();
    const agenda = await prepararAgenda(app);
    await putSemana(app, agenda.dono.token, [6]);

    const { porChegada } = await mesDoLink(app, agenda, SABADO);

    expect(porChegada).toContainEqual({ data: SABADO, horaAbertura: "09:00", horaFechamento: "18:00" });
    expect(porChegada.every((dia) => new Date(`${dia.data}T12:00:00Z`).getUTCDay() === 6)).toBe(true);
    await app.close();
  });

  it("o mês lista a data marcada com o horário da data", async () => {
    const app = buildApp();
    const agenda = await prepararAgenda(app);
    await putExcecao(app, agenda.dono.token, TERCA, {
      fechado: false,
      horaAbertura: "10:00",
      horaFechamento: "14:00",
      porChegada: true,
    });

    const { porChegada } = await mesDoLink(app, agenda, TERCA);

    expect(porChegada).toEqual([{ data: TERCA, horaAbertura: "10:00", horaFechamento: "14:00" }]);
    await app.close();
  });

  it("a data comum tira o sábado da lista", async () => {
    const app = buildApp();
    const agenda = await prepararAgenda(app);
    await putSemana(app, agenda.dono.token, [6]);
    await putExcecao(app, agenda.dono.token, SABADO, {
      fechado: false,
      horaAbertura: "09:00",
      horaFechamento: "12:00",
    });

    const { porChegada } = await mesDoLink(app, agenda, SABADO);

    expect(porChegada.map((dia) => dia.data)).not.toContain(SABADO);
    await app.close();
  });

  it("o painel recebe a lista vazia (lá o dia é comum)", async () => {
    const app = buildApp();
    const agenda = await prepararAgenda(app);
    await putSemana(app, agenda.dono.token, [6]);

    const { porChegada } = await mesDoLink(app, agenda, SABADO, agenda.dono.token);

    expect(porChegada).toEqual([]);
    await app.close();
  });

  it("os próximos horários citam o dia por chegada que cai antes do último horário", async () => {
    const app = buildApp();
    const agenda = await prepararAgenda(app);
    await putSemana(app, agenda.dono.token, [6]);

    // Sábado 8h: o sábado é por chegada, os horários vêm da segunda.
    const [corte] = await proximosHorarios(prisma, {
      barbeariaId: agenda.dono.barbeariaId,
      agora: { data: SABADO, hora: "08:00" },
    });

    expect(corte!.horarios.length).toBe(3);
    expect(corte!.diaPorChegada).toBe(SABADO);
    await app.close();
  });

  it("os próximos horários não citam o dia por chegada depois do último horário", async () => {
    const app = buildApp();
    const agenda = await prepararAgenda(app);
    await putSemana(app, agenda.dono.token, [6]);

    // Sexta 8h: os 3 horários são da sexta, o sábado vem depois deles.
    const [corte] = await proximosHorarios(prisma, {
      barbeariaId: agenda.dono.barbeariaId,
      agora: { data: diaAntes(SABADO), hora: "08:00" },
    });

    expect(corte!.horarios.every((horario) => horario.data === diaAntes(SABADO))).toBe(true);
    expect(corte!.diaPorChegada).toBeNull();
    await app.close();
  });

  it("sem horário nenhum, os próximos citam o primeiro dia por chegada", async () => {
    const app = buildApp();
    const agenda = await prepararAgenda(app);
    await putSemana(app, agenda.dono.token, [1, 2, 3, 4, 5, 6]);

    const [corte] = await proximosHorarios(prisma, {
      barbeariaId: agenda.dono.barbeariaId,
      agora: { data: diaAntes(SABADO), hora: "08:00" },
    });

    expect(corte!.horarios).toEqual([]);
    expect(corte!.diaPorChegada).toBe(diaAntes(SABADO));
    await app.close();
  });
});
