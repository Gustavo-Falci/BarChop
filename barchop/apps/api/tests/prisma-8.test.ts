import { afterEach, describe, expect, it } from "vitest";
import { db, prisma } from "@barchop/database";
import { buildApp } from "../src/app";
import {
  ehNaoEncontrado,
  ehUnicaViolada,
  ehValorTorto,
  indiceDaUnica,
  sqlstate,
  violou,
} from "../src/lib/erro-do-banco";
import { limparBanco } from "./helpers/limpar-banco";

// O cliente do Prisma 8 convive com o do 7 (.claude/plans/prisma-8.plan.md).
// Estes casos prendem o que as rotas dão por certo ao trocar de cliente,
// contra o banco de verdade.
afterEach(limparBanco);

const { Barbearia, Barbeiro, Cliente, Agendamento } = db.orm.public;

async function erroDe(operacao: PromiseLike<unknown>): Promise<unknown> {
  try {
    await operacao;
  } catch (erro) {
    return erro;
  }
  throw new Error("a operação devia ter falhado");
}

async function agendamentoDas10() {
  const barbearia = await Barbearia.create({ nome: "Oito", slug: "oito" });
  const barbeiro = await Barbeiro.create({
    barbeariaId: barbearia.id,
    nome: "Fulano",
    ordem: 0,
    email: "fulano@exemplo.com",
  });
  const cliente = await Cliente.create({
    barbeariaId: barbearia.id,
    nome: "Cliente",
    telefone: "11999990000",
  });
  return {
    barbeariaId: barbearia.id,
    barbeiroId: barbeiro.id,
    clienteId: cliente.id,
    data: "2027-01-04",
    horaInicio: "10:00",
    horaFim: "10:30",
  };
}

describe("cliente do Prisma 8", () => {
  it("os dois leem a mesma hora, grave quem gravar", async () => {
    const criadoEm = new Date("2027-01-04T12:34:56.789Z");
    await prisma.barbearia.create({ data: { nome: "Sete", slug: "sete", criadoEm } });
    await Barbearia.create({ nome: "Oito", slug: "oito", criadoEm });
    for (const slug of ["sete", "oito"]) {
      const noSete = await prisma.barbearia.findUniqueOrThrow({ where: { slug } });
      const noOito = await Barbearia.where({ slug }).firstOrThrow();
      expect([slug, noSete.criadoEm, noOito.criadoEm]).toEqual([slug, criadoEm, criadoEm]);
    }
  });

  it("um cliente lê o que o outro gravou", async () => {
    const criada = await Barbearia.create({ nome: "Oito", slug: "oito" });
    const lida = await prisma.barbearia.findUniqueOrThrow({ where: { slug: "oito" } });
    expect(lida.id).toBe(criada.id);
    expect(lida.criadoEm).toEqual(criada.criadoEm);
  });

  it("devolve data e hora sem fuso, como texto", async () => {
    const criado = await Agendamento.create(await agendamentoDas10());
    expect(criado).toMatchObject({ data: "2027-01-04", horaInicio: "10:00:00", horaFim: "10:30:00" });
  });

  it("desfaz a transação que lança", async () => {
    await erroDe(
      db.transaction(async (tx) => {
        await tx.orm.public.Barbearia.create({ nome: "Oito", slug: "oito" });
        throw new Error("desiste");
      })
    );
    expect(await prisma.barbearia.count()).toBe(0);
  });

  it("não sobrepõe dois horários do mesmo barbeiro", async () => {
    const dados = await agendamentoDas10();
    await Agendamento.create(dados);
    const erro = await erroDe(Agendamento.create(dados));
    expect(sqlstate(erro)).toBe("23P01");
    expect(violou(erro, "sem_conflito_horario")).toBe(true);
    expect(violou(erro, "outra_restricao")).toBe(false);
  });

  it("reconhece unique violada, valor torto e linha que não existe", async () => {
    await Barbearia.create({ nome: "Oito", slug: "oito" });
    const unica = await erroDe(Barbearia.create({ nome: "Outra", slug: "oito" }));
    expect(ehUnicaViolada(unica)).toBe(true);
    expect(indiceDaUnica(unica)).toBe("barbearia_slug_key");
    expect(ehValorTorto(await erroDe(Barbearia.where({ id: "torto" }).first()))).toBe(true);
    expect(ehNaoEncontrado(await erroDe(Barbearia.where({ slug: "nada" }).firstOrThrow()))).toBe(true);
  });

  it("os erros dele saem da API com os mesmos status do 7", async () => {
    const dados = await agendamentoDas10();
    await Agendamento.create(dados);
    const app = buildApp();
    app.get("/oito/nada", () => Barbearia.where({ slug: "nada" }).firstOrThrow());
    app.get("/oito/unica", () => Barbearia.create({ nome: "Outra", slug: "oito" }));
    app.get("/oito/torto", () => Barbearia.where({ id: "torto" }).first());
    app.get("/oito/ocupado", () => Agendamento.create(dados));

    const respostas = [];
    for (const rota of ["nada", "unica", "torto", "ocupado"]) {
      const resposta = await app.inject({ method: "GET", url: `/oito/${rota}` });
      respostas.push([resposta.statusCode, resposta.json().erro]);
    }
    expect(respostas).toEqual([
      [404, "nao_encontrado"],
      [409, "conflito"],
      [400, "requisicao_invalida"],
      [409, "horario_ocupado"],
    ]);
    await app.close();
  });
});
