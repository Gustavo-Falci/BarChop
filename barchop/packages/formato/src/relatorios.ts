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

// ---------------------------------------------------------------------
// Marco 2 (plano relatorios-agenda-e-clientes): atendimentos e faltas,
// clientes novos × recorrentes e quem sumiu. Decisões do dono, 18/12/2026.

export type StatusDoRelatorio = "pendente" | "confirmado" | "concluido" | "cancelado" | "no_show";

// Um agendamento do período. `profissional` = quem atendeu (decisão 5).
export interface AgendamentoDoRelatorio {
  profissional: string;
  data: string;
  status: StatusDoRelatorio;
}

export interface LinhaDosAtendimentos {
  pessoa: string;
  atendidos: number;
  faltas: number;
  cancelados: number;
  semMarcar: number;
  // Faltas ÷ (atendidos + faltas), de 0 a 1; null sem nenhum dos dois.
  taxaDeFalta: number | null;
}

export interface Atendimentos {
  atendidos: number;
  faltas: number;
  cancelados: number;
  semMarcar: number;
  taxaDeFalta: number | null;
  // Na ordem em que cada um aparece; só quem tem algo contado.
  pessoas: LinhaDosAtendimentos[];
}

// Cancelado fica fora: o horário foi devolvido (decisão 4).
function taxaDeFalta(atendidos: number, faltas: number): number | null {
  return atendidos + faltas === 0 ? null : faltas / (atendidos + faltas);
}

// Atendido = concluído (decisão 2). Dia que já passou ainda pendente ou
// confirmado é "sem marcar", nunca falta (decisão 3); hoje e o futuro
// ainda podem acontecer e não contam. `somente` = o profissional logado.
export function contarAtendimentos(
  agendamentos: readonly AgendamentoDoRelatorio[],
  hoje: string,
  somente?: string
): Atendimentos {
  const linhas = new Map<string, Omit<LinhaDosAtendimentos, "taxaDeFalta">>();
  for (const { profissional, data, status } of agendamentos) {
    if (somente !== undefined && profissional !== somente) continue;
    const campo =
      status === "concluido"
        ? "atendidos"
        : status === "no_show"
          ? "faltas"
          : status === "cancelado"
            ? "cancelados"
            : data < hoje
              ? "semMarcar"
              : null;
    if (campo === null) continue;
    let linha = linhas.get(profissional);
    if (!linha) {
      linha = { pessoa: profissional, atendidos: 0, faltas: 0, cancelados: 0, semMarcar: 0 };
      linhas.set(profissional, linha);
    }
    linha[campo] += 1;
  }

  const pessoas = [...linhas.values()].map((l) => ({ ...l, taxaDeFalta: taxaDeFalta(l.atendidos, l.faltas) }));
  const somar = (campo: "atendidos" | "faltas" | "cancelados" | "semMarcar") =>
    pessoas.reduce((soma, l) => soma + l[campo], 0);
  const atendidos = somar("atendidos");
  const faltas = somar("faltas");
  return {
    atendidos,
    faltas,
    cancelados: somar("cancelados"),
    semMarcar: somar("semMarcar"),
    taxaDeFalta: taxaDeFalta(atendidos, faltas),
    pessoas,
  };
}

// Um cliente com atendimento concluído na barbearia. Visitas = atendimentos
// concluídos; `temFuturo` = tem agendamento pendente ou confirmado de hoje
// em diante.
export interface ClienteDoRelatorio {
  id: string;
  nome: string;
  telefone: string;
  primeiraVisita: string;
  ultimaVisita: string;
  visitas: number;
  visitasNoPeriodo: number;
  temFuturo: boolean;
}

// Novo = a primeira visita na barbearia caiu no período; recorrente = já
// tinha vindo antes e voltou nele (decisão 6).
export function contarClientes(
  clientes: readonly ClienteDoRelatorio[],
  periodo: Periodo
): { novos: number; recorrentes: number } {
  const vieram = clientes.filter((c) => c.visitasNoPeriodo > 0);
  const novos = vieram.filter((c) => c.primeiraVisita >= periodo.de).length;
  return { novos, recorrentes: vieram.length - novos };
}

export const DIAS_PARA_SUMIR = 30;
export const MAX_QUE_SUMIRAM = 50;

export interface ClienteQueSumiu {
  id: string;
  nome: string;
  telefone: string;
  ultimaVisita: string;
  visitas: number;
}

const porNome = new Intl.Collator("pt-BR", { sensitivity: "base" });

// Mais de 30 dias desde a última visita e nada marcado (decisão 7), sem
// depender do período escolhido. Quem sumiu há menos tempo primeiro — é
// o mais fácil de trazer de volta —; no mesmo dia, pelo nome.
export function quemSumiu(
  clientes: readonly ClienteDoRelatorio[],
  hoje: string
): { sumiram: ClienteQueSumiu[]; maisSumiram: number } {
  const todos = clientes
    .filter((c) => !c.temFuturo && diasDoPeriodo(c.ultimaVisita, hoje) - 1 > DIAS_PARA_SUMIR)
    .sort((a, b) =>
      a.ultimaVisita === b.ultimaVisita
        ? porNome.compare(a.nome, b.nome)
        : a.ultimaVisita < b.ultimaVisita
          ? 1
          : -1
    )
    .map(({ id, nome, telefone, ultimaVisita, visitas }) => ({ id, nome, telefone, ultimaVisita, visitas }));
  return { sumiram: todos.slice(0, MAX_QUE_SUMIRAM), maisSumiram: Math.max(0, todos.length - MAX_QUE_SUMIRAM) };
}
