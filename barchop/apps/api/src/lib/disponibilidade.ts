import { db as banco, type Prisma } from "@barchop/database";
import { REGRAS_PADRAO, regraQueRecusa } from "@barchop/formato";
import {
  calcularHorariosDisponiveis,
  horarioCabe,
  type CalcularHorariosParams,
  type HorarioNaoCabe,
} from "@barchop/scheduling";
import type { RegrasDeAgendamento } from "@barchop/types";
import { ErroDeNegocio } from "./erro-negocio";
import { dateParaHora } from "./horas";
import { GRADE_PADRAO, type Grade } from "./regras";

// Aceita tanto o `prisma` quanto o `tx` de dentro de uma transação: as
// rotas de leitura chamam direto, o criarAgendamento chama de dentro da
// transação dele.
export type ClientePrisma = Prisma.TransactionClient;

// Linha crua do horario_funcionamento, ou a ausência dela. Recebe a
// linha do banco de propósito, e não o formato já convertido: assim a
// conversão de Date pra "HH:mm" e a regra "dia sem linha é dia fechado"
// existem num lugar só, em vez de uma cópia por chamador.
export interface LinhaDeHorario {
  horaAbertura: Date | null;
  horaFechamento: Date | null;
  fechado: boolean;
  // Aberto, mas o link não agenda (PRD ordem-de-chegada). Opcional: a
  // linha da jornada e as montadas à mão não têm.
  porChegada?: boolean;
}

export interface IntervaloOcupado {
  horaInicio: Date;
  horaFim: Date;
}

// Um dia da jornada do membro (bloco B): acompanha a barbearia, tem
// horas próprias, ou é folga.
export interface DiaDaJornada {
  modo: "barbearia" | "proprio" | "folga";
  horaInicio: Date | null;
  horaFim: Date | null;
  // As pausas do dia (tabela `pausa_da_jornada`, 08/11/2026). Obrigatória
  // de propósito: quem lê a jornada sem `INCLUIR_PAUSAS` não compila, em
  // vez de calcular os horários sem pausa nenhuma.
  pausas: IntervaloOcupado[];
}

// O `include` de toda leitura da jornada que vai pro cálculo: as pausas
// em ordem de início (a ocupação e o GET citam a primeira).
export const INCLUIR_PAUSAS = {
  pausas: { orderBy: { horaInicio: "asc" }, select: { horaInicio: true, horaFim: true } },
} as const;

export interface BloqueioDoDia {
  dataInicio: Date;
  dataFim: Date;
  horaInicio: Date | null;
  horaFim: Date | null;
}

const FECHADO: LinhaDeHorario = { horaAbertura: null, horaFechamento: null, fechado: true };

// A linha do dia (exceção ?? semana) como quem pede a vê: o dia por
// ordem de chegada fecha pro cliente do link e segue aberto pro painel,
// que encaixa livre (PRD ordem-de-chegada). Antes do `janelaEfetiva`.
export function linhaDoDia(linha: LinhaDeHorario | null, paraCliente: boolean): LinhaDeHorario | null {
  return paraCliente && linha?.porChegada ? FECHADO : linha;
}

// A janela em que o membro atende no dia: a interseção da jornada dele
// com o funcionamento. Barbearia fechada fecha o dia em qualquer modo;
// dia sem linha de jornada é folga, pela mesma regra do funcionamento
// (sem linha = fechado). Horário próprio que passa do funcionamento é
// recortado nele — o membro não atende com a porta fechada.
export function janelaEfetiva(
  funcionamento: LinhaDeHorario | null,
  // A janela não depende das pausas.
  jornada: Pick<DiaDaJornada, "modo" | "horaInicio" | "horaFim"> | null
): LinhaDeHorario {
  if (
    !funcionamento ||
    funcionamento.fechado ||
    !funcionamento.horaAbertura ||
    !funcionamento.horaFechamento
  ) {
    return FECHADO;
  }
  if (!jornada || jornada.modo === "folga") return FECHADO;
  if (jornada.modo === "barbearia") return funcionamento;
  if (!jornada.horaInicio || !jornada.horaFim) return FECHADO;

  // Horas como Date em 1970-01-01 UTC (horaParaDate): o getTime ordena
  // igual ao relógio.
  const inicio = Math.max(funcionamento.horaAbertura.getTime(), jornada.horaInicio.getTime());
  const fim = Math.min(funcionamento.horaFechamento.getTime(), jornada.horaFim.getTime());
  if (inicio >= fim) return FECHADO;

  return { horaAbertura: new Date(inicio), horaFechamento: new Date(fim), fechado: false };
}

// As pausas do membro no dia viram o que o `horariosLivres` entende:
// intervalos ocupados, como o bloqueio de horas — fora da janela, não
// têm efeito. Vale pro cliente e pro painel: é horário, não regra.
export function pausaComoOcupado(jornada: DiaDaJornada | null): IntervaloOcupado[] {
  if (!jornada || jornada.modo === "folga") return [];
  return jornada.pausas
    .map((pausa) => ({ horaInicio: pausa.horaInicio, horaFim: pausa.horaFim }))
    .sort((a, b) => a.horaInicio.getTime() - b.horaInicio.getTime());
}

// O horário pedido invade alguma pausa? Dá o código próprio na criação,
// pelo mesmo motivo do `caiEmBloqueio`: sem isto a recusa sairia como
// `horario_indisponivel`, sem dizer por quê. Devolve a primeira faixa
// que bate, que a mensagem cita.
export function pausaQueBate(
  pausas: IntervaloOcupado[],
  horaInicio: string,
  horaFim: string
): IntervaloOcupado | undefined {
  return pausas.find(
    (faixa) => dateParaHora(faixa.horaInicio) < horaFim && horaInicio < dateParaHora(faixa.horaFim)
  );
}

function cobreODia(bloqueio: BloqueioDoDia, data: Date): boolean {
  return bloqueio.dataInicio.getTime() <= data.getTime() && data.getTime() <= bloqueio.dataFim.getTime();
}

// Os bloqueios do dia viram o que o `horariosLivres` entende: dia
// inteiro fecha a janela; faixa de horas vira um intervalo ocupado,
// como um agendamento.
export function aplicarBloqueios(
  janela: LinhaDeHorario,
  bloqueios: BloqueioDoDia[],
  data: Date
): { janela: LinhaDeHorario; ocupados: IntervaloOcupado[] } {
  const doDia = bloqueios.filter((bloqueio) => cobreODia(bloqueio, data));
  if (doDia.some((bloqueio) => !bloqueio.horaInicio || !bloqueio.horaFim)) {
    return { janela: FECHADO, ocupados: [] };
  }
  return {
    janela,
    ocupados: doDia.map((bloqueio) => ({
      horaInicio: bloqueio.horaInicio!,
      horaFim: bloqueio.horaFim!,
    })),
  };
}

// O horário pedido cai num bloqueio? Dá o código próprio na criação —
// sem esta checagem o bloqueio só sumiria dos livres, e a recusa sairia
// como `horario_indisponivel`, sem dizer por quê. "HH:mm" compara como
// texto na ordem do relógio.
export function caiEmBloqueio(
  bloqueios: BloqueioDoDia[],
  data: Date,
  horaInicio: string,
  horaFim: string
): boolean {
  return bloqueios
    .filter((bloqueio) => cobreODia(bloqueio, data))
    .some(
      (bloqueio) =>
        !bloqueio.horaInicio ||
        !bloqueio.horaFim ||
        (dateParaHora(bloqueio.horaInicio) < horaFim && horaInicio < dateParaHora(bloqueio.horaFim))
    );
}

// O que um dia precisa pra calcular a agenda de um membro: a janela já
// cruzada com a jornada, as pausas dele e os bloqueios que o tocam. A
// exceção da data (feriado, horário especial) substitui a linha do dia
// da semana antes do cruzamento — vale pra toda a equipe, no link e no
// painel. Quatro consultas, e a rota do mês tem a versão dela com uma
// consulta por tabela.
export async function contextoDoDia(
  db: ClientePrisma,
  // Obrigatório: quem esquece não compila, em vez de oferecer pro link o
  // dia por ordem de chegada.
  params: { barbeariaId: string; barbeiroId: string; data: Date; paraCliente: boolean }
) {
  const { barbeariaId, barbeiroId, data, paraCliente } = params;
  // getUTCDay: a Date foi construída em UTC por dataParaDate.
  const diaSemana = data.getUTCDay();

  const [funcionamento, excecao, jornada, bloqueios] = await Promise.all([
    db.horarioFuncionamento.findUnique({
      where: { barbeariaId_diaSemana: { barbeariaId, diaSemana } },
    }),
    db.excecaoHorario.findUnique({
      where: { barbeariaId_data: { barbeariaId, data } },
      select: { horaAbertura: true, horaFechamento: true, fechado: true, porChegada: true },
    }),
    db.jornadaProfissional.findUnique({
      where: { barbeiroId_diaSemana: { barbeiroId, diaSemana } },
      include: INCLUIR_PAUSAS,
    }),
    db.bloqueio.findMany({
      where: { barbeiroId, dataInicio: { lte: data }, dataFim: { gte: data } },
      select: { dataInicio: true, dataFim: true, horaInicio: true, horaFim: true },
    }),
  ]);

  const linha = excecao ?? funcionamento;
  return {
    janela: janelaEfetiva(linhaDoDia(linha, paraCliente), jornada),
    pausas: pausaComoOcupado(jornada),
    bloqueios,
    // O dia, sem olhar quem pede: a criação recusa com o código próprio.
    porChegada: linha?.porChegada ?? false,
  };
}

// Quem pode receber cliente: ativo, que atende e que já entrou (aceitou
// o convite). O mesmo critério da lista pública de barbeiros e do
// "qualquer um" — divergir faria a tela oferecer quem a API recusa.
export const PODE_ATENDER = {
  ativo: true,
  atende: true,
  senhaHash: { not: null },
} as const;

// O mesmo critério no Prisma 8. Os dois ficam lado a lado até a agenda
// mudar de cliente (.claude/plans/prisma-8.plan.md).
export function quemPodeAtender(barbeariaId: string) {
  return banco.orm.public.Barbeiro.where({ barbeariaId, ativo: true, atende: true }).where((b) =>
    b.senhaHash.isNotNull()
  );
}

// Os candidatos do "qualquer um": quem pode atender e faz todos os
// serviços pedidos, na ordem de entrada na equipe (que desempata).
export async function candidatosDoQualquerUm(
  db: ClientePrisma,
  barbeariaId: string,
  servicoIds: string[]
): Promise<string[]> {
  const idsUnicos = [...new Set(servicoIds)];
  const membros = await db.barbeiro.findMany({
    where: {
      barbeariaId,
      ...PODE_ATENDER,
      AND: idsUnicos.map((servicoId) => ({ servicos: { some: { servicoId } } })),
    },
    orderBy: [{ criadoEm: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  return membros.map((membro) => membro.id);
}

// Os horários de início livres de UM membro num dia, antes do filtro de
// "já passou": janela efetiva, bloqueios e agendamentos. É a função que
// a união do "qualquer um" e a escolha do POST usam — o horário que a
// tela oferece tem que ser o que o POST aceita. A grade é a do cliente
// ou a do painel (lib/regras.ts).
export async function horariosDoProfissionalNoDia(
  db: ClientePrisma,
  params: {
    barbeariaId: string;
    barbeiroId: string;
    data: Date;
    duracaoTotalMinutos: number;
    grade?: Grade;
    paraCliente: boolean;
  }
): Promise<string[]> {
  const { barbeariaId, barbeiroId, data, duracaoTotalMinutos, grade, paraCliente } = params;
  const contexto = await contextoDoDia(db, { barbeariaId, barbeiroId, data, paraCliente });
  const { janela, ocupados: bloqueados } = aplicarBloqueios(contexto.janela, contexto.bloqueios, data);
  // Mesmo filtro da trava do banco: cancelado não ocupa.
  const ocupados = await db.agendamento.findMany({
    where: { barbeiroId, data, status: { not: "cancelado" } },
    select: { horaInicio: true, horaFim: true },
  });
  return horariosLivres({
    janela,
    atendimentos: ocupados,
    ocupados: [...bloqueados, ...contexto.pausas],
    duracaoTotalMinutos,
    grade,
  });
}

// O calendário do mês pra uma lista de membros (um, ou os candidatos do
// "qualquer um"): o dia tem vaga se algum deles tem. Uma consulta por
// tabela, com `in`, e o agrupamento em memória — trinta dias vezes N
// membros seriam centenas de idas ao banco.
export async function diasComVaga(
  db: ClientePrisma,
  params: {
    barbeariaId: string;
    barbeiroIds: string[];
    primeiroDia: Date;
    ultimoDia: Date;
    duracaoTotalMinutos: number;
    agora: { data: string; hora: string };
    // As do cliente; sem elas (o painel), só o "já passou".
    regras?: RegrasDeAgendamento;
    grade?: Grade;
    paraCliente: boolean;
  }
): Promise<Record<string, boolean>> {
  const { barbeariaId, barbeiroIds, primeiroDia, ultimoDia, duracaoTotalMinutos, agora, regras, grade, paraCliente } =
    params;
  const horariosDoDia = await agendaDoPeriodo(db, {
    barbeariaId,
    barbeiroIds,
    primeiroDia,
    ultimoDia,
    grade,
    paraCliente,
  });

  const dias: Record<string, boolean> = {};
  for (
    let data = new Date(primeiroDia);
    data.getTime() <= ultimoDia.getTime();
    data = new Date(data.getTime() + 24 * 60 * 60 * 1000)
  ) {
    const chave = data.toISOString().slice(0, 10);
    dias[chave] = barbeiroIds.some(
      (barbeiroId) =>
        descartarPassados({
          data: chave,
          horarios: horariosDoDia(barbeiroId, data, duracaoTotalMinutos),
          agora,
          regras,
        }).length > 0
    );
  }
  return dias;
}

// Um período inteiro de agenda pra uma lista de membros, com uma
// consulta por tabela (`in`) e o resto em memória. Devolve a função que
// diz os horários de início livres de um membro num dia, antes do filtro
// de "já passou" — a mesma conta do `horariosDoProfissionalNoDia`
// (janela efetiva, bloqueios, agendamentos não cancelados), só que sem
// ir ao banco a cada dia. Usada pelo calendário do mês e pelos próximos
// horários da página pública.
export async function agendaDoPeriodo(
  db: ClientePrisma,
  params: {
    barbeariaId: string;
    barbeiroIds: string[];
    primeiroDia: Date;
    ultimoDia: Date;
    grade?: Grade;
    paraCliente: boolean;
  }
): Promise<(barbeiroId: string, data: Date, duracaoTotalMinutos: number) => string[]> {
  const { barbeariaId, barbeiroIds, primeiroDia, ultimoDia, grade, paraCliente } = params;

  const [funcionamento, excecoes, jornadas, bloqueios, agendamentos] = await Promise.all([
    db.horarioFuncionamento.findMany({ where: { barbeariaId } }),
    db.excecaoHorario.findMany({
      where: { barbeariaId, data: { gte: primeiroDia, lte: ultimoDia } },
      select: { data: true, horaAbertura: true, horaFechamento: true, fechado: true, porChegada: true },
    }),
    db.jornadaProfissional.findMany({ where: { barbeiroId: { in: barbeiroIds } }, include: INCLUIR_PAUSAS }),
    db.bloqueio.findMany({
      where: { barbeiroId: { in: barbeiroIds }, dataInicio: { lte: ultimoDia }, dataFim: { gte: primeiroDia } },
      select: { barbeiroId: true, dataInicio: true, dataFim: true, horaInicio: true, horaFim: true },
    }),
    db.agendamento.findMany({
      where: {
        barbeiroId: { in: barbeiroIds },
        data: { gte: primeiroDia, lte: ultimoDia },
        status: { not: "cancelado" },
      },
      select: { barbeiroId: true, data: true, horaInicio: true, horaFim: true },
    }),
  ]);

  const funcionamentoPorDia = new Map(funcionamento.map((linha) => [linha.diaSemana, linha]));
  // A exceção da data ganha da linha do dia da semana, como no
  // `contextoDoDia`.
  const excecaoPorData = new Map(excecoes.map((excecao) => [excecao.data.getTime(), excecao]));
  const jornadaDe = (barbeiroId: string, diaSemana: number) =>
    jornadas.find((dia) => dia.barbeiroId === barbeiroId && dia.diaSemana === diaSemana) ?? null;

  return (barbeiroId, data, duracaoTotalMinutos) => {
    const diaSemana = data.getUTCDay();
    const jornada = jornadaDe(barbeiroId, diaSemana);
    const { janela, ocupados: bloqueados } = aplicarBloqueios(
      janelaEfetiva(
        linhaDoDia(excecaoPorData.get(data.getTime()) ?? funcionamentoPorDia.get(diaSemana) ?? null, paraCliente),
        jornada
      ),
      bloqueios.filter((bloqueio) => bloqueio.barbeiroId === barbeiroId),
      data
    );
    const ocupados = agendamentos.filter(
      (agendamento) =>
        agendamento.barbeiroId === barbeiroId && agendamento.data.getTime() === data.getTime()
    );
    return horariosLivres({
      janela,
      atendimentos: ocupados,
      ocupados: [...bloqueados, ...pausaComoOcupado(jornada)],
      duracaoTotalMinutos,
      grade,
    });
  };
}

// Quais dias do período são por ordem de chegada (PRD ordem-de-chegada),
// com a regra do `agendaDoPeriodo`: a exceção da data vence a semana.
// Duas consultas; a resposta é uma função, como a do `agendaDoPeriodo`.
// Com o horário do dia (marco 3): o recado do calendário diz quando a
// barbearia abre. O CHECK do banco garante as horas de todo dia marcado.
export async function horariosPorChegada(
  db: ClientePrisma,
  params: { barbeariaId: string; primeiroDia: Date; ultimoDia: Date }
): Promise<(data: Date) => { horaAbertura: string; horaFechamento: string } | null> {
  const { barbeariaId, primeiroDia, ultimoDia } = params;
  const linha = { porChegada: true, horaAbertura: true, horaFechamento: true } as const;
  const [semana, excecoes] = await Promise.all([
    db.horarioFuncionamento.findMany({ where: { barbeariaId }, select: { diaSemana: true, ...linha } }),
    db.excecaoHorario.findMany({
      where: { barbeariaId, data: { gte: primeiroDia, lte: ultimoDia } },
      select: { data: true, ...linha },
    }),
  ]);
  type Linha = { porChegada: boolean; horaAbertura: Date | null; horaFechamento: Date | null };
  const doDia = (dia: Linha | undefined) =>
    dia?.porChegada && dia.horaAbertura && dia.horaFechamento
      ? { horaAbertura: dateParaHora(dia.horaAbertura), horaFechamento: dateParaHora(dia.horaFechamento) }
      : null;
  const porDiaDaSemana = new Map(semana.map((dia) => [dia.diaSemana, dia]));
  const porData = new Map(excecoes.map((excecao) => [excecao.data.getTime(), excecao]));
  return (data) => doDia(porData.get(data.getTime()) ?? porDiaDaSemana.get(data.getUTCDay()));
}

export async function diasPorChegada(
  db: ClientePrisma,
  params: { barbeariaId: string; primeiroDia: Date; ultimoDia: Date }
): Promise<(data: Date) => boolean> {
  const horario = await horariosPorChegada(db, params);
  return (data) => horario(data) !== null;
}

// A chave da trava do "qualquer um": uma barbearia num dia. Exportada pra
// o teste travar exatamente a mesma.
export function chaveDoQualquerUm(barbeariaId: string, data: string): string {
  return `qualquer-um:${barbeariaId}:${data}`;
}

// Serializa as escolhas do "qualquer um" na mesma barbearia e dia: dois
// pedidos simultâneos leriam a mesma agenda, escolheriam o mesmo
// profissional e um bateria na EXCLUDE. Com a trava o segundo espera o
// commit do primeiro e escolhe de novo. Só neste caminho — com o
// profissional escolhido, a EXCLUDE segue decidindo (409).
export async function travarQualquerUm(
  db: ClientePrisma,
  barbeariaId: string,
  data: string
): Promise<void> {
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${chaveDoQualquerUm(barbeariaId, data)}))`;
}

// O membro faz todos os serviços pedidos? Até o bloco C o fluxo público
// mostra o catálogo inteiro, então isto é o que impede marcar com quem
// não faz o serviço.
export async function garantirServicosDoProfissional(
  db: ClientePrisma,
  barbeiroId: string,
  servicoIds: string[]
): Promise<void> {
  const idsUnicos = [...new Set(servicoIds)];
  const feitos = await db.profissionalServico.count({
    where: { barbeiroId, servicoId: { in: idsUnicos } },
  });
  if (feitos !== idsUnicos.length) {
    throw new ErroDeNegocio(
      "esse profissional não faz um dos serviços escolhidos",
      "servico_fora_do_profissional"
    );
  }
}

// O `horariosLivres` não sabe que dia é hoje — só a janela e os
// ocupados. Isto é o relógio por cima dele, nas rotas de leitura: dia
// passado não tem vaga, e hoje só vale o que começa depois de agora (o
// minuto atual já não dá tempo de chegar). Puro, com o `agora` de
// fora, pelo mesmo motivo do `garantirFuturo`: comparação de string no
// formato do contrato, sem Date e sem fuso da máquina.
//
// Com as regras do cliente (painel v2, marco 3), tira também o mesmo
// dia, o que está perto demais e o que passa da janela — a mesma conta
// que o POST do cliente usa pra recusar. Sem elas (o painel), os
// padrões: só o "já passou".
export function descartarPassados(params: {
  data: string;
  horarios: string[];
  agora: { data: string; hora: string };
  regras?: RegrasDeAgendamento;
}): string[] {
  const { data, horarios, agora, regras = REGRAS_PADRAO } = params;
  return horarios.filter((hora) => regraQueRecusa(regras, agora, data, hora) === null);
}

interface ParamsDosLivres {
  janela: LinhaDeHorario | null;
  // Os agendamentos não cancelados, à parte do resto: é o fim deles que
  // o "logo depois do anterior" oferece. Pausa e bloqueio vão em
  // `ocupados`.
  atendimentos?: IntervaloOcupado[];
  ocupados: IntervaloOcupado[];
  duracaoTotalMinutos: number;
  // A do cliente ou a do painel (lib/regras.ts); sem ela, a de antes
  // das regras.
  grade?: Grade;
}

export function horariosLivres(params: ParamsDosLivres): string[] {
  return calcularHorariosDisponiveis(paraOCalculo(params));
}

// O "Outro horário" do painel: um minuto qualquer, com as mesmas
// entradas da lista. `indice` conta de `atendimentos` e depois
// `ocupados`, na ordem recebida.
export function horarioQueNaoCabe(params: ParamsDosLivres, horaInicio: string): HorarioNaoCabe | null {
  return horarioCabe(paraOCalculo(params), horaInicio);
}

function paraOCalculo(params: ParamsDosLivres): CalcularHorariosParams {
  const { janela, atendimentos = [], ocupados, duracaoTotalMinutos, grade = GRADE_PADRAO } = params;
  const emHoras = (ocupado: IntervaloOcupado, atendimento: boolean) => ({
    horaInicio: dateParaHora(ocupado.horaInicio),
    horaFim: dateParaHora(ocupado.horaFim),
    atendimento,
  });

  return {
    horarioFuncionamento: {
      horaAbertura: janela?.horaAbertura
        ? dateParaHora(janela.horaAbertura)
        : null,
      horaFechamento: janela?.horaFechamento
        ? dateParaHora(janela.horaFechamento)
        : null,
      // Dia sem linha nenhuma é dia fechado — mesma regra que o PUT de
      // horários grava.
      fechado: janela?.fechado ?? true,
    },
    agendamentosExistentes: [
      ...atendimentos.map((ocupado) => emHoras(ocupado, true)),
      ...ocupados.map((ocupado) => emHoras(ocupado, false)),
    ],
    duracaoTotalMinutos,
    intervaloMinutos: grade.intervaloMinutos,
    cabeAntesDeFechar: grade.cabeAntesDeFechar,
    logoDepoisDoAnterior: grade.logoDepoisDoAnterior,
  };
}

// O barbeiroId vem do corpo ou da query nos três chamadores — no fluxo
// público, sem token nenhum. Sem esta checagem dava pra ler (e encher) a
// agenda de um barbeiro de outra barbearia.
export async function garantirBarbeiro(
  db: ClientePrisma,
  barbeariaId: string,
  barbeiroId: string
): Promise<void> {
  const barbeiro = await db.barbeiro.findFirst({
    where: { id: barbeiroId, barbeariaId, ativo: true },
    select: { id: true, atende: true },
  });

  if (!barbeiro) {
    throw new ErroDeNegocio(
      "barbeiro não encontrado nesta barbearia",
      "barbeiro_invalido"
    );
  }

  // Código próprio, e não `barbeiro_invalido`: o membro existe, só não
  // recebe cliente. É o que impede a recepção (que nasce sem atender) de
  // marcar horário em si mesma pelo Novo agendamento.
  if (!barbeiro.atende) {
    throw new ErroDeNegocio(
      "esse membro da equipe não atende clientes",
      "profissional_nao_atende"
    );
  }
}

// Serviços lidos do banco, e não do corpo: é daqui que saem preço e
// duração. Confiar no que veio na requisição deixaria o cliente escolher
// quanto paga e quanto tempo ocupa.
export async function carregarServicos(
  db: ClientePrisma,
  barbeariaId: string,
  servicoIds: string[]
) {
  // Set porque a mesma lista com id repetido só conta uma vez — o
  // findMany devolveria uma linha só e a contagem não bateria.
  const idsUnicos = [...new Set(servicoIds)];
  const servicos = await db.servico.findMany({
    where: { id: { in: idsUnicos }, barbeariaId },
  });

  if (servicos.length !== idsUnicos.length) {
    throw new ErroDeNegocio(
      "serviço não encontrado nesta barbearia",
      "servico_invalido"
    );
  }

  const inativo = servicos.find((servico) => !servico.ativo);
  if (inativo) {
    throw new ErroDeNegocio(
      `o serviço "${inativo.nome}" não está mais disponível`,
      "servico_inativo"
    );
  }

  return {
    servicos,
    duracaoTotalMinutos: servicos.reduce(
      (soma, servico) => soma + servico.duracaoMinutos,
      0
    ),
  };
}
