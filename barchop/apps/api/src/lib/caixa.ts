import type { Prisma } from "@barchop/database";
import {
  FORMAS_DA_MENSALIDADE,
  MOTIVOS_DA_PARTE,
  MOTIVOS_DO_PLANO,
  acertoDoDia,
  dividirPagamento,
  parteDoPlano,
  type AcertoDoDia,
  type FormaDaMensalidade,
  type FormaDoCaixa,
  type MeioDoOnline,
} from "@barchop/formato";
import type {
  CaixaDoDia,
  DivisaoDoDinheiro,
  MembroDoCaixa,
  MotivoDaParteDoPagamento,
  PagamentoDoAgendamento,
  PendenciaDoCaixa,
  SalvarDivisao,
} from "@barchop/types";
import { ErroHttp } from "./erro-http";
import { ErroDeNegocio } from "./erro-negocio";
import { dataParaDate, dateParaData, dateParaHora } from "./horas";
import { conferirOPlano, type PeloPlano } from "./planos-do-cliente";

// O caixa do dia (Onda 2, marco 2, plano caixa-do-dia): gravar o
// pagamento de um atendimento com a divisão congelada e garantir que o
// dia não foi fechado. A conta é `dividirPagamento` (@barchop/formato);
// aqui só se lê o que ela precisa e se grava o que ela devolve.

const MEMBRO = { select: { id: true, nome: true } } as const;

export const INCLUDE_PAGAMENTO = {
  atendente: MEMBRO,
  donoDoCliente: MEMBRO,
  recebidoPor: MEMBRO,
  registradoPor: MEMBRO,
  partes: { include: { beneficiario: MEMBRO } },
  assinatura: { select: { id: true, plano: { select: { id: true, nome: true } } } },
  usosDoPlano: { select: { servico: MEMBRO }, orderBy: { id: "asc" } },
} as const;

type PagamentoComTudo = Prisma.PagamentoGetPayload<{ include: typeof INCLUDE_PAGAMENTO }>;

// As partes na ordem da conta (atendimento, cliente, casa, gorjeta, e o
// fixo do plano por último), e não na do banco, que não garante nenhuma.
const ORDEM_DAS_PARTES: readonly string[] = [...MOTIVOS_DA_PARTE, ...MOTIVOS_DO_PLANO];
function naOrdemDaConta<T extends { motivo: string }>(partes: readonly T[]): T[] {
  const ordem = (motivo: string) => ORDEM_DAS_PARTES.indexOf(motivo);
  return [...partes].sort((a, b) => ordem(a.motivo) - ordem(b.motivo));
}

export function serializarPagamento(pagamento: PagamentoComTudo): PagamentoDoAgendamento {
  const partes = naOrdemDaConta(pagamento.partes);
  return {
    id: pagamento.id,
    agendamentoId: pagamento.agendamentoId,
    data: dateParaData(pagamento.data),
    forma: pagamento.forma as FormaDoCaixa,
    servicosCentavos: pagamento.servicosCentavos,
    descontoCentavos: pagamento.descontoCentavos,
    gorjetaCentavos: pagamento.gorjetaCentavos,
    totalCentavos: pagamento.servicosCentavos - pagamento.descontoCentavos + pagamento.gorjetaCentavos,
    atendente: pagamento.atendente,
    donoDoCliente: pagamento.donoDoCliente,
    recebidoPor: pagamento.recebidoPor,
    registradoPor: pagamento.registradoPor,
    registradoEm: pagamento.registradoEm.toISOString(),
    partes: partes.map((parte) => ({
      beneficiario: parte.beneficiario,
      motivo: parte.motivo as MotivoDaParteDoPagamento,
      valorCentavos: parte.valorCentavos,
    })),
    assinatura: pagamento.assinatura,
    servicosPeloPlano: pagamento.usosDoPlano.map((uso) => uso.servico),
  };
}

export async function diaEstaFechado(db: Prisma.TransactionClient, barbeariaId: string, data: Date): Promise<boolean> {
  const fechamento = await db.fechamentoDoDia.findUnique({
    where: { barbeariaId_data: { barbeariaId, data } },
    select: { id: true },
  });
  return fechamento !== null;
}

// Antes de mexer em pagamento: o dia do caixa tem de estar aberto. Trava
// a linha da barbearia, a mesma que o fechar do dia vai travar (PR 4) —
// sem isso, um pagamento registrado enquanto o dono fecha entraria
// depois da foto do acerto.
export async function garantirDiaAberto(
  tx: Prisma.TransactionClient,
  barbeariaId: string,
  data: Date
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM barbearia WHERE id = ${barbeariaId}::uuid FOR NO KEY UPDATE`;
  if (await diaEstaFechado(tx, barbeariaId, data)) {
    throw new ErroHttp(409, "dia_fechado", "o caixa deste dia está fechado: o dono precisa reabrir");
  }
}

export interface DadosDoPagamento {
  forma: FormaDoCaixa;
  assinaturaId?: string;
  servicosCentavos?: number;
  descontoCentavos?: number;
  gorjetaCentavos?: number;
  recebidoPorId?: string;
}

// Registra (ou refaz) o pagamento de um atendimento que quem pede já
// enxerga. Conclui o atendimento e, se o cliente ainda não é de
// ninguém, passa ele para quem atendeu. Editar refaz as partes com as
// regras de agora (decisão 2 do plano).
//
// Pelo plano (marco 3): com `assinaturaId`, o plano cobre o que der
// (`conferirOPlano`) e só o resto entra em `servicosCentavos`. Refazer
// com a mesma assinatura não confere de novo — o ciclo pode ter
// renovado, ou a assinatura sido cancelada, e o atendimento continua
// tendo sido pelo plano: ficam os mesmos usos, e o fixo é o de agora.
export async function registrarPagamento(
  tx: Prisma.TransactionClient,
  params: { barbeariaId: string; agendamentoId: string; registradoPorId: string; dados: DadosDoPagamento }
): Promise<PagamentoComTudo> {
  const { barbeariaId, agendamentoId, registradoPorId, dados } = params;
  const agendamento = await tx.agendamento.findUniqueOrThrow({
    where: { id: agendamentoId },
    select: {
      data: true,
      status: true,
      barbeiroId: true,
      cliente: { select: { id: true, profissionalId: true } },
      servicos: { select: { servicoId: true, precoNoMomento: true }, orderBy: { id: "asc" } },
    },
  });
  await garantirDiaAberto(tx, barbeariaId, agendamento.data);

  const atendente = agendamento.barbeiroId;
  if (dados.forma === "plano" && dados.assinaturaId === undefined) {
    throw new ErroDeNegocio("pelo plano, só com a assinatura do cliente", "forma_invalida");
  }
  let peloPlano: PeloPlano | null = null;
  if (dados.assinaturaId !== undefined) {
    const anterior = await tx.pagamento.findUnique({
      where: { agendamentoId },
      select: {
        id: true,
        assinaturaId: true,
        usosDoPlano: { select: { servicoId: true } },
        assinatura: { select: { plano: { select: { fixoPorAtendimentoCentavos: true } } } },
      },
    });
    peloPlano =
      anterior?.assinatura && anterior.assinaturaId === dados.assinaturaId
        ? {
            cobertos: anterior.usosDoPlano.map((uso) => uso.servicoId),
            fixoCentavos: anterior.assinatura.plano.fixoPorAtendimentoCentavos,
          }
        : await conferirOPlano(tx, {
            barbeariaId,
            assinaturaId: dados.assinaturaId,
            agendamento: {
              clienteId: agendamento.cliente.id,
              atendenteId: atendente,
              data: agendamento.data,
              servicoIds: agendamento.servicos.map((s) => s.servicoId),
            },
            pagamentoId: anterior?.id ?? null,
          });
  }

  // O que o plano cobriu sai da soma, uma linha por uso.
  const aCobrar = [...agendamento.servicos];
  for (const servicoId of peloPlano?.cobertos ?? []) {
    const linha = aCobrar.findIndex((s) => s.servicoId === servicoId);
    if (linha >= 0) aCobrar.splice(linha, 1);
  }
  // `precoNoMomento` é Decimal(10,2): em centavos, a conta é exata.
  const somaDosServicos = aCobrar.reduce((soma, s) => soma + s.precoNoMomento.mul(100).toNumber(), 0);
  const servicosCentavos = dados.servicosCentavos ?? somaDosServicos;
  const descontoCentavos = dados.descontoCentavos ?? 0;
  const gorjetaCentavos = dados.gorjetaCentavos ?? 0;
  if (descontoCentavos > servicosCentavos) {
    throw new ErroDeNegocio("o desconto passa do valor dos serviços", "valor_invalido");
  }
  // `plano` só quando nada foi cobrado (o CHECK `pagamento_pelo_plano`);
  // com dinheiro, a forma é a do dinheiro. Recusar, e não trocar sozinho:
  // a tela mostra a forma que vai gravar.
  const nadaCobrado = servicosCentavos === 0 && gorjetaCentavos === 0;
  if (dados.forma === "plano" && !nadaCobrado) {
    throw new ErroDeNegocio("com valor a cobrar, a forma é a do dinheiro", "forma_invalida");
  }
  if (dados.forma !== "plano" && peloPlano && nadaCobrado) {
    throw new ErroDeNegocio("nada a cobrar: a forma é pelo plano", "forma_invalida");
  }

  const recebidoPorId = dados.recebidoPorId ?? atendente;
  if (dados.recebidoPorId !== undefined) {
    const membro = await tx.barbeiro.findFirst({
      where: { id: dados.recebidoPorId, barbeariaId, ativo: true },
      select: { id: true },
    });
    if (!membro) throw new ErroDeNegocio("quem recebeu não é um membro ativo da equipe", "membro_invalido");
  }

  // O cliente "é de" quem o atendeu primeiro (decisão 3 do plano). O
  // `profissionalId: null` no where não deixa sobrescrever uma troca que
  // o dono tenha feito nesse meio-tempo.
  let donoDoClienteId = agendamento.cliente.profissionalId;
  if (donoDoClienteId === null) {
    await tx.cliente.updateMany({
      where: { id: agendamento.cliente.id, profissionalId: null },
      data: { profissionalId: atendente },
    });
    donoDoClienteId = atendente;
  }

  const membros = await tx.barbeiro.findMany({
    where: { barbeariaId },
    select: { id: true, ativo: true, parteDaCasa: true },
  });
  const matriz = await tx.regraDeDivisao.findMany({
    where: { barbeariaId, atendenteId: atendente },
    select: { donoDoClienteId: true, atendenteId: true, percentual: true },
  });
  const partes = [
    ...dividirPagamento(
      { atendente, donoDoCliente: donoDoClienteId, servicosCentavos, descontoCentavos, gorjetaCentavos },
      {
        ativos: membros.filter((m) => m.ativo).map((m) => m.id),
        parteDaCasa: Object.fromEntries(membros.map((m) => [m.id, m.parteDaCasa])),
        matriz: matriz.map((r) => ({ donoDoCliente: r.donoDoClienteId, atendente: r.atendenteId, percentual: r.percentual })),
      }
    ),
    // O fixo do plano da casa, sobre o atendimento, não sobre o avulso.
    ...(peloPlano ? parteDoPlano({ atendente, fixoCentavos: peloPlano.fixoCentavos }) : []),
  ].map((parte) => ({ beneficiarioId: parte.beneficiario, motivo: parte.motivo, valorCentavos: parte.valorCentavos }));
  const usos = (peloPlano?.cobertos ?? []).map((servicoId) => ({
    assinaturaId: dados.assinaturaId as string,
    servicoId,
    data: agendamento.data,
  }));

  const campos = {
    data: agendamento.data,
    atendenteId: atendente,
    donoDoClienteId,
    recebidoPorId,
    forma: dados.forma,
    servicosCentavos,
    descontoCentavos,
    gorjetaCentavos,
    registradoPorId,
    registradoEm: new Date(),
    assinaturaId: peloPlano ? (dados.assinaturaId as string) : null,
  };
  const pagamento = await tx.pagamento.upsert({
    where: { agendamentoId },
    create: { barbeariaId, agendamentoId, ...campos, partes: { create: partes }, usosDoPlano: { create: usos } },
    update: {
      ...campos,
      partes: { deleteMany: {}, create: partes },
      usosDoPlano: { deleteMany: {}, create: usos },
    },
    include: INCLUDE_PAGAMENTO,
  });

  // Registrar o pagamento conclui o atendimento (decisão 6 do plano).
  if (agendamento.status !== "concluido") {
    await tx.agendamento.update({ where: { id: agendamentoId }, data: { status: "concluido" } });
  }
  return pagamento;
}

// O PATCH de status, antes de tirar o atendimento do `concluido`: o
// pagamento dele sai junto, e com o dia fechado nada muda (409). O
// `agendamento` é o where de quem pede — o profissional não chega ao
// pagamento do colega nem pra saber que o dia está fechado.
export async function soltarPagamento(
  tx: Prisma.TransactionClient,
  agendamento: Prisma.AgendamentoWhereInput
): Promise<void> {
  const pagamento = await tx.pagamento.findFirst({
    where: { agendamento },
    select: { id: true, barbeariaId: true, data: true },
  });
  if (!pagamento) return;
  await garantirDiaAberto(tx, pagamento.barbeariaId, pagamento.data);
  await tx.pagamento.delete({ where: { id: pagamento.id } });
}

// A data do caixa vem da tela, como na ocupação: a API não decide que
// dia é hoje. "2026-02-30" passa no pattern e morre aqui.
export function diaDoCaixa(data: string): Date {
  try {
    return dataParaDate(data);
  } catch {
    throw new ErroDeNegocio(`a data ${data} não existe`, "data_invalida");
  }
}

const INCLUDE_PAGAMENTO_DO_CAIXA = {
  ...INCLUDE_PAGAMENTO,
  agendamento: { select: { horaInicio: true, cliente: { select: { id: true, nome: true } } } },
} as const;

type PagamentoDoDia = Prisma.PagamentoGetPayload<{ include: typeof INCLUDE_PAGAMENTO_DO_CAIXA }>;

// Na ordem do dia; no mesmo horário (dois profissionais), por id, pra a
// ordem — e com ela o acerto — não mudar de uma leitura pra outra.
function pagamentosDoDia(db: Prisma.TransactionClient, barbeariaId: string, data: Date): Promise<PagamentoDoDia[]> {
  return db.pagamento.findMany({
    where: { barbeariaId, data },
    include: INCLUDE_PAGAMENTO_DO_CAIXA,
    orderBy: [{ agendamento: { horaInicio: "asc" } }, { id: "asc" }],
  });
}

const INCLUDE_MENSALIDADE = {
  recebidoPor: MEMBRO,
  assinatura: {
    select: {
      id: true,
      cliente: { select: { id: true, nome: true } },
      plano: { select: { id: true, nome: true, vendedorId: true, vendedor: MEMBRO } },
    },
  },
} as const;

type MensalidadeDoDia = Prisma.RecebimentoDoPlanoGetPayload<{ include: typeof INCLUDE_MENSALIDADE }>;

// As mensalidades que o caixa do dia recebeu ("recebi" no balcão, PR 5
// do plano planos-de-assinatura, e as pagas online, PR 10a), na ordem em
// que entraram.
function mensalidadesDoDia(db: Prisma.TransactionClient, barbeariaId: string, data: Date): Promise<MensalidadeDoDia[]> {
  return db.recebimentoDoPlano.findMany({
    where: { barbeariaId, data },
    include: INCLUDE_MENSALIDADE,
    orderBy: [{ registradoEm: "asc" }, { id: "asc" }],
  });
}

// O acerto do dia: os pagamentos, depois as mensalidades. O caixa
// aberto e a foto do fechamento contam com esta mesma função.
//
// O fixo do plano da casa (parte `plano`) não passou pela mão de quem
// recebeu: é a casa pagando quem atendeu, do dinheiro dela. No acerto,
// vira um pagamento à parte, recebido por ninguém (`null` = a casa).
//
// A mensalidade divide com o que foi congelado no "recebi" — não com a
// parte da casa de hoje, que pode ter mudado: a casa leva a parte dela,
// e quem vende o resto (no plano da casa, a casa leva tudo). A online
// foi recebida pelo dono da conta: a casa (`null`) no plano da casa.
//
// Os tipos pedem só o que a conta lê: os relatórios (lib/relatorios.ts)
// contam com uma consulta mais enxuta.
export interface PagamentoParaOAcerto {
  recebidoPorId: string;
  partes: readonly { beneficiarioId: string | null; motivo: string; valorCentavos: number }[];
}

export interface MensalidadeParaOAcerto {
  recebidoPorId: string | null;
  valorCentavos: number;
  casaCentavos: number;
  assinatura: { plano: { vendedorId: string | null } };
}

export function contarOAcerto(
  pagamentos: readonly PagamentoParaOAcerto[],
  mensalidades: readonly MensalidadeParaOAcerto[]
): AcertoDoDia {
  const dosPagamentos = pagamentos.flatMap((pagamento) => {
    const partes = naOrdemDaConta(pagamento.partes).map((parte) => ({
      beneficiario: parte.beneficiarioId,
      motivo: parte.motivo as MotivoDaParteDoPagamento,
      valorCentavos: parte.valorCentavos,
    }));
    const doPlano = partes.filter((parte) => parte.motivo === "plano");
    return [
      { recebidoPor: pagamento.recebidoPorId, partes: partes.filter((parte) => parte.motivo !== "plano") },
      ...(doPlano.length > 0 ? [{ recebidoPor: null, partes: doPlano }] : []),
    ];
  });
  const dasMensalidades = mensalidades.map((mensalidade) => ({
    recebidoPor: mensalidade.recebidoPorId,
    partes: [
      {
        beneficiario: mensalidade.assinatura.plano.vendedorId,
        motivo: "mensalidade" as const,
        valorCentavos: mensalidade.valorCentavos - mensalidade.casaCentavos,
      },
      { beneficiario: null, motivo: "casa" as const, valorCentavos: mensalidade.casaCentavos },
    ].filter((parte) => parte.valorCentavos > 0),
  }));
  return acertoDoDia([...dosPagamentos, ...dasMensalidades]);
}

// O acerto com os nomes, recortado pro profissional (`somente`): a linha
// dele e os repasses em que entra. O caixa do dia e o histórico dos
// relatórios mostram com esta mesma função.
export function acertoNaTela(
  acerto: AcertoDoDia,
  membro: (id: string) => MembroDoCaixa,
  somente?: string
): CaixaDoDia["acerto"] {
  const pessoas = somente ? acerto.pessoas.filter((l) => l.pessoa === somente) : acerto.pessoas;
  const repasses = somente ? acerto.repasses.filter((r) => r.de === somente || r.para === somente) : acerto.repasses;
  return {
    pessoas: pessoas.map((l) => ({ ...l, pessoa: l.pessoa === null ? null : membro(l.pessoa) })),
    repasses: repasses.map((r) => ({
      de: r.de === null ? null : membro(r.de),
      para: r.para === null ? null : membro(r.para),
      valorCentavos: r.valorCentavos,
    })),
  };
}

// O caixa de um dia. `somente` = o profissional logado: ele vê os
// pagamentos em que entra (atendeu, recebeu ou leva parte), as
// mensalidades que recebeu ou dos planos dele, a linha dele no acerto,
// os repasses dele e as pendências da agenda dele. O acerto
// é contado com o dia inteiro e só depois recortado — o saldo dele
// depende do que os outros receberam por ele.
export async function caixaDoDia(
  db: Prisma.TransactionClient,
  params: { barbeariaId: string; data: Date; somente?: string }
): Promise<CaixaDoDia> {
  const { barbeariaId, data, somente } = params;
  const fechamento = await db.fechamentoDoDia.findUnique({
    where: { barbeariaId_data: { barbeariaId, data } },
    include: { fechadoPor: MEMBRO },
  });
  const todos = await pagamentosDoDia(db, barbeariaId, data);
  const todasAsMensalidades = await mensalidadesDoDia(db, barbeariaId, data);
  // Dia fechado: vale a foto gravada ao fechar, não uma conta nova.
  const acerto = fechamento
    ? (fechamento.acerto as unknown as AcertoDoDia)
    : contarOAcerto(todos, todasAsMensalidades);

  const pendentes = await db.agendamento.findMany({
    where: {
      barbeariaId,
      data,
      ...(somente ? { barbeiroId: somente } : {}),
      OR: [{ status: { in: ["pendente", "confirmado"] } }, { status: "concluido", pagamento: { is: null } }],
    },
    select: {
      id: true,
      horaInicio: true,
      status: true,
      cliente: { select: { id: true, nome: true } },
      barbeiro: MEMBRO,
    },
    orderBy: [{ horaInicio: "asc" }, { id: "asc" }],
  });

  const membros = await db.barbeiro.findMany({ where: { barbeariaId }, select: { id: true, nome: true } });
  const nomes = new Map(membros.map((m) => [m.id, m.nome]));
  const membro = (id: string): MembroDoCaixa => ({ id, nome: nomes.get(id) ?? "" });

  const entra = (p: PagamentoDoDia) =>
    p.atendenteId === somente || p.recebidoPorId === somente || p.partes.some((parte) => parte.beneficiarioId === somente);
  const pagamentos = somente ? todos.filter(entra) : todos;
  const dele = (m: MensalidadeDoDia) => m.recebidoPorId === somente || m.assinatura.plano.vendedorId === somente;
  const mensalidades = somente ? todasAsMensalidades.filter(dele) : todasAsMensalidades;

  // A mensalidade é dinheiro que entrou: entra nos totais, ou o total do
  // dia não bate com o que cada um segura. A online, numa linha à parte:
  // caiu na conta de quem vende, e não na mão de ninguém.
  const porForma = FORMAS_DA_MENSALIDADE.map((forma) => {
    const daForma = pagamentos.filter((p) => p.forma === forma);
    const mensalidadesDaForma = mensalidades.filter((m) => m.forma === forma);
    return {
      forma,
      quantidade: daForma.length + mensalidadesDaForma.length,
      valorCentavos:
        daForma.reduce((soma, p) => soma + p.servicosCentavos - p.descontoCentavos + p.gorjetaCentavos, 0) +
        mensalidadesDaForma.reduce((soma, m) => soma + m.valorCentavos, 0),
    };
  });

  return {
    data: dateParaData(data),
    fechamento: fechamento
      ? { fechadoEm: fechamento.fechadoEm.toISOString(), fechadoPor: fechamento.fechadoPor }
      : null,
    pagamentos: pagamentos.map((p) => ({
      ...serializarPagamento(p),
      horaInicio: dateParaHora(p.agendamento.horaInicio),
      cliente: p.agendamento.cliente,
    })),
    mensalidades: mensalidades.map((m) => ({
      id: m.id,
      assinaturaId: m.assinatura.id,
      data: dateParaData(m.data),
      registradoEm: m.registradoEm.toISOString(),
      forma: m.forma as FormaDaMensalidade,
      meio: m.meio as MeioDoOnline | null,
      valorCentavos: m.valorCentavos,
      casaCentavos: m.casaCentavos,
      recebidoPor: m.recebidoPor,
      cliente: m.assinatura.cliente,
      plano: {
        id: m.assinatura.plano.id,
        nome: m.assinatura.plano.nome,
        daCasa: m.assinatura.plano.vendedorId === null,
        vendedor: m.assinatura.plano.vendedor,
      },
    })),
    totais: { totalCentavos: porForma.reduce((soma, f) => soma + f.valorCentavos, 0), porForma },
    acerto: acertoNaTela(acerto, membro, somente),
    pendencias: pendentes.map((a) => ({
      agendamentoId: a.id,
      horaInicio: dateParaHora(a.horaInicio),
      status: a.status as PendenciaDoCaixa["status"],
      cliente: a.cliente,
      barbeiro: a.barbeiro,
    })),
  };
}

// Fechar o dia (só o dono): grava a foto do acerto, com as mensalidades.
// A trava da barbearia em garantirDiaAberto deixa o fechar, os pagamentos
// e os "recebi" em fila — nada entra depois da foto. Dia já fechado é 409.
export async function fecharODia(
  tx: Prisma.TransactionClient,
  params: { barbeariaId: string; data: Date; fechadoPorId: string }
): Promise<void> {
  const { barbeariaId, data, fechadoPorId } = params;
  await garantirDiaAberto(tx, barbeariaId, data);
  const acerto = contarOAcerto(
    await pagamentosDoDia(tx, barbeariaId, data),
    await mensalidadesDoDia(tx, barbeariaId, data)
  );
  await tx.fechamentoDoDia.create({
    data: { barbeariaId, data, fechadoPorId, acerto: acerto as unknown as Prisma.InputJsonObject },
  });
}

// Quem entra na divisão do dinheiro: membro ativo que atende (dono ou
// profissional). A recepção não atende; quem saiu não leva parte
// (dividirPagamento já ignora o dono do cliente inativo).
function membrosDaDivisao(db: Prisma.TransactionClient, barbeariaId: string) {
  return db.barbeiro.findMany({
    where: { barbeariaId, ativo: true, atende: true, papel: { in: ["dono", "profissional"] } },
    orderBy: [{ criadoEm: "asc" }, { id: "asc" }],
    select: { id: true, nome: true, parteDaCasa: true },
  });
}

// O cliente só "é de" quem entra na divisão (PATCH /clientes/:id).
export async function garantirMembroDaDivisao(
  db: Prisma.TransactionClient,
  barbeariaId: string,
  membroId: string
): Promise<void> {
  if (!(await membrosDaDivisao(db, barbeariaId)).some((m) => m.id === membroId)) {
    throw new ErroDeNegocio("o profissional não é um membro ativo que atende", "membro_invalido");
  }
}

export async function divisaoDaBarbearia(db: Prisma.TransactionClient, barbeariaId: string): Promise<DivisaoDoDinheiro> {
  const membros = await membrosDaDivisao(db, barbeariaId);
  const posicao = new Map(membros.map((m, i) => [m.id, i]));
  // Só os pares entre quem está na divisão: a regra de quem saiu fica
  // guardada, mas não aparece.
  const linhas = await db.regraDeDivisao.findMany({
    where: { barbeariaId, donoDoClienteId: { in: [...posicao.keys()] }, atendenteId: { in: [...posicao.keys()] } },
    select: { donoDoClienteId: true, atendenteId: true, percentual: true },
  });
  const ordem = (r: (typeof linhas)[number]) =>
    (posicao.get(r.donoDoClienteId) ?? 0) * membros.length + (posicao.get(r.atendenteId) ?? 0);
  return { membros, matriz: [...linhas].sort((a, b) => ordem(a) - ordem(b)) };
}

// Grava a divisão que o dono montou. A matriz substitui a dos pares
// entre os membros da divisão (par em 0 não vira linha: ausente = 0); a
// parte da casa muda só para quem veio. Tudo na transação de quem chama:
// um membro inválido no meio não deixa metade gravada.
export async function salvarDivisao(
  tx: Prisma.TransactionClient,
  barbeariaId: string,
  divisao: SalvarDivisao
): Promise<void> {
  const ids = new Set((await membrosDaDivisao(tx, barbeariaId)).map((m) => m.id));
  const garantirMembro = (id: string) => {
    if (!ids.has(id)) throw new ErroDeNegocio("um dos membros não é um membro ativo que atende", "membro_invalido");
  };

  const vistos = new Set<string>();
  for (const { membroId } of divisao.parteDaCasa) {
    garantirMembro(membroId);
    if (vistos.has(membroId)) throw new ErroDeNegocio("o mesmo membro veio duas vezes", "regra_invalida");
    vistos.add(membroId);
  }
  const pares = new Set<string>();
  for (const { donoDoClienteId, atendenteId } of divisao.matriz) {
    garantirMembro(donoDoClienteId);
    garantirMembro(atendenteId);
    if (donoDoClienteId === atendenteId) {
      throw new ErroDeNegocio("com o próprio cliente, quem atende fica com tudo", "regra_invalida");
    }
    const par = `${donoDoClienteId}:${atendenteId}`;
    if (pares.has(par)) throw new ErroDeNegocio("o mesmo par veio duas vezes", "regra_invalida");
    pares.add(par);
  }

  for (const { membroId, percentual } of divisao.parteDaCasa) {
    await tx.barbeiro.update({ where: { id: membroId }, data: { parteDaCasa: percentual } });
  }
  await tx.regraDeDivisao.deleteMany({
    where: { barbeariaId, donoDoClienteId: { in: [...ids] }, atendenteId: { in: [...ids] } },
  });
  await tx.regraDeDivisao.createMany({
    data: divisao.matriz.filter((r) => r.percentual > 0).map((r) => ({ barbeariaId, ...r })),
  });
}
