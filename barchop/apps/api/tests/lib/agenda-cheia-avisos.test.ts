import { describe, expect, it, vi } from "vitest";
import { prisma } from "@barchop/database";
import { buildApp } from "../../src/app";
import {
  conferirAgendaCheia,
  CRON_DA_AGENDA_CHEIA,
  CRON_DA_VARREDURA,
  limparAgendasQueVagaram,
  pedirConferenciaDaAgenda,
  registrarAgendaCheia,
  TRABALHO_AGENDA_CHEIA,
  TRABALHO_LIMPAR_AGENDAS_CHEIAS,
  TRABALHO_VARRER_AGENDAS_CHEIAS,
  varrerAgendasCheias,
} from "../../src/lib/agenda-cheia-avisos";
import { canalDeMemoria, type CanalDeMensagem, type CanalDeMemoria } from "../../src/lib/canal";
import { filaDeMemoria } from "../../src/lib/fila";
import { agoraNaBarbearia, dataParaDate, dateParaData, instanteNaBarbearia } from "../../src/lib/horas";
import { criarMembroComToken } from "../helpers/barbearia";
import { encher, JANELA_CURTA, prepararJanelaCurta, type Agenda } from "../helpers/agenda";

// O aviso de agenda cheia pro dono (plano agenda-cheia-dono, marco 2 do
// PRD agenda-cheia). Quando um agendamento lota a barbearia — o link não
// oferece mais horário nenhum até o fim da janela —, os donos ativos
// recebem o sininho e, os que têm e-mail, o e-mail. Um aviso por
// lotação, no máximo um por dia. A conta é a mesma da página pública.

const UM_DIA = 24 * 60 * 60 * 1000;
const HOJE = agoraNaBarbearia().data;
const diaMais = (dias: number) => dateParaData(new Date(dataParaDate(HOJE).getTime() + dias * UM_DIA));
// 8h de São Paulo: antes da hora aberta (9 às 10), nada do dia passou.
const AS_8H = (dia: string) => instanteNaBarbearia(dia, "08:00");
const AGORA = AS_8H(HOJE);
const AMANHA = AS_8H(diaMais(1));
const ddmm = (dia: string) => dia.slice(8, 10) + "/" + dia.slice(5, 7);

function silencioso() {
  return { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
}

function conferir(agenda: Agenda, agora: Date, canal: CanalDeMensagem, log = silencioso(), urlDoPainel?: string) {
  return conferirAgendaCheia(agenda.barbeariaId, { canal, log, agora, urlDoPainel });
}

async function sininhos(barbeiroId: string) {
  return prisma.notificacao.findMany({ where: { barbeiroId }, orderBy: { criadaEm: "asc" } });
}

async function preparar(sufixo = "um") {
  const app = buildApp({ canal: canalDeMemoria() });
  const agenda = await prepararJanelaCurta(app, { sufixo });
  return { app, agenda };
}

describe("conferirAgendaCheia", () => {
  it("lotou: sininho pro dono e e-mail com até quando está cheia e o dia que abre", async () => {
    const { agenda } = await preparar();
    await encher(agenda);
    const canal = canalDeMemoria();

    await conferir(agenda, AGORA, canal, silencioso(), "https://painel.exemplo.com");

    const ultimo = ddmm(diaMais(JANELA_CURTA));
    const proximo = ddmm(diaMais(JANELA_CURTA + 1));
    const [aviso, ...resto] = await sininhos(agenda.barbeiroId);
    expect(resto).toHaveLength(0);
    expect(aviso).toMatchObject({
      tipo: "agendamento",
      titulo: "Agenda cheia",
      texto: `Todos os horários até ${ultimo} estão reservados. O dia ${proximo} abre amanhã.`,
      link: "/painel/configuracoes/horarios",
    });

    expect(canal.enviadas).toHaveLength(1);
    const [email] = canal.enviadas;
    expect(email!.para).toBe("um@exemplo.com");
    expect(email!.assunto).toBe("A agenda da sua barbearia está cheia");
    expect(email!.texto).toContain(ultimo);
    expect(email!.texto).toContain(`O dia ${proximo} abre amanhã`);
    expect(email!.texto).toContain("https://painel.exemplo.com/painel/configuracoes/horarios");

    const barbearia = await prisma.barbearia.findUniqueOrThrow({ where: { id: agenda.barbeariaId } });
    expect(barbearia.agendaCheiaDesde).toEqual(AGORA);
    expect(dateParaData(barbearia.agendaCheiaAvisadaEm!)).toBe(HOJE);
  });

  it("sem o endereço do painel, o e-mail cita o caminho sem link", async () => {
    const { agenda } = await preparar();
    await encher(agenda);
    const canal = canalDeMemoria();

    await conferir(agenda, AGORA, canal);

    expect(canal.enviadas[0]!.texto).toContain("Configurações › Horários");
    expect(canal.enviadas[0]!.texto).not.toContain("http");
  });

  it("conferir de novo com a agenda ainda cheia não repete", async () => {
    const { agenda } = await preparar();
    await encher(agenda);
    const canal = canalDeMemoria();

    await conferir(agenda, AGORA, canal);
    await conferir(agenda, new Date(AGORA.getTime() + 60_000), canal);

    expect(await sininhos(agenda.barbeiroId)).toHaveLength(1);
    expect(canal.enviadas).toHaveLength(1);
  });

  it("com horário livre, não avisa e não marca", async () => {
    const { agenda } = await preparar();
    const canal = canalDeMemoria();

    await conferir(agenda, AGORA, canal);

    expect(await sininhos(agenda.barbeiroId)).toHaveLength(0);
    expect(canal.enviadas).toHaveLength(0);
    const barbearia = await prisma.barbearia.findUniqueOrThrow({ where: { id: agenda.barbeariaId } });
    expect(barbearia.agendaCheiaDesde).toBeNull();
  });

  it("sem limite de dias, não avisa", async () => {
    const { agenda } = await preparar();
    await encher(agenda);
    await prisma.barbearia.update({ where: { id: agenda.barbeariaId }, data: { janelaDias: null } });
    const canal = canalDeMemoria();

    await conferir(agenda, AGORA, canal);

    expect(await sininhos(agenda.barbeiroId)).toHaveLength(0);
    expect(canal.enviadas).toHaveLength(0);
  });

  it("vagou e lotou de novo no mesmo dia: um aviso só", async () => {
    const { agenda } = await preparar();
    const [primeiro] = await encher(agenda);
    const canal = canalDeMemoria();
    await conferir(agenda, AGORA, canal);

    await prisma.agendamento.update({ where: { id: primeiro!.id }, data: { status: "cancelado" } });
    await conferir(agenda, new Date(AGORA.getTime() + 60_000), canal);
    const vagou = await prisma.barbearia.findUniqueOrThrow({ where: { id: agenda.barbeariaId } });
    expect(vagou.agendaCheiaDesde).toBeNull();

    await prisma.agendamento.update({ where: { id: primeiro!.id }, data: { status: "confirmado" } });
    await conferir(agenda, new Date(AGORA.getTime() + 120_000), canal);

    expect(await sininhos(agenda.barbeiroId)).toHaveLength(1);
    expect(canal.enviadas).toHaveLength(1);
    // A lotação nova fica marcada, mesmo sem aviso: só vagar e lotar de
    // novo noutro dia avisa outra vez.
    const lotou = await prisma.barbearia.findUniqueOrThrow({ where: { id: agenda.barbeariaId } });
    expect(lotou.agendaCheiaDesde).not.toBeNull();
  });

  it("vagou hoje e lotou amanhã: avisa de novo", async () => {
    const { agenda } = await preparar();
    // Um dia além da janela: amanhã a janela anda e ainda está cheia.
    await encher(agenda, { dias: JANELA_CURTA + 2 });
    const canal = canalDeMemoria();
    await conferir(agenda, AGORA, canal);

    const deAmanha = await prisma.agendamento.findFirstOrThrow({
      where: { barbeariaId: agenda.barbeariaId, data: dataParaDate(diaMais(1)) },
    });
    await prisma.agendamento.update({ where: { id: deAmanha.id }, data: { status: "cancelado" } });
    await conferir(agenda, new Date(AGORA.getTime() + 60_000), canal);

    await prisma.agendamento.update({ where: { id: deAmanha.id }, data: { status: "confirmado" } });
    await conferir(agenda, AMANHA, canal);

    expect(await sininhos(agenda.barbeiroId)).toHaveLength(2);
    expect(canal.enviadas).toHaveLength(2);
  });

  it("só os donos ativos recebem; e-mail só pra quem tem", async () => {
    const { app, agenda } = await preparar();
    // Quem não atende não entra na conta da agenda: a do teste continua
    // sendo só a do dono que atende.
    const naoAtende = { atende: false };
    const socio = await criarMembroComToken(app, agenda.barbeariaId, "dono", "socio");
    await prisma.barbeiro.update({ where: { id: socio.barbeiroId }, data: { ...naoAtende, email: null } });
    const recepcao = await criarMembroComToken(app, agenda.barbeariaId, "recepcao", "rec");
    const profissional = await criarMembroComToken(app, agenda.barbeariaId, "profissional", "pro");
    await prisma.barbeiro.update({ where: { id: profissional.barbeiroId }, data: naoAtende });
    const inativo = await criarMembroComToken(app, agenda.barbeariaId, "dono", "inativo");
    await prisma.barbeiro.update({ where: { id: inativo.barbeiroId }, data: { ...naoAtende, ativo: false } });
    await encher(agenda);
    const canal = canalDeMemoria();

    await conferir(agenda, AGORA, canal);

    expect(await sininhos(agenda.barbeiroId)).toHaveLength(1);
    expect(await sininhos(socio.barbeiroId)).toHaveLength(1);
    expect(await sininhos(recepcao.barbeiroId)).toHaveLength(0);
    expect(await sininhos(profissional.barbeiroId)).toHaveLength(0);
    expect(await sininhos(inativo.barbeiroId)).toHaveLength(0);
    expect(canal.enviadas.map((m) => m.para)).toEqual(["um@exemplo.com"]);
  });

  it("o e-mail que falha fica no log e não desfaz o sininho nem a marca", async () => {
    const { agenda } = await preparar();
    await encher(agenda);
    const canal: CanalDeMensagem = {
      nome: "quebrado",
      destinos: ["email"],
      enviar: async () => {
        throw new Error("Resend respondeu 500");
      },
    };
    const log = silencioso();

    await conferir(agenda, AGORA, canal, log);

    expect(await sininhos(agenda.barbeiroId)).toHaveLength(1);
    expect(log.warn).toHaveBeenCalled();
    const barbearia = await prisma.barbearia.findUniqueOrThrow({ where: { id: agenda.barbeariaId } });
    expect(barbearia.agendaCheiaDesde).not.toBeNull();
  });
});

describe("limparAgendasQueVagaram (00:05)", () => {
  it("apaga a marca de quem voltou a ter horário e mantém a de quem segue cheia, sem avisar", async () => {
    const { agenda: vagou } = await preparar("vagou");
    const { agenda: cheia } = await preparar("cheia");
    // Amanhã, a janela abre um dia que só a "cheia" tem ocupado.
    await encher(vagou);
    await encher(cheia, { dias: JANELA_CURTA + 2 });
    const canal: CanalDeMemoria = canalDeMemoria();
    await conferir(vagou, AGORA, canal);
    await conferir(cheia, AGORA, canal);
    expect(canal.enviadas).toHaveLength(2);

    await limparAgendasQueVagaram({ canal, log: silencioso(), agora: AMANHA });

    const [depoisVagou, depoisCheia] = await Promise.all([
      prisma.barbearia.findUniqueOrThrow({ where: { id: vagou.barbeariaId } }),
      prisma.barbearia.findUniqueOrThrow({ where: { id: cheia.barbeariaId } }),
    ]);
    expect(depoisVagou.agendaCheiaDesde).toBeNull();
    expect(depoisCheia.agendaCheiaDesde).not.toBeNull();
    expect(canal.enviadas).toHaveLength(2);
    expect(await sininhos(cheia.barbeiroId)).toHaveLength(1);
  });
});

// A lotação "parada" que vem só do tempo (plano agenda-cheia-lotacao-parada,
// PR 2): ninguém mexe em nada, os últimos horários de hoje passam e a
// agenda fica cheia. A varredura de hora em hora confere toda barbearia
// com limite de dias, com as mesmas regras de repetição da conferência.
describe("varrerAgendasCheias (de hora em hora, 7h às 22h)", () => {
  // Hoje fica com 09:15 às 10:00 livre (cabe o Corte de 45 min); o resto
  // da janela, cheio.
  async function soHojeComVaga(sufixo = "um") {
    const { agenda } = await preparar(sufixo);
    await encher(agenda, { exceto: { dia: dataParaDate(HOJE), ate: "09:15" } });
    return agenda;
  }
  const AS_11H = instanteNaBarbearia(HOJE, "11:00");

  it("o horário livre de hoje passou: a varredura avisa", async () => {
    const agenda = await soHojeComVaga();
    const canal = canalDeMemoria();
    await varrerAgendasCheias({ canal, log: silencioso(), agora: AGORA });
    expect(canal.enviadas).toHaveLength(0);

    await varrerAgendasCheias({ canal, log: silencioso(), agora: AS_11H });

    expect(await sininhos(agenda.barbeiroId)).toHaveLength(1);
    expect(canal.enviadas.filter((e) => e.para === "um@exemplo.com")).toHaveLength(1);
    const barbearia = await prisma.barbearia.findUniqueOrThrow({ where: { id: agenda.barbeariaId } });
    expect(barbearia.agendaCheiaDesde).toEqual(AS_11H);
  });

  it("varrer de novo com a agenda ainda cheia não repete", async () => {
    const agenda = await soHojeComVaga();
    const canal = canalDeMemoria();

    await varrerAgendasCheias({ canal, log: silencioso(), agora: AS_11H });
    await varrerAgendasCheias({ canal, log: silencioso(), agora: new Date(AS_11H.getTime() + 60 * 60_000) });

    expect(await sininhos(agenda.barbeiroId)).toHaveLength(1);
  });

  it("barbearia sem limite de dias não é avisada", async () => {
    const agenda = await soHojeComVaga();
    await prisma.barbearia.update({ where: { id: agenda.barbeariaId }, data: { janelaDias: null } });
    const canal = canalDeMemoria();

    await varrerAgendasCheias({ canal, log: silencioso(), agora: AS_11H });

    expect(await sininhos(agenda.barbeiroId)).toHaveLength(0);
  });

  it("confere todas: a segunda barbearia também é avisada", async () => {
    const uma = await soHojeComVaga("uma");
    const outra = await soHojeComVaga("outra");
    const canal = canalDeMemoria();

    await varrerAgendasCheias({ canal, log: silencioso(), agora: AS_11H });

    expect(await sininhos(uma.barbeiroId)).toHaveLength(1);
    expect(await sininhos(outra.barbeiroId)).toHaveLength(1);
  });

  it("roda de hora em hora, das 7h às 22h (no fuso da barbearia)", () => {
    expect(CRON_DA_VARREDURA).toBe("10 7-22 * * *");
  });
});

describe("na fila", () => {
  it("pedirConferenciaDaAgenda enfileira a conferência da barbearia, sem chave", async () => {
    const fila = filaDeMemoria();

    await pedirConferenciaDaAgenda({ fila, log: silencioso() }, "barbearia-1");
    await pedirConferenciaDaAgenda({ fila, log: silencioso() }, "barbearia-1");

    expect(fila.pendentes.filter((p) => p.trabalho === TRABALHO_AGENDA_CHEIA)).toHaveLength(2);
    expect(fila.pendentes[0]).toMatchObject({ dados: { barbeariaId: "barbearia-1" }, chave: undefined });
  });

  it("a fila que falha fica no log e não derruba quem pediu", async () => {
    const log = silencioso();
    const fila = {
      ...filaDeMemoria(),
      agendar: async () => {
        throw new Error("banco fora");
      },
    };

    await expect(pedirConferenciaDaAgenda({ fila, log }, "barbearia-1")).resolves.toBeUndefined();
    expect(log.error).toHaveBeenCalled();
  });

  it("registra o trabalho da conferência e a limpeza às 00:05", async () => {
    const fila = filaDeMemoria();

    await registrarAgendaCheia(fila, { canal: canalDeMemoria(), log: silencioso() });

    expect(CRON_DA_AGENDA_CHEIA).toBe("5 0 * * *");
    expect(fila.repeticoes).toEqual([
      { trabalho: TRABALHO_LIMPAR_AGENDAS_CHEIAS, cron: CRON_DA_AGENDA_CHEIA },
      { trabalho: TRABALHO_VARRER_AGENDAS_CHEIAS, cron: CRON_DA_VARREDURA },
    ]);
  });

  it("o trabalho da fila confere a barbearia que veio nos dados", async () => {
    const { agenda } = await preparar();
    await encher(agenda);
    const fila = filaDeMemoria();
    const canal = canalDeMemoria();
    await registrarAgendaCheia(fila, { canal, log: silencioso() });

    await pedirConferenciaDaAgenda({ fila, log: silencioso() }, agenda.barbeariaId);
    await fila.rodarVencidos(new Date(Date.now() + 1000));

    expect(await sininhos(agenda.barbeiroId)).toHaveLength(1);
    expect(canal.enviadas).toHaveLength(1);
  });
});

// O aviso do profissional (plano agenda-cheia-profissional, marco 3): a
// agenda dele lotou, mesmo com os colegas ainda com vaga. As mesmas regras
// de repetição; o dono que atende, quando a barbearia toda lota, recebe só
// o aviso da barbearia.
describe("conferirAgendaCheia — a agenda do profissional", () => {
  async function comRafa() {
    const { app, agenda } = await preparar();
    const rafa = await criarMembroComToken(app, agenda.barbeariaId, "profissional", "rafa");
    return { app, agenda, rafaId: rafa.barbeiroId };
  }

  it("a agenda dele lotou e a barbearia tem vaga: sininho e e-mail só pra ele", async () => {
    const { agenda, rafaId } = await comRafa();
    await encher(agenda, { barbeiroId: rafaId });
    const canal = canalDeMemoria();

    await conferir(agenda, AGORA, canal, silencioso(), "https://painel.exemplo.com");

    const ultimo = ddmm(diaMais(JANELA_CURTA));
    const proximo = ddmm(diaMais(JANELA_CURTA + 1));
    const [aviso, ...resto] = await sininhos(rafaId);
    expect(resto).toHaveLength(0);
    expect(aviso).toMatchObject({
      tipo: "agendamento",
      titulo: "Sua agenda está cheia",
      texto: `Todos os seus horários até ${ultimo} estão reservados. O dia ${proximo} abre amanhã.`,
      link: "/painel/agenda",
    });
    expect(await sininhos(agenda.barbeiroId)).toHaveLength(0);

    expect(canal.enviadas).toHaveLength(1);
    const [email] = canal.enviadas;
    expect(email!.para).toBe("profissional-rafa@exemplo.com");
    expect(email!.assunto).toBe("Sua agenda está cheia");
    expect(email!.texto).toMatch(/^Olá, Membro!/);
    expect(email!.texto).toContain(ultimo);
    expect(email!.texto).toContain(`O dia ${proximo} abre amanhã`);
    expect(email!.texto).toContain("https://painel.exemplo.com/painel/agenda");

    const rafa = await prisma.barbeiro.findUniqueOrThrow({ where: { id: rafaId } });
    expect(rafa.agendaCheiaDesde).toEqual(AGORA);
    expect(dateParaData(rafa.agendaCheiaAvisadaEm!)).toBe(HOJE);
    const barbearia = await prisma.barbearia.findUniqueOrThrow({ where: { id: agenda.barbeariaId } });
    expect(barbearia.agendaCheiaDesde).toBeNull();
  });

  it("sem o endereço do painel, o e-mail diz onde fica a agenda, sem link", async () => {
    const { agenda, rafaId } = await comRafa();
    await encher(agenda, { barbeiroId: rafaId });
    const canal = canalDeMemoria();

    await conferir(agenda, AGORA, canal);

    expect(canal.enviadas[0]!.texto).toContain("Sua agenda está no painel, em Agenda.");
    expect(canal.enviadas[0]!.texto).not.toContain("http");
  });

  it("conferir de novo com a agenda dele ainda cheia não repete", async () => {
    const { agenda, rafaId } = await comRafa();
    await encher(agenda, { barbeiroId: rafaId });
    const canal = canalDeMemoria();

    await conferir(agenda, AGORA, canal);
    await conferir(agenda, new Date(AGORA.getTime() + 60_000), canal);

    expect(await sininhos(rafaId)).toHaveLength(1);
    expect(canal.enviadas).toHaveLength(1);
  });

  it("vagou e lotou no mesmo dia: um aviso só; no dia seguinte, avisa de novo", async () => {
    const { agenda, rafaId } = await comRafa();
    // Um dia além da janela: amanhã a janela anda e a agenda dele segue cheia.
    await encher(agenda, { barbeiroId: rafaId, dias: JANELA_CURTA + 2 });
    const canal = canalDeMemoria();
    await conferir(agenda, AGORA, canal);
    const deAmanha = await prisma.agendamento.findFirstOrThrow({
      where: { barbeiroId: rafaId, data: dataParaDate(diaMais(1)) },
    });

    await prisma.agendamento.update({ where: { id: deAmanha.id }, data: { status: "cancelado" } });
    await conferir(agenda, new Date(AGORA.getTime() + 60_000), canal);
    const vagou = await prisma.barbeiro.findUniqueOrThrow({ where: { id: rafaId } });
    expect(vagou.agendaCheiaDesde).toBeNull();
    await prisma.agendamento.update({ where: { id: deAmanha.id }, data: { status: "confirmado" } });
    await conferir(agenda, new Date(AGORA.getTime() + 120_000), canal);
    expect(await sininhos(rafaId)).toHaveLength(1);

    await prisma.agendamento.update({ where: { id: deAmanha.id }, data: { status: "cancelado" } });
    await conferir(agenda, new Date(AGORA.getTime() + 180_000), canal);
    await prisma.agendamento.update({ where: { id: deAmanha.id }, data: { status: "confirmado" } });
    await conferir(agenda, AMANHA, canal);

    expect(await sininhos(rafaId)).toHaveLength(2);
    expect(canal.enviadas).toHaveLength(2);
  });

  it("sem e-mail, recebe só o sininho", async () => {
    const { agenda, rafaId } = await comRafa();
    await prisma.barbeiro.update({ where: { id: rafaId }, data: { email: null } });
    await encher(agenda, { barbeiroId: rafaId });
    const canal = canalDeMemoria();

    await conferir(agenda, AGORA, canal);

    expect(await sininhos(rafaId)).toHaveLength(1);
    expect(canal.enviadas).toHaveLength(0);
  });

  it("a barbearia lotou: o profissional recebe o dele, e o dono que atende só o da barbearia", async () => {
    const { agenda, rafaId } = await comRafa();
    await encher(agenda);
    await encher(agenda, { barbeiroId: rafaId });
    const canal = canalDeMemoria();

    await conferir(agenda, AGORA, canal);

    expect((await sininhos(agenda.barbeiroId)).map((n) => n.titulo)).toEqual(["Agenda cheia"]);
    expect((await sininhos(rafaId)).map((n) => n.titulo)).toEqual(["Sua agenda está cheia"]);
    expect(canal.enviadas.map((m) => [m.para, m.assunto]).sort()).toEqual([
      ["profissional-rafa@exemplo.com", "Sua agenda está cheia"],
      ["um@exemplo.com", "A agenda da sua barbearia está cheia"],
    ]);
    // A agenda do dono fica marcada: vagar a barbearia e lotar de novo só
    // a dele, no mesmo dia, não avisa.
    const dono = await prisma.barbeiro.findUniqueOrThrow({ where: { id: agenda.barbeiroId } });
    expect(dono.agendaCheiaDesde).not.toBeNull();
  });

  it("só a agenda do dono que atende lotou: ele recebe o aviso de profissional", async () => {
    const { agenda, rafaId } = await comRafa();
    await encher(agenda);
    const canal = canalDeMemoria();

    await conferir(agenda, AGORA, canal);

    expect((await sininhos(agenda.barbeiroId)).map((n) => n.titulo)).toEqual(["Sua agenda está cheia"]);
    expect(await sininhos(rafaId)).toHaveLength(0);
    expect(canal.enviadas.map((m) => [m.para, m.assunto])).toEqual([["um@exemplo.com", "Sua agenda está cheia"]]);
  });

  it("a limpeza das 00:05 apaga a marca do profissional que vagou, sem avisar", async () => {
    const { agenda, rafaId } = await comRafa();
    await encher(agenda, { barbeiroId: rafaId });
    const canal = canalDeMemoria();
    await conferir(agenda, AGORA, canal);

    await limparAgendasQueVagaram({ canal, log: silencioso(), agora: AMANHA });

    const rafa = await prisma.barbeiro.findUniqueOrThrow({ where: { id: rafaId } });
    expect(rafa.agendaCheiaDesde).toBeNull();
    expect(canal.enviadas).toHaveLength(1);
  });
});
