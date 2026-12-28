import { db } from "@barchop/database";
import { pedirConferenciaDaAgenda } from "../lib/agenda-cheia-avisos";
import { marcarAreas } from "../lib/areas";
import { ErroDeNegocio } from "../lib/erro-negocio";
import { naoEncontrado } from "../lib/erro-http";
import { agoraNaBarbearia, dataParaDate, semSegundos } from "../lib/horas";
import { PADRAO_DATA, PADRAO_HORA } from "../lib/padroes";
import { serializarHorario, type HorarioSerializado } from "../lib/serializar";
import { exigirPapel } from "../plugins/auth";
import type { App } from "../tipos";

// Domingo a sábado, na mesma ordem que a tela desenha.
const DIAS_DA_SEMANA = [0, 1, 2, 3, 4, 5, 6];

// O PUT grava sempre os 7 dias: dia ausente do corpo vira fechado. Sem
// isso, "não existe linha pra terça" e "terça está fechada" seriam
// estados diferentes no banco, e o cálculo de disponibilidade teria que
// escolher um significado — o tipo de ambiguidade que vira bug meses
// depois.
const corpoPutHorarios = {
  type: "object",
  additionalProperties: false,
  required: ["horarios"],
  properties: {
    horarios: {
      type: "array",
      maxItems: 7,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["diaSemana"],
        properties: {
          diaSemana: { type: "integer", minimum: 0, maximum: 6 },
          horaAbertura: { type: ["string", "null"], pattern: PADRAO_HORA },
          horaFechamento: { type: ["string", "null"], pattern: PADRAO_HORA },
          fechado: { type: "boolean" },
          porChegada: { type: "boolean" },
        },
      },
    },
  },
} as const;

// Exceções por data (painel v2, marco 3): a data vai no caminho, o
// estado no corpo — mandar de novo a mesma data substitui.
const paramsData = {
  type: "object",
  required: ["data"],
  properties: { data: { type: "string", pattern: PADRAO_DATA } },
} as const;

const corpoPutExcecao = {
  type: "object",
  additionalProperties: false,
  required: ["fechado"],
  properties: {
    fechado: { type: "boolean" },
    horaAbertura: { type: ["string", "null"], pattern: PADRAO_HORA },
    horaFechamento: { type: ["string", "null"], pattern: PADRAO_HORA },
    motivo: { type: ["string", "null"], maxLength: 120 },
    porChegada: { type: "boolean" },
  },
} as const;

function serializarExcecao(excecao: {
  data: string;
  fechado: boolean;
  horaAbertura: string | null;
  horaFechamento: string | null;
  motivo: string | null;
  porChegada: boolean;
}) {
  return {
    data: excecao.data,
    fechado: excecao.fechado,
    horaAbertura: excecao.horaAbertura && semSegundos(excecao.horaAbertura),
    horaFechamento: excecao.horaFechamento && semSegundos(excecao.horaFechamento),
    motivo: excecao.motivo,
    porChegada: excecao.porChegada,
  };
}

// A data do caminho como Date, recusando a que o calendário não tem
// ("2037-02-30" passa no pattern) e a que já passou: exceção é sobre o
// que ainda vai acontecer.
function garantirDataDaExcecao(data: string): void {
  try {
    dataParaDate(data);
  } catch {
    throw new ErroDeNegocio(`a data ${data} não existe`, "data_invalida");
  }
  if (data < agoraNaBarbearia().data) {
    throw new ErroDeNegocio("essa data já passou", "data_passada");
  }
}

// Completa o que o banco não tem: barbearia recém-criada não tem linha
// nenhuma, e a tela ainda precisa dos 7 dias pra desenhar a semana. O
// perfil público usa a mesma função.
export function completarSemana(
  linhas: {
    diaSemana: number;
    horaAbertura: string | null;
    horaFechamento: string | null;
    fechado: boolean;
    porChegada: boolean;
  }[]
): HorarioSerializado[] {
  const porDia = new Map(linhas.map((linha) => [linha.diaSemana, linha]));

  return DIAS_DA_SEMANA.map((diaSemana) => {
    const linha = porDia.get(diaSemana);
    return linha
      ? serializarHorario(linha)
      : { diaSemana, horaAbertura: null, horaFechamento: null, fechado: true, porChegada: false };
  });
}

// Os marcados pelo link, de hoje em diante, nos dias da semana por ordem
// de chegada (PRD ordem-de-chegada) — não mexe neles, só conta. A data
// com exceção segue a exceção: só conta se ela também for por chegada.
async function marcadosPeloLinkNaSemana(barbeariaId: string, diasPorChegada: number[]): Promise<number> {
  if (diasPorChegada.length === 0) return 0;
  const hoje = agoraNaBarbearia().data;
  const [marcados, excecoes] = await Promise.all([
    db.orm.public.Agendamento.where({ barbeariaId, origem: "cliente" })
      .where((a) => a.status.neq("cancelado"))
      .where((a) => a.data.gte(hoje))
      .select("data")
      .all(),
    db.orm.public.ExcecaoHorario.where({ barbeariaId })
      .where((e) => e.data.gte(hoje))
      .select("data", "porChegada")
      .all(),
  ]);
  const excecaoPorData = new Map(excecoes.map((excecao) => [excecao.data, excecao.porChegada]));
  return marcados.filter(
    ({ data }) => excecaoPorData.get(data) ?? diasPorChegada.includes(dataParaDate(data).getUTCDay())
  ).length;
}

export function registrarRotasHorarios(app: App): void {
  app.get("/barbearias/me/horarios", async (request) => {
    const linhas = await db.orm.public.HorarioFuncionamento.where({
      barbeariaId: request.user.barbeariaId,
    }).all();

    return { horarios: completarSemana(linhas) };
  });

  app.put(
    "/barbearias/me/horarios",
    { schema: { body: corpoPutHorarios }, onRequest: exigirPapel("dono") },
    async (request) => {
      const barbeariaId = request.user.barbeariaId;

      const enviados = new Map<
        number,
        (typeof request.body.horarios)[number]
      >();
      for (const horario of request.body.horarios) {
        // Sem esta checagem o upsert rodaria duas vezes no mesmo dia e a
        // última linha ganharia em silêncio.
        if (enviados.has(horario.diaSemana)) {
          throw new ErroDeNegocio(
            `o dia ${horario.diaSemana} aparece mais de uma vez`,
            "dia_semana_duplicado"
          );
        }
        enviados.set(horario.diaSemana, horario);
      }

      // A validação inteira acontece antes de qualquer escrita: um dia
      // inválido no meio da lista não pode deixar meia semana gravada.
      const linhas = DIAS_DA_SEMANA.map((diaSemana) => {
        const enviado = enviados.get(diaSemana);

        // Duas entradas caem aqui: dia ausente do corpo, e dia marcado
        // como fechado. `fechado: true` ganha das horas mandadas junto —
        // é a intenção explícita, e a tela costuma mandar as horas
        // antigas no formulário mesmo depois de marcar o dia como
        // fechado. As horas viram null em vez de ficarem gravadas num
        // dia que ninguém vai atender. A ordem de chegada também: é de
        // dia aberto (CHECK `horario_por_chegada_aberto`).
        if (!enviado || enviado.fechado) {
          return {
            diaSemana,
            horaAbertura: null,
            horaFechamento: null,
            fechado: true,
            porChegada: false,
          };
        }

        const { horaAbertura, horaFechamento } = enviado;

        if (!horaAbertura || !horaFechamento) {
          throw new ErroDeNegocio(
            `o dia ${diaSemana} está aberto sem hora de abertura e de fechamento`,
            "horario_incompleto"
          );
        }

        // "HH:mm" com zero à esquerda compara lexicograficamente na
        // mesma ordem que cronologicamente — "09:00" < "18:00".
        if (horaAbertura >= horaFechamento) {
          throw new ErroDeNegocio(
            `no dia ${diaSemana} a abertura precisa ser antes do fechamento`,
            "intervalo_invalido"
          );
        }

        return {
          diaSemana,
          horaAbertura,
          horaFechamento,
          fechado: false,
          porChegada: enviado.porChegada ?? false,
        };
      });

      // Transação: grava os sete ou nenhum.
      const gravados = await db.transaction(async (tx) => {
        const dias = [];
        for (const { diaSemana, ...horario } of linhas) {
          dias.push(
            await tx.orm.public.HorarioFuncionamento.upsert({
              conflictOn: ["barbeariaId", "diaSemana"],
              create: { barbeariaId, diaSemana, ...horario },
              update: horario,
            })
          );
        }
        return dias;
      });

      // Salvar a semana decide Horários, mesmo sem mudar nada (painel v2).
      await marcarAreas(barbeariaId, ["horarios"]);
      // A lotação "parada" (plano agenda-cheia-lotacao-parada): fechar um
      // dia da semana enche a agenda sem agendamento mudar.
      await pedirConferenciaDaAgenda({ fila: app.fila, log: request.log }, barbeariaId);

      return {
        horarios: completarSemana(gravados),
        marcadosPeloLink: await marcadosPeloLinkNaSemana(
          barbeariaId,
          linhas.filter((linha) => linha.porChegada).map((linha) => linha.diaSemana)
        ),
      };
    }
  );

  // De hoje em diante: a que já passou não muda mais nada. Todos os
  // papéis leem — a agenda mostra o dia fechado.
  app.get("/barbearias/me/horarios/excecoes", async (request) => {
    const excecoes = await db.orm.public.ExcecaoHorario.where({ barbeariaId: request.user.barbeariaId })
      .where((e) => e.data.gte(agoraNaBarbearia().data))
      .orderBy((e) => e.data.asc())
      .all();
    return { excecoes: excecoes.map(serializarExcecao) };
  });

  app.put(
    "/barbearias/me/horarios/excecoes/:data",
    { schema: { params: paramsData, body: corpoPutExcecao }, onRequest: exigirPapel("dono") },
    async (request) => {
      const { barbeariaId } = request.user;
      const { data } = request.params;
      garantirDataDaExcecao(data);
      const { fechado, horaAbertura, horaFechamento } = request.body;
      // Fechado ganha, como das horas (CHECK `excecao_por_chegada_aberta`).
      const porChegada = !fechado && (request.body.porChegada ?? false);
      const motivo = request.body.motivo?.trim() || null;

      // As mesmas regras do PUT da semana: fechado ganha das horas, e
      // aberto precisa das duas na ordem do relógio.
      let horas: { horaAbertura: string | null; horaFechamento: string | null } = {
        horaAbertura: null,
        horaFechamento: null,
      };
      if (!fechado) {
        if (!horaAbertura || !horaFechamento) {
          throw new ErroDeNegocio(
            "a data está aberta sem hora de abertura e de fechamento",
            "horario_incompleto"
          );
        }
        if (horaAbertura >= horaFechamento) {
          throw new ErroDeNegocio(
            "a abertura precisa ser antes do fechamento",
            "intervalo_invalido"
          );
        }
        horas = { horaAbertura, horaFechamento };
      }

      const excecao = await db.orm.public.ExcecaoHorario.upsert({
        conflictOn: ["barbeariaId", "data"],
        create: { barbeariaId, data, fechado, motivo, porChegada, ...horas },
        update: { fechado, motivo, porChegada, ...horas },
      });

      // Os marcados na data ficam onde estão (o dono decide o que fazer
      // com cada um); a tela avisa quantos caem fora do horário novo.
      // "HH:mm" compara como texto na ordem do relógio.
      const marcados = await db.orm.public.Agendamento.where({ barbeariaId, data })
        .where((a) => a.status.neq("cancelado"))
        .select("horaInicio", "horaFim", "origem")
        .all();
      const foraDoHorario = fechado
        ? marcados.length
        : marcados.filter(
            (marcado) =>
              semSegundos(marcado.horaInicio) < horaAbertura! || semSegundos(marcado.horaFim) > horaFechamento!
          ).length;

      await marcarAreas(barbeariaId, ["horarios"]);
      await pedirConferenciaDaAgenda({ fila: app.fila, log: request.log }, barbeariaId);

      // Na data por ordem de chegada, os que vieram do link: o painel
      // avisa quantos (o encaixe do painel é esperado nesse dia).
      const marcadosPeloLink = porChegada ? marcados.filter((marcado) => marcado.origem === "cliente").length : 0;

      return { excecao: serializarExcecao(excecao), foraDoHorario, marcadosPeloLink };
    }
  );

  app.delete(
    "/barbearias/me/horarios/excecoes/:data",
    { schema: { params: paramsData }, onRequest: exigirPapel("dono") },
    async (request, reply) => {
      const { data } = request.params;
      try {
        dataParaDate(data);
      } catch {
        throw naoEncontrado("não há exceção nessa data");
      }
      const apagadas = await db.orm.public.ExcecaoHorario.where({
        barbeariaId: request.user.barbeariaId,
        data,
      }).deleteAndCount();
      if (apagadas === 0) throw naoEncontrado("não há exceção nessa data");
      await pedirConferenciaDaAgenda({ fila: app.fila, log: request.log }, request.user.barbeariaId);
      return reply.code(204).send();
    }
  );
}
