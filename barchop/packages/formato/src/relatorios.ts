import type { MotivoDaParte, MotivoDoPlano, Parte } from "./caixa";
import { FORMAS_DA_MENSALIDADE, type FormaDaMensalidade, type FormaDoCaixa } from "./planos-do-cliente";

// Os relatórios (PRD `relatorios`, marco 1, plano `relatorios-dinheiro`):
// o período que a tela escolhe e a soma do faturamento. A soma usa os
// mesmos campos do caixa do dia (total = serviços − desconto + gorjeta,
// mais as mensalidades), então o faturamento de um período é a soma dos
// caixas dos seus dias (ADR-0007: a conta mora aqui, e a API e a tela
// não refazem). Datas em "YYYY-MM-DD"; dinheiro em centavos inteiros.

export const ATALHOS_DO_PERIODO = ["hoje", "semana", "mes", "mesPassado"] as const;
export type AtalhoDoPeriodo = (typeof ATALHOS_DO_PERIODO)[number];

// Um ano bissexto inteiro cabe; mais que isso pesa na consulta e não é
// pergunta que a tela faça.
export const MAX_DIAS_DO_PERIODO = 366;

export interface Periodo {
  de: string;
  ate: string;
}

const UM_DIA_MS = 24 * 60 * 60 * 1000;

// Meio-dia em UTC: somar dias nunca cai no dia vizinho.
function paraDate(data: string): Date | null {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  if (!partes) return null;
  const [ano, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
  const date = new Date(Date.UTC(ano, mes - 1, dia, 12));
  if (date.getUTCFullYear() !== ano || date.getUTCMonth() !== mes - 1 || date.getUTCDate() !== dia) return null;
  return date;
}

function paraData(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function exigirData(data: string): Date {
  const date = paraDate(data);
  if (!date) throw new RangeError(`a data ${data} não existe`);
  return date;
}

// Semana de segunda a domingo (decisão do dono, 18/12/2026).
export function periodoDoAtalho(atalho: AtalhoDoPeriodo, hoje: string): Periodo {
  const dia = exigirData(hoje);
  const ano = dia.getUTCFullYear();
  const mes = dia.getUTCMonth();
  switch (atalho) {
    case "hoje":
      return { de: hoje, ate: hoje };
    case "semana": {
      const desdeSegunda = (dia.getUTCDay() + 6) % 7;
      const segunda = new Date(dia.getTime() - desdeSegunda * UM_DIA_MS);
      return { de: paraData(segunda), ate: paraData(new Date(segunda.getTime() + 6 * UM_DIA_MS)) };
    }
    case "mes":
      return doMes(ano, mes);
    case "mesPassado":
      return doMes(ano, mes - 1);
  }
}

// `Date.UTC` normaliza o mês −1 pro dezembro do ano anterior, e o dia 0
// do mês seguinte é o último deste.
function doMes(ano: number, mes: number): Periodo {
  return {
    de: paraData(new Date(Date.UTC(ano, mes, 1, 12))),
    ate: paraData(new Date(Date.UTC(ano, mes + 1, 0, 12))),
  };
}

// Com as duas pontas: de 01 a 31 são 31 dias.
export function diasDoPeriodo(de: string, ate: string): number {
  return Math.round((exigirData(ate).getTime() - exigirData(de).getTime()) / UM_DIA_MS) + 1;
}

export function periodoValido(de: string, ate: string): boolean {
  if (!paraDate(de) || !paraDate(ate)) return false;
  const dias = diasDoPeriodo(de, ate);
  return dias >= 1 && dias <= MAX_DIAS_DO_PERIODO;
}

// O pagamento de um atendimento, com as partes congeladas (`null` = a casa).
export interface PagamentoDoRelatorio {
  forma: FormaDoCaixa;
  atendente: string;
  recebidoPor: string;
  servicosCentavos: number;
  descontoCentavos: number;
  gorjetaCentavos: number;
  partes: readonly Parte<MotivoDaParte | MotivoDoPlano>[];
}

// Uma mensalidade recebida. `vendedor` nulo = plano da casa;
// `recebidoPor` nulo = caiu na conta da casa.
export interface MensalidadeDoRelatorio {
  forma: FormaDaMensalidade;
  recebidoPor: string | null;
  vendedor: string | null;
  valorCentavos: number;
  casaCentavos: number;
}

export interface LinhaDoFaturamento {
  // `null` = a casa.
  pessoa: string | null;
  atendimentos: number;
  // O que os clientes pagaram nos atendimentos dele (com gorjeta).
  atendeuCentavos: number;
  gorjetaCentavos: number;
  // O que a divisão deu a ele: atendimento, cliente, gorjeta, fixo do
  // plano e mensalidade dos planos dele.
  cabeCentavos: number;
}

export interface Faturamento {
  totalCentavos: number;
  // Na ordem de FORMAS_DA_MENSALIDADE, como os totais do caixa.
  porForma: { forma: FormaDaMensalidade; quantidade: number; valorCentavos: number }[];
  atendimentos: number;
  descontoCentavos: number;
  gorjetaCentavos: number;
  mensalidades: { quantidade: number; valorCentavos: number };
  // Na ordem em que cada um aparece; a casa por último.
  pessoas: LinhaDoFaturamento[];
}

function totalDoPagamento(p: PagamentoDoRelatorio): number {
  return p.servicosCentavos - p.descontoCentavos + p.gorjetaCentavos;
}

function partesDaMensalidade(m: MensalidadeDoRelatorio): Parte<MotivoDaParte | MotivoDoPlano>[] {
  return [
    { beneficiario: m.vendedor, motivo: "mensalidade" as const, valorCentavos: m.valorCentavos - m.casaCentavos },
    { beneficiario: null, motivo: "casa" as const, valorCentavos: m.casaCentavos },
  ].filter((parte) => parte.valorCentavos > 0);
}

// `somente` = o profissional logado. Como no caixa do dia: os totais
// somam os pagamentos em que ele entra (atendeu, recebeu ou leva parte) e
// as mensalidades que recebeu ou dos planos dele; das pessoas, só a linha
// dele. Os atendimentos são os que ele fez.
export function somarFaturamento(
  todosOsPagamentos: readonly PagamentoDoRelatorio[],
  todasAsMensalidades: readonly MensalidadeDoRelatorio[],
  somente?: string
): Faturamento {
  const entra = (p: PagamentoDoRelatorio) =>
    p.atendente === somente || p.recebidoPor === somente || p.partes.some((parte) => parte.beneficiario === somente);
  const dele = (m: MensalidadeDoRelatorio) => m.recebidoPor === somente || m.vendedor === somente;
  const pagamentos = somente === undefined ? todosOsPagamentos : todosOsPagamentos.filter(entra);
  const mensalidades = somente === undefined ? todasAsMensalidades : todasAsMensalidades.filter(dele);

  const porForma = FORMAS_DA_MENSALIDADE.map((forma) => {
    const daForma = pagamentos.filter((p) => p.forma === forma);
    const mensalidadesDaForma = mensalidades.filter((m) => m.forma === forma);
    return {
      forma,
      quantidade: daForma.length + mensalidadesDaForma.length,
      valorCentavos:
        daForma.reduce((soma, p) => soma + totalDoPagamento(p), 0) +
        mensalidadesDaForma.reduce((soma, m) => soma + m.valorCentavos, 0),
    };
  });

  const linhas = new Map<string | null, LinhaDoFaturamento>();
  const linha = (pessoa: string | null): LinhaDoFaturamento => {
    let atual = linhas.get(pessoa);
    if (!atual) {
      atual = { pessoa, atendimentos: 0, atendeuCentavos: 0, gorjetaCentavos: 0, cabeCentavos: 0 };
      linhas.set(pessoa, atual);
    }
    return atual;
  };
  const somarPartes = (partes: readonly Parte<MotivoDaParte | MotivoDoPlano>[]) => {
    for (const { beneficiario, valorCentavos } of partes) linha(beneficiario).cabeCentavos += valorCentavos;
  };
  for (const p of pagamentos) {
    const atendente = linha(p.atendente);
    atendente.atendimentos += 1;
    atendente.atendeuCentavos += totalDoPagamento(p);
    atendente.gorjetaCentavos += p.gorjetaCentavos;
    somarPartes(p.partes);
  }
  for (const m of mensalidades) somarPartes(partesDaMensalidade(m));

  const casa = linhas.get(null);
  linhas.delete(null);
  const todas = [...linhas.values(), ...(casa ? [casa] : [])];
  const pessoas = somente === undefined ? todas : todas.filter((l) => l.pessoa === somente);

  return {
    totalCentavos: porForma.reduce((soma, f) => soma + f.valorCentavos, 0),
    porForma,
    atendimentos: somente === undefined ? pagamentos.length : (pessoas[0]?.atendimentos ?? 0),
    descontoCentavos: pagamentos.reduce((soma, p) => soma + p.descontoCentavos, 0),
    gorjetaCentavos: pagamentos.reduce((soma, p) => soma + p.gorjetaCentavos, 0),
    mensalidades: {
      quantidade: mensalidades.length,
      valorCentavos: mensalidades.reduce((soma, m) => soma + m.valorCentavos, 0),
    },
    pessoas,
  };
}
