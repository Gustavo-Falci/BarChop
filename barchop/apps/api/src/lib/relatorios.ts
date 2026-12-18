import type { Prisma } from "@barchop/database";
import {
  periodoValido,
  somarFaturamento,
  type AcertoDoDia,
  type FormaDaMensalidade,
  type FormaDoCaixa,
  type MensalidadeDoRelatorio,
  type MotivoDaParte,
  type MotivoDoPlano,
  type PagamentoDoRelatorio,
} from "@barchop/formato";
import type { DiaDoHistorico, FaturamentoDoPeriodo, HistoricoDoCaixa, MembroDoCaixa } from "@barchop/types";
import { acertoNaTela, contarOAcerto } from "./caixa";
import { ErroDeNegocio } from "./erro-negocio";
import { dataParaDate, dateParaData } from "./horas";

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
