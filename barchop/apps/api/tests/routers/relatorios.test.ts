import { describe, expect, it } from "vitest";
import { prisma } from "@barchop/database";
import { buildApp } from "../../src/app";
import { dataParaDate } from "../../src/lib/horas";
import { marcarPeloPainel, prepararAgenda } from "../helpers/agenda";
import { auth, criarBarbeariaComToken, criarMembroComToken } from "../helpers/barbearia";
import { QUINTA } from "../helpers/datas";

// Os relatórios de dinheiro (PRD relatorios, marco 1, plano
// relatorios-dinheiro): o faturamento de um período e o histórico do
// caixa. Dono vê tudo; profissional só o dele; recepção não vê; plano sem
// `relatorios` (Grátis) é 403. O período é a soma dos caixas dos dias.

function somarDias(data: string, dias: number): string {
  const dia = new Date(`${data}T12:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
}

const SEXTA = somarDias(QUINTA, 1);

// O dia da GR do caixa: o cliente é do dono. O dono atende às 10:00
// (R$ 45, pix); o parceiro atende às 11:00 (R$ 100, dinheiro, na mão
// dele) e a matriz dá 60% ao dono. Na sexta, o parceiro atende mais um
// (R$ 100, crédito).
async function cenario() {
  const app = buildApp();
  const agenda = await prepararAgenda(app);
  const doDono = await marcarPeloPainel(app, agenda, { data: QUINTA, horaInicio: "10:00" });
  const parceiro = await criarMembroComToken(app, agenda.barbeariaId, "profissional", "parceiro");
  const marcar = (data: string, horaInicio: string) =>
    marcarDireto(agenda.barbeariaId, parceiro.barbeiroId, agenda.cliente.id, agenda.servico.id, data, horaInicio);
  const doParceiro = await marcar(QUINTA, "11:00");
  const naSexta = await marcar(SEXTA, "11:00");
  await prisma.cliente.update({ where: { id: agenda.cliente.id }, data: { profissionalId: agenda.barbeiroId } });
  await prisma.regraDeDivisao.create({
    data: {
      barbeariaId: agenda.barbeariaId,
      donoDoClienteId: agenda.barbeiroId,
      atendenteId: parceiro.barbeiroId,
      percentual: 60,
    },
  });
  const c = { app, agenda, doDono, doParceiro, naSexta, parceiro };
  await pagar(c, doDono.id, { forma: "pix" });
  await pagar(c, doParceiro.id, { forma: "dinheiro", recebidoPorId: parceiro.barbeiroId });
  await pagar(c, naSexta.id, { forma: "credito", recebidoPorId: parceiro.barbeiroId });
  return c;
}

type Cenario = Awaited<ReturnType<typeof cenario>>;

// Direto no banco: o painel exigiria jornada e serviços de cada membro.
function marcarDireto(
  barbeariaId: string,
  barbeiroId: string,
  clienteId: string,
  servicoId: string,
  data: string,
  horaInicio: string
) {
  return prisma.agendamento.create({
    data: {
      barbeariaId,
      barbeiroId,
      clienteId,
      data: dataParaDate(data),
      horaInicio: new Date(`1970-01-01T${horaInicio}:00Z`),
      horaFim: new Date(`1970-01-01T${horaInicio.slice(0, 2)}:45:00Z`),
      status: "confirmado",
      origem: "barbeiro",
      servicos: { create: [{ servicoId, precoNoMomento: "100.00", duracaoNoMomento: 45 }] },
    },
  });
}

async function pagar(c: Pick<Cenario, "app" | "agenda">, id: string, corpo: Record<string, unknown>) {
  const resposta = await c.app.inject({
    method: "PUT",
    url: `/agendamentos/${id}/pagamento`,
    headers: auth(c.agenda.token),
    payload: corpo,
  });
  expect(resposta.statusCode).toBe(200);
}

function faturamento(c: Cenario, de: string, ate: string, token = c.agenda.token) {
  return c.app.inject({
    method: "GET",
    url: `/barbearias/me/relatorios/faturamento?de=${de}&ate=${ate}`,
    headers: auth(token),
  });
}

function historico(c: Cenario, de: string, ate: string, token = c.agenda.token) {
  return c.app.inject({
    method: "GET",
    url: `/barbearias/me/relatorios/caixa?de=${de}&ate=${ate}`,
    headers: auth(token),
  });
}

function caixa(c: Cenario, data: string) {
  return c.app.inject({ method: "GET", url: `/barbearias/me/caixa?data=${data}`, headers: auth(c.agenda.token) });
}

type Linha = { pessoa: { id: string } | null; atendimentos: number; atendeuCentavos: number; cabeCentavos: number };
const resumo = (linhas: Linha[]) =>
  linhas.map((l) => [l.pessoa?.id ?? null, l.atendimentos, l.atendeuCentavos, l.cabeCentavos]);

describe("GET /barbearias/me/relatorios/faturamento", () => {
  it("o dono vê o período: total, formas e cada profissional", async () => {
    const c = await cenario();

    const resposta = await faturamento(c, QUINTA, SEXTA);

    expect(resposta.statusCode).toBe(200);
    const corpo = resposta.json();
    expect(corpo).toMatchObject({ de: QUINTA, ate: SEXTA, totalCentavos: 24500, atendimentos: 3 });
    expect(corpo.porForma).toEqual([
      { forma: "pix", quantidade: 1, valorCentavos: 4500 },
      { forma: "dinheiro", quantidade: 1, valorCentavos: 10000 },
      { forma: "debito", quantidade: 0, valorCentavos: 0 },
      { forma: "credito", quantidade: 1, valorCentavos: 10000 },
      { forma: "online", quantidade: 0, valorCentavos: 0 },
    ]);
    // O dono leva 60% dos dois atendimentos do parceiro (cliente dele).
    expect(resumo(corpo.pessoas)).toEqual([
      [c.agenda.barbeiroId, 1, 4500, 4500 + 6000 + 6000],
      [c.parceiro.barbeiroId, 2, 20000, 4000 + 4000],
    ]);
    expect(corpo.pessoas[0].pessoa.nome).toEqual(expect.any(String));
    await c.app.close();
  });

  it("um dia só é o total do caixa desse dia", async () => {
    const c = await cenario();

    for (const data of [QUINTA, SEXTA]) {
      const doDia = (await faturamento(c, data, data)).json();
      expect(doDia.totalCentavos).toBe((await caixa(c, data)).json().totais.totalCentavos);
      expect(doDia.porForma).toEqual((await caixa(c, data)).json().totais.porForma);
    }
    await c.app.close();
  });

  it("o profissional vê só a linha dele, sem a casa nem o dono", async () => {
    const c = await cenario();

    const corpo = (await faturamento(c, QUINTA, SEXTA, c.parceiro.token)).json();

    expect(resumo(corpo.pessoas)).toEqual([[c.parceiro.barbeiroId, 2, 20000, 8000]]);
    expect(corpo.atendimentos).toBe(2);
    // Só o dinheiro em que ele entra: o pix do dono fica de fora.
    expect(corpo.totalCentavos).toBe(20000);
    await c.app.close();
  });

  it("outra barbearia não aparece", async () => {
    const c = await cenario();
    const outra = await criarBarbeariaComToken(c.app, "outra");

    const corpo = (await faturamento(c, QUINTA, SEXTA, outra.token)).json();

    expect(corpo.totalCentavos).toBe(0);
    expect(corpo.pessoas).toEqual([]);
    await c.app.close();
  });
});

describe("GET /barbearias/me/relatorios/caixa", () => {
  it("cada dia com movimento, do mais recente, com o acerto", async () => {
    const c = await cenario();

    const resposta = await historico(c, somarDias(QUINTA, -3), somarDias(SEXTA, 3));

    expect(resposta.statusCode).toBe(200);
    const dias = resposta.json().dias;
    expect(dias.map((d: { data: string }) => d.data)).toEqual([SEXTA, QUINTA]);
    expect(dias[1]).toMatchObject({ entrouCentavos: 14500, fechamento: null });
    expect(dias[1].acerto).toEqual((await caixa(c, QUINTA)).json().acerto);
    await c.app.close();
  });

  it("dia fechado mostra quem fechou e a foto, mesmo depois de mudar a divisão", async () => {
    const c = await cenario();
    const fechar = await c.app.inject({
      method: "POST",
      url: `/barbearias/me/caixa/${QUINTA}/fechamento`,
      headers: auth(c.agenda.token),
    });
    expect(fechar.statusCode).toBe(201);
    const foto = fechar.json().acerto;
    await prisma.regraDeDivisao.updateMany({ where: { barbeariaId: c.agenda.barbeariaId }, data: { percentual: 0 } });

    const dia = (await historico(c, QUINTA, QUINTA)).json().dias[0];

    expect(dia.fechamento).toMatchObject({ fechadoPor: { id: c.agenda.barbeiroId } });
    expect(dia.acerto).toEqual(foto);
    await c.app.close();
  });

  it("o profissional vê só a linha dele e os repasses em que entra", async () => {
    const c = await cenario();

    const dias = (await historico(c, QUINTA, SEXTA, c.parceiro.token)).json().dias;

    for (const dia of dias) {
      expect(dia.acerto.pessoas.map((l: Linha) => l.pessoa?.id ?? null)).toEqual([c.parceiro.barbeiroId]);
      for (const repasse of dia.acerto.repasses) {
        expect([repasse.de?.id, repasse.para?.id]).toContain(c.parceiro.barbeiroId);
      }
    }
    // O que entrou no dia é o dinheiro em que ele entra, como no caixa dele.
    expect(dias.find((d: { data: string }) => d.data === QUINTA).entrouCentavos).toBe(10000);
    await c.app.close();
  });

  it("período sem movimento volta sem dias", async () => {
    const c = await cenario();

    const corpo = (await historico(c, somarDias(QUINTA, -10), somarDias(QUINTA, -5))).json();

    expect(corpo.dias).toEqual([]);
    await c.app.close();
  });
});

describe("quem vê", () => {
  it("a recepção recebe 403 nas duas rotas", async () => {
    const c = await cenario();
    const recepcao = await criarMembroComToken(c.app, c.agenda.barbeariaId, "recepcao", "balcao");

    for (const resposta of [
      await faturamento(c, QUINTA, SEXTA, recepcao.token),
      await historico(c, QUINTA, SEXTA, recepcao.token),
    ]) {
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

    for (const resposta of [await faturamento(c, QUINTA, SEXTA), await historico(c, QUINTA, SEXTA)]) {
      expect(resposta.statusCode).toBe(403);
      expect(resposta.json().erro).toBe("recurso_do_plano");
    }
    await c.app.close();
  });

  it("no Essencial, vê", async () => {
    const c = await cenario();
    await prisma.assinatura.update({
      where: { barbeariaId: c.agenda.barbeariaId },
      data: { situacao: "ativa", plano: "essencial", testeTerminaEm: null },
    });

    expect((await faturamento(c, QUINTA, SEXTA)).statusCode).toBe(200);
    expect((await historico(c, QUINTA, SEXTA)).statusCode).toBe(200);
    await c.app.close();
  });
});

describe("o período", () => {
  it("fim antes do começo, mais de 366 dias ou data que não existe: 422", async () => {
    const c = await cenario();

    for (const [de, ate] of [
      [SEXTA, QUINTA],
      ["2026-01-01", "2027-01-02"],
      ["2026-02-30", "2026-03-01"],
    ]) {
      for (const resposta of [await faturamento(c, de, ate), await historico(c, de, ate)]) {
        expect(resposta.statusCode).toBe(422);
        expect(resposta.json().erro).toBe("periodo_invalido");
      }
    }
    await c.app.close();
  });

  it("sem as datas ou fora do formato: 400", async () => {
    const c = await cenario();

    for (const url of [
      "/barbearias/me/relatorios/faturamento",
      `/barbearias/me/relatorios/faturamento?de=${QUINTA}`,
      "/barbearias/me/relatorios/caixa?de=ontem&ate=hoje",
    ]) {
      const resposta = await c.app.inject({ method: "GET", url, headers: auth(c.agenda.token) });
      expect(resposta.statusCode).toBe(400);
    }
    await c.app.close();
  });
});
