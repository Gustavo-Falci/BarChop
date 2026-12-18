import { describe, expect, it } from "vitest";
import { prisma } from "@barchop/database";
import { buildApp } from "../../src/app";
import { agoraNaBarbearia, dataParaDate, somarDias } from "../../src/lib/horas";
import { prepararAgenda } from "../helpers/agenda";
import { auth, criarMembroComToken } from "../helpers/barbearia";

// Os relatórios completos (PRD relatorios, marco 3, plano
// relatorios-completos): a comparação com o período anterior, os
// serviços mais vendidos e os planos de assinatura. Só no Completo (o
// teste de 14 dias libera); dono vê tudo, profissional só o dele.

const HOJE = agoraNaBarbearia().data;
const dia = (dias: number) => somarDias(HOJE, dias);
// Sete dias até hoje: nunca é um mês inteiro, então o anterior são os
// sete dias antes.
const DE = dia(-6);
const ANTES = { de: dia(-13), ate: dia(-7) };
const UM_DIA = 24 * 60 * 60 * 1000;

type Status = "confirmado" | "no_show" | "concluido";

async function cenario() {
  const app = buildApp();
  const agenda = await prepararAgenda(app);
  const parceiro = await criarMembroComToken(app, agenda.barbeariaId, "profissional", "parceiro");
  const dono = agenda.barbeiroId;
  const corte = agenda.servico.id;
  const barba = (
    await prisma.servico.create({
      data: { barbeariaId: agenda.barbeariaId, nome: "Barba", duracaoMinutos: 30, preco: "30.00" },
    })
  ).id;

  const marcar = (
    barbeiroId: string,
    dias: number,
    servicos: [string, string][],
    status: Status = "confirmado",
    horaInicio = "10:00"
  ) =>
    prisma.agendamento.create({
      data: {
        barbeariaId: agenda.barbeariaId,
        barbeiroId,
        clienteId: agenda.cliente.id,
        data: dataParaDate(dia(dias)),
        horaInicio: new Date(`1970-01-01T${horaInicio}:00Z`),
        horaFim: new Date(`1970-01-01T${horaInicio.slice(0, 2)}:45:00Z`),
        status,
        origem: "barbeiro",
        servicos: {
          create: servicos.map(([servicoId, preco]) => ({ servicoId, precoNoMomento: preco, duracaoNoMomento: 30 })),
        },
      },
    });
  const pagar = async (id: string, corpo: Record<string, unknown>) => {
    const resposta = await app.inject({
      method: "PUT",
      url: `/agendamentos/${id}/pagamento`,
      headers: auth(agenda.token),
      payload: corpo,
    });
    expect(resposta.statusCode).toBe(200);
  };

  // Antes: o dono atende o cliente pela 1ª vez (R$ 40). Agora: o dono
  // atende corte + barba (R$ 100), o parceiro um corte (R$ 50), e o
  // cliente falta uma vez.
  const primeiro = await marcar(dono, -10, [[corte, "40.00"]]);
  await pagar(primeiro.id, { forma: "pix" });
  const doDono = await marcar(dono, -2, [
    [corte, "70.00"],
    [barba, "30.00"],
  ]);
  await pagar(doDono.id, { forma: "pix" });
  const doParceiro = await marcar(parceiro.barbeiroId, -1, [[corte, "50.00"]], "confirmado", "11:00");
  await pagar(doParceiro.id, { forma: "dinheiro", recebidoPorId: parceiro.barbeiroId });
  await marcar(dono, -3, [[barba, "30.00"]], "no_show");

  return { app, agenda, parceiro, dono, corte, barba, doParceiro };
}

type Cenario = Awaited<ReturnType<typeof cenario>>;

function relatorio(c: Cenario, rota: string, de = DE, ate = HOJE, token = c.agenda.token) {
  return c.app.inject({
    method: "GET",
    url: `/barbearias/me/relatorios/${rota}?de=${de}&ate=${ate}`,
    headers: auth(token),
  });
}

describe("GET /barbearias/me/relatorios/comparacao", () => {
  it("o período e o anterior, lado a lado", async () => {
    const c = await cenario();

    const resposta = await relatorio(c, "comparacao");

    expect(resposta.statusCode).toBe(200);
    const corpo = resposta.json();
    expect(corpo.atual).toMatchObject({
      de: DE,
      ate: HOJE,
      faturamentoCentavos: 15000,
      atendidos: 2,
      ticketMedioCentavos: 7500,
      clientesNovos: 0,
    });
    expect(corpo.atual.taxaDeFalta).toBeCloseTo(1 / 3);
    expect(corpo.anterior).toEqual({
      ...ANTES,
      faturamentoCentavos: 4000,
      atendidos: 1,
      ticketMedioCentavos: 4000,
      taxaDeFalta: 0,
      clientesNovos: 1,
    });
    await c.app.close();
  });

  it("o profissional compara só o dele", async () => {
    const c = await cenario();

    const corpo = (await relatorio(c, "comparacao", DE, HOJE, c.parceiro.token)).json();

    expect(corpo.atual).toMatchObject({ atendidos: 1, ticketMedioCentavos: 5000, taxaDeFalta: 0 });
    expect(corpo.anterior).toMatchObject({ atendidos: 0, ticketMedioCentavos: null, taxaDeFalta: null });
    await c.app.close();
  });
});

describe("GET /barbearias/me/relatorios/servicos", () => {
  it("por serviço, só os concluídos, pelo preço no agendamento; maior valor primeiro", async () => {
    const c = await cenario();

    const resposta = await relatorio(c, "servicos");

    expect(resposta.statusCode).toBe(200);
    expect(resposta.json()).toEqual({
      de: DE,
      ate: HOJE,
      quantidade: 3,
      valorCentavos: 15000,
      servicos: [
        { servico: { id: c.corte, nome: expect.any(String) }, quantidade: 2, valorCentavos: 12000, peloPlano: 0 },
        { servico: { id: c.barba, nome: "Barba" }, quantidade: 1, valorCentavos: 3000, peloPlano: 0 },
      ],
    });
    await c.app.close();
  });

  it("o profissional vê só o que atendeu", async () => {
    const c = await cenario();

    const corpo = (await relatorio(c, "servicos", DE, HOJE, c.parceiro.token)).json();

    expect(corpo).toMatchObject({ quantidade: 1, valorCentavos: 5000 });
    expect(corpo.servicos.map((s: { servico: { id: string } }) => s.servico.id)).toEqual([c.corte]);
    await c.app.close();
  });
});

describe("GET /barbearias/me/relatorios/planos", () => {
  async function comPlanos(c: Cenario) {
    const barbeariaId = c.agenda.barbeariaId;
    const plano = (nome: string, vendedorId: string | null, ativo = true, ordem = 0) =>
      prisma.planoDeAssinatura.create({
        data: {
          barbeariaId,
          nome,
          vendedorId,
          ciclo: "mensal",
          precoCentavos: 9900,
          ativo,
          ordem,
          // Plano da casa tem o fixo por atendimento; o de um vendedor, não.
          fixoPorAtendimentoCentavos: vendedorId === null ? 0 : null,
        },
      });
    const mensal = await plano("Mensal", null, true, 0);
    const doParceiro = await plano("Do parceiro", c.parceiro.barbeiroId, true, 1);
    await plano("Velho", null, false, 2);
    // Uma assinatura viva por cliente e plano: um cliente pra cada.
    let telefone = 0;
    const assinar = async (planoId: string, situacao: string, criadoHaDias: number, canceladaHaDias?: number) =>
      prisma.assinaturaDoCliente.create({
        data: {
          barbeariaId,
          planoId,
          clienteId: (
            await prisma.cliente.create({
              data: { barbeariaId, nome: `Assinante ${++telefone}`, telefone: `1197777${String(telefone).padStart(4, "0")}` },
            })
          ).id,
          situacao,
          forma: "no_balcao",
          precoCentavos: 9900,
          ciclo: "mensal",
          criadoEm: new Date(Date.now() - criadoHaDias * UM_DIA),
          canceladaEm: canceladaHaDias === undefined ? null : new Date(Date.now() - canceladaHaDias * UM_DIA),
        },
      });
    const antiga = await assinar(mensal.id, "ativa", 60);
    await assinar(mensal.id, "teste", 2);
    await assinar(mensal.id, "cancelada", 90, 3);
    await assinar(mensal.id, "pendente", 1);
    const doParceiroNova = await assinar(doParceiro.id, "ativa", 1);
    const receber = (assinaturaId: string, dias: number, valorCentavos: number) =>
      prisma.recebimentoDoPlano.create({
        data: {
          barbeariaId,
          assinaturaId,
          data: dataParaDate(dia(dias)),
          valorCentavos,
          casaCentavos: 0,
          forma: "pix",
          recebidoPorId: c.dono,
        },
      });
    await receber(antiga.id, -2, 9900);
    await receber(antiga.id, -40, 9900);
    await receber(doParceiroNova.id, -1, 5000);
    // O corte do parceiro saiu pelo plano antigo.
    const pagamento = await prisma.pagamento.findUniqueOrThrow({ where: { agendamentoId: c.doParceiro.id } });
    await prisma.usoDoPlano.create({
      data: { pagamentoId: pagamento.id, assinaturaId: antiga.id, servicoId: c.corte, data: dataParaDate(dia(-1)) },
    });
    return { mensal, doParceiro };
  }

  it("por plano: ativos hoje, novos e cancelados no período, mensalidades e usos", async () => {
    const c = await cenario();
    const { mensal, doParceiro } = await comPlanos(c);

    const resposta = await relatorio(c, "planos");

    expect(resposta.statusCode).toBe(200);
    expect(resposta.json()).toEqual({
      de: DE,
      ate: HOJE,
      ativos: 3,
      novos: 2,
      cancelados: 1,
      mensalidades: { quantidade: 2, valorCentavos: 14900 },
      usos: 1,
      planos: [
        {
          plano: { id: mensal.id, nome: "Mensal" },
          vendedor: null,
          ativos: 2,
          novos: 1,
          cancelados: 1,
          mensalidades: { quantidade: 1, valorCentavos: 9900 },
          usos: 1,
        },
        {
          plano: { id: doParceiro.id, nome: "Do parceiro" },
          vendedor: { id: c.parceiro.barbeiroId, nome: expect.any(String) },
          ativos: 1,
          novos: 1,
          cancelados: 0,
          mensalidades: { quantidade: 1, valorCentavos: 5000 },
          usos: 0,
        },
      ],
    });
    await c.app.close();
  });

  it("o profissional vê só os planos que vende; o serviço pelo plano aparece nos serviços", async () => {
    const c = await cenario();
    const { doParceiro } = await comPlanos(c);

    const planos = (await relatorio(c, "planos", DE, HOJE, c.parceiro.token)).json();
    const servicos = (await relatorio(c, "servicos")).json();

    expect(planos.planos.map((p: { plano: { id: string } }) => p.plano.id)).toEqual([doParceiro.id]);
    expect(servicos.servicos[0]).toMatchObject({ servico: { id: c.corte }, peloPlano: 1 });
    await c.app.close();
  });
});

describe("quem vê", () => {
  const ROTAS = ["comparacao", "servicos", "planos"];

  it("no Essencial (e no Grátis), 403 recurso_do_plano", async () => {
    const c = await cenario();
    for (const plano of ["essencial", "gratis"] as const) {
      await prisma.assinatura.update({
        where: { barbeariaId: c.agenda.barbeariaId },
        data: { situacao: plano === "gratis" ? "gratis" : "ativa", plano, testeTerminaEm: null },
      });
      for (const rota of ROTAS) {
        const resposta = await relatorio(c, rota);
        expect(resposta.statusCode).toBe(403);
        expect(resposta.json().erro).toBe("recurso_do_plano");
      }
    }
    await c.app.close();
  });

  it("a recepção recebe 403; período inválido é 422", async () => {
    const c = await cenario();
    const recepcao = await criarMembroComToken(c.app, c.agenda.barbeariaId, "recepcao", "balcao");

    for (const rota of ROTAS) {
      const semPapel = await relatorio(c, rota, DE, HOJE, recepcao.token);
      expect(semPapel.statusCode).toBe(403);
      expect(semPapel.json().erro).toBe("sem_permissao");
      const invertido = await relatorio(c, rota, HOJE, DE);
      expect(invertido.statusCode).toBe(422);
      expect(invertido.json().erro).toBe("periodo_invalido");
    }
    await c.app.close();
  });
});
