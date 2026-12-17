import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { criarApiClientFalso, ErroDaApi } from "@barchop/api-client";
import { APARENCIA_PADRAO, CATEGORIAS_DE_SERVICO, REGRAS_PADRAO } from "@barchop/formato";
import type { ServicoSerializado } from "@barchop/types";
import { ProvedorDaApi } from "../../src/api/ProvedorDaApi";
import { PerfilDaBarbearia } from "../../src/telas/PerfilDaBarbearia";
import { sessaoDoCliente } from "../../src/sessao/armazenamento";
import { navegacaoFalsa } from "../ajudantes/navegacao";

// Terça, dez da manhã: dentro do horário da semente (seg a sáb, 9 às
// 18). O instante é prop, como nas telas do fluxo.
const TERCA_10H = new Date("2026-09-29T10:00:00-03:00");

function montar(falso = criarApiClientFalso(), agora = TERCA_10H) {
  render(
    <ProvedorDaApi valor={falso}>
      <PerfilDaBarbearia agora={agora} />
    </ProvedorDaApi>
  );
  return falso;
}

describe("perfil da barbearia", () => {
  beforeEach(() => navegacaoFalsa.redefinir());

  it("mostra nome e endereço da barbearia", async () => {
    montar();
    // `level: 1` porque a página passou a ter os títulos de Serviços e
    // Horário de funcionamento: sem qualificar, `getByRole("heading")`
    // acha três e estoura.
    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
        "GR Barber"
      )
    );
    expect(screen.getByText("Rua das Tesouras, 123")).toBeInTheDocument();
  });

  it("o botão claro/escuro só aparece se o dono deixou o cliente trocar", async () => {
    const falso = criarApiClientFalso();
    montar(falso);
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("button", { name: /usar o modo/i })).not.toBeInTheDocument();
  });

  it("com a troca ligada na Aparência, a página inicial tem o botão", async () => {
    const falso = criarApiClientFalso();
    await falso.barbeiro.salvarRascunhoDaAparencia({ ...APARENCIA_PADRAO, clienteTrocaModo: true });
    await falso.barbeiro.publicarAparencia();
    montar(falso);

    expect(await screen.findByRole("button", { name: /usar o modo/i })).toBeInTheDocument();
  });

  describe("layout dos serviços (Aparência)", () => {
    const COM_CATEGORIAS: ServicoSerializado[] = [
      { id: "s1", nome: "Corte", duracaoMinutos: 30, preco: "40.00", ativo: true, categoria: "cabelo", descricao: null, fotoUrl: null },
      { id: "s2", nome: "Barba", duracaoMinutos: 20, preco: "30.00", ativo: true, categoria: "barba", descricao: null, fotoUrl: null },
    ];

    it("lista agrupada (o padrão): todas as categorias empilhadas, sem abas", async () => {
      montar(criarApiClientFalso({ servicos: COM_CATEGORIAS }));

      expect(await screen.findByRole("link", { name: /corte/i })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /barba/i })).toBeInTheDocument();
      expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    });

    it("abas de categoria: uma por vez, o cliente toca pra trocar", async () => {
      const falso = criarApiClientFalso({ servicos: COM_CATEGORIAS });
      await falso.barbeiro.salvarLayoutDosServicos("abas");
      montar(falso);

      const abas = await screen.findByRole("tablist", { name: /categorias/i });
      expect(within(abas).getByRole("tab", { name: "Cabelo" })).toHaveAttribute("aria-selected", "true");
      expect(screen.getByRole("link", { name: /corte/i })).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /barba/i })).not.toBeInTheDocument();

      await userEvent.click(within(abas).getByRole("tab", { name: "Barba" }));

      expect(screen.getByRole("tabpanel", { name: "Barba" })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /barba/i })).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /corte/i })).not.toBeInTheDocument();
    });

    it("as categorias seguem a ordem que o dono arrastou no painel", async () => {
      const falso = criarApiClientFalso({ servicos: COM_CATEGORIAS });
      await falso.barbeiro.salvarLayoutDosServicos("abas");
      await falso.barbeiro.salvarOrdemDasCategorias(["barba", "cabelo"]);
      montar(falso);

      const abas = await screen.findByRole("tablist", { name: /categorias/i });
      expect(within(abas).getAllByRole("tab").map((aba) => aba.textContent)).toEqual(["Barba", "Cabelo"]);
    });

    it("abas com uma categoria só não têm o que trocar: vira a lista", async () => {
      const falso = criarApiClientFalso({ servicos: [COM_CATEGORIAS[0]!] });
      await falso.barbeiro.salvarLayoutDosServicos("abas");
      montar(falso);

      expect(await screen.findByRole("link", { name: /corte/i })).toBeInTheDocument();
      expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    });
  });

  // Categoria comprida não empurra o resto da página pra baixo: a partir
  // de 6 serviços, 4 aparecem e o resto fica guardado atrás do "Ver mais".
  // Com 5, esconder 1 não economiza nada (o botão ocupa quase uma linha).
  describe("gaveta dos serviços", () => {
    const varios = (quantos: number, nome: string, categoria: ServicoSerializado["categoria"]) =>
      Array.from({ length: quantos }, (_, i): ServicoSerializado => ({
        id: `${nome}-${i + 1}`,
        nome: `${nome} ${i + 1}`,
        duracaoMinutos: 30,
        preco: "40.00",
        ativo: true,
        categoria,
        descricao: null,
        fotoUrl: null,
      }));
    const servicosDe = (nome: string, dentro: HTMLElement = document.body) =>
      within(dentro).queryAllByRole("link", { name: new RegExp(`^${nome} \\d`) });

    it("até 5 serviços na categoria, todos aparecem e não há botão", async () => {
      montar(criarApiClientFalso({ servicos: [...varios(4, "Corte", "cabelo"), ...varios(5, "Barba", "barba")] }));

      await screen.findByRole("link", { name: /^Corte 1/ });
      expect(servicosDe("Corte")).toHaveLength(4);
      expect(servicosDe("Barba")).toHaveLength(5);
      expect(screen.queryByRole("button", { name: /ver mais/i })).not.toBeInTheDocument();
    });

    it("com 7, mostra 4 e guarda 3; o Ver mais abre e o Ver menos fecha", async () => {
      montar(criarApiClientFalso({ servicos: varios(7, "Corte", "cabelo") }));

      await screen.findByRole("link", { name: /^Corte 1/ });
      expect(servicosDe("Corte")).toHaveLength(4);
      const botao = screen.getByRole("button", { name: "Ver mais 3 serviços" });
      expect(botao).toHaveAttribute("aria-expanded", "false");

      await userEvent.click(botao);
      expect(servicosDe("Corte")).toHaveLength(7);
      expect(botao).toHaveAccessibleName("Ver menos");
      expect(botao).toHaveAttribute("aria-expanded", "true");
      // Quem abriu pelo teclado continua de onde a lista cresceu.
      expect(screen.getByRole("link", { name: /^Corte 5/ })).toHaveFocus();

      await userEvent.click(botao);
      expect(servicosDe("Corte")).toHaveLength(4);
      expect(botao).toHaveAccessibleName("Ver mais 3 serviços");
      expect(botao).toHaveFocus();
    });

    it("a contagem ao lado da categoria é sempre o total", async () => {
      montar(criarApiClientFalso({ servicos: varios(7, "Corte", "cabelo") }));

      const cabelo = await screen.findByRole("region", { name: "Cabelo" });
      expect(within(cabelo).getByText("7 serviços")).toBeInTheDocument();
      await userEvent.click(within(cabelo).getByRole("button", { name: /ver mais/i }));
      expect(within(cabelo).getByText("7 serviços")).toBeInTheDocument();
    });

    it("cada categoria abre sozinha", async () => {
      montar(criarApiClientFalso({ servicos: [...varios(6, "Corte", "cabelo"), ...varios(8, "Barba", "barba")] }));

      const cabelo = await screen.findByRole("region", { name: "Cabelo" });
      const barba = screen.getByRole("region", { name: "Barba" });
      await userEvent.click(within(cabelo).getByRole("button", { name: "Ver mais 2 serviços" }));

      expect(servicosDe("Corte", cabelo)).toHaveLength(6);
      expect(servicosDe("Barba", barba)).toHaveLength(4);
      expect(within(barba).getByRole("button", { name: "Ver mais 4 serviços" })).toHaveAttribute(
        "aria-expanded",
        "false"
      );
    });

    it("nas abas também, e a categoria aberta segue aberta ao trocar de aba e voltar", async () => {
      const falso = criarApiClientFalso({ servicos: [...varios(7, "Corte", "cabelo"), ...varios(2, "Barba", "barba")] });
      await falso.barbeiro.salvarLayoutDosServicos("abas");
      montar(falso);

      const abas = await screen.findByRole("tablist", { name: /categorias/i });
      expect(servicosDe("Corte")).toHaveLength(4);
      await userEvent.click(screen.getByRole("button", { name: "Ver mais 3 serviços" }));
      expect(servicosDe("Corte")).toHaveLength(7);

      await userEvent.click(within(abas).getByRole("tab", { name: "Barba" }));
      expect(screen.queryByRole("button", { name: /ver m/i })).not.toBeInTheDocument();
      await userEvent.click(within(abas).getByRole("tab", { name: "Cabelo" }));

      expect(servicosDe("Corte")).toHaveLength(7);
      expect(screen.getByRole("button", { name: "Ver menos" })).toBeInTheDocument();
    });

    it("sem categoria nenhuma, a lista única tem a mesma gaveta", async () => {
      montar(criarApiClientFalso({ servicos: varios(6, "Corte", null) }));

      await screen.findByRole("link", { name: /^Corte 1/ });
      expect(servicosDe("Corte")).toHaveLength(4);
      await userEvent.click(screen.getByRole("button", { name: "Ver mais 2 serviços" }));
      expect(servicosDe("Corte")).toHaveLength(6);
    });
  });

  it("leva pro primeiro passo do agendamento", async () => {
    montar();
    await waitFor(() => screen.getByRole("heading", { level: 1 }));

    await userEvent.click(screen.getByRole("button", { name: /agendar/i }));

    expect(navegacaoFalsa.push).toHaveBeenCalledWith("/gr-barber/agendar");
  });

  it("mostra a apresentação, os serviços com preço e o horário", async () => {
    // É o que a home existe pra dizer: quem chega pelo link do WhatsApp
    // decide aqui se vale agendar.
    montar();

    expect(
      await screen.findByText(/barbearia de bairro desde 2012/i)
    ).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: /serviços/i })).toBeInTheDocument();
    expect(screen.getByText("Corte")).toBeInTheDocument();
    expect(screen.getByText("R$ 40,00")).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: /horário de funcionamento/i })
    ).toBeInTheDocument();
    expect(screen.getByText("Segunda a sábado")).toBeInTheDocument();
    expect(screen.getByText("09:00 às 18:00")).toBeInTheDocument();
  });

  it("diz que o domingo está fechado, em vez de sumir com ele", async () => {
    // Antes o dia fechado era omitido, pra não mostrar "Domingo —" sem
    // horário. Mas omitir deixava sem resposta quem queria saber se abre
    // domingo; "Fechado" é a resposta.
    montar();
    await screen.findByRole("heading", { name: /horário de funcionamento/i });

    expect(screen.getByText("Domingo")).toBeInTheDocument();
    expect(screen.getByText("Fechado")).toBeInTheDocument();
  });

  it("diz se está aberto agora e até quando", async () => {
    montar();

    expect(
      await screen.findByText("Aberto agora · fecha às 18:00")
    ).toBeInTheDocument();
  });

  it("cada serviço leva pro agendamento com ele já marcado, e mostra quanto dura", async () => {
    // Quem chega querendo "só um corte" não precisa achar o corte de
    // novo na tela seguinte.
    montar();

    const corte = await screen.findByRole("link", { name: /corte/i });
    expect(corte).toHaveAttribute("href", "/gr-barber/agendar?servicos=s1");
    expect(corte).toHaveTextContent("30 min");
  });

  it("esconde as seções vazias em vez de anunciar que não tem nada", async () => {
    // Barbearia recém-criada não tem serviço nem horário. "Serviços
    // (nenhum)" na página pública lê-se como barbearia fechada por quem
    // chegou pelo link, e como produto quebrado por quem acabou de criar
    // a conta. Quem cobra o cadastro é o painel, não a vitrine.
    const falso = criarApiClientFalso();
    falso.publico.servicos = async () => [];
    falso.publico.perfilDaBarbearia = async () => ({
      id: "b1",
      nome: "Barbearia Nova",
      slug: "gr-barber",
      telefone: null,
      endereco: null,
      logoUrl: null,
      logoFormato: null,
      sobre: null,
      whatsapp: null,
      instagram: null,
      comodidades: [],
      formasDePagamento: [],
      capaUrl: null,
      aparencia: APARENCIA_PADRAO,
      ordemCategorias: [...CATEGORIAS_DE_SERVICO],
      ...REGRAS_PADRAO,
      horarios: [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({
        diaSemana,
        horaAbertura: null,
        horaFechamento: null,
        fechado: true,
      })),
      barbeiros: [{ id: "barbeiro-1", nome: "Gu", servicoIds: [], fotoUrl: null }],
    });
    montar(falso);

    await screen.findByRole("heading", { name: "Barbearia Nova" });

    expect(screen.queryByRole("heading", { name: /serviços/i })).toBeNull();
    expect(
      screen.queryByRole("heading", { name: /horário de funcionamento/i })
    ).toBeNull();
    // Sem horário cadastrado, nada de "fechado" pra sempre.
    expect(screen.queryByText(/aberto agora|fechado agora/i)).toBeNull();
    // E o caminho principal continua ali: sem cadastro nenhum, a home
    // ainda é um convite pra agendar.
    expect(screen.getByRole("button", { name: /agendar/i })).toBeInTheDocument();
  });

  it("dá tela própria pra barbearia que não existe", async () => {
    // Link errado no WhatsApp, slug renomeado: precisa ser uma tela, não
    // um erro cru.
    navegacaoFalsa.redefinir({ slug: "nao-existe" });
    montar();

    await waitFor(() =>
      expect(screen.getByText(/não encontramos essa barbearia/i)).toBeInTheDocument()
    );
  });

  it("distingue barbearia inexistente de API indisponível", async () => {
    // Uma barbearia inexistente (404) é tráfego comum do WhatsApp.
    // Uma API indisponível (500) precisa ser clara: não é "barbearia não
    // encontrada", porque o cliente precisaria de ações diferentes (tentar
    // de novo mais tarde vs. reportar link quebrado).
    const falso = criarApiClientFalso();
    falso.publico.perfilDaBarbearia = async () => {
      throw new ErroDaApi(500, "erro_interno", "");
    };
    montar(falso);

    await waitFor(() =>
      expect(screen.getByText(/não foi possível abrir esta página/i)).toBeInTheDocument()
    );
  });

  it("sem sessão, a página da barbearia oferece entrar", async () => {
    // Na home a barra não aparece (o nome já é o título), então o
    // caminho pra conta mora aqui.
    localStorage.clear();
    montar();
    await waitFor(() => screen.getByRole("heading", { level: 1 }));

    expect(await screen.findByRole("link", { name: "Entrar" })).toHaveAttribute(
      "href",
      "/gr-barber/entrar"
    );
  });

  describe("agenda cheia", () => {
    const TITULO = "Todos os horários estão reservados.";

    it("mostra o aviso com o WhatsApp e troca o Agendar pelo WhatsApp", async () => {
      const falso = criarApiClientFalso({ agendaCheia: true });
      await falso.barbeiro.atualizarMinhaBarbearia({ whatsapp: "(11) 98888-7777" });
      montar(falso);

      const aviso = await screen.findByRole("region", { name: TITULO });
      expect(aviso).toHaveTextContent("Para mais informações, mande mensagem para a barbearia no número (11) 98888-7777.");
      expect(within(aviso).getByRole("link", { name: "(11) 98888-7777" })).toHaveAttribute(
        "href",
        "https://wa.me/5511988887777"
      );
      expect(screen.getByRole("link", { name: "Chamar no WhatsApp" })).toHaveAttribute(
        "href",
        "https://wa.me/5511988887777"
      );
      expect(screen.queryByRole("button", { name: "Agendar agora" })).not.toBeInTheDocument();
    });

    it("sem WhatsApp, o número é o telefone, com link de ligar", async () => {
      // O perfil padrão do dublê tem telefone e não tem WhatsApp.
      montar(criarApiClientFalso({ agendaCheia: true }));

      const aviso = await screen.findByRole("region", { name: TITULO });
      expect(within(aviso).getByRole("link", { name: "(11) 3333-4444" })).toHaveAttribute(
        "href",
        "tel:+551133334444"
      );
      expect(screen.getByRole("link", { name: "Ligar para a barbearia" })).toHaveAttribute(
        "href",
        "tel:+551133334444"
      );
      expect(screen.queryByRole("button", { name: "Agendar agora" })).not.toBeInTheDocument();
    });

    it("sem nenhum contato, só a frase, e nenhum botão", async () => {
      const perfil = await criarApiClientFalso().publico.perfilDaBarbearia("gr-barber");
      montar(criarApiClientFalso({ agendaCheia: true, perfil: { ...perfil, telefone: null, whatsapp: null } }));

      const aviso = await screen.findByRole("region", { name: TITULO });
      expect(aviso).not.toHaveTextContent("no número");
      expect(screen.queryByRole("link", { name: /Chamar no WhatsApp|Ligar para a barbearia/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Agendar agora" })).not.toBeInTheDocument();
    });

    it("com horário, nada muda", async () => {
      montar();

      expect(await screen.findByRole("button", { name: "Agendar agora" })).toBeInTheDocument();
      expect(screen.queryByRole("region", { name: TITULO })).not.toBeInTheDocument();
    });

    it("se a pergunta falhar, a página segue como se tivesse horário", async () => {
      const falso = criarApiClientFalso({ agendaCheia: true });
      falso.publico.agendaCheia = async () => {
        throw new ErroDaApi(500, "erro_interno", "falhou");
      };
      montar(falso);

      expect(await screen.findByRole("button", { name: "Agendar agora" })).toBeInTheDocument();
      expect(screen.queryByRole("region", { name: TITULO })).not.toBeInTheDocument();
    });
  });

  // Dia por ordem de chegada (PRD ordem-de-chegada, marco 3): o link
  // sem horário por causa desses dias diz isso, e não "reservados"
  // (decisão do dono, 17/12) — também na janela mista.
  describe("agenda por ordem de chegada", () => {
    const TITULO = "Atendimento por ordem de chegada.";

    it("mostra o aviso de ordem de chegada com o contato e troca o Agendar pelo contato", async () => {
      montar(criarApiClientFalso({ agendaPorChegada: true }));

      const aviso = await screen.findByRole("region", { name: TITULO });
      expect(aviso).toHaveTextContent("Para mais informações, mande mensagem para a barbearia no número (11) 3333-4444.");
      expect(screen.getByRole("link", { name: "Ligar para a barbearia" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Agendar agora" })).not.toBeInTheDocument();
      expect(screen.queryByText("Todos os horários estão reservados.")).not.toBeInTheDocument();
    });

    it("a lista de horário diz que o dia é por ordem de chegada", async () => {
      const falso = criarApiClientFalso();
      falso.estado.perfil = {
        ...falso.estado.perfil,
        horarios: falso.estado.perfil.horarios.map((dia) =>
          dia.diaSemana === 6 && !dia.fechado ? { ...dia, porChegada: true } : dia
        ),
      };
      montar(falso);

      const sabado = (await screen.findByText("Sábado")).closest("li") as HTMLElement;
      expect(sabado).toHaveTextContent("ordem de chegada");
    });

    it("janela mista (por chegada e lotada): vale o texto de ordem de chegada", async () => {
      montar(criarApiClientFalso({ agendaCheia: true, agendaPorChegada: true }));

      expect(await screen.findByRole("region", { name: TITULO })).toBeInTheDocument();
      expect(screen.queryByText("Todos os horários estão reservados.")).not.toBeInTheDocument();
    });
  });

  it("com sessão, a página da barbearia leva aos agendamentos", async () => {
    localStorage.clear();
    sessaoDoCliente("gr-barber").gravar("token");
    montar();
    await waitFor(() => screen.getByRole("heading", { level: 1 }));

    expect(
      await screen.findByRole("link", { name: "Minha conta" })
    ).toHaveAttribute("href", "/gr-barber/minha-conta");
  });
});
