import type {
  AgendamentoComCliente,
  BloqueioSerializado,
  HorarioSerializado,
  OcupacaoDoProfissional,
} from "@barchop/types";
import { hojeIso, horaJaPassou } from "../formato/datas";

// Uma linha da grade é 5 minutos. `duracaoMinutos` é multipleOf 5
// (apps/api/src/routers/servicos.ts:21) e os inícios caem na grade de 15
// do packages/scheduling: todo evento alinha exato, e nenhum cálculo
// aqui arredonda. Se algum precisar de Math.round, o cálculo está errado.
export const MINUTOS_POR_LINHA = 5;

// A granularidade que se OFERECE para criar, que é a do motor de
// disponibilidade — não a da grade. São números diferentes de propósito:
// a grade desenha em 5 para caber qualquer duração, e oferece em 15
// porque é o que a API aceita marcar.
const PASSO_LIVRE = 15;

export interface EventoPosicionado {
  agendamento: AgendamentoComCliente;
  linha: number; // 1-based, entra direto em grid-row
  linhas: number; // span
  pista: number; // 0-based, qual pista dentro do grupo sobreposto
  pistas: number; // quantas pistas o grupo tem
}

export interface FaixaLivre {
  hora: string; // "HH:mm" — o que vai na URL de novo agendamento
  linha: number;
  linhas: number;
  passada: boolean;
  // Na coluna que junta a equipe: quem pode atender nesse horário, que é
  // quem o Novo agendamento oferece.
  profissionais?: string[];
}

// Folga, almoço ou horário fechado de um profissional, já na grade.
export interface BloqueioPosicionado {
  // O do bloqueio: tocar na faixa abre ele na agenda (tirar um bloqueio
  // pela agenda, 21/12).
  id: string;
  linha: number;
  linhas: number;
  rotulo: string;
}

// O bloqueio de alguém da equipe num dia que junta várias pessoas
// (semana, 3 dias): no corpo ele fecharia o horário pra todas, então vai
// pro cabeçalho do dia (bloqueio na equipe toda, 21/12).
export interface BloqueioDoDia {
  id: string;
  motivo: string;
  // O primeiro nome de quem está bloqueado; sem a equipe, nada.
  quem?: string;
  quando: string; // "15:00 – 16:00" ou "Dia inteiro"
}

// O nome acessível do bloqueio do dia, igual ao da lista da agenda:
// "Bloqueio: 15:00 – 16:00 · Médico · Ana".
export function nomeDoBloqueioDoDia(bloqueio: BloqueioDoDia): string {
  return `Bloqueio: ${bloqueio.quando} · ${bloqueio.motivo}${bloqueio.quem ? ` · ${bloqueio.quem}` : ""}`;
}

// O que está fechado dentro da janela da grade, numa coluna (painel v2,
// marco 6): fora do expediente do profissional, ou uma pausa dele.
export interface FaixaFechada {
  linha: number;
  linhas: number;
  rotulo: "Fechado" | "Pausa";
}

// O expediente do dia de um profissional, como a ocupação da API o
// devolve: a janela efetiva e as pausas. A grade só desenha — a regra é
// da API (janelaEfetiva).
export type ExpedienteDoProfissional = Pick<OcupacaoDoProfissional, "id" | "janela" | "pausas">;

// Uma coluna é um dia (semana, ou dia de quem trabalha sozinho) ou, na
// vista de dia da equipe, um profissional nesse dia — aí ela tem o
// `rotulo` (o nome) e o `barbeiroId`, que vai pro "novo agendamento".
export interface ColunaDeDia {
  chave: string;
  data: string;
  rotulo?: string;
  barbeiroId?: string;
  fechado: boolean;
  eventos: EventoPosicionado[];
  livres: FaixaLivre[];
  bloqueios: BloqueioPosicionado[];
  // Só na coluna de dia que junta mais de uma pessoa; senão, vazio.
  bloqueiosDoDia: BloqueioDoDia[];
  fechadas: FaixaFechada[];
}

export interface GradeDeTempo {
  minutoInicial: number;
  minutoFinal: number;
  totalLinhas: number;
  colunas: ColunaDeDia[];
  // Onde desenhar a régua do agora, ou null quando o instante não cai
  // em nenhum dos dias mostrados. `linha` é sempre inteira, porque vai
  // em grid-row; o que sobra do minuto dentro dela vai em `fracao`
  // (0 ≤ fracao < 1), que o CSS converte em deslocamento.
  agora: { data: string; linha: number; fracao: number } | null;
}

function emMinutos(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
}

function emHora(minutos: number): string {
  const h = String(Math.floor(minutos / 60)).padStart(2, "0");
  const m = String(minutos % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function diaDaSemanaDe(data: string): number {
  return new Date(`${data}T12:00:00Z`).getUTCDay();
}

function horarioDe(
  data: string,
  horarios: HorarioSerializado[]
): HorarioSerializado | undefined {
  return horarios.find((h) => h.diaSemana === diaDaSemanaDe(data));
}

// `fechado` vence as horas: os campos são independentes em
// HorarioSerializado, e esta função não pode depender da disciplina de
// quem a chama.
function aberto(
  horario: HorarioSerializado | undefined
): horario is HorarioSerializado & {
  horaAbertura: string;
  horaFechamento: string;
} {
  return Boolean(
    horario && !horario.fechado && horario.horaAbertura && horario.horaFechamento
  );
}

// Se a casa abre no dia, pelo horário da semana: a mesma regra do
// `fechado` do mês, pra lista da agenda (agenda no celular, PR 4).
export function diaAberto(data: string, horarios: HorarioSerializado[]): boolean {
  return aberto(horarioDe(data, horarios));
}

// Agrupa os eventos que se cruzam e distribui cada grupo em pistas.
// Recebe a lista já ordenada por início, e escreve `pista` e `pistas`
// nela.
//
// Encostar não é sobrepor: um evento que começa exatamente no fim do
// anterior fecha o grupo. Sem essa distinção, um dia cheio de
// atendimentos seguidos viraria uma coluna espremida em dezenas de
// pistas de um pixel.
function distribuirEmPistas(eventos: EventoPosicionado[]): void {
  const pistasUsadas = (doGrupo: EventoPosicionado[]) =>
    doGrupo.reduce((maior, e) => Math.max(maior, e.pista + 1), 0);

  let grupo: EventoPosicionado[] = [];
  let fimDoGrupo = -1;

  const fecharGrupo = () => {
    const total = pistasUsadas(grupo);
    for (const evento of grupo) evento.pistas = total;
    grupo = [];
    fimDoGrupo = -1;
  };

  for (const evento of eventos) {
    const inicio = evento.linha;
    const fim = evento.linha + evento.linhas;

    if (grupo.length > 0 && inicio >= fimDoGrupo) fecharGrupo();

    // Primeira pista em que nenhum evento do grupo ainda está no ar.
    const ocupadas = new Set(
      grupo.filter((e) => e.linha + e.linhas > inicio).map((e) => e.pista)
    );
    let pista = 0;
    while (ocupadas.has(pista)) pista += 1;

    evento.pista = pista;
    grupo.push(evento);
    fimDoGrupo = Math.max(fimDoGrupo, fim);
  }

  if (grupo.length > 0) fecharGrupo();
}

export function gradeDeTempo(entrada: {
  dias: string[];
  horarios: HorarioSerializado[];
  agendamentos: AgendamentoComCliente[];
  agora: Date;
  // Só na vista de dia da equipe: uma coluna por profissional (o dia é
  // o primeiro de `dias`), com os agendamentos e bloqueios de cada um.
  profissionais?: { id: string; nome: string }[];
  bloqueios?: BloqueioSerializado[];
  // O expediente de cada profissional, por data. A coluna de um
  // profissional usa o dele; a coluna única (quem trabalha sozinho, ou o
  // profissional vendo a própria agenda) usa o único que vier. Dia sem
  // expediente segue só o horário da casa, como antes.
  expediente?: Record<string, ExpedienteDoProfissional[]>;
  // O nome de cada um, pro bloqueio que vai pro cabeçalho do dia.
  nomes?: Record<string, string>;
  // Quem está marcado no filtro: o bloqueio de quem ficou de fora não
  // vai pro cabeçalho. Sem filtro, todos.
  filtro?: string[];
  // Quando quem chama já sabe que a agenda é de uma pessoa só (o filtro
  // nela, o profissional logado, a barbearia de uma pessoa): a coluna é
  // dela mesmo antes do expediente chegar, e o bloqueio nasce no corpo
  // em vez de passar pelo cabeçalho.
  soDe?: string;
}): GradeDeTempo {
  const { dias, horarios, agendamentos, agora, profissionais, bloqueios = [], expediente, nomes, filtro, soDe } = entrada;
  const janelas = dias
    .flatMap((data) => expediente?.[data] ?? [])
    .flatMap((e) => (e.janela ? [e.janela] : []));

  // Só o que pertence aos dias mostrados: quem chama pode ter buscado um
  // intervalo maior (o mês busca a grade inteira).
  const doPeriodo = agendamentos.filter(
    (a) => dias.includes(a.data) && a.status !== "cancelado"
  );

  const aberturas = dias.map((d) => horarioDe(d, horarios)).filter(aberto);

  // A janela cobre o horário de funcionamento E todo agendamento que
  // exista. Agendamento fora do horário acontece: PATCH /horarios não
  // valida contra os já marcados, e deixá-lo fora da janela o tornaria
  // invisível — a pior falha possível nesta tela.
  // E o expediente do dia: uma data especial pode abrir antes ou fechar
  // depois do horário da semana.
  const inicios = [
    ...aberturas.map((h) => emMinutos(h.horaAbertura)),
    ...janelas.map((j) => emMinutos(j.abre)),
    ...doPeriodo.map((a) => emMinutos(a.horaInicio)),
  ];
  const fins = [
    ...aberturas.map((h) => emMinutos(h.horaFechamento)),
    ...janelas.map((j) => emMinutos(j.fecha)),
    ...doPeriodo.map((a) => emMinutos(a.horaFim)),
  ];

  const minutoInicial = inicios.length ? Math.min(...inicios) : 0;
  const minutoFinal = fins.length ? Math.max(...fins) : 0;
  const totalLinhas = Math.max(
    0,
    (minutoFinal - minutoInicial) / MINUTOS_POR_LINHA
  );

  const linhaDe = (minuto: number) =>
    (minuto - minutoInicial) / MINUTOS_POR_LINHA + 1;

  const fimDaJanela = minutoInicial + totalLinhas * MINUTOS_POR_LINHA;

  // Os bloqueios de um profissional que tocam o dia, na grade: dia
  // inteiro cobre a coluna; faixa de horas é recortada na janela.
  function bloqueiosNaColuna(data: string, barbeiroId: string): {
    posicionados: BloqueioPosicionado[];
    bloqueiaMinuto: (minuto: number) => boolean;
  } {
    const doDia = bloqueios.filter(
      (b) => b.barbeiroId === barbeiroId && b.dataInicio <= data && data <= b.dataFim
    );
    const posicionados: BloqueioPosicionado[] = [];
    for (const bloqueio of doDia) {
      const rotulo = bloqueio.motivo ?? "Bloqueado";
      if (!bloqueio.horaInicio || !bloqueio.horaFim) {
        posicionados.push({ id: bloqueio.id, linha: 1, linhas: totalLinhas, rotulo });
        continue;
      }
      const inicio = Math.max(emMinutos(bloqueio.horaInicio), minutoInicial);
      const fim = Math.min(emMinutos(bloqueio.horaFim), fimDaJanela);
      if (fim > inicio) {
        posicionados.push({
          id: bloqueio.id,
          linha: linhaDe(inicio),
          linhas: (fim - inicio) / MINUTOS_POR_LINHA,
          rotulo,
        });
      }
    }
    const bloqueiaMinuto = (minuto: number) =>
      doDia.some(
        (b) =>
          !b.horaInicio ||
          !b.horaFim ||
          (emMinutos(b.horaInicio) <= minuto && minuto < emMinutos(b.horaFim))
      );
    return { posicionados, bloqueiaMinuto };
  }

  // Os bloqueios do dia de quem está no filtro, pro cabeçalho: dia
  // inteiro antes, depois pela hora.
  function bloqueiosDoCabecalho(data: string): BloqueioDoDia[] {
    return bloqueios
      .filter((b) => b.dataInicio <= data && data <= b.dataFim)
      .filter((b) => !filtro || filtro.includes(b.barbeiroId))
      .sort((um, outro) => (um.horaInicio ?? "").localeCompare(outro.horaInicio ?? "") || (um.motivo ?? "").localeCompare(outro.motivo ?? ""))
      .map((b) => {
        const nome = nomes?.[b.barbeiroId];
        return {
          id: b.id,
          motivo: b.motivo ?? "Bloqueado",
          ...(nome ? { quem: nome.split(" ")[0] } : {}),
          quando: b.horaInicio && b.horaFim ? `${b.horaInicio} – ${b.horaFim}` : "Dia inteiro",
        };
      });
  }

  // Na equipe, cada coluna é um profissional no mesmo dia; sozinho, cada
  // coluna é um dia com todos os agendamentos.
  const alvos = profissionais
    ? profissionais.map((p) => ({ chave: p.id, data: dias[0], rotulo: p.nome, barbeiroId: p.id }))
    : dias.map((data) => ({ chave: data, data, rotulo: undefined, barbeiroId: undefined }));

  const colunas: ColunaDeDia[] = alvos.map(({ chave, data, rotulo, barbeiroId }) => {
    const horario = horarioDe(data, horarios);
    const doDia = doPeriodo
      .filter((a) => a.data === data && (!barbeiroId || a.barbeiro.id === barbeiroId))
      .sort((um, outro) => um.horaInicio.localeCompare(outro.horaInicio));
    // Quem conta nesta coluna: o profissional dela; ou, na coluna do dia
    // (semana, ou quem trabalha sozinho), todo mundo que a API mandou.
    const expedienteDoDia = expediente?.[data];
    const daColuna = !expedienteDoDia
      ? []
      : barbeiroId
        ? expedienteDoDia.filter((e) => e.id === barbeiroId)
        : expedienteDoDia;
    // A coluna de um profissional só (quem trabalha sozinho) é dele: os
    // bloqueios dele entram nela como entram nas colunas da equipe.
    const donoDaColuna =
      barbeiroId ?? (daColuna.length === 1 ? daColuna[0].id : daColuna.length === 0 ? soDe : undefined);
    const { posicionados, bloqueiaMinuto } = donoDaColuna
      ? bloqueiosNaColuna(data, donoDaColuna)
      : { posicionados: [], bloqueiaMinuto: () => false };

    const eventos: EventoPosicionado[] = doDia.map((agendamento) => {
      const inicio = emMinutos(agendamento.horaInicio);
      const fim = emMinutos(agendamento.horaFim);
      return {
        agendamento,
        linha: linhaDe(inicio),
        linhas: (fim - inicio) / MINUTOS_POR_LINHA,
        pista: 0,
        pistas: 1,
      };
    });

    distribuirEmPistas(eventos);

    // O expediente de quem está trabalhando no dia, em minutos. Quem está
    // de folga (janela null) não conta.
    const turnos = daColuna.flatMap((e) =>
      e.janela
        ? [
            {
              id: e.id,
              // A folga de horas dele, que o tira da conta como a pausa.
              bloqueado: e.id === donoDaColuna ? bloqueiaMinuto : bloqueiosNaColuna(data, e.id).bloqueiaMinuto,
              abre: emMinutos(e.janela.abre),
              fecha: emMinutos(e.janela.fecha),
              pausas: e.pausas.map((p) => ({ inicio: emMinutos(p.inicio), fim: emMinutos(p.fim) })),
            },
          ]
        : []
    );
    const noTurno = (minuto: number) => turnos.filter((t) => t.abre <= minuto && minuto < t.fecha);
    const foraDasPausas = (t: (typeof turnos)[number], minuto: number) =>
      !t.pausas.some((p) => p.inicio <= minuto && minuto < p.fim);
    // Alguém atende neste minuto: está no turno e fora das pausas.
    const atendeAlguem = (minuto: number) => noTurno(minuto).some((t) => foraDasPausas(t, minuto));

    // A janela em que se oferece horário: do primeiro que abre ao último
    // que fecha, quando a API mandou o expediente; senão, o horário da
    // casa no dia da semana.
    const janelaDaColuna =
      daColuna.length > 0
        ? turnos.length > 0
          ? { abre: Math.min(...turnos.map((t) => t.abre)), fecha: Math.max(...turnos.map((t) => t.fecha)) }
          : null
        : aberto(horario)
          ? { abre: emMinutos(horario.horaAbertura), fecha: emMinutos(horario.horaFechamento) }
          : null;
    // Quem pode receber cliente neste minuto: no turno, fora das pausas,
    // sem folga e sem agendamento dele ali. O agendamento de um não tira
    // o horário do outro.
    const podemAtender = (minuto: number) =>
      noTurno(minuto)
        .filter((t) => foraDasPausas(t, minuto))
        .filter((t) => !t.bloqueado(minuto))
        .filter(
          (t) =>
            !doDia.some(
              (a) =>
                a.barbeiro.id === t.id &&
                emMinutos(a.horaInicio) <= minuto &&
                minuto < emMinutos(a.horaFim)
            )
        )
        .map((t) => t.id);
    // Só a coluna que junta a equipe leva a lista: na de um profissional,
    // ele já é o profissional.
    const juntaAEquipe = !barbeiroId && daColuna.length > 1;

    // O que fica sombreado é onde ninguém atende, linha a linha: "Pausa"
    // quando quem está no turno parou; "Fechado" quando ninguém está no
    // turno (antes de abrir, depois de fechar, o vão entre dois turnos).
    // Sem expediente, nada.
    const fechadas: FaixaFechada[] = [];
    if (turnos.length > 0) {
      for (let minuto = minutoInicial; minuto < fimDaJanela; minuto += MINUTOS_POR_LINHA) {
        if (atendeAlguem(minuto)) continue;
        const rotulo: FaixaFechada["rotulo"] = noTurno(minuto).length > 0 ? "Pausa" : "Fechado";
        const anterior = fechadas.at(-1);
        if (anterior && anterior.rotulo === rotulo && anterior.linha + anterior.linhas === linhaDe(minuto)) {
          anterior.linhas += 1;
        } else {
          fechadas.push({ linha: linhaDe(minuto), linhas: 1, rotulo });
        }
      }
    }

    const livres: FaixaLivre[] = [];
    if (janelaDaColuna) {
      const { abre, fecha } = janelaDaColuna;

      for (let minuto = abre; minuto < fecha; minuto += PASSO_LIVRE) {
        // Com expediente, livre é ter alguém que possa atender. Sem ele
        // (a ocupação falhou), a regra de antes: ocupado é qualquer
        // minuto entre início e fim, não só o início — é exatamente o que
        // a grade antiga errava, e por isso oferecia 09:15 como livre em
        // cima de um corte das 09:00 às 10:00.
        const quem = turnos.length > 0 ? podemAtender(minuto) : [];
        if (turnos.length > 0) {
          if (quem.length === 0) continue;
        } else {
          const ocupado = doDia.some(
            (a) =>
              emMinutos(a.horaInicio) <= minuto && minuto < emMinutos(a.horaFim)
          );
          if (ocupado || bloqueiaMinuto(minuto)) continue;
        }

        const hora = emHora(minuto);
        livres.push({
          hora,
          linha: linhaDe(minuto),
          linhas: PASSO_LIVRE / MINUTOS_POR_LINHA,
          passada: horaJaPassou(data, hora, agora),
          ...(juntaAEquipe ? { profissionais: quem } : {}),
        });
      }
    }

    return {
      chave,
      data,
      rotulo,
      barbeiroId,
      fechado: janelaDaColuna === null,
      eventos,
      livres,
      bloqueios: posicionados,
      // A coluna do dia (sem `barbeiroId`) sem dono junta mais de uma
      // pessoa, ou não sabe quem (a ocupação falhou): o bloqueio sobe.
      bloqueiosDoDia: barbeiroId || donoDaColuna ? [] : bloqueiosDoCabecalho(data),
      fechadas,
    };
  });

  const hoje = hojeIso(agora);
  const minutoAgora = agora.getHours() * 60 + agora.getMinutes();
  const mostrandoHoje = dias.includes(hoje);
  const dentroDaJanela =
    minutoAgora >= minutoInicial && minutoAgora < minutoFinal;

  // O agora é a única posição desta grade que não cai em múltiplo de 5
  // — e a exceção ao "nenhum cálculo aqui arredonda" do topo. A linha
  // vai para baixo até o múltiplo de 5 anterior, e o resto do minuto vira
  // `fracao`. Passar a linha fracionária (13.4) direto ao grid-row a
  // invalida, e a régua aparece depois do fechamento.
  const passados = minutoAgora - minutoInicial;
  const resto = passados % MINUTOS_POR_LINHA;

  return {
    minutoInicial,
    minutoFinal,
    totalLinhas,
    colunas,
    agora:
      mostrandoHoje && dentroDaJanela
        ? {
            data: hoje,
            linha: linhaDe(minutoAgora - resto),
            fracao: resto / MINUTOS_POR_LINHA,
          }
        : null,
  };
}

export interface CelulaDoMes {
  data: string;
  doMes: boolean; // false nas células de preenchimento das bordas
  fechado: boolean;
  agendamentos: AgendamentoComCliente[];
}

function somarDias(data: string, dias: number): string {
  const d = new Date(`${data}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// Semanas completas de domingo a sábado, com datas REAIS nas bordas.
//
// Diferente de `diasDoMes` (src/formato/datas.ts), que devolve null antes
// do dia 1 e serve o Calendario do fluxo do cliente: aqui a borda mostra
// agendamentos dos meses vizinhos, e um buraco os esconderia. Não troque
// uma pela outra.
export function gradeDoMes(entrada: {
  mes: string; // "YYYY-MM"
  horarios: HorarioSerializado[];
  agendamentos: AgendamentoComCliente[];
}): CelulaDoMes[] {
  const { mes, horarios, agendamentos } = entrada;
  const [ano, numero] = mes.split("-").map(Number);

  const primeiroDoMes = `${mes}-01`;
  const diasNoMes = new Date(Date.UTC(ano, numero, 0)).getUTCDate();
  const ultimoDoMes = `${mes}-${String(diasNoMes).padStart(2, "0")}`;

  const inicio = somarDias(primeiroDoMes, -diaDaSemanaDe(primeiroDoMes));
  const fim = somarDias(ultimoDoMes, 6 - diaDaSemanaDe(ultimoDoMes));

  const validos = agendamentos.filter((a) => a.status !== "cancelado");

  const celulas: CelulaDoMes[] = [];
  for (let data = inicio; data <= fim; data = somarDias(data, 1)) {
    celulas.push({
      data,
      doMes: data >= primeiroDoMes && data <= ultimoDoMes,
      fechado: !aberto(horarioDe(data, horarios)),
      agendamentos: validos
        .filter((a) => a.data === data)
        .sort((um, outro) => um.horaInicio.localeCompare(outro.horaInicio)),
    });
  }

  return celulas;
}

// Domingo a sábado, como a grade do design system e como o Calendario
// do fluxo do cliente.
export function diasDaSemana(data: string): string[] {
  const referencia = new Date(`${data}T00:00:00Z`);
  const domingo = new Date(referencia);
  domingo.setUTCDate(referencia.getUTCDate() - referencia.getUTCDay());

  return Array.from({ length: 7 }, (_, indice) => {
    const dia = new Date(domingo);
    dia.setUTCDate(domingo.getUTCDate() + indice);
    return dia.toISOString().slice(0, 10);
  });
}
