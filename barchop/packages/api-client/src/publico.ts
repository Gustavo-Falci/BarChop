import type {
  AgendamentoCriado,
  AgendamentoDoLembrete,
  Disponibilidade,
  DiasDoMes,
  DisponibilidadeDoMes,
  NovoAgendamentoPublicoInput,
  PerfilPublicoBarbearia,
  ProximosHorariosDoServico,
  ServicoSerializado,
  SessaoCliente,
  SituacaoDaAgenda,
  VitrineDePlanos,
} from "@barchop/types";
import type { Requisicao } from "./requisicao";

// Sem `barbeiroId` é "qualquer um": a agenda junta de quem faz os
// serviços.
export interface FiltroDoDia {
  barbeiroId?: string;
  data: string; // "YYYY-MM-DD"
  servicoIds: string[];
  // O agendamento que o cliente logado está remarcando (com `comToken`):
  // a API abre a agenda do profissional dele mesmo fora do link.
  remarcar?: string;
  // O encaixe do painel (com `comToken`): a agenda medida por ele.
  duracaoMinutos?: number;
}

// `comToken`: o painel pergunta como membro da barbearia, ou o cliente
// logado, no remarcar.
export interface OpcoesDaDisponibilidade {
  comToken?: boolean;
}

// `comToken`: quem agenda logado (ver `agendar`).
export interface OpcoesDeAgendar {
  comToken?: boolean;
}

export interface FiltroDoMes {
  barbeiroId?: string;
  mes: string; // "YYYY-MM"
  servicoIds: string[];
  remarcar?: string;
  // O encaixe do painel (com `comToken`): a agenda medida por ele.
  duracaoMinutos?: number;
}

// Por onde o cliente se identifica: telefone OU e-mail, nunca os dois —
// a API recusa o corpo com os dois. No piloto as telas usam o e-mail,
// porque é o único canal que entrega o código sem o WhatsApp.
export type DestinoDoCodigo = { telefone: string } | { email: string };

export type CredenciaisDoCliente = DestinoDoCodigo & { senha: string };

// Primeiro acesso e esqueci a senha, pro cliente, são o mesmo pedido:
// o código que chegou no telefone (ou no e-mail) prova a posse, e a
// senha é definida. `nome` e `telefone` vão sempre — a API só os usa se
// o cadastro for novo. Com `email`, a prova é do e-mail.
export interface DefinicaoDeSenhaDoCliente {
  telefone: string;
  email?: string;
  codigo: string;
  senha: string;
  nome: string;
  // O `tokenDaConta` do agendamento recém-criado (06/11): a API junta a
  // conta ao cadastro que nasceu naquele horário.
  tokenDaConta?: string;
}

// O e-mail foi provado, mas o telefone já tem cadastro sem conta: falta
// provar o número por SMS (ADR-0014). A `prova` vale 20 minutos.
export interface TelefoneAConfirmar {
  telefoneAConfirmar: true;
  prova: string;
}

export interface ConfirmacaoDoTelefone {
  prova: string;
  codigo: string;
  // Sem ela só quando a prova veio do Google ou da entrada só com o código.
  senha?: string;
}

// Entrar com o código do e-mail, sem senha (ADR-0016).
export interface EntradaPorCodigo {
  email: string;
  codigo: string;
}

// O e-mail foi provado e não tem cadastro. A `prova` vale 20 minutos.
export interface FaltaCadastro {
  faltaCadastro: true;
  prova: string;
}

export interface CadastroPorCodigo {
  prova: string;
  nome: string;
  telefone: string;
  tokenDaConta?: string;
}

// O login com Google (ADR-0015): o que voltou no endereço, e o
// verificador que ficou na aba.
export interface EntradaPeloGoogle {
  entrega: string;
  verificador: string;
}

// Primeira vez: a conta Google conferiu, e falta o telefone.
export interface FaltaTelefone {
  faltaTelefone: true;
  prova: string;
  email: string;
  nome: string | null;
}

export interface TelefoneDoGoogle {
  prova: string;
  telefone: string;
  tokenDaConta?: string;
}

// Nenhuma destas manda token: são as telas abertas pelo link do
// WhatsApp, e a API as registra fora dos dois escopos protegidos. A
// exceção é a disponibilidade pedida pelo painel (`comToken`): com o
// token de membro, a API devolve os horários sem as regras do cliente —
// o Novo agendamento encaixa livre (painel v2, marco 3).
export function criarApiPublica(requisicao: Requisicao) {
  return {
    // A home avisa que foi vista (home nova, marco 1: linha de base de
    // visita → cadastro). A API só soma 1 no total do dia.
    async contarVisita(): Promise<void> {
      await requisicao("/site/visita", { metodo: "POST", corpo: { pagina: "home" } });
    },

    perfilDaBarbearia(slug: string): Promise<PerfilPublicoBarbearia> {
      return requisicao(`/barbearias/${slug}`);
    },

    async servicos(slug: string): Promise<ServicoSerializado[]> {
      // A API embrulha em { servicos }. Desembrulhar aqui poupa a tela
      // de conhecer o formato do envelope.
      const resposta = await requisicao<{ servicos: ServicoSerializado[] }>(
        `/barbearias/${slug}/servicos`
      );
      return resposta.servicos;
    },

    async disponibilidadeDoDia(
      slug: string,
      filtro: FiltroDoDia,
      opcoes: OpcoesDaDisponibilidade = {}
    ): Promise<string[]> {
      const resposta = await requisicao<Disponibilidade>(
        `/barbearias/${slug}/disponibilidade`,
        { query: { ...filtro, duracaoMinutos: filtro.duracaoMinutos?.toString() }, comToken: opcoes.comToken }
      );
      return resposta.horarios;
    },

    async disponibilidadeDoMes(
      slug: string,
      filtro: FiltroDoMes,
      opcoes: OpcoesDaDisponibilidade = {}
    ): Promise<Record<string, boolean>> {
      const resposta = await requisicao<DisponibilidadeDoMes>(
        `/barbearias/${slug}/disponibilidade/mes`,
        { query: { ...filtro, duracaoMinutos: filtro.duracaoMinutos?.toString() }, comToken: opcoes.comToken }
      );
      return resposta.dias;
    },

    // O mês da escolha da data no link: os dias com vaga e os dias por
    // ordem de chegada, com o horário (PRD ordem-de-chegada, marco 3).
    // A API antes do marco 3 não manda a lista: vazia.
    async diasDoMes(
      slug: string,
      filtro: FiltroDoMes,
      opcoes: OpcoesDaDisponibilidade = {}
    ): Promise<DiasDoMes> {
      const resposta = await requisicao<DisponibilidadeDoMes>(
        `/barbearias/${slug}/disponibilidade/mes`,
        { query: { ...filtro, duracaoMinutos: filtro.duracaoMinutos?.toString() }, comToken: opcoes.comToken }
      );
      return { dias: resposta.dias, porChegada: resposta.porChegada ?? [] };
    },

    // `comToken`: o cliente logado. A API só anexa o horário a um
    // cadastro com senha quando o pedido vem com o token do dono dele;
    // sem conta naquele telefone, o token não faz diferença.
    agendar(
      slug: string,
      novo: NovoAgendamentoPublicoInput,
      opcoes: OpcoesDeAgendar = {}
    ): Promise<AgendamentoCriado> {
      return requisicao(`/barbearias/${slug}/agendamentos`, {
        metodo: "POST",
        corpo: novo,
        comToken: opcoes.comToken,
      });
    },

    // A vitrine de planos (Onda 2, marco 3). Fora do Completo ou com a
    // vitrine desligada, lista vazia, nunca 403.
    planos(slug: string): Promise<VitrineDePlanos> {
      return requisicao(`/barbearias/${slug}/planos`);
    },

    // Os próximos 3 horários livres de cada serviço, pra página da
    // barbearia.
    async proximosHorarios(slug: string): Promise<ProximosHorariosDoServico[]> {
      const resposta = await requisicao<{ servicos: ProximosHorariosDoServico[] }>(
        `/barbearias/${slug}/proximos-horarios`
      );
      return resposta.servicos;
    },

    // Se o link já não oferece nenhum horário até o fim da janela de
    // agendamento: a página troca o "Agendar agora" pelo contato.
    // Com `porChegada` (marco 3 do PRD ordem-de-chegada); a API antes
    // dele não manda: não é por chegada.
    async agendaCheia(slug: string): Promise<SituacaoDaAgenda> {
      const resposta = await requisicao<Partial<SituacaoDaAgenda>>(`/barbearias/${slug}/agenda-cheia`);
      return { cheia: resposta.cheia ?? false, porChegada: resposta.porChegada ?? false };
    },

    // O link do e-mail de lembrete: sem login, quem autoriza é o token.
    // Ler é GET e agir é POST — a tela só age no clique, porque leitor
    // de e-mail abre links sozinho.
    async lembrete(token: string): Promise<AgendamentoDoLembrete> {
      const resposta = await requisicao<{ agendamento: AgendamentoDoLembrete }>(
        `/lembretes/${token}`
      );
      return resposta.agendamento;
    },

    async confirmarPresenca(token: string): Promise<AgendamentoDoLembrete> {
      const resposta = await requisicao<{ agendamento: AgendamentoDoLembrete }>(
        `/lembretes/${token}/confirmar`,
        { metodo: "POST" }
      );
      return resposta.agendamento;
    },

    async cancelarPeloLembrete(token: string): Promise<AgendamentoDoLembrete> {
      const resposta = await requisicao<{ agendamento: AgendamentoDoLembrete }>(
        `/lembretes/${token}/cancelar`,
        { metodo: "POST" }
      );
      return resposta.agendamento;
    },

    // Responde igual tendo ou não conta: não há nada a devolver.
    async pedirCodigoDoCliente(slug: string, destino: DestinoDoCodigo): Promise<void> {
      await requisicao(`/barbearias/${slug}/auth/cliente/codigo`, {
        metodo: "POST",
        corpo: destino,
      });
    },

    definirSenhaDoCliente(
      slug: string,
      definicao: DefinicaoDeSenhaDoCliente
    ): Promise<SessaoCliente | TelefoneAConfirmar> {
      return requisicao(`/barbearias/${slug}/auth/cliente/senha`, {
        metodo: "POST",
        corpo: definicao,
        abreSessao: true,
      });
    },

    // Manda (ou reenvia) o SMS pro telefone da prova.
    async pedirSmsDoCadastro(slug: string, prova: string): Promise<void> {
      await requisicao(`/barbearias/${slug}/auth/cliente/telefone/codigo`, {
        metodo: "POST",
        corpo: { prova },
      });
    },

    // O código do SMS junta o cadastro do telefone à conta, e já entra.
    confirmarTelefoneDoCadastro(
      slug: string,
      confirmacao: ConfirmacaoDoTelefone
    ): Promise<SessaoCliente> {
      return requisicao(`/barbearias/${slug}/auth/cliente/telefone/confirmar`, {
        metodo: "POST",
        corpo: confirmacao,
        abreSessao: true,
      });
    },

    entrarComCodigo(slug: string, entrada: EntradaPorCodigo): Promise<SessaoCliente | FaltaCadastro> {
      return requisicao(`/barbearias/${slug}/auth/cliente/entrar-com-codigo`, {
        metodo: "POST",
        corpo: entrada,
        abreSessao: true,
      });
    },

    // Cria (ou junta) a conta de quem entrou com o código pela primeira vez.
    completarCadastroPorCodigo(
      slug: string,
      dados: CadastroPorCodigo
    ): Promise<SessaoCliente | TelefoneAConfirmar> {
      return requisicao(`/barbearias/${slug}/auth/cliente/entrar-com-codigo/cadastro`, {
        metodo: "POST",
        corpo: dados,
        abreSessao: true,
      });
    },

    entrarComGoogle(slug: string, entrada: EntradaPeloGoogle): Promise<SessaoCliente | FaltaTelefone> {
      return requisicao(`/barbearias/${slug}/auth/cliente/google`, {
        metodo: "POST",
        corpo: entrada,
        abreSessao: true,
      });
    },

    // Cria (ou junta) a conta de quem veio do Google pela primeira vez.
    informarTelefoneDoGoogle(
      slug: string,
      dados: TelefoneDoGoogle
    ): Promise<SessaoCliente | TelefoneAConfirmar> {
      return requisicao(`/barbearias/${slug}/auth/cliente/google/telefone`, {
        metodo: "POST",
        corpo: dados,
        abreSessao: true,
      });
    },

    // O "Sair" e o "Não é você?": apaga o cookie desta barbearia (SEC-003).
    sairCliente(slug: string): Promise<void> {
      return requisicao(`/barbearias/${slug}/auth/cliente/sair`, { metodo: "POST", comToken: true });
    },

    loginCliente(
      slug: string,
      credenciais: CredenciaisDoCliente
    ): Promise<SessaoCliente> {
      return requisicao(`/barbearias/${slug}/auth/cliente/login`, {
        metodo: "POST",
        corpo: credenciais,
        abreSessao: true,
      });
    },
  };
}
