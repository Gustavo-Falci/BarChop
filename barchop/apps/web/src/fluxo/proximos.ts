// Os próximos horários de um serviço com o dia por ordem de chegada no
// meio (PRD ordem-de-chegada, marco 3): a API diz qual dia citar, e ele
// entra na ordem das datas, antes do primeiro horário de um dia depois
// dele. Sem `horaInicio`: ali não se agenda, então a tela não faz link.
export type DiaPorChegadaNosProximos = { data: string; horaInicio: null };

export function proximosComChegada<T extends { data: string }>(
  horarios: readonly T[],
  diaPorChegada: string | null | undefined
): (T | DiaPorChegadaNosProximos)[] {
  if (!diaPorChegada) return [...horarios];
  const depois = horarios.findIndex((horario) => horario.data > diaPorChegada);
  const onde = depois === -1 ? horarios.length : depois;
  return [...horarios.slice(0, onde), { data: diaPorChegada, horaInicio: null }, ...horarios.slice(onde)];
}
