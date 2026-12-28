import { db } from "@barchop/database";
import { pedirConferenciaDaAgenda } from "../lib/agenda-cheia-avisos";
import { ErroHttp, naoEncontrado } from "../lib/erro-http";
import { ErroDeNegocio } from "../lib/erro-negocio";
import { dataParaDate, semSegundos } from "../lib/horas";
import { PADRAO_DATA, PADRAO_HORA, PADRAO_UUID } from "../lib/padroes";
import { membroDoToken } from "../plugins/auth";
import type { App } from "../tipos";

// Folga, almoço e horário fechado de cada membro (bloco B). Um período
// de datas; sem horas é o dia inteiro, com horas é a mesma faixa em cada
// dia do período. A disponibilidade trata o bloqueio como ocupado.
//
// Quem pode: dono e recepção, de qualquer membro — a recepção cuida da
// agenda; o profissional, só os dele. Por isso não há `exigirPapel`
// aqui: a regra depende de quem é o dono do bloqueio, não só do papel.

// Um ano: além disso é desligar o membro, e para isso existe o "ativo".
const MAX_DIAS_DO_PERIODO = 366;
const DIA_MS = 24 * 60 * 60 * 1000;

const corpoNovoBloqueio = {
  type: "object",
  additionalProperties: false,
  required: ["barbeiroId", "dataInicio", "dataFim"],
  properties: {
    barbeiroId: { type: "string", pattern: PADRAO_UUID },
    dataInicio: { type: "string", pattern: PADRAO_DATA },
    dataFim: { type: "string", pattern: PADRAO_DATA },
    horaInicio: { type: ["string", "null"], pattern: PADRAO_HORA },
    horaFim: { type: ["string", "null"], pattern: PADRAO_HORA },
    motivo: { type: ["string", "null"], maxLength: 120 },
  },
} as const;

const filtroPeriodo = {
  type: "object",
  additionalProperties: false,
  required: ["de", "ate"],
  properties: {
    de: { type: "string", pattern: PADRAO_DATA },
    ate: { type: "string", pattern: PADRAO_DATA },
    barbeiroId: { type: "string", pattern: PADRAO_UUID },
  },
} as const;

const paramsComId = {
  type: "object",
  required: ["id"],
  additionalProperties: false,
  properties: { id: { type: "string", pattern: PADRAO_UUID } },
} as const;

// O pattern garante a forma, não que a data exista ("2037-02-31").
function data(valor: string): string {
  try {
    dataParaDate(valor);
    return valor;
  } catch {
    throw new ErroDeNegocio(`a data ${valor} não existe`, "data_invalida");
  }
}

function serializarBloqueio(bloqueio: {
  id: string;
  barbeiroId: string;
  dataInicio: string;
  dataFim: string;
  horaInicio: string | null;
  horaFim: string | null;
  motivo: string | null;
}) {
  return {
    id: bloqueio.id,
    barbeiroId: bloqueio.barbeiroId,
    dataInicio: bloqueio.dataInicio,
    dataFim: bloqueio.dataFim,
    horaInicio: bloqueio.horaInicio && semSegundos(bloqueio.horaInicio),
    horaFim: bloqueio.horaFim && semSegundos(bloqueio.horaFim),
    motivo: bloqueio.motivo,
  };
}

export function registrarRotasBloqueios(app: App): void {
  // Os bloqueios que tocam o período (começam antes e terminam dentro
  // também). O profissional só enxerga os dele, como na agenda.
  app.get("/bloqueios", { schema: { querystring: filtroPeriodo } }, async (request) => {
    const membro = membroDoToken(request);
    const de = data(request.query.de);
    const ate = data(request.query.ate);
    const soDele = membro.papel === "profissional" ? membro.id : request.query.barbeiroId;

    const daCasa = db.orm.public.Bloqueio.where({ barbeariaId: membro.barbeariaId });
    const bloqueios = await (soDele ? daCasa.where({ barbeiroId: soDele }) : daCasa)
      .where((b) => b.dataInicio.lte(ate))
      .where((b) => b.dataFim.gte(de))
      .orderBy([(b) => b.dataInicio.asc(), (b) => b.horaInicio.asc()])
      .all();

    return { bloqueios: bloqueios.map(serializarBloqueio) };
  });

  app.post("/bloqueios", { schema: { body: corpoNovoBloqueio } }, async (request, reply) => {
    const membro = membroDoToken(request);
    const { barbeiroId, horaInicio, horaFim, motivo } = request.body;

    // 403 e não 404, como marcar na agenda do colega: o profissional
    // sabe que o colega existe — o que ele não pode é mexer na agenda.
    if (membro.papel === "profissional" && barbeiroId !== membro.id) {
      throw new ErroHttp(403, "sem_permissao", "seu papel na equipe não permite isto");
    }

    const dataInicio = data(request.body.dataInicio);
    const dataFim = data(request.body.dataFim);
    if (dataInicio > dataFim) {
      throw new ErroDeNegocio("o fim do período vem antes do início", "periodo_invalido");
    }
    if ((dataParaDate(dataFim).getTime() - dataParaDate(dataInicio).getTime()) / DIA_MS >= MAX_DIAS_DO_PERIODO) {
      throw new ErroDeNegocio("o bloqueio pode durar no máximo um ano", "periodo_invalido");
    }
    // As duas horas ou nenhuma: só uma não diz qual faixa fica fechada.
    if (Boolean(horaInicio) !== Boolean(horaFim)) {
      throw new ErroDeNegocio("informe o início e o fim do horário bloqueado", "horario_incompleto");
    }
    if (horaInicio && horaFim && horaInicio >= horaFim) {
      throw new ErroDeNegocio("o início do horário precisa ser antes do fim", "intervalo_invalido");
    }

    const alvo = await db.orm.public.Barbeiro.where({ id: barbeiroId, barbeariaId: membro.barbeariaId })
      .select("id")
      .first();
    if (!alvo) {
      throw new ErroDeNegocio("membro não encontrado nesta barbearia", "barbeiro_invalido");
    }

    const bloqueio = await db.orm.public.Bloqueio.create({
      barbeariaId: membro.barbeariaId,
      barbeiroId,
      dataInicio,
      dataFim,
      horaInicio: horaInicio || null,
      horaFim: horaFim || null,
      motivo: motivo?.trim() || null,
    });
    // A lotação "parada" (plano agenda-cheia-lotacao-parada): a folga
    // enche a agenda sem agendamento mudar.
    await pedirConferenciaDaAgenda({ fila: app.fila, log: request.log }, membro.barbeariaId);

    return reply.code(201).send(serializarBloqueio(bloqueio));
  });

  app.delete("/bloqueios/:id", { schema: { params: paramsComId } }, async (request, reply) => {
    const membro = membroDoToken(request);

    // A barbearia e, pro profissional, o próprio id no MESMO where da
    // escrita: o bloqueio do colega não existe pra ele.
    const bloqueio = db.orm.public.Bloqueio.where({
      id: request.params.id,
      barbeariaId: membro.barbeariaId,
    });
    const apagados = await (membro.papel === "profissional"
      ? bloqueio.where({ barbeiroId: membro.id })
      : bloqueio
    ).deleteAndCount();
    if (apagados === 0) throw naoEncontrado();
    await pedirConferenciaDaAgenda({ fila: app.fila, log: request.log }, membro.barbeariaId);

    return reply.code(204).send();
  });
}
