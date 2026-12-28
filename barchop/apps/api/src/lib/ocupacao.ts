import { db } from "@barchop/database";
import type { OcupacaoDoDia } from "@barchop/types";
import { dataParaDate, dateParaHora, horaDoBanco } from "./horas";
import {
  aplicarBloqueios,
  janelaEfetiva,
  pausaComoOcupado,
  quemPodeAtender,
  type DiaDaJornada,
  type IntervaloOcupado,
  type LinhaDeHorario,
} from "./disponibilidade";

// A ocupação do Hoje (painel v2, marco 4): quanto do dia de trabalho de
// cada profissional já está agendado. A janela é a mesma da agenda
// pública — data especial, jornada, pausa e bloqueios —, e por isso sai
// das funções de disponibilidade.ts, nunca de uma cópia no painel.

// Os mesmos do "previsto do dia" do painel: cancelado e falta devolvem
// o horário.
const OCUPAM = ["pendente", "confirmado", "concluido"] as const;

const MINUTO = 60_000;

// Horas como Date em 1970-01-01 UTC (horaParaDate): getTime ordena igual
// ao relógio, e a diferença dá os minutos.
function emMinutos(hora: Date): number {
  return hora.getTime() / MINUTO;
}

// A janela menos a união dos descontos (pausa e bloqueios de horas):
// pausa e bloqueio que se sobrepõem descontam uma vez só, e o que cai
// fora da janela não desconta nada.
export function minutosDeTrabalho(janela: LinhaDeHorario, descontos: IntervaloOcupado[]): number {
  if (janela.fechado || !janela.horaAbertura || !janela.horaFechamento) return 0;
  const inicio = emMinutos(janela.horaAbertura);
  const fim = emMinutos(janela.horaFechamento);

  const recortados = descontos
    .map((faixa) => [Math.max(inicio, emMinutos(faixa.horaInicio)), Math.min(fim, emMinutos(faixa.horaFim))])
    .filter(([de, ate]) => de < ate)
    .sort((a, b) => a[0] - b[0]);

  let descontado = 0;
  let cobertoAte = inicio;
  for (const [de, ate] of recortados) {
    const comeco = Math.max(de, cobertoAte);
    if (ate > comeco) descontado += ate - comeco;
    cobertoAte = Math.max(cobertoAte, ate);
  }
  return fim - inicio - descontado;
}

export function minutosAgendados(
  agendamentos: { horaInicio: Date; horaFim: Date; status: string }[]
): number {
  return agendamentos
    .filter((agendamento) => (OCUPAM as readonly string[]).includes(agendamento.status))
    .reduce((total, agendamento) => total + emMinutos(agendamento.horaFim) - emMinutos(agendamento.horaInicio), 0);
}

// As contas de disponibilidade.ts pedem hora como Date; o Prisma 8 lê
// texto. A conversão fica toda aqui, na saída do banco.
function horaOuNada(hora: string | null): Date | null {
  return hora === null ? null : horaDoBanco(hora);
}

function faixa(linha: { horaInicio: string; horaFim: string }): IntervaloOcupado {
  return { horaInicio: horaDoBanco(linha.horaInicio), horaFim: horaDoBanco(linha.horaFim) };
}

function linhaDeHorario(
  linha: { horaAbertura: string | null; horaFechamento: string | null; fechado: boolean } | null
): LinhaDeHorario | null {
  if (!linha) return null;
  return {
    horaAbertura: horaOuNada(linha.horaAbertura),
    horaFechamento: horaOuNada(linha.horaFechamento),
    fechado: linha.fechado,
  };
}

// Uma consulta por tabela, como o `agendaDoPeriodo`, e o resto em
// memória. `somente` restringe a um membro: o profissional vê só a dele.
export async function ocupacaoDoDia(params: {
  barbeariaId: string;
  data: string;
  somente?: string;
}): Promise<OcupacaoDoDia> {
  const { barbeariaId, data, somente } = params;
  const dia = dataParaDate(data);
  // getUTCDay: a Date foi construída em UTC por dataParaDate.
  const diaSemana = dia.getUTCDay();

  const daCasa = quemPodeAtender(barbeariaId);
  const membros = await (somente ? daCasa.where({ id: somente }) : daCasa)
    .orderBy([(b) => b.criadoEm.asc(), (b) => b.id.asc()])
    .select("id", "nome")
    .all();
  const ids = membros.map((membro) => membro.id);

  const [funcionamento, excecao, jornadas, bloqueios, agendamentos] = await Promise.all([
    db.orm.public.HorarioFuncionamento.where({ barbeariaId, diaSemana })
      .select("horaAbertura", "horaFechamento", "fechado")
      .first()
      .then(linhaDeHorario),
    db.orm.public.ExcecaoHorario.where({ barbeariaId, data })
      .select("horaAbertura", "horaFechamento", "fechado")
      .first()
      .then(linhaDeHorario),
    db.orm.public.JornadaProfissional.where({ diaSemana })
      .where((j) => j.barbeiroId.in(ids))
      .select("barbeiroId", "modo", "horaInicio", "horaFim")
      .include("pausas", (pausas) =>
        pausas.orderBy((p) => p.horaInicio.asc()).select("horaInicio", "horaFim")
      )
      .all(),
    db.orm.public.Bloqueio.where((b) => b.barbeiroId.in(ids))
      .where((b) => b.dataInicio.lte(data))
      .where((b) => b.dataFim.gte(data))
      .select("barbeiroId", "dataInicio", "dataFim", "horaInicio", "horaFim")
      .all(),
    db.orm.public.Agendamento.where({ barbeariaId, data })
      .where((a) => a.barbeiroId.in(ids))
      .where((a) => a.status.in([...OCUPAM]))
      .select("barbeiroId", "horaInicio", "horaFim", "status")
      .all(),
  ]);

  const profissionais = membros.map((membro) => {
    const lida = jornadas.find((linha) => linha.barbeiroId === membro.id);
    const jornada: DiaDaJornada | null = lida
      ? {
          modo: lida.modo,
          horaInicio: horaOuNada(lida.horaInicio),
          horaFim: horaOuNada(lida.horaFim),
          pausas: lida.pausas.map(faixa),
        }
      : null;
    const expediente = janelaEfetiva(excecao ?? funcionamento, jornada);
    const { janela, ocupados: bloqueados } = aplicarBloqueios(
      expediente,
      bloqueios
        .filter((bloqueio) => bloqueio.barbeiroId === membro.id)
        .map((bloqueio) => ({
          dataInicio: dataParaDate(bloqueio.dataInicio),
          dataFim: dataParaDate(bloqueio.dataFim),
          horaInicio: horaOuNada(bloqueio.horaInicio),
          horaFim: horaOuNada(bloqueio.horaFim),
        })),
      dia
    );
    const pausas = pausaComoOcupado(jornada);
    const aberto = !expediente.fechado && expediente.horaAbertura && expediente.horaFechamento;
    const faixas = aberto
      ? pausas.map((pausa) => ({ inicio: dateParaHora(pausa.horaInicio), fim: dateParaHora(pausa.horaFim) }))
      : [];
    return {
      id: membro.id,
      nome: membro.nome,
      minutosDeTrabalho: minutosDeTrabalho(janela, [...bloqueados, ...pausas]),
      minutosAgendados: minutosAgendados(
        agendamentos
          .filter((agendamento) => agendamento.barbeiroId === membro.id)
          .map((agendamento) => ({ ...faixa(agendamento), status: agendamento.status }))
      ),
      // O expediente ANTES dos bloqueios: a agenda desenha o bloqueio
      // por cima, com o motivo, e sombreia só o que é fechado de fato.
      janela: aberto
        ? { abre: dateParaHora(expediente.horaAbertura!), fecha: dateParaHora(expediente.horaFechamento!) }
        : null,
      pausas: faixas,
    };
  });

  return {
    data,
    casa: {
      minutosDeTrabalho: profissionais.reduce((total, p) => total + p.minutosDeTrabalho, 0),
      minutosAgendados: profissionais.reduce((total, p) => total + p.minutosAgendados, 0),
    },
    profissionais,
  };
}
