import type { ProximosHorariosDoServico } from "@barchop/types";
import { agendaDoPeriodo, descartarPassados, diasPorChegada, PODE_ATENDER, type ClientePrisma } from "./disponibilidade";
import { foraDoLink } from "./assinatura";
import { dataParaDate, dateParaData } from "./horas";
import { carregarRegras, gradeDe } from "./regras";

type ProximosDoServico = ProximosHorariosDoServico;

const UM_DIA = 24 * 60 * 60 * 1000;

// Os próximos horários livres de cada serviço, pra página pública da
// barbearia. Todo horário mostrado tem que ser marcável: é a união do
// "qualquer um" — quem pode atender e faz o serviço —, com a mesma
// conta por profissional e dia que a escolha de horário e o POST usam,
// e o mesmo filtro de "já passou" — com as regras do cliente: a página é
// do link, nunca do painel.
//
// É a rota pública mais pesada e a página mais aberta do produto: o
// período inteiro sai de uma consulta por tabela (`agendaDoPeriodo`), e
// cada serviço para assim que junta os seus.
// O que o link oferece, antes de olhar a agenda: os serviços ativos, na
// mesma lista e na mesma ordem da escolha de serviços pública, e quem
// atende pelo link com os serviços que faz. Também a régua da agenda
// cheia (lib/agenda-cheia.ts): as duas contas enxergam a mesma equipe.
export async function oQueOLinkOferece(db: ClientePrisma, barbeariaId: string) {
  const [servicos, membros, regras, ocultos] = await Promise.all([
    db.servico.findMany({
      where: { barbeariaId, ativo: true },
      orderBy: [{ ordem: "asc" }, { id: "asc" }],
      select: { id: true, duracaoMinutos: true },
    }),
    db.barbeiro.findMany({
      where: { barbeariaId, ...PODE_ATENDER },
      select: { id: true, servicos: { select: { servicoId: true } } },
    }),
    carregarRegras(db, barbeariaId),
    // Quem ficou fora do link pelo limite do plano (lib/assinatura.ts).
    foraDoLink(db, barbeariaId, new Date()),
  ]);
  const doLink = membros.filter((membro) => !ocultos.includes(membro.id));
  // Quem faz cada serviço: o "qualquer um".
  const candidatosDe = (servicoId: string) =>
    doLink
      .filter((membro) => membro.servicos.some((s) => s.servicoId === servicoId))
      .map((membro) => membro.id);
  return { servicos, doLink, regras, candidatosDe };
}

export async function proximosHorarios(
  db: ClientePrisma,
  params: {
    barbeariaId: string;
    agora: { data: string; hora: string };
    // Até onde procurar. Duas semanas cobrem a barbearia que abre poucos
    // dias sem fazer a página carregar um mês de agenda.
    dias?: number;
    quantos?: number;
  }
): Promise<ProximosDoServico[]> {
  const { barbeariaId, agora, dias = 14, quantos = 3 } = params;

  const { servicos, doLink, regras, candidatosDe } = await oQueOLinkOferece(db, barbeariaId);

  const primeiroDia = dataParaDate(agora.data);
  const ultimoDia = new Date(primeiroDia.getTime() + (dias - 1) * UM_DIA);
  const [horariosDoDia, porChegada] = await Promise.all([
    agendaDoPeriodo(db, {
      barbeariaId,
      barbeiroIds: doLink.map((membro) => membro.id),
      primeiroDia,
      ultimoDia,
      grade: gradeDe(regras, true),
      paraCliente: true,
    }),
    diasPorChegada(db, { barbeariaId, primeiroDia, ultimoDia }),
  ]);
  // Os dias por ordem de chegada do período, em ordem (marco 3 do PRD
  // ordem-de-chegada): a lista de cada serviço cita o primeiro que cai
  // no meio dos horários dela.
  const chegadas: string[] = [];
  for (let i = 0; i < dias; i++) {
    const data = new Date(primeiroDia.getTime() + i * UM_DIA);
    if (porChegada(data)) chegadas.push(dateParaData(data));
  }

  return servicos.map((servico) => {
    const candidatos = candidatosDe(servico.id);

    const horarios: ProximosDoServico["horarios"] = [];
    for (let i = 0; i < dias && horarios.length < quantos; i++) {
      const data = new Date(primeiroDia.getTime() + i * UM_DIA);
      const chave = dateParaData(data);
      const uniao = [
        ...new Set(candidatos.flatMap((id) => horariosDoDia(id, data, servico.duracaoMinutos))),
      ].sort();
      for (const horaInicio of descartarPassados({ data: chave, horarios: uniao, agora, regras })) {
        horarios.push({ data: chave, horaInicio });
        if (horarios.length === quantos) break;
      }
    }
    // Antes do último horário listado; com a lista incompleta, o
    // período inteiro ainda é "próximo".
    const ultimo = horarios.length === quantos ? horarios[horarios.length - 1]!.data : null;
    const diaPorChegada = chegadas.find((data) => ultimo === null || data <= ultimo) ?? null;
    return { servicoId: servico.id, horarios, diaPorChegada };
  });
}
