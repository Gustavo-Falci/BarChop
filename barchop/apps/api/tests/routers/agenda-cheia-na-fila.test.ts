import { describe, expect, it } from "vitest";
import { buildApp } from "../../src/app";
import { TRABALHO_AGENDA_CHEIA } from "../../src/lib/agenda-cheia-avisos";
import type { FilaDeMemoria } from "../../src/lib/fila";
import { assinarTokenDoLembrete, instanteNaBarbearia } from "../../src/lib/lembrete";
import type { App } from "../../src/tipos";
import { auth } from "../helpers/barbearia";
import { criarClienteComToken } from "../helpers/cliente";
import { QUINTA, proximoDiaDaSemana } from "../helpers/datas";
import { marcarPeloPainel, prepararAgenda, type Agenda } from "../helpers/agenda";

// Toda mudança de agendamento que pode encher ou esvaziar a agenda pede
// a conferência da agenda cheia (plano agenda-cheia-dono). O que a
// conferência faz é de tests/lib/agenda-cheia-avisos.test.ts; aqui, só
// que cada rota pede, com a barbearia certa.

function conferencias(app: App): unknown[] {
  return (app.fila as FilaDeMemoria).pendentes
    .filter((p) => p.trabalho === TRABALHO_AGENDA_CHEIA)
    .map((p) => p.dados);
}

// O que a preparação deixou na fila não conta: só o que a ação pediu.
function esvaziarFila(app: App) {
  ((app.fila as FilaDeMemoria).pendentes as unknown[]).splice(0);
}

async function cenario() {
  const app = buildApp();
  const agenda = await prepararAgenda(app);
  // Salvar o horário e criar o serviço já pedem a conferência.
  esvaziarFila(app);
  return { app, agenda };
}

// Um agendamento marcado pelo cliente logado, pras rotas de /clientes/me.
async function doCliente(app: App, agenda: Agenda) {
  const cliente = await criarClienteComToken(app, agenda.slug, "11955554444");
  const resposta = await app.inject({
    method: "POST",
    url: `/barbearias/${agenda.slug}/agendamentos`,
    headers: auth(cliente.token),
    payload: {
      servicoIds: [agenda.servico.id],
      data: QUINTA,
      horaInicio: "10:00",
      cliente: { nome: "João", telefone: "11955554444" },
    },
  });
  expect(resposta.statusCode).toBe(201);
  return { cliente, agendamento: resposta.json() as { id: string } };
}

async function tokenDoLembrete(app: App, agendamentoId: string) {
  await app.ready();
  return assinarTokenDoLembrete(app, { agendamentoId, expiraEm: instanteNaBarbearia(QUINTA, "10:00") });
}

describe("a conferência da agenda cheia entra na fila", () => {
  it("ao marcar pelo painel", async () => {
    const { app, agenda } = await cenario();

    await marcarPeloPainel(app, agenda, { data: QUINTA, horaInicio: "10:00" });

    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("ao marcar pela página pública", async () => {
    const { app, agenda } = await cenario();

    const resposta = await app.inject({
      method: "POST",
      url: `/barbearias/${agenda.slug}/agendamentos`,
      payload: {
        servicoIds: [agenda.servico.id],
        data: QUINTA,
        horaInicio: "11:00",
        cliente: { nome: "Maria", telefone: "11977776666" },
      },
    });

    expect(resposta.statusCode).toBe(201);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("ao cancelar pelo painel", async () => {
    const { app, agenda } = await cenario();
    const agendamento = await marcarPeloPainel(app, agenda, { data: QUINTA, horaInicio: "10:00" });
    esvaziarFila(app);

    const resposta = await app.inject({
      method: "PATCH",
      url: `/agendamentos/${agendamento.id}`,
      headers: auth(agenda.token),
      payload: { status: "cancelado" },
    });

    expect(resposta.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("ao remarcar pelo painel", async () => {
    const { app, agenda } = await cenario();
    const agendamento = await marcarPeloPainel(app, agenda, { data: QUINTA, horaInicio: "10:00" });
    esvaziarFila(app);

    const resposta = await app.inject({
      method: "POST",
      url: `/agendamentos/${agendamento.id}/remarcar`,
      headers: auth(agenda.token),
      payload: { data: QUINTA, horaInicio: "14:00" },
    });

    expect(resposta.statusCode).toBe(201);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("ao mudar os serviços (a duração muda)", async () => {
    const { app, agenda } = await cenario();
    const barba = (
      await app.inject({
        method: "POST",
        url: "/servicos",
        headers: auth(agenda.token),
        payload: { nome: "Barba", duracaoMinutos: 30, preco: "30.00" },
      })
    ).json();
    const agendamento = await marcarPeloPainel(app, agenda, { data: QUINTA, horaInicio: "10:00" });
    esvaziarFila(app);

    const resposta = await app.inject({
      method: "PUT",
      url: `/agendamentos/${agendamento.id}/servicos`,
      headers: auth(agenda.token),
      payload: { servicoIds: [agenda.servico.id, barba.id] },
    });

    expect(resposta.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("quando o cliente cancela pela conta", async () => {
    const { app, agenda } = await cenario();
    const { cliente, agendamento } = await doCliente(app, agenda);
    esvaziarFila(app);

    const resposta = await app.inject({
      method: "POST",
      url: `/clientes/me/agendamentos/${agendamento.id}/cancelar`,
      headers: auth(cliente.token),
    });

    expect(resposta.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("quando o cliente remarca pela conta", async () => {
    const { app, agenda } = await cenario();
    const { cliente, agendamento } = await doCliente(app, agenda);
    esvaziarFila(app);

    const resposta = await app.inject({
      method: "POST",
      url: `/clientes/me/agendamentos/${agendamento.id}/remarcar`,
      headers: auth(cliente.token),
      payload: { data: proximoDiaDaSemana(5), horaInicio: "15:00" },
    });

    expect(resposta.statusCode).toBe(201);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("quando o cliente cancela pelo link do lembrete", async () => {
    const { app, agenda } = await cenario();
    const agendamento = await marcarPeloPainel(app, agenda, { data: QUINTA, horaInicio: "10:00" });
    const token = await tokenDoLembrete(app, agendamento.id);
    esvaziarFila(app);

    const resposta = await app.inject({ method: "POST", url: `/lembretes/${token}/cancelar` });

    expect(resposta.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("confirmar presença pelo link não muda a agenda: não pede", async () => {
    const { app, agenda } = await cenario();
    const agendamento = await marcarPeloPainel(app, agenda, { data: QUINTA, horaInicio: "10:00" });
    const token = await tokenDoLembrete(app, agendamento.id);
    esvaziarFila(app);

    await app.inject({ method: "POST", url: `/lembretes/${token}/confirmar` });

    expect(conferencias(app)).toEqual([]);
  });
});

// A lotação "parada" (plano agenda-cheia-lotacao-parada): a agenda também
// enche sem nenhum agendamento mudar — o dono fecha um dia, lança uma
// folga, tira alguém do link ou um serviço, encurta a janela. Essas rotas
// pedem a mesma conferência.
describe("a conferência entra na fila quando a configuração muda a lotação", () => {
  async function dono() {
    const { app, agenda } = await cenario();
    esvaziarFila(app);
    const pedir = (method: "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object) =>
      app.inject({ method, url, headers: auth(agenda.token), ...(payload ? { payload } : {}) });
    return { app, agenda, pedir };
  }

  async function novoMembro(app: App, agenda: Agenda) {
    const resposta = await app.inject({
      method: "POST",
      url: "/equipe",
      headers: auth(agenda.token),
      payload: { nome: "Carlos Souza", email: "carlos@exemplo.com", papel: "profissional" },
    });
    expect(resposta.statusCode).toBe(201);
    esvaziarFila(app);
    return resposta.json() as { id: string };
  }

  async function novoServico(app: App, agenda: Agenda) {
    const resposta = await app.inject({
      method: "POST",
      url: "/servicos",
      headers: auth(agenda.token),
      payload: { nome: "Barba", duracaoMinutos: 30, preco: "25.00" },
    });
    expect(resposta.statusCode).toBe(201);
    esvaziarFila(app);
    return resposta.json() as { id: string };
  }

  it("ao mudar o horário de funcionamento", async () => {
    const { app, agenda, pedir } = await dono();

    const resposta = await pedir("PUT", "/barbearias/me/horarios", {
      horarios: [{ diaSemana: 4, fechado: true }],
    });

    expect(resposta.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("ao fechar um dia (data especial)", async () => {
    const { app, agenda, pedir } = await dono();

    const resposta = await pedir("PUT", `/barbearias/me/horarios/excecoes/${QUINTA}`, { fechado: true });

    expect(resposta.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("ao reabrir o dia (apagar a data especial)", async () => {
    const { app, agenda, pedir } = await dono();
    await pedir("PUT", `/barbearias/me/horarios/excecoes/${QUINTA}`, { fechado: true });
    esvaziarFila(app);

    const resposta = await pedir("DELETE", `/barbearias/me/horarios/excecoes/${QUINTA}`);

    expect(resposta.statusCode).toBe(204);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("ao lançar uma folga e ao apagá-la", async () => {
    const { app, agenda, pedir } = await dono();

    const criada = await pedir("POST", "/bloqueios", {
      barbeiroId: agenda.barbeiroId,
      dataInicio: QUINTA,
      dataFim: QUINTA,
    });
    expect(criada.statusCode).toBe(201);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
    esvaziarFila(app);

    const apagada = await pedir("DELETE", `/bloqueios/${(criada.json() as { id: string }).id}`);
    expect(apagada.statusCode).toBe(204);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("ao entrar alguém novo na equipe", async () => {
    const { app, agenda, pedir } = await dono();

    const resposta = await pedir("POST", "/equipe", {
      nome: "Carlos Souza",
      email: "carlos@exemplo.com",
      papel: "profissional",
    });

    expect(resposta.statusCode).toBe(201);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("ao desativar alguém da equipe; mudar só o nome não pede", async () => {
    const { app, agenda, pedir } = await dono();
    const membro = await novoMembro(app, agenda);

    const nome = await pedir("PATCH", `/equipe/${membro.id}`, { nome: "Carlos S." });
    expect(nome.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([]);

    const desativado = await pedir("PATCH", `/equipe/${membro.id}`, { ativo: false });
    expect(desativado.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("ao mudar a jornada de alguém", async () => {
    const { app, agenda, pedir } = await dono();

    const resposta = await pedir("PUT", `/equipe/${agenda.barbeiroId}/jornada`, {
      jornada: [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({ diaSemana, modo: diaSemana === 4 ? "folga" : "barbearia" })),
    });

    expect(resposta.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("ao mudar os serviços que alguém faz", async () => {
    const { app, agenda, pedir } = await dono();

    const resposta = await pedir("PUT", `/equipe/${agenda.barbeiroId}/servicos`, { servicoIds: [] });

    expect(resposta.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("ao criar um serviço", async () => {
    const { app, agenda, pedir } = await dono();

    const resposta = await pedir("POST", "/servicos", { nome: "Barba", duracaoMinutos: 30, preco: "25.00" });

    expect(resposta.statusCode).toBe(201);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("ao desativar ou mudar a duração de um serviço; mudar só o preço não pede", async () => {
    const { app, agenda, pedir } = await dono();
    const servico = await novoServico(app, agenda);

    const preco = await pedir("PATCH", `/servicos/${servico.id}`, { preco: "30.00" });
    expect(preco.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([]);

    const duracao = await pedir("PATCH", `/servicos/${servico.id}`, { duracaoMinutos: 45 });
    expect(duracao.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
    esvaziarFila(app);

    const inativo = await pedir("PATCH", `/servicos/${servico.id}`, { ativo: false });
    expect(inativo.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("ao apagar um serviço", async () => {
    const { app, agenda, pedir } = await dono();
    const servico = await novoServico(app, agenda);

    const resposta = await pedir("DELETE", `/servicos/${servico.id}`);

    expect(resposta.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });

  it("ao mudar as regras de agendamento; mudar só o Instagram não pede", async () => {
    const { app, agenda, pedir } = await dono();

    const instagram = await pedir("PATCH", "/barbearias/me", { instagram: "barbearia.teste" });
    expect(instagram.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([]);

    const janela = await pedir("PATCH", "/barbearias/me", { janelaDias: 7 });
    expect(janela.statusCode).toBe(200);
    expect(conferencias(app)).toEqual([{ barbeariaId: agenda.barbeariaId }]);
  });
});
