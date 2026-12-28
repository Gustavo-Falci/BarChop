import type { BigNumber, Prisma } from "@barchop/database";
import type {
  AgendamentoComCliente,
  AgendamentoSerializado,
  AgendamentoServicoSerializado,
  AntecedenciaDoLembrete,
  BarbeariaDoPainel,
  BarbeariaSerializada,
  CategoriaDeServico,
  ClienteSerializado,
  FormatoDaLogo,
  HorarioSerializado,
  ServicoSerializado,
} from "@barchop/types";
import { juntarAreas, normalizarAparencia, ordenarCategorias } from "@barchop/formato";
import { dateParaData, dateParaHora, semSegundos } from "./horas";
import { regrasDe } from "./regras";
import { listaDeTextos } from "./relacao";

// Reexportados porque routers/horarios.ts e os testes importam daqui. A
// declaração agora mora em @barchop/types, junto do que as telas
// consomem — o serializador importa o tipo, então divergir os dois
// quebra o type-check em vez de quebrar uma tela.
export type {
  AgendamentoComCliente,
  AgendamentoSerializado,
  AgendamentoServicoSerializado,
  BarbeariaSerializada,
  ClienteSerializado,
  HorarioSerializado,
  ServicoSerializado,
};

// O que sai pelo HTTP não é o registro do Prisma. Dois motivos, os dois
// silenciosos se ninguém cuidar: `Decimal` vira `{}` no JSON.stringify
// (o preço sumiria da resposta), e coluna @db.Time chega como Date (no
// Prisma 7: "1970-01-01T09:00:00.000Z") ou com segundos (no 8). De
// quebra, montar a resposta campo a campo é o que garante que
// `senhaHash` nunca escape por um spread distraído.

type ListaDoBanco = Parameters<typeof listaDeTextos>[0];

export function serializarBarbearia(barbearia: {
  id: string;
  nome: string;
  slug: string;
  telefone: string | null;
  endereco: string | null;
  logoChave: string | null;
  logoFormato: string | null;
  sobre: string | null;
  whatsapp: string | null;
  instagram: string | null;
  comodidades: ListaDoBanco;
  formasDePagamento: ListaDoBanco;
  capaChave: string | null;
  // JSON da coluna; quem lê normaliza (pode vir de um formato antigo).
  aparencia: unknown;
  ordemCategorias: ListaDoBanco;
} & Parameters<typeof regrasDe>[0],
// A URL pública de uma chave do armazenamento (app.armazenamento.urlPublica).
urlDaImagem: (chave: string) => string
): BarbeariaSerializada {
  return {
    id: barbearia.id,
    nome: barbearia.nome,
    slug: barbearia.slug,
    telefone: barbearia.telefone,
    endereco: barbearia.endereco,
    // Como a capa: o banco guarda a chave, a URL sai da config. Sem
    // arquivo não há moldura, mesmo que um formato tenha ficado gravado.
    logoUrl: barbearia.logoChave ? urlDaImagem(barbearia.logoChave) : null,
    logoFormato: barbearia.logoChave
      ? ((barbearia.logoFormato ?? "livre") as FormatoDaLogo)
      : null,
    sobre: barbearia.sobre,
    whatsapp: barbearia.whatsapp,
    instagram: barbearia.instagram,
    comodidades: listaDeTextos(barbearia.comodidades),
    formasDePagamento: listaDeTextos(barbearia.formasDePagamento),
    capaUrl: barbearia.capaChave ? urlDaImagem(barbearia.capaChave) : null,
    // Sempre inteira: sem nada publicado, o padrão (o tema BarChop).
    aparencia: normalizarAparencia(barbearia.aparencia),
    // Inteira: vazia no banco = a ordem padrão.
    ordemCategorias: ordenarCategorias(listaDeTextos(barbearia.ordemCategorias)),
    // As regras de agendamento (painel v2, marco 3): a página pública
    // também lê — a tela do cliente mostra os prazos.
    ...regrasDe(barbearia),
  };
}

// O painel lê a barbearia com a configuração do lembrete; a página
// pública, que usa o serializador de cima, não.
export function serializarBarbeariaDoPainel(
  barbearia: Parameters<typeof serializarBarbearia>[0] & {
    lembreteAntecedenciaHoras: number;
    lembreteAtivo: boolean;
    areasDecididas: ListaDoBanco;
    aparenciaRascunho: unknown;
  },
  urlDaImagem: (chave: string) => string
): BarbeariaDoPainel {
  return {
    ...serializarBarbearia(barbearia, urlDaImagem),
    // O CHECK da coluna garante 2, 12 ou 24.
    lembreteAntecedenciaHoras: barbearia.lembreteAntecedenciaHoras as AntecedenciaDoLembrete,
    lembreteAtivo: barbearia.lembreteAtivo,
    // juntarAreas com nada: ordem do índice e só nomes que ainda são área.
    areasDecididas: juntarAreas(listaDeTextos(barbearia.areasDecididas), []),
    // O rascunho é só do painel: a página pública não o recebe.
    aparenciaRascunho:
      barbearia.aparenciaRascunho == null ? null : normalizarAparencia(barbearia.aparenciaRascunho),
  };
}

export function serializarHorario(horario: {
  diaSemana: number;
  horaAbertura: string | null;
  horaFechamento: string | null;
  fechado: boolean;
  porChegada: boolean;
}): HorarioSerializado {
  return {
    diaSemana: horario.diaSemana,
    horaAbertura: horario.horaAbertura && semSegundos(horario.horaAbertura),
    horaFechamento: horario.horaFechamento && semSegundos(horario.horaFechamento),
    fechado: horario.fechado,
    porChegada: horario.porChegada,
  };
}

export function serializarServico(servico: {
  id: string;
  nome: string;
  duracaoMinutos: number;
  preco: BigNumber;
  ativo: boolean;
  categoria: string | null;
  descricao: string | null;
  fotoChave: string | null;
},
// A URL pública de uma chave do armazenamento (app.armazenamento.urlPublica).
urlDaImagem: (chave: string) => string
): ServicoSerializado {
  return {
    id: servico.id,
    nome: servico.nome,
    duracaoMinutos: servico.duracaoMinutos,
    // toFixed(2) do BigNumber, não do Number: arredonda em decimal e
    // não passa por float em momento nenhum.
    preco: servico.preco.toFixed(2),
    ativo: servico.ativo,
    // O Prisma tipa como string; o CHECK do banco garante a lista.
    categoria: servico.categoria as CategoriaDeServico | null,
    descricao: servico.descricao,
    fotoUrl: servico.fotoChave ? urlDaImagem(servico.fotoChave) : null,
  };
}

export function serializarCliente(cliente: {
  id: string;
  nome: string;
  telefone: string;
  email: string | null;
  senhaHash: string | null;
}): ClienteSerializado {
  return {
    id: cliente.id,
    nome: cliente.nome,
    telefone: cliente.telefone,
    email: cliente.email,
    // Único lugar da API que olha pro senhaHash do cliente, e olha só
    // pra saber se ele existe. O valor nunca entra na resposta.
    temConta: cliente.senhaHash !== null,
  };
}

export function serializarAgendamento(agendamento: {
  id: string;
  data: Date;
  horaInicio: Date;
  horaFim: Date;
  status: string;
  origem: string;
  observacoes: string | null;
  presencaConfirmadaEm: Date | null;
  servicos: {
    servicoId: string;
    precoNoMomento: Prisma.Decimal;
    duracaoNoMomento: number;
    servico: { nome: string };
  }[];
  barbeiro: { id: string; nome: string };
}): AgendamentoSerializado {
  return {
    id: agendamento.id,
    // Com quem: no "qualquer um" o cliente só sabe depois de marcar.
    barbeiro: { id: agendamento.barbeiro.id, nome: agendamento.barbeiro.nome },
    data: dateParaData(agendamento.data),
    horaInicio: dateParaHora(agendamento.horaInicio),
    horaFim: dateParaHora(agendamento.horaFim),
    status: agendamento.status,
    origem: agendamento.origem,
    observacoes: agendamento.observacoes,
    presencaConfirmadaEm: agendamento.presencaConfirmadaEm?.toISOString() ?? null,
    // `precoNoMomento` e `duracaoNoMomento` são o preço e a duração
    // congelados no dia do agendamento — nunca os do serviço hoje. Só o
    // nome vem do serviço atual, pra tela ter o que exibir.
    servicos: agendamento.servicos.map((s) => ({
      servicoId: s.servicoId,
      nome: s.servico.nome,
      precoNoMomento: s.precoNoMomento.toFixed(2),
      duracaoNoMomento: s.duracaoNoMomento,
    })),
  };
}

// A agenda do barbeiro mostra o nome do cliente em cada linha, então as
// rotas de agendamento devolvem os dois juntos. Serializador separado, e
// não um campo opcional no de cima, pra o fluxo público não devolver o
// cadastro do cliente sem querer.
export function serializarAgendamentoComCliente(
  agendamento: Parameters<typeof serializarAgendamento>[0] & {
    cliente: Parameters<typeof serializarCliente>[0];
  }
): AgendamentoComCliente {
  return {
    ...serializarAgendamento(agendamento),
    cliente: serializarCliente(agendamento.cliente),
  };
}
