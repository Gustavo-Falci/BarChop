import { db } from "@barchop/database";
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
import { agoraNaBarbearia } from "./horas";
import { obrigatoria } from "./relacao";

// Os relatórios de dinheiro (PRD relatorios, marco 1, plano
// relatorios-dinheiro): o faturamento de um período e o histórico do
// caixa. A soma é `somarFaturamento` e o acerto é `contarOAcerto`, os
// mesmos do caixa do dia: o período é a soma dos caixas dos seus dias.
// `somente` = o profissional logado, recortado como no caixa do dia.

// As datas em texto (AAAA-MM-DD), como o Prisma 8 lê e grava `@db.Date`.
export interface PeriodoDoRelatorio {
  de: string;
  ate: string;
}

// O schema da rota já garante o formato; aqui, data que existe, fim
// depois do começo e no máximo 366 dias.
export function periodoDoRelatorio(de: string, ate: string): PeriodoDoRelatorio {
  if (!periodoValido(de, ate)) {
    throw new ErroDeNegocio("período inválido: o fim vem depois do começo, em até 366 dias", "periodo_invalido");
  }
  return { de, ate };
}

// Os índices (barbearia_id, data) de `pagamento` e `recebimento_do_plano`
// servem as duas consultas.
function pagamentosDoPeriodo(barbeariaId: string, { de, ate }: PeriodoDoRelatorio) {
  return (
    db.orm.public.Pagamento.where({ barbeariaId })
      .where((p) => p.data.gte(de))
      .where((p) => p.data.lte(ate))
      // Na ordem de cada dia, como o caixa: o acerto aberto sai igual.
      .orderBy([(p) => p.data.asc(), (p) => p.agendamento.horaInicio.asc(), (p) => p.id.asc()])
      .select(
        "data",
        "forma",
        "atendenteId",
        "recebidoPorId",
        "servicosCentavos",
        "descontoCentavos",
        "gorjetaCentavos"
      )
      .include("partes", (partes) => partes.select("beneficiarioId", "motivo", "valorCentavos"))
      .all()
  );
}

async function mensalidadesDoPeriodo(barbeariaId: string, { de, ate }: PeriodoDoRelatorio) {
  const lidas = await db.orm.public.RecebimentoDoPlano.where({ barbeariaId })
    .where((r) => r.data.gte(de))
    .where((r) => r.data.lte(ate))
    .orderBy([(r) => r.data.asc(), (r) => r.registradoEm.asc(), (r) => r.id.asc()])
    .select("data", "forma", "recebidoPorId", "valorCentavos", "casaCentavos")
    .include("assinatura", (assinatura) =>
      assinatura.select("id").include("plano", (plano) => plano.select("vendedorId"))
    )
    .all();
  return lidas.map((m) => ({ ...m, assinatura: { plano: obrigatoria(obrigatoria(m.assinatura).plano) } }));
}

type PagamentoLido = Awaited<ReturnType<typeof pagamentosDoPeriodo>>[number];
type MensalidadeLida = Awaited<ReturnType<typeof mensalidadesDoPeriodo>>[number];

function membrosDaCasa(barbeariaId: string) {
  return db.orm.public.Barbeiro.where({ barbeariaId }).select("id", "nome").all();
}

// Os agendamentos do período, de todos ou de um profissional só.
function agendamentosDoPeriodo(barbeariaId: string, { de, ate }: PeriodoDoRelatorio, somente?: string) {
  const daCasa = db.orm.public.Agendamento.where({ barbeariaId })
    .where((a) => a.data.gte(de))
    .where((a) => a.data.lte(ate));
  return somente === undefined ? daCasa : daCasa.where({ barbeiroId: somente });
}

async function lerOPeriodo(barbeariaId: string, periodo: PeriodoDoRelatorio) {
  const [pagamentos, mensalidades, membros] = await Promise.all([
    pagamentosDoPeriodo(barbeariaId, periodo),
    mensalidadesDoPeriodo(barbeariaId, periodo),
    membrosDaCasa(barbeariaId),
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

export async function faturamentoDoPeriodo(params: {
  barbeariaId: string;
  periodo: PeriodoDoRelatorio;
  somente?: string;
}): Promise<FaturamentoDoPeriodo> {
  const { barbeariaId, periodo, somente } = params;
  const { pagamentos, mensalidades, membro } = await lerOPeriodo(barbeariaId, periodo);
  const faturamento = somarFaturamento(pagamentos.map(paraORelatorio), mensalidades.map(mensalidadeNoRelatorio), somente);
  return {
    de: periodo.de,
    ate: periodo.ate,
    ...faturamento,
    pessoas: faturamento.pessoas.map((l) => ({ ...l, pessoa: l.pessoa === null ? null : membro(l.pessoa) })),
  };
}

function porDia<T extends { data: string }>(itens: readonly T[]): Map<string, T[]> {
  const dias = new Map<string, T[]>();
  for (const item of itens) {
    const doDia = dias.get(item.data);
    if (doDia) doDia.push(item);
    else dias.set(item.data, [item]);
  }
  return dias;
}

// Cada dia com movimento ou fechado, do mais recente. Fechado: a foto
// gravada ao fechar; aberto: a conta de agora, como no caixa do dia. O
// profissional não recebe os dias em que não entra.
export async function historicoDoCaixa(params: {
  barbeariaId: string;
  periodo: PeriodoDoRelatorio;
  somente?: string;
}): Promise<HistoricoDoCaixa> {
  const { barbeariaId, periodo, somente } = params;
  const [{ pagamentos, mensalidades, membro }, fechamentos] = await Promise.all([
    lerOPeriodo(barbeariaId, periodo),
    db.orm.public.FechamentoDoDia.where({ barbeariaId })
      .where((f) => f.data.gte(periodo.de))
      .where((f) => f.data.lte(periodo.ate))
      .select("data", "fechadoEm", "acerto")
      .include("fechadoPor", (membro) => membro.select("id", "nome"))
      .all(),
  ]);
  const pagamentosPorDia = porDia(pagamentos);
  const mensalidadesPorDia = porDia(mensalidades);
  const fechamentoPorDia = new Map(fechamentos.map((f) => [f.data, f]));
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
      fechamento: fechamento ? { fechadoEm: fechamento.fechadoEm.toISOString(), fechadoPor: obrigatoria(fechamento.fechadoPor) } : null,
      acerto,
    });
  }
  return { de: periodo.de, ate: periodo.ate, dias };
}

// ---------------------------------------------------------------------
// Marco 2 (plano relatorios-agenda-e-clientes): atendimentos e faltas,
// clientes novos × recorrentes e quem sumiu. As contas são as da
// `@barchop/formato`; aqui só a leitura. `hoje` = a data da barbearia.

// Por quem atendeu: o profissional lê só os agendamentos dele (decisão 5).
// O índice (barbearia_id, data) de `agendamento` serve a consulta.
export async function atendimentosDoPeriodo(params: {
  barbeariaId: string;
  periodo: PeriodoDoRelatorio;
  hoje: string;
  somente?: string;
}): Promise<AtendimentosDoPeriodo> {
  const { barbeariaId, periodo, hoje, somente } = params;
  const [agendamentos, membros] = await Promise.all([
    agendamentosDoPeriodo(barbeariaId, periodo, somente)
      .orderBy([(a) => a.data.asc(), (a) => a.horaInicio.asc(), (a) => a.id.asc()])
      .select("barbeiroId", "data", "status")
      .all(),
    membrosDaCasa(barbeariaId),
  ]);
  const nomes = new Map(membros.map((m) => [m.id, m.nome]));
  const conta = contarAtendimentos(
    agendamentos.map((a) => ({ profissional: a.barbeiroId, data: a.data, status: a.status })),
    hoje,
    somente
  );
  return {
    de: periodo.de,
    ate: periodo.ate,
    ...conta,
    pessoas: conta.pessoas.map((l) => ({ ...l, pessoa: { id: l.pessoa, nome: nomes.get(l.pessoa) ?? "" } })),
  };
}

// Visita = atendimento concluído. O profissional vê só os clientes de que
// é dono no caixa (decisão 1); cliente sem dono, só o dono da barbearia.
export async function clientesDoPeriodo(params: {
  barbeariaId: string;
  periodo: PeriodoDoRelatorio;
  hoje: string;
  somente?: string;
}): Promise<ClientesDoPeriodo> {
  const { barbeariaId, periodo, hoje, somente } = params;
  const daCasa = db.orm.public.Agendamento.where({ barbeariaId });
  const doCliente =
    somente === undefined ? daCasa : daCasa.where((a) => a.cliente.some({ profissionalId: somente }));
  const concluidos = doCliente.where({ status: "concluido" });
  const [visitas, noPeriodo, futuros] = await Promise.all([
    concluidos.groupBy("clienteId").aggregate((conta) => ({
      primeira: conta.min("data"),
      ultima: conta.max("data"),
      quantas: conta.count(),
    })),
    concluidos
      .where((a) => a.data.gte(periodo.de))
      .where((a) => a.data.lte(periodo.ate))
      .groupBy("clienteId")
      .aggregate((conta) => ({ quantas: conta.count() })),
    doCliente
      .where((a) => a.status.in(["pendente", "confirmado"]))
      .where((a) => a.data.gte(hoje))
      .select("clienteId")
      .distinct("clienteId")
      .all(),
  ]);
  const cadastros = await db.orm.public.Cliente.where({ barbeariaId })
    .where((c) => c.id.in(visitas.map((v) => v.clienteId)))
    .select("id", "nome", "telefone")
    .all();

  const cadastro = new Map(cadastros.map((c) => [c.id, c]));
  const quantasNoPeriodo = new Map(noPeriodo.map((v) => [v.clienteId, v.quantas]));
  const comFuturo = new Set(futuros.map((f) => f.clienteId));
  const clientes: ClienteDoRelatorio[] = visitas.flatMap((v) => {
    const c = cadastro.get(v.clienteId);
    if (!c || !v.primeira || !v.ultima) return [];
    return [
      {
        id: c.id,
        nome: c.nome,
        telefone: c.telefone,
        primeiraVisita: v.primeira,
        ultimaVisita: v.ultima,
        visitas: v.quantas,
        visitasNoPeriodo: quantasNoPeriodo.get(c.id) ?? 0,
        temFuturo: comFuturo.has(c.id),
      },
    ];
  });

  const { de, ate } = periodo;
  return { de, ate, ...contarClientes(clientes, { de, ate }), ...quemSumiu(clientes, hoje) };
}

// ---------------------------------------------------------------------
// Marco 3 (plano relatorios-completos): comparação, serviços e planos.
// Só no Completo (`relatoriosCompletos`, conferido na rota).

type ParamsDoRelatorio = { barbeariaId: string; periodo: PeriodoDoRelatorio; hoje: string; somente?: string };

// Os números do topo de um período, com as contas dos marcos 1 e 2: o
// mesmo faturamento, os mesmos atendimentos e os mesmos clientes novos.
async function resumoDoPeriodo(params: ParamsDoRelatorio): Promise<ResumoDoPeriodo> {
  const [faturamento, atendimentos, clientes] = await Promise.all([
    faturamentoDoPeriodo(params),
    atendimentosDoPeriodo(params),
    clientesDoPeriodo(params),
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
export async function comparacaoDoPeriodo(params: ParamsDoRelatorio): Promise<ComparacaoDoPeriodo> {
  const antes = periodoAnterior(params.periodo.de, params.periodo.ate);
  const [atual, anterior] = await Promise.all([
    resumoDoPeriodo(params),
    resumoDoPeriodo({ ...params, periodo: antes }),
  ]);
  return { atual, anterior };
}

// Os serviços dos atendimentos concluídos, pelo preço no agendamento
// (decisão 4). Pelo plano = há um uso do plano daquele serviço no
// pagamento; cada uso marca um serviço só.
export async function servicosDoPeriodo(params: ParamsDoRelatorio): Promise<ServicosDoPeriodo> {
  const { barbeariaId, periodo, somente } = params;
  const [agendamentos, cadastro] = await Promise.all([
    agendamentosDoPeriodo(barbeariaId, periodo, somente)
      .where({ status: "concluido" })
      .select("barbeiroId")
      .include("servicos", (servicos) => servicos.select("servicoId", "precoNoMomento"))
      .include("pagamento", (pagamento) =>
        pagamento.select("id").include("usosDoPlano", (usos) => usos.select("servicoId"))
      )
      .all(),
    db.orm.public.Servico.where({ barbeariaId }).select("id", "nome").all(),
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
        precoCentavos: s.precoNoMomento.times(100).toNumber(),
        peloPlano: uso >= 0,
      };
    });
  });
  const conta = somarServicos(itens);
  return {
    de: periodo.de,
    ate: periodo.ate,
    ...conta,
    servicos: conta.servicos.map((l) => ({ ...l, servico: { id: l.servico, nome: nomes.get(l.servico) ?? "" } })),
  };
}

// Os planos e o que aconteceu com eles (decisão 5). Criação e
// cancelamento contam no dia da barbearia.
export async function planosDoPeriodo(params: ParamsDoRelatorio): Promise<PlanosDoPeriodo> {
  const { barbeariaId, periodo, somente } = params;
  const [planos, assinaturas, recebimentos, usos] = await Promise.all([
    db.orm.public.PlanoDeAssinatura.where({ barbeariaId })
      .orderBy([(p) => p.ordem.asc(), (p) => p.criadoEm.asc(), (p) => p.id.asc()])
      .select("id", "nome", "ativo")
      .include("vendedor", (vendedor) => vendedor.select("id", "nome"))
      .all(),
    db.orm.public.AssinaturaDoCliente.where({ barbeariaId })
      .select("planoId", "situacao", "criadoEm", "canceladaEm")
      .all(),
    db.orm.public.RecebimentoDoPlano.where({ barbeariaId })
      .where((r) => r.data.gte(periodo.de))
      .where((r) => r.data.lte(periodo.ate))
      .select("data", "valorCentavos")
      .include("assinatura", (assinatura) => assinatura.select("planoId"))
      .all(),
    db.orm.public.UsoDoPlano.where((u) => u.assinatura.some({ barbeariaId }))
      .where((u) => u.data.gte(periodo.de))
      .where((u) => u.data.lte(periodo.ate))
      .select("data")
      .include("assinatura", (assinatura) => assinatura.select("planoId"))
      .all(),
  ]);
  const diaDe = (instante: Date) => agoraNaBarbearia(instante).data;
  const { de, ate } = periodo;
  const conta = resumirPlanos(
    planos.map((p) => ({ id: p.id, vendedor: p.vendedor?.id ?? null, ativo: p.ativo })),
    assinaturas.map((a) => ({
      plano: a.planoId,
      situacao: a.situacao as SituacaoDoAssinante,
      criadaEm: diaDe(a.criadoEm),
      canceladaEm: a.canceladaEm ? diaDe(a.canceladaEm) : null,
    })),
    recebimentos.map((r) => ({ plano: obrigatoria(r.assinatura).planoId, data: r.data, valorCentavos: r.valorCentavos })),
    usos.map((u) => ({ plano: obrigatoria(u.assinatura).planoId, data: u.data })),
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
