import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarApiClientFalso } from "@barchop/api-client";
import type { CategoriaDeServico } from "@barchop/types";
import { ProvedorDaApi } from "../../src/api/ProvedorDaApi";
import { PerfilDaBarbearia } from "../../src/telas/PerfilDaBarbearia";
import { CadastroDeServico } from "../../src/telas/painel/CadastroDeServico";
import { ComunicacaoDaBarbearia } from "../../src/telas/painel/configuracoes/ComunicacaoDaBarbearia";
import { DadosDoNegocio } from "../../src/telas/painel/configuracoes/DadosDoNegocio";
import { navegacaoFalsa } from "../ajudantes/navegacao";
import { montarPainel } from "../ajudantes/painel";

const TERCA_10H = new Date("2026-09-29T10:00:00-03:00");

function montarPagina(falso: ReturnType<typeof criarApiClientFalso>) {
  render(
    <ProvedorDaApi valor={falso}>
      <PerfilDaBarbearia agora={TERCA_10H} />
    </ProvedorDaApi>
  );
}

async function comPagina(edicao: Parameters<ReturnType<typeof criarApiClientFalso>["barbeiro"]["atualizarMinhaBarbearia"]>[0]) {
  const falso = criarApiClientFalso();
  await falso.barbeiro.atualizarMinhaBarbearia(edicao);
  return falso;
}

describe("página da barbearia rica", () => {
  beforeEach(() => {
    localStorage.clear();
    navegacaoFalsa.redefinir({ params: { slug: "gr-barber" } });
  });

  it("contatos: WhatsApp, Instagram e o mapa pelo endereço, em outra aba", async () => {
    montarPagina(await comPagina({ whatsapp: "(11) 98888-7777", instagram: "gr.barber" }));

    const whatsapp = await screen.findByRole("link", { name: /whatsapp/i });
    expect(whatsapp).toHaveAttribute("href", "https://wa.me/5511988887777");
    expect(screen.getByRole("link", { name: /@gr\.barber/ })).toHaveAttribute(
      "href",
      "https://instagram.com/gr.barber"
    );
    const mapa = screen.getByRole("link", { name: /ver no mapa/i });
    expect(mapa.getAttribute("href")).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Rua das Tesouras, 123")}`
    );
    for (const link of [whatsapp, mapa]) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link.getAttribute("rel")).toContain("noopener");
    }
  });

  it("mapa e contatos ficam juntos no topo, abaixo do nome", async () => {
    montarPagina(await comPagina({ whatsapp: "(11) 98888-7777", instagram: "gr.barber" }));

    await screen.findByRole("heading", { level: 1 });
    const atalhos = within(screen.getByRole("banner")).getByRole("list", {
      name: /como chegar e falar/i,
    });
    expect(within(atalhos).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Ver no mapa",
      "WhatsApp",
      "@gr.barber",
    ]);
  });

  it("sem WhatsApp nem Instagram, sem esses links", async () => {
    montarPagina(criarApiClientFalso());

    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("link", { name: /whatsapp/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /instagram|@/i })).toBeNull();
  });

  it("comodidades e formas de pagamento com os nomes de gente", async () => {
    montarPagina(await comPagina({ comodidades: ["wifi", "cafe"], formasDePagamento: ["pix", "credito"] }));

    const comodidades = await screen.findByRole("region", { name: /comodidades/i });
    expect(within(comodidades).getByText("Wi-Fi")).toBeInTheDocument();
    expect(within(comodidades).getByText("Café")).toBeInTheDocument();
    const pagamento = screen.getByRole("region", { name: /pagamento/i });
    expect(within(pagamento).getByText("Pix")).toBeInTheDocument();
    expect(within(pagamento).getByText("Cartão de crédito")).toBeInTheDocument();
  });

  it("sem comodidade nem pagamento cadastrados, as seções não aparecem", async () => {
    montarPagina(criarApiClientFalso());

    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("region", { name: /comodidades/i })).toBeNull();
    expect(screen.queryByRole("region", { name: /pagamento/i })).toBeNull();
  });

  it("serviços por categoria, na ordem da lista e com o rótulo; os sem categoria por último", async () => {
    const falso = criarApiClientFalso({
      servicos: [
        { id: "s1", nome: "Barba", duracaoMinutos: 20, preco: "25.00", ativo: true, categoria: "barba", descricao: null, fotoUrl: null },
        { id: "s2", nome: "Pigmentação", duracaoMinutos: 30, preco: "50.00", ativo: true, categoria: "quimica", descricao: null, fotoUrl: null },
        { id: "s3", nome: "Corte", duracaoMinutos: 30, preco: "40.00", ativo: true, categoria: "cabelo", descricao: null, fotoUrl: null },
        { id: "s4", nome: "Degradê", duracaoMinutos: 40, preco: "45.00", ativo: true, categoria: "cabelo", descricao: null, fotoUrl: null },
        { id: "s5", nome: "Sobrancelha", duracaoMinutos: 15, preco: "15.00", ativo: true, categoria: null, descricao: null, fotoUrl: null },
      ],
    });
    montarPagina(falso);

    await screen.findByText("Pigmentação");
    const titulos = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titulos).toEqual(["Cabelo", "Barba", "Química e tratamentos", "Outros serviços"]);
    const cabelo = screen.getByRole("region", { name: "Cabelo" });
    expect(within(cabelo).getByText("Corte")).toBeInTheDocument();
    expect(within(cabelo).getByText("Degradê")).toBeInTheDocument();
    // A contagem vem ao lado do título (onda B), fora do h3: o nome da
    // seção continua sendo só a categoria.
    expect(within(cabelo).getByText("2 serviços")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Barba" })).getByText("1 serviço")).toBeInTheDocument();
  });

  it("categoria fora da lista vai pra \"Outros serviços\", não some", async () => {
    // Um valor que a lista não conhece (o "Cebelo" de antes da migração,
    // ou uma categoria nova da API antes do web) não pode esconder o
    // serviço da página: cai na sobra.
    const desconhecida = "Cebelo" as CategoriaDeServico;
    const falso = criarApiClientFalso({
      servicos: [
        { id: "s1", nome: "Corte social", duracaoMinutos: 30, preco: "40.00", ativo: true, categoria: desconhecida, descricao: null, fotoUrl: null },
        { id: "s2", nome: "Barba", duracaoMinutos: 20, preco: "25.00", ativo: true, categoria: "barba", descricao: null, fotoUrl: null },
      ],
    });
    montarPagina(falso);

    const outros = await screen.findByRole("region", { name: "Outros serviços" });
    expect(within(outros).getByText("Corte social")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Barba",
      "Outros serviços",
    ]);
  });

  it("só categoria fora da lista: lista única, com o serviço", async () => {
    const desconhecida = "Cebelo" as CategoriaDeServico;
    montarPagina(
      criarApiClientFalso({
        servicos: [
          { id: "s1", nome: "Corte social", duracaoMinutos: 30, preco: "40.00", ativo: true, categoria: desconhecida, descricao: null, fotoUrl: null },
        ],
      })
    );

    // O link do serviço pro agendamento, não um texto solto em outro lugar.
    expect(await screen.findByRole("link", { name: /Corte social/ })).toBeInTheDocument();
    expect(screen.queryAllByRole("heading", { level: 3 })).toEqual([]);
  });

  it("sem categoria nenhuma, a lista fica como era, sem subtítulo", async () => {
    montarPagina(criarApiClientFalso());

    await screen.findByText("Corte");
    expect(screen.queryAllByRole("heading", { level: 3 })).toEqual([]);
  });

  const HORARIOS_DO_CORTE = [
    {
      servicoId: "s1",
      horarios: [
        { data: "2026-09-29", horaInicio: "11:00" },
        { data: "2026-09-30", horaInicio: "09:00" },
        { data: "2026-10-02", horaInicio: "14:30" },
      ],
    },
  ];

  // Os próximos horários nos cards (16/12): só com a opção da Aparência
  // ligada. Desligada (o padrão), os cards vêm sem eles.
  it("com a opção desligada (o padrão), os cards vêm sem os próximos horários", async () => {
    montarPagina(criarApiClientFalso({ proximosHorarios: HORARIOS_DO_CORTE }));

    await screen.findByText("Corte");
    expect(screen.queryByRole("list", { name: /próximos horários/i })).toBeNull();
    expect(screen.queryByText("Próximos:")).toBeNull();
  });

  it("os próximos horários de cada serviço levam direto à confirmação", async () => {
    const falso = criarApiClientFalso({ proximosHorarios: HORARIOS_DO_CORTE });
    await falso.barbeiro.salvarProximosHorarios(true);
    montarPagina(falso);

    const proximos = await screen.findByRole("list", { name: /próximos horários de corte/i });
    const links = within(proximos).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["hoje 11:00", "amanhã 09:00", "sex 02/10 14:30"]);
    expect(links[0]).toHaveAttribute(
      "href",
      "/gr-barber/agendar/confirmar?servicos=s1&data=2026-09-29&hora=11%3A00"
    );
  });

  // Marco 3 do PRD ordem-de-chegada: o dia por chegada entra na lista na
  // ordem das datas, sem link — ali não se agenda (decisão do dono, 17/12).
  it("os próximos horários citam o dia por ordem de chegada, sem link, na ordem das datas", async () => {
    const falso = criarApiClientFalso({
      proximosHorarios: [{ ...HORARIOS_DO_CORTE[0]!, diaPorChegada: "2026-10-01" }],
    });
    await falso.barbeiro.salvarProximosHorarios(true);
    montarPagina(falso);

    const proximos = await screen.findByRole("list", { name: /próximos horários de corte/i });
    expect(within(proximos).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "hoje 11:00",
      "amanhã 09:00",
      "qui 01/10 · ordem de chegada",
      "sex 02/10 14:30",
    ]);
    expect(within(proximos).getAllByRole("link")).toHaveLength(3);
  });

  it("só o dia por chegada, sem horário: a lista cita o dia", async () => {
    const falso = criarApiClientFalso({
      proximosHorarios: [{ servicoId: "s1", horarios: [], diaPorChegada: "2026-10-03" }],
    });
    await falso.barbeiro.salvarProximosHorarios(true);
    montarPagina(falso);

    const proximos = await screen.findByRole("list", { name: /próximos horários de corte/i });
    expect(proximos).toHaveTextContent("sáb 03/10 · ordem de chegada");
  });

  it("serviço sem horário próximo não mostra a lista", async () => {
    montarPagina(criarApiClientFalso());

    await screen.findByText("Corte");
    expect(screen.queryByRole("list", { name: /próximos horários/i })).toBeNull();
  });
});

describe("página da barbearia nas configurações", () => {
  beforeEach(() => {
    localStorage.clear();
    navegacaoFalsa.redefinir({ pathname: "/painel/configuracoes" });
  });

  // Painel v2: contatos moram em Comunicação; comodidades e pagamento,
  // na aba Comodidades de Dados do negócio. Cada um salva o seu.
  it("o dono grava os contatos; o @ digitado sai", async () => {
    const falso = criarApiClientFalso();
    const original = falso.barbeiro.atualizarMinhaBarbearia;
    const atualizar = vi.fn(original);
    falso.barbeiro.atualizarMinhaBarbearia = atualizar;
    montarPainel(<ComunicacaoDaBarbearia />, falso);

    await userEvent.type(await screen.findByLabelText(/^whatsapp/i), "11988887777");
    await userEvent.type(screen.getByLabelText(/^instagram/i), "@gr.barber");
    await userEvent.click(within(screen.getByRole("region", { name: "Mudanças" })).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(atualizar).toHaveBeenCalledWith({
        telefone: "(11) 3333-4444",
        whatsapp: "(11) 98888-7777",
        instagram: "gr.barber",
      })
    );
  });

  it("o dono grava comodidades e pagamento", async () => {
    navegacaoFalsa.redefinir({ pathname: "/painel/configuracoes/dados-do-negocio", query: { aba: "comodidades" } });
    const falso = criarApiClientFalso();
    const original = falso.barbeiro.atualizarMinhaBarbearia;
    const atualizar = vi.fn(original);
    falso.barbeiro.atualizarMinhaBarbearia = atualizar;
    montarPainel(<DadosDoNegocio />, falso);

    await userEvent.click(await screen.findByRole("checkbox", { name: "Wi-Fi" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Pix" }));
    await userEvent.click(within(screen.getByRole("region", { name: "Mudanças" })).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(atualizar).toHaveBeenCalledWith({ comodidades: ["wifi"], formasDePagamento: ["pix"] })
    );
  });

  it("chega marcado com o que já foi salvo", async () => {
    navegacaoFalsa.redefinir({ pathname: "/painel/configuracoes/dados-do-negocio", query: { aba: "comodidades" } });
    const falso = await comPagina({ comodidades: ["cafe"], formasDePagamento: ["dinheiro"] });
    montarPainel(<DadosDoNegocio />, falso);

    expect(await screen.findByRole("checkbox", { name: "Café" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Dinheiro" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Wi-Fi" })).not.toBeChecked();
  });

  it("o instagram salvo chega preenchido na Comunicação", async () => {
    montarPainel(<ComunicacaoDaBarbearia />, await comPagina({ instagram: "gr.barber" }));

    expect(await screen.findByDisplayValue("gr.barber")).toBeInTheDocument();
  });

  it("instagram com link inteiro avisa em vez de mandar pra API", async () => {
    const falso = criarApiClientFalso();
    const atualizar = vi.fn(falso.barbeiro.atualizarMinhaBarbearia);
    falso.barbeiro.atualizarMinhaBarbearia = atualizar;
    montarPainel(<ComunicacaoDaBarbearia />, falso);

    await userEvent.type(await screen.findByLabelText(/^instagram/i), "https://instagram.com/gr");
    await userEvent.click(within(screen.getByRole("region", { name: "Mudanças" })).getByRole("button", { name: "Salvar" }));

    expect(await screen.findByText(/sem o link: algo como/i)).toBeInTheDocument();
    expect(atualizar).not.toHaveBeenCalled();
  });
});

describe("categoria no cadastro de serviço", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  // A categoria numa linha que abre a folha (redesenho dos detalhes,
  // PR 7): as sete pílulas quebravam em três linhas.
  async function abrirCategoria() {
    await userEvent.click(await screen.findByRole("button", { name: /^categoria/i }));
    return within(screen.getByRole("dialog"));
  }

  async function usar() {
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Usar esta" }));
  }

  it("a categoria é escolhida da lista, sem campo de texto", async () => {
    navegacaoFalsa.redefinir({ pathname: "/painel/servicos/novo" });
    montarPainel(<CadastroDeServico />, criarApiClientFalso());

    expect(await screen.findByRole("button", { name: /^categoria/i })).toHaveTextContent("Sem categoria");
    const folha = await abrirCategoria();
    const grupo = folha.getByRole("group", { name: "Categoria" });
    expect(within(grupo).getAllByRole("radio").map((r) => r.closest("label")?.textContent)).toEqual([
      "Sem categoria",
      "Cabelo",
      "Barba",
      "Combo",
      "Sobrancelha",
      "Química e tratamentos",
      "Infantil",
    ]);
    expect(within(grupo).getByRole("radio", { name: "Sem categoria" })).toBeChecked();
    expect(screen.queryByRole("textbox", { name: /categoria/i })).toBeNull();
  });

  it("o serviço novo leva a categoria", async () => {
    navegacaoFalsa.redefinir({ pathname: "/painel/servicos/novo" });
    const falso = criarApiClientFalso();
    const criar = vi.fn(falso.barbeiro.criarServico);
    falso.barbeiro.criarServico = criar;
    montarPainel(<CadastroDeServico />, falso);

    await userEvent.type(await screen.findByLabelText(/^nome/i), "Pigmentação");
    await userEvent.type(screen.getByLabelText(/duração/i), "30");
    await userEvent.type(screen.getByLabelText(/preço/i), "50,00");
    const folha = await abrirCategoria();
    await userEvent.click(folha.getByRole("radio", { name: "Química e tratamentos" }));
    await usar();
    expect(screen.getByRole("button", { name: /^categoria/i })).toHaveTextContent(
      "Na sua página, aparece em “Química e tratamentos”."
    );
    await userEvent.click(screen.getByRole("button", { name: /^cadastrar$/i }));

    await waitFor(() =>
      expect(criar).toHaveBeenCalledWith(expect.objectContaining({ categoria: "quimica" }))
    );
  });

  it("fechar a folha sem usar deixa a categoria como estava", async () => {
    navegacaoFalsa.redefinir({ pathname: "/painel/servicos/novo" });
    montarPainel(<CadastroDeServico />, criarApiClientFalso());

    const folha = await abrirCategoria();
    await userEvent.click(folha.getByRole("radio", { name: "Barba" }));
    await userEvent.click(folha.getByRole("button", { name: "Fechar" }));

    expect(screen.getByRole("button", { name: /^categoria/i })).toHaveTextContent("Sem categoria");
  });

  it("na edição, \"Sem categoria\" manda null, e a barra diz o antes e o depois", async () => {
    navegacaoFalsa.redefinir({ pathname: "/painel/servicos/s1", params: { id: "s1" } });
    const falso = criarApiClientFalso({
      servicos: [
        { id: "s1", nome: "Corte", duracaoMinutos: 30, preco: "40.00", ativo: true, categoria: "cabelo", descricao: null, fotoUrl: null },
      ],
    });
    const atualizar = vi.fn(falso.barbeiro.atualizarServico);
    falso.barbeiro.atualizarServico = atualizar;
    montarPainel(<CadastroDeServico />, falso);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^categoria/i })).toHaveTextContent("Cabelo")
    );
    const folha = await abrirCategoria();
    expect(folha.getByRole("radio", { name: "Cabelo" })).toBeChecked();
    await userEvent.click(folha.getByRole("radio", { name: "Sem categoria" }));
    await usar();
    const barra = screen.getByRole("region", { name: "Mudanças" });
    expect(barra).toHaveTextContent("Categoria: Cabelo → Sem categoria");
    await userEvent.click(within(barra).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(atualizar).toHaveBeenCalledWith("s1", expect.objectContaining({ categoria: null }))
    );
  });

  it("na edição, categoria fora da lista abre como \"Sem categoria\" e salva null", async () => {
    // Senão nenhuma opção fica marcada e o salvar devolveria o valor
    // velho, que a API recusa com 400. Abrir assim não é mudança: a barra
    // aparece pelo nome, e o salvar leva o null junto.
    navegacaoFalsa.redefinir({ pathname: "/painel/servicos/s1", params: { id: "s1" } });
    const falso = criarApiClientFalso({
      servicos: [
        { id: "s1", nome: "Corte", duracaoMinutos: 30, preco: "40.00", ativo: true, categoria: "Cebelo" as CategoriaDeServico, descricao: null, fotoUrl: null },
      ],
    });
    const atualizar = vi.fn(falso.barbeiro.atualizarServico);
    falso.barbeiro.atualizarServico = atualizar;
    montarPainel(<CadastroDeServico />, falso);

    await screen.findByDisplayValue("Corte");
    expect(screen.getByRole("button", { name: /^categoria/i })).toHaveTextContent("Sem categoria");
    expect(screen.queryByRole("region", { name: "Mudanças" })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^nome$/i), " social");
    const barra = screen.getByRole("region", { name: "Mudanças" });
    await userEvent.click(within(barra).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(atualizar).toHaveBeenCalledWith("s1", expect.objectContaining({ categoria: null }))
    );
  });
});
