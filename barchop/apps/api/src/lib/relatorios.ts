import type { Prisma } from "@barchop/database";
import {
  contarAtendimentos,
  contarClientes,
  periodoAnterior,
  periodoValido,
  quemSumiu,
  resumirPlanos,
  somarFaturamento,
  somarServicos,
  type SituacaoDoAssinante,
  type ClienteDoRelatorio,
  type AcertoDoDia,
  type FormaDaMensalidade,
  type FormaDoCaixa,
  type MensalidadeDoRelatorio,
  type MotivoDaParte,
  type MotivoDoPlano,
  type PagamentoDoRelatorio,
} from "@barchop/formato";
import type {
  AtendimentosDoPeriodo,
  ClientesDoPeriodo,
  ComparacaoDoPeriodo,
  DiaDoHistorico,
  FaturamentoDoPeriodo,
  HistoricoDoCaixa,
  MembroDoCaixa,
  PlanosDoPeriodo,
  ResumoDoPeriodo,
  ServicosDoPeriodo,
} from "@barchop/types";
import { acertoNaTela, contarOAcerto } from "./caixa";
import { ErroDeNegocio } from "./erro-negocio";
import { agoraNaBarbearia, dataParaDate, dateParaData } from "./horas";

// Os relatórios de dinheiro (PRD relatorios, marco 1, plano
// relatorios-dinheiro): o faturamento de um período e o histórico do
// caixa. A soma é `somarFaturamento` e o acerto é `contarOAcerto`, os
// mesmos do caixa do dia: o período é a soma dos caixas dos seus dias.
// `somente` = o profissional logado, recortado como no caixa do dia.

export interface PeriodoDoRelatorio {
  de: Date;
  ate: Date;
}

// O schema da rota já garante o formato; aqui, data que existe, fim
// depois do começo e no máximo 366 dias.
export function periodoDoRelatorio(de: string, ate: string): PeriodoDoRelatorio {
  if (!periodoValido(de, ate)) {
    throw new ErroDeNegocio("período inválido: o fim vem depois do começo, em até 366 dias", "periodo_invalido");
  }
  return { de: dataParaDate(de), ate: dataParaDate(ate) };
}

const SELECT_PAGAMENTO = {
  data: true,
  forma: true,
  atendenteId: true,
  recebidoPorId: true,
  servicosCentavos: true,
  descontoCentavos: true,
  gorjetaCentavos: true,
  partes: { select: { beneficiarioId: true, motivo: true, valorCentavos: true } },
} as const;

const SELECT_MENSALIDADE = {
  data: true,
  forma: true,
  recebidoPorId: true,
  valorCentavos: true,
  casaCentavos: true,
  assinatura: { select: { plano: { select: { vendedorId: true } } } },
} as const;

type PagamentoLido = Prisma.PagamentoGetPayload<{ select: typeof SELECT_PAGAMENTO }>;
type MensalidadeLida = Prisma.RecebimentoDoPlanoGetPayload<{ select: typeof SELECT_MENSALIDADE }>;

// Os índices (barbearia_id, data) de `pagamento` e `recebimento_do_plano`
// servem as duas consultas.
async function lerOPeriodo(db: Prisma.TransactionClient, barbeariaId: string, periodo: PeriodoDoRelatorio) {
  const where = { barbeariaId, data: { gte: periodo.de, lte: periodo.ate } };
  const [pagamentos, mensalidades, membros] = await Promise.all([
    // Na ordem de cada dia, como o caixa: o acerto aberto sai igual.
    db.pagamento.findMany({
      where,
      select: SELECT_PAGAMENTO,
      orderBy: [{ data: "asc" }, { agendamento: { horaInicio: "asc" } }, { id: "asc" }],
    }),
    db.recebimentoDoPlano.findMany({
      where,
      select: SELECT_MENSALIDADE,
      orderBy: [{ data: "asc" }, { registradoEm: "asc" }, { id: "asc" }],
    }),
    db.barbeiro.findMany({ where: { barbeariaId }, select: { id: true, nome: true } }),
  ]);
  const nomes = new Map(membros.map((m) => [m.id, m.nome]));
  const membro = (id: string): MembroDoCaixa => ({ id, nome: nomes.get(id) ?? "" });
  return { pagamentos, mensalidades, membro };
}

function paraORelatorio(p: PagamentoLido): PagamentoDoRelatorio {
  return {
    forma: p.forma as FormaDoCaixa,
    atendente: p.atendenteId,
    recebidoPor: p.recebidoPorId,
    servicosCentavos: p.servicosCentavos,
    descontoCentavos: p.descontoCentavos,
    gorjetaCentavos: p.gorjetaCentavos,
    partes: p.partes.map((parte) => ({
      beneficiario: parte.beneficiarioId,
      motivo: parte.motivo as MotivoDaParte | MotivoDoPlano,
      valorCentavos: parte.valorCentavos,
    })),
  };
}

function mensalidadeNoRelatorio(m: MensalidadeLida): MensalidadeDoRelatorio {
  return {
    forma: m.forma as FormaDaMensalidade,
    recebidoPor: m.recebidoPorId,
    vendedor: m.assinatura.plano.vendedorId,
    valorCentavos: m.valorCentavos,
    casaCentavos: m.casaCentavos,
  };
}

export async function faturamentoDoPeriodo(
  db: Prisma.TransactionClient,
  params: { barbeariaId: string; periodo: PeriodoDoRelatorio; somente?: string }
): Promise<FaturamentoDoPeriodo> {
  const { barbeariaId, periodo, somente } = params;
  const { pagamentos, mensalidades, membro } = await lerOPeriodo(db, barbeariaId, periodo);
  const faturamento = somarFaturamento(pagamentos.map(paraORelatorio), mensalidades.map(mensalidadeNoRelatorio), somente);
  return {
    de: dateParaData(periodo.de),
    ate: dateParaData(periodo.ate),
    ...faturamento,
    pessoas: faturamento.pessoas.map((l) => ({ ...l, pessoa: l.pessoa === null ? null : membro(l.pessoa) })),
  };
}

function porDia<T extends { data: Date }>(itens: readonly T[]): Map<string, T[]> {
  const dias = new Map<string, T[]>();
  for (const item of itens) {
    const data = dateParaData(item.data);
    const doDia = dias.get(data);
    if (doDia) doDia.push(item);
    else dias.set(data, [item]);
  }
  return dias;
}

// Cada dia com movimento ou fechado, do mais recente. Fechado: a foto
// gravada ao fechar; aberto: a conta de agora, como no caixa do dia. O
// profissional não recebe os dias em que não entra.
export async function historicoDoCaixa(
  db: Prisma.TransactionClient,
  params: { barbeariaId: string; periodo: PeriodoDoRelatorio; somente?: string }
): Promise<HistoricoDoCaixa> {
  const { barbeariaId, periodo, somente } = params;
  const [{ pagamentos, mensalidades, membro }, fechamentos] = await Promise.all([
    lerOPeriodo(db, barbeariaId, periodo),
    db.fechamentoDoDia.findMany({
      where: { barbeariaId, data: { gte: periodo.de, lte: periodo.ate } },
      select: { data: true, fechadoEm: true, acerto: true, fechadoPor: { select: { id: true, nome: true } } },
    }),
  ]);
  const pagamentosPorDia = porDia(pagamentos);
  const mensalidadesPorDia = porDia(mensalidades);
  const fechamentoPorDia = new Map(fechamentos.map((f) => [dateParaData(f.data), f]));
  const datas = [...new Set([...pagamentosPorDia.keys(), ...mensalidadesPorDia.keys(), ...fechamentoPorDia.keys()])];
  datas.sort((a, b) => (a < b ? 1 : -1));

  const dias: DiaDoHistorico[] = [];
  for (const data of datas) {
    const doDia = pagamentosPorDia.get(data) ?? [];
    const mensalidadesDoDia = mensalidadesPorDia.get(data) ?? [];
    const fechamento = fechamentoPorDia.get(data);
    const entrou = somarFaturamento(
      doDia.map(paraORelatorio),
      mensalidadesDoDia.map(mensalidadeNoRelatorio),
      somente
    ).totalCentavos;
    const acerto = acertoNaTela(
      fechamento ? (fechamento.acerto as unknown as AcertoDoDia) : contarOAcerto(doDia, mensalidadesDoDia),
      membro,
      somente
    );
    if (somente && entrou === 0 && acerto.pessoas.length === 0 && acerto.repasses.length === 0) continue;
    dias.push({
      data,
      entrouCentavos: entrou,
      fechamento: fechamento ? { fechadoEm: fechamento.fechadoEm.toISOString(), fechadoPor: fechamento.fechadoPor } : null,
      acerto,
    });
  }
  return { de: dateParaData(periodo.de), ate: dateParaData(periodo.ate), dias };
}

// ---------------------------------------------------------------------
// Marco 2 (plano relatorios-agenda-e-clientes): atendimentos e faltas,
// clientes novos × recorrentes e quem sumiu. As contas são as da
// `@barchop/formato`; aqui só a leitura. `hoje` = a data da barbearia.

// Por quem atendeu: o profissional lê só os agendamentos dele (decisão 5).
// O índice (barbearia_id, data) de `agendamento` serve a consulta.
export async function atendimentosDoPeriodo(
  db: Prisma.TransactionClient,
  params: { barbeariaId: string; periodo: PeriodoDoRelatorio; hoje: string; somente?: string }
): Promise<AtendimentosDoPeriodo> {
  const { barbeariaId, periodo, hoje, somente } = params;
  const [agendamentos, membros] = await Promise.all([
    db.agendamento.findMany({
      where: {
        barbeariaId,
        data: { gte: periodo.de, lte: periodo.ate },
        ...(somente === undefined ? {} : { barbeiroId: somente }),
      },
      select: { barbeiroId: true, data: true, status: true },
      orderBy: [{ data: "asc" }, { horaInicio: "asc" }, { id: "asc" }],
    }),
    db.barbeiro.findMany({ where: { barbeariaId }, select: { id: true, nome: true } }),
  ]);
  const nomes = new Map(membros.map((m) => [m.id, m.nome]));
  const conta = contarAtendimentos(
    agendamentos.map((a) => ({ profissional: a.barbeiroId, data: dateParaData(a.data), status: a.status })),
    hoje,
    somente
  );
  return {
    de: dateParaData(periodo.de),
    ate: dateParaData(periodo.ate),
    ...conta,
    pessoas: conta.pessoas.map((l) => ({ ...l, pessoa: { id: l.pessoa, nome: nomes.get(l.pessoa) ?? "" } })),
  };
}

// Visita = atendimento concluído. O profissional vê só os clientes de que
// é dono no caixa (decisão 1); cliente sem dono, só o dono da barbearia.
export async function clientesDoPeriodo(
  db: Prisma.TransactionClient,
  params: { barbeariaId: string; periodo: PeriodoDoRelatorio; hoje: string; somente?: string }
): Promise<ClientesDoPeriodo> {
  const { barbeariaId, periodo, hoje, somente } = params;
  const doCliente = somente === undefined ? {} : { cliente: { profissionalId: somente } };
  const concluidos = { barbeariaId, status: "concluido" as const, ...doCliente };
  const [visitas, noPeriodo, futuros] = await Promise.all([
    db.agendamento.groupBy({
      by: ["clienteId"],
      where: concluidos,
      _min: { data: true },
      _max: { data: true },
      _count: { _all: true },
    }),
    db.agendamento.groupBy({
      by: ["clienteId"],
      where: { ...concluidos, data: { gte: periodo.de, lte: periodo.ate } },
      _count: { _all: true },
    }),
    db.agendamento.findMany({
      where: { barbeariaId, status: { in: ["pendente", "confirmado"] }, data: { gte: dataParaDate(hoje) }, ...doCliente },
      select: { clienteId: true },
      distinct: ["clienteId"],
    }),
  ]);
  const cadastros = await db.cliente.findMany({
    where: { barbeariaId, id: { in: visitas.map((v) => v.clienteId) } },
    select: { id: true, nome: true, telefone: true },
  });

  const cadastro = new Map(cadastros.map((c) => [c.id, c]));
  const quantasNoPeriodo = new Map(noPeriodo.map((v) => [v.clienteId, v._count._all]));
  const comFuturo = new Set(futuros.map((f) => f.clienteId));
  const clientes: ClienteDoRelatorio[] = visitas.flatMap((v) => {
    const c = cadastro.get(v.clienteId);
    if (!c || !v._min.data || !v._max.data) return [];
    return [
      {
        id: c.id,
        nome: c.nome,
        telefone: c.telefone,
        primeiraVisita: dateParaData(v._min.data),
        ultimaVisita: dateParaData(v._max.data),
        visitas: v._count._all,
        visitasNoPeriodo: quantasNoPeriodo.get(c.id) ?? 0,
        temFuturo: comFuturo.has(c.id),
      },
    ];
  });

  const de = dateParaData(periodo.de);
  const ate = dateParaData(periodo.ate);
  return { de, ate, ...contarClientes(clientes, { de, ate }), ...quemSumiu(clientes, hoje) };
}

// ---------------------------------------------------------------------
// Marco 3 (plano relatorios-completos): comparação, serviços e planos.
// Só no Completo (`relatoriosCompletos`, conferido na rota).

type ParamsDoRelatorio = { barbeariaId: string; periodo: PeriodoDoRelatorio; hoje: string; somente?: string };

// Os números do topo de um período, com as contas dos marcos 1 e 2: o
// mesmo faturamento, os mesmos atendimentos e os mesmos clientes novos.
async function resumoDoPeriodo(db: Prisma.TransactionClient, params: ParamsDoRelatorio): Promise<ResumoDoPeriodo> {
  const [faturamento, atendimentos, clientes] = await Promise.all([
    faturamentoDoPeriodo(db, params),
    atendimentosDoPeriodo(db, params),
    clientesDoPeriodo(db, params),
  ]);
  // Ticket médio (decisão 3): o que entrou nos atendimentos, sem as
  // mensalidades, ÷ atendimentos pagos. O profissional: a linha dele.
  const linha = params.somente === undefined ? null : faturamento.pessoas[0];
  const pagos = linha ? linha.atendimentos : faturamento.atendimentos;
  const dosAtendimentos = linha
    ? linha.atendeuCentavos
    : faturamento.totalCentavos - faturamento.mensalidades.valorCentavos;
  return {
    de: faturamento.de,
    ate: faturamento.ate,
    faturamentoCentavos: faturamento.totalCentavos,
    atendidos: atendimentos.atendidos,
    ticketMedioCentavos: pagos === 0 ? null : Math.round(dosAtendimentos / pagos),
    taxaDeFalta: atendimentos.taxaDeFalta,
    clientesNovos: clientes.novos,
  };
}

// Mês inteiro → o mês anterior; senão, os mesmos dias logo antes.
export async function comparacaoDoPeriodo(
  db: Prisma.TransactionClient,
  params: ParamsDoRelatorio
): Promise<ComparacaoDoPeriodo> {
  const antes = periodoAnterior(dateParaData(params.periodo.de), dateParaData(params.periodo.ate));
  const [atual, anterior] = await Promise.all([
    resumoDoPeriodo(db, params),
    resumoDoPeriodo(db, { ...params, periodo: { de: dataParaDate(antes.de), ate: dataParaDate(antes.ate) } }),
  ]);
  return { atual, anterior };
}

// Os serviços dos atendimentos concluídos, pelo preço no agendamento
// (decisão 4). Pelo plano = há um uso do plano daquele serviço no
// pagamento; cada uso marca um serviço só.
export async function servicosDoPeriodo(
  db: Prisma.TransactionClient,
  params: ParamsDoRelatorio
): Promise<ServicosDoPeriodo> {
  const { barbeariaId, periodo, somente } = params;
  const [agendamentos, cadastro] = await Promise.all([
    db.agendamento.findMany({
      where: {
        barbeariaId,
        status: "concluido",
        data: { gte: periodo.de, lte: periodo.ate },
        ...(somente === undefined ? {} : { barbeiroId: somente }),
      },
      select: {
        barbeiroId: true,
        servicos: { select: { servicoId: true, precoNoMomento: true } },
        pagamento: { select: { usosDoPlano: { select: { servicoId: true } } } },
      },
    }),
    db.servico.findMany({ where: { barbeariaId }, select: { id: true, nome: true } }),
  ]);
  const nomes = new Map(cadastro.map((s) => [s.id, s.nome]));
  const itens = agendamentos.flatMap((a) => {
    const usos = (a.pagamento?.usosDoPlano ?? []).map((u) => u.servicoId);
    return a.servicos.map((s) => {
      const uso = usos.indexOf(s.servicoId);
      if (uso >= 0) usos.splice(uso, 1);
      return {
        servico: s.servicoId,
        profissional: a.barbeiroId,
        // Decimal(10,2): em centavos, a conta é exata.
        precoCentavos: s.precoNoMomento.mul(100).toNumber(),
        peloPlano: uso >= 0,
      };
    });
  });
  const conta = somarServicos(itens);
  return {
    de: dateParaData(periodo.de),
    ate: dateParaData(periodo.ate),
    ...conta,
    servicos: conta.servicos.map((l) => ({ ...l, servico: { id: l.servico, nome: nomes.get(l.servico) ?? "" } })),
  };
}

// Os planos e o que aconteceu com eles (decisão 5). Criação e
// cancelamento contam no dia da barbearia.
export async function planosDoPeriodo(
  db: Prisma.TransactionClient,
  params: ParamsDoRelatorio
): Promise<PlanosDoPeriodo> {
  const { barbeariaId, periodo, somente } = params;
  const noPeriodo = { gte: periodo.de, lte: periodo.ate };
  const [planos, assinaturas, recebimentos, usos] = await Promise.all([
    db.planoDeAssinatura.findMany({
      where: { barbeariaId },
      select: { id: true, nome: true, ativo: true, vendedor: { select: { id: true, nome: true } } },
      orderBy: [{ ordem: "asc" }, { criadoEm: "asc" }, { id: "asc" }],
    }),
    db.assinaturaDoCliente.findMany({
      where: { barbeariaId },
      select: { planoId: true, situacao: true, criadoEm: true, canceladaEm: true },
    }),
    db.recebimentoDoPlano.findMany({
      where: { barbeariaId, data: noPeriodo },
      select: { data: true, valorCentavos: true, assinatura: { select: { planoId: true } } },
    }),
    db.usoDoPlano.findMany({
      where: { assinatura: { barbeariaId }, data: noPeriodo },
      select: { data: true, assinatura: { select: { planoId: true } } },
    }),
  ]);
  const diaDe = (instante: Date) => agoraNaBarbearia(instante).data;
  const de = dateParaData(periodo.de);
  const ate = dateParaData(periodo.ate);
  const conta = resumirPlanos(
    planos.map((p) => ({ id: p.id, vendedor: p.vendedor?.id ?? null, ativo: p.ativo })),
    assinaturas.map((a) => ({
      plano: a.planoId,
      situacao: a.situacao as SituacaoDoAssinante,
      criadaEm: diaDe(a.criadoEm),
      canceladaEm: a.canceladaEm ? diaDe(a.canceladaEm) : null,
    })),
    recebimentos.map((r) => ({ plano: r.assinatura.planoId, data: dateParaData(r.data), valorCentavos: r.valorCentavos })),
    usos.map((u) => ({ plano: u.assinatura.planoId, data: dateParaData(u.data) })),
    { de, ate },
    somente
  );
  const porId = new Map(planos.map((p) => [p.id, p]));
  return {
    de,
    ate,
    ...conta,
    planos: conta.planos.map((l) => {
      const plano = porId.get(l.plano)!;
      return { ...l, plano: { id: plano.id, nome: plano.nome }, vendedor: plano.vendedor };
    }),
  };
}
