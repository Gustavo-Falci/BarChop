import { describe, expect, it } from "vitest";
import { prisma } from "@barchop/database";
import { buildApp } from "../../src/app";
import { agoraNaBarbearia, dataParaDate, somarDias } from "../../src/lib/horas";
import { prepararAgenda } from "../helpers/agenda";
import { auth, criarBarbeariaComToken, criarMembroComToken } from "../helpers/barbearia";

// Os relatórios de agenda e cliente (PRD relatorios, marco 2, plano
// relatorios-agenda-e-clientes): atendimentos e faltas por quem atendeu,
// clientes novos × recorrentes e quem sumiu. Dono vê tudo; profissional
// só o dele (a linha dele; os clientes de que ele é dono no caixa);
// recepção não vê; plano sem `relatorios` é 403.

const HOJE = agoraNaBarbearia().data;
const dia = (dias: number) => somarDias(HOJE, dias);
const DE = dia(-10);

type Status = "pendente" | "confirmado" | "concluido" | "cancelado" | "no_show";

async function cenario() {
  const app = buildApp();
  const agenda = await prepararAgenda(app);
  const parceiro = await criarMembroComToken(app, agenda.barbeariaId, "profissional", "parceiro");
  const dono = agenda.barbeiroId;
  let telefone = 0;
  const cliente = (nome: string, profissionalId: string | null) =>
    prisma.cliente.create({
      data: {
        barbeariaId: agenda.barbeariaId,
        nome,
        telefone: `1198888${String(++telefone).padStart(4, "0")}`,
        profissionalId,
      },
    });
  const marcar = (barbeiroId: string, clienteId: string, dias: number, status: Status, horaInicio = "10:00") =>
    prisma.agendamento.create({
      data: {
        barbeariaId: agenda.barbeariaId,
        barbeiroId,
        clienteId,
        data: dataParaDate(dia(dias)),
        horaInicio: new Date(`1970-01-01T${horaInicio}:00Z`),
        horaFim: new Date(`1970-01-01T${horaInicio.slice(0, 2)}:45:00Z`),
        status,
        origem: "barbeiro",
      },
    });

  const ana = agenda.cliente.id;
  await prisma.cliente.update({ where: { id: ana }, data: { profissionalId: dono } });
  const bruno = (await cliente("Bruno", parceiro.barbeiroId)).id;
  const caio = (await cliente("Caio", null)).id;
  const davi = (await cliente("Davi", parceiro.barbeiroId)).id;
  const edu = (await cliente("Edu", null)).id;
  const fabio = (await cliente("Fábio", dono)).id;
  const gil = (await cliente("Gil", dono)).id;

  // No período (últimos 10 dias): o dono atende a Ana, ela falta noutro
  // dia, e o Caio cancela; o parceiro atende o Bruno (1ª vez) e tem um
  // horário que passou sem marcar.
  await marcar(dono, ana, -60, "concluido");
  await marcar(dono, ana, -5, "concluido", "10:00");
  await marcar(parceiro.barbeiroId, bruno, -5, "concluido", "11:00");
  await marcar(dono, ana, -4, "no_show");
  await marcar(dono, caio, -3, "cancelado");
  await marcar(parceiro.barbeiroId, bruno, -2, "confirmado");
  await marcar(parceiro.barbeiroId, bruno, 3, "confirmado");
  // Fora do período: Davi e Edu sumiram; Fábio sumiu mas já marcou de
  // novo; Gil só faltou, nunca foi atendido.
  await marcar(parceiro.barbeiroId, davi, -45, "concluido");
  await marcar(dono, edu, -40, "concluido");
  await marcar(dono, edu, -70, "concluido");
  await marcar(dono, fabio, -100, "concluido");
  await marcar(dono, fabio, 3, "confirmado", "11:00");
  await marcar(dono, gil, -50, "no_show");

  return { app, agenda, parceiro, ids: { ana, bruno, davi, edu } };
}

type Cenario = Awaited<ReturnType<typeof cenario>>;

function atendimentos(c: Cenario, de: string, ate: string, token = c.agenda.token) {
  return c.app.inject({
    method: "GET",
    url: `/barbearias/me/relatorios/atendimentos?de=${de}&ate=${ate}`,
    headers: auth(token),
  });
}

function clientes(c: Cenario, de: string, ate: string, token = c.agenda.token) {
  return c.app.inject({
    method: "GET",
    url: `/barbearias/me/relatorios/clientes?de=${de}&ate=${ate}`,
    headers: auth(token),
  });
}

type Linha = { pessoa: { id: string }; atendidos: number; faltas: number; cancelados: number; semMarcar: number };
const resumo = (linhas: Linha[]) =>
  linhas.map((l) => [l.pessoa.id, l.atendidos, l.faltas, l.cancelados, l.semMarcar]);

describe("GET /barbearias/me/relatorios/atendimentos", () => {
  it("o dono vê cada profissional: atendidos, faltas, cancelados e sem marcar", async () => {
    const c = await cenario();

    const resposta = await atendimentos(c, DE, HOJE);

    expect(resposta.statusCode).toBe(200);
    const corpo = resposta.json();
    expect(corpo).toMatchObject({ de: DE, ate: HOJE, atendidos: 2, faltas: 1, cancelados: 1, semMarcar: 1 });
    expect(corpo.taxaDeFalta).toBeCloseTo(1 / 3);
    expect(resumo(corpo.pessoas)).toEqual([
      [c.agenda.barbeiroId, 1, 1, 1, 0],
      [c.parceiro.barbeiroId, 1, 0, 0, 1],
    ]);
    expect(corpo.pessoas[1].pessoa.nome).toBeTruthy();
    await c.app.close();
  });

  it("o profissional vê só a linha dele", async () => {
    const c = await cenario();

    const corpo = (await atendimentos(c, DE, HOJE, c.parceiro.token)).json();

    expect(resumo(corpo.pessoas)).toEqual([[c.parceiro.barbeiroId, 1, 0, 0, 1]]);
    expect(corpo).toMatchObject({ atendidos: 1, faltas: 0, cancelados: 0, semMarcar: 1, taxaDeFalta: 0 });
    await c.app.close();
  });

  it("outra barbearia não aparece", async () => {
    const c = await cenario();
    const outra = await criarBarbeariaComToken(c.app, "outra-dos-relatorios");

    const corpo = (await atendimentos(c, DE, HOJE, outra.token)).json();

    expect(corpo).toMatchObject({ atendidos: 0, faltas: 0, taxaDeFalta: null, pessoas: [] });
    await c.app.close();
  });
});

describe("GET /barbearias/me/relatorios/clientes", () => {
  it("o dono vê novos, recorrentes e quem sumiu, de todos os clientes", async () => {
    const c = await cenario();

    const resposta = await clientes(c, DE, HOJE);

    expect(resposta.statusCode).toBe(200);
    expect(resposta.json()).toEqual({
      de: DE,
      ate: HOJE,
      novos: 1,
      recorrentes: 1,
      sumiram: [
        { id: c.ids.edu, nome: "Edu", telefone: "11988880004", ultimaVisita: dia(-40), visitas: 2 },
        { id: c.ids.davi, nome: "Davi", telefone: "11988880003", ultimaVisita: dia(-45), visitas: 1 },
      ],
      maisSumiram: 0,
    });
    await c.app.close();
  });

  it("o profissional vê só os clientes de que é dono no caixa", async () => {
    const c = await cenario();

    const corpo = (await clientes(c, DE, HOJE, c.parceiro.token)).json();

    expect(corpo).toMatchObject({ novos: 1, recorrentes: 0, maisSumiram: 0 });
    expect(corpo.sumiram.map((s: { id: string }) => s.id)).toEqual([c.ids.davi]);
    await c.app.close();
  });

  it("quem sumiu não depende do período escolhido", async () => {
    const c = await cenario();

    const corpo = (await clientes(c, dia(-200), dia(-150))).json();

    expect(corpo).toMatchObject({ novos: 0, recorrentes: 0 });
    expect(corpo.sumiram.map((s: { id: string }) => s.id)).toEqual([c.ids.edu, c.ids.davi]);
    await c.app.close();
  });
});

describe("quem vê", () => {
  it("a recepção recebe 403 nas duas rotas", async () => {
    const c = await cenario();
    const recepcao = await criarMembroComToken(c.app, c.agenda.barbeariaId, "recepcao", "balcao");

    for (const resposta of [await atendimentos(c, DE, HOJE, recepcao.token), await clientes(c, DE, HOJE, recepcao.token)]) {
      expect(resposta.statusCode).toBe(403);
      expect(resposta.json().erro).toBe("sem_permissao");
    }
    await c.app.close();
  });

  it("no Grátis, 403 recurso_do_plano", async () => {
    const c = await cenario();
    await prisma.assinatura.update({
      where: { barbeariaId: c.agenda.barbeariaId },
      data: { situacao: "gratis", plano: "gratis", testeTerminaEm: null },
    });

    for (const resposta of [await atendimentos(c, DE, HOJE), await clientes(c, DE, HOJE)]) {
      expect(resposta.statusCode).toBe(403);
      expect(resposta.json().erro).toBe("recurso_do_plano");
    }
    await c.app.close();
  });

  it("período inválido: 422", async () => {
    const c = await cenario();

    for (const resposta of [await atendimentos(c, HOJE, DE), await clientes(c, "2026-02-30", "2026-03-01")]) {
      expect(resposta.statusCode).toBe(422);
      expect(resposta.json().erro).toBe("periodo_invalido");
    }
    await c.app.close();
  });
});
