import { prisma } from "@barchop/database";
import { normalizarAparencia, prazoDoClientePassou } from "@barchop/formato";
import type { DiaPorChegada, RegrasDeAgendamento } from "@barchop/types";
import type { FastifyRequest } from "fastify";
import {
  candidatosDoQualquerUm,
  carregarServicos,
  descartarPassados,
  diasComVaga,
  garantirBarbeiro,
  garantirServicosDoProfissional,
  horariosDoProfissionalNoDia,
  horariosPorChegada,
  type ClientePrisma,
} from "../lib/disponibilidade";
import { duracaoDoAtendimento } from "../lib/agendamento";
import { foraDoLink } from "../lib/assinatura";
import { ErroDeNegocio } from "../lib/erro-negocio";
import { agoraNaBarbearia, dataParaDate, dateParaData, dateParaHora } from "../lib/horas";
import { proximosHorarios } from "../lib/proximos-horarios";
import { agendaCheia } from "../lib/agenda-cheia";
import { gradeDe, regrasDe, SELECT_REGRAS } from "../lib/regras";
import { clienteDaRequisicao, ehMembroDaBarbearia } from "../plugins/auth";
import {
  ESQUEMA_DURACAO_DO_ENCAIXE,
  PADRAO_DATA,
  PADRAO_MES,
  PADRAO_SLUG,
  PADRAO_UUID,
} from "../lib/padroes";
import type { LimitesPublicos } from "../lib/limites";
import type { App } from "../tipos";

const paramsSlug = {
  type: "object",
  required: ["slug"],
  additionalProperties: false,
  properties: { slug: { type: "string", pattern: PADRAO_SLUG } },
} as const;

// `servicoIds` vem repetido na query (`?servicoIds=a&servicoIds=b`). Um
// valor só também chega como array: o coerceTypes do AJV embrulha o
// escalar sozinho — medido, ver o plano da fase 5.
//
// Sem `barbeiroId` é "qualquer um" (bloco C): a união da agenda de quem
// pode atender e faz os serviços.
const filtroDia = {
  type: "object",
  additionalProperties: false,
  required: ["data", "servicoIds"],
  properties: {
    barbeiroId: { type: "string", pattern: PADRAO_UUID },
    data: { type: "string", pattern: PADRAO_DATA },
    // O agendamento que o cliente logado está remarcando: abre a agenda
    // do profissional dele mesmo fora do link (lib/assinatura.ts).
    remarcar: { type: "string", pattern: PADRAO_UUID },
    // O encaixe do painel (lib/agendamento.ts, duracaoDoAtendimento):
    // a agenda medida por ele, e não pelos serviços.
    duracaoMinutos: ESQUEMA_DURACAO_DO_ENCAIXE,
    servicoIds: {
      type: "array",
      minItems: 1,
      maxItems: 10,
      items: { type: "string", pattern: PADRAO_UUID },
    },
  },
} as const;

const filtroMes = {
  type: "object",
  additionalProperties: false,
  required: ["mes", "servicoIds"],
  properties: {
    barbeiroId: { type: "string", pattern: PADRAO_UUID },
    mes: { type: "string", pattern: PADRAO_MES },
    // O agendamento que o cliente logado está remarcando: abre a agenda
    // do profissional dele mesmo fora do link (lib/assinatura.ts).
    remarcar: { type: "string", pattern: PADRAO_UUID },
    // O encaixe do painel (lib/agendamento.ts, duracaoDoAtendimento):
    // a agenda medida por ele, e não pelos serviços.
    duracaoMinutos: ESQUEMA_DURACAO_DO_ENCAIXE,
    servicoIds: {
      type: "array",
      minItems: 1,
      maxItems: 10,
      items: { type: "string", pattern: PADRAO_UUID },
    },
  },
} as const;

// O pattern garante a forma "YYYY-MM-DD", não que a data exista:
// "2026-02-31" passa por ele e explode no dataParaDate. Sem este
// wrapper seria um RangeError não tratado, ou seja, 500 por culpa de
// quem chamou.
function dataDaQuery(valor: string): Date {
  try {
    return dataParaDate(valor);
  } catch {
    throw new ErroDeNegocio(`a data ${valor} não existe`, "data_invalida");
  }
}

// De quem é a agenda pedida. Com o profissional, as checagens dele
// (existe, atende, faz os serviços) respondem 422 com o motivo; sem,
// são os candidatos do "qualquer um" — lista vazia quando ninguém faz a
// combinação, e aí a resposta é só "sem horário". Pro cliente, quem
// ficou fora do link pelo limite do plano não existe (lib/assinatura.ts).
async function agendaDe(
  db: ClientePrisma,
  barbeariaId: string,
  barbeiroId: string | undefined,
  servicoIds: string[],
  ocultos: string[]
): Promise<string[]> {
  if (!barbeiroId) {
    const candidatos = await candidatosDoQualquerUm(db, barbeariaId, servicoIds);
    return candidatos.filter((id) => !ocultos.includes(id));
  }
  if (ocultos.includes(barbeiroId)) {
    throw new ErroDeNegocio("barbeiro não encontrado nesta barbearia", "barbeiro_invalido");
  }
  await garantirBarbeiro(db, barbeariaId, barbeiroId);
  await garantirServicosDoProfissional(db, barbeiroId, servicoIds);
  return [barbeiroId];
}

// O profissional do agendamento que o cliente logado está remarcando,
// ou null. Só vale o agendamento dele, desta barbearia, ainda ativo e
// dentro do prazo de remarcar — o mesmo que o POST do remarcar confere.
async function profissionalDoRemarcar(
  request: FastifyRequest,
  barbeariaId: string,
  agendamentoId: string,
  regras: RegrasDeAgendamento
): Promise<string | null> {
  const clienteId = await clienteDaRequisicao(request);
  if (!clienteId) return null;
  const agendamento = await prisma.agendamento.findFirst({
    where: { id: agendamentoId, clienteId, barbeariaId, status: { in: ["pendente", "confirmado"] } },
    select: { barbeiroId: true, data: true, horaInicio: true },
  });
  if (!agendamento) return null;
  const prazoPassou = prazoDoClientePassou(
    regras.prazoRemarcarHoras,
    agoraNaBarbearia(),
    dateParaData(agendamento.data),
    dateParaHora(agendamento.horaInicio)
  );
  return prazoPassou ? null : agendamento.barbeiroId;
}

// A barbearia do slug com as regras de quem pergunta: as do cliente, ou
// nenhuma quando é um membro dela (o Novo agendamento do painel encaixa
// livre). A grade sai daqui pros dois — o painel nunca vê menos que o
// cliente (lib/regras.ts).
async function barbeariaComRegras(request: FastifyRequest, slug: string, remarcar?: string) {
  // findUniqueOrThrow: slug inexistente vira P2025 -> 404.
  const barbearia = await prisma.barbearia.findUniqueOrThrow({
    where: { slug },
    select: { id: true, ...SELECT_REGRAS },
  });
  const regras = regrasDe(barbearia);
  const paraCliente = !(await ehMembroDaBarbearia(request, barbearia.id));
  // O painel vê a agenda de todos, mesmo de quem ficou fora do link. O
  // cliente que remarca vê a do profissional do próprio agendamento.
  let ocultos = paraCliente ? await foraDoLink(prisma, barbearia.id, new Date()) : [];
  if (remarcar && ocultos.length > 0) {
    const doRemarcar = await profissionalDoRemarcar(request, barbearia.id, remarcar, regras);
    ocultos = ocultos.filter((id) => id !== doRemarcar);
  }
  return {
    id: barbearia.id,
    paraCliente,
    grade: gradeDe(regras, paraCliente),
    regrasDoCliente: paraCliente ? regras : undefined,
    foraDoLink: ocultos,
  };
}

// Públicas: são as telas de escolha de data e de horário, abertas pelo
// link do WhatsApp. Ficam fora do escopo protegido do app.ts.
const UM_DIA = 24 * 60 * 60 * 1000;

// Os dias do mês por ordem de chegada, com o horário (PRD
// ordem-de-chegada, marco 3): o calendário do link pinta esses dias e,
// tocado, diz quando a barbearia abre. O painel encaixa neles como em
// qualquer dia, então recebe a lista vazia.
async function diasDoMesPorChegada(
  barbeariaId: string,
  primeiroDia: Date,
  ultimoDia: Date,
  paraCliente: boolean
): Promise<DiaPorChegada[]> {
  if (!paraCliente) return [];
  const horario = await horariosPorChegada(prisma, { barbeariaId, primeiroDia, ultimoDia });
  const dias: DiaPorChegada[] = [];
  for (let instante = primeiroDia.getTime(); instante <= ultimoDia.getTime(); instante += UM_DIA) {
    const data = new Date(instante);
    const doDia = horario(data);
    if (doDia) dias.push({ data: dateParaData(data), ...doDia });
  }
  return dias;
}

export function registrarRotasDisponibilidade(app: App, limites: LimitesPublicos): void {
  // Os próximos 3 horários livres de cada serviço, pra página da
  // barbearia (bloco E1). Sem token, como as outras daqui.
  app.get(
    "/barbearias/:slug/proximos-horarios",
    { schema: { params: paramsSlug }, preHandler: limites.proximosHorarios },
    async (request) => {
      // findUniqueOrThrow: slug inexistente vira P2025 → 404.
      const barbearia = await prisma.barbearia.findUniqueOrThrow({
        where: { slug: request.params.slug },
        select: { id: true, aparencia: true },
      });
      // Desligado (o padrão, 16/12): os cards vêm sem os horários, e a
      // conta mais pesada da página nem roda.
      if (!normalizarAparencia(barbearia.aparencia).mostrarProximosHorarios) return { servicos: [] };
      return {
        servicos: await proximosHorarios(prisma, {
          barbeariaId: barbearia.id,
          agora: agoraNaBarbearia(),
        }),
      };
    }
  );

  // Se o link já não oferece nenhum horário até o fim da janela
  // (lib/agenda-cheia.ts): a página troca o "Agendar agora" pelo contato.
  app.get(
    "/barbearias/:slug/agenda-cheia",
    { schema: { params: paramsSlug }, preHandler: limites.agendaCheia },
    async (request) => {
      const barbearia = await prisma.barbearia.findUniqueOrThrow({
        where: { slug: request.params.slug },
        select: { id: true },
      });
      return agendaCheia(prisma, { barbeariaId: barbearia.id, agora: agoraNaBarbearia() });
    }
  );

  app.get(
    "/barbearias/:slug/disponibilidade",
    { schema: { params: paramsSlug, querystring: filtroDia }, preHandler: limites.disponibilidade },
    async (request) => {
      const { barbeiroId, data, servicoIds, duracaoMinutos } = request.query;
      const barbearia = await barbeariaComRegras(request, request.params.slug, request.query.remarcar);

      // Os serviços antes da agenda: serviço de outra barbearia ou
      // inativo é 422 também no "qualquer um".
      const { duracaoTotalMinutos: dosServicos } = await carregarServicos(prisma, barbearia.id, servicoIds);
      const duracaoTotalMinutos = duracaoDoAtendimento(dosServicos, duracaoMinutos, barbearia.paraCliente);
      const barbeiroIds = await agendaDe(prisma, barbearia.id, barbeiroId, servicoIds, barbearia.foraDoLink);
      const dataDate = dataDaQuery(data);

      // A mesma função que o POST do "qualquer um" usa pra escolher: o
      // horário oferecido aqui é o que ele aceita lá.
      const porProfissional = await Promise.all(
        barbeiroIds.map((id) =>
          horariosDoProfissionalNoDia(prisma, {
            barbeariaId: barbearia.id,
            barbeiroId: id,
            data: dataDate,
            duracaoTotalMinutos,
            grade: barbearia.grade,
            paraCliente: barbearia.paraCliente,
          })
        )
      );
      // "HH:mm" ordena como texto na ordem do relógio.
      const uniao = [...new Set(porProfissional.flat())].sort();

      return {
        horarios: descartarPassados({
          data,
          horarios: uniao,
          agora: agoraNaBarbearia(),
          regras: barbearia.regrasDoCliente,
        }),
      };
    }
  );

  app.get(
    "/barbearias/:slug/disponibilidade/mes",
    { schema: { params: paramsSlug, querystring: filtroMes }, preHandler: limites.disponibilidadeDoMes },
    async (request) => {
      const { barbeiroId, mes, servicoIds, duracaoMinutos } = request.query;
      const barbearia = await barbeariaComRegras(request, request.params.slug, request.query.remarcar);

      const { duracaoTotalMinutos: dosServicos } = await carregarServicos(prisma, barbearia.id, servicoIds);
      const duracaoTotalMinutos = duracaoDoAtendimento(dosServicos, duracaoMinutos, barbearia.paraCliente);
      const barbeiroIds = await agendaDe(prisma, barbearia.id, barbeiroId, servicoIds, barbearia.foraDoLink);

      const [ano, numeroDoMes] = mes.split("-").map(Number);
      const primeiroDia = new Date(Date.UTC(ano, numeroDoMes - 1, 1));
      // Dia 0 do mês seguinte é o último dia deste — o jeito de não
      // manter uma tabela de 28/30/31 e de acertar ano bissexto.
      const ultimoDia = new Date(Date.UTC(ano, numeroDoMes, 0));

      // Um relógio só pro mês inteiro: o calendário não pode discordar
      // de si mesmo se a virada de minuto cair no meio do cálculo. A rota
      // sabe que dia é hoje, então dia passado já chega `false` pra
      // qualquer consumidor (a tela, o app do profissional, a IA).
      const [dias, porChegada] = await Promise.all([
        diasComVaga(prisma, {
          barbeariaId: barbearia.id,
          barbeiroIds,
          primeiroDia,
          ultimoDia,
          duracaoTotalMinutos,
          agora: agoraNaBarbearia(),
          regras: barbearia.regrasDoCliente,
          grade: barbearia.grade,
          paraCliente: barbearia.paraCliente,
        }),
        diasDoMesPorChegada(barbearia.id, primeiroDia, ultimoDia, barbearia.paraCliente),
      ]);

      return { dias, porChegada };
    }
  );
}
