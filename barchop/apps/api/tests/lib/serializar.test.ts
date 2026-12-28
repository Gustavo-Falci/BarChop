import { describe, expect, it } from "vitest";
import { BigNumber, Prisma } from "@barchop/database";
import { APARENCIA_PADRAO, REGRAS_PADRAO } from "@barchop/formato";
import { dataParaDate, horaParaDate } from "../../src/lib/horas";
import {
  serializarAgendamento,
  serializarBarbearia,
  serializarCliente,
  serializarHorario,
  serializarServico,
} from "../../src/lib/serializar";

describe("serializarServico", () => {
  const url = (chave: string) => `https://arquivos.exemplo/${chave}`;

  it("a foto sai como URL pública; sem foto, null — a chave nunca sai", () => {
    const base = {
      id: "s1",
      nome: "Corte",
      duracaoMinutos: 30,
      preco: new BigNumber("40"),
      ativo: true,
      categoria: null,
      descricao: "Máquina e tesoura",
    };

    const com = serializarServico({ ...base, fotoChave: "barbearias/b/servicos/s1/f.png" }, url);
    const sem = serializarServico({ ...base, fotoChave: null }, url);

    expect(com.fotoUrl).toBe("https://arquivos.exemplo/barbearias/b/servicos/s1/f.png");
    expect(com.descricao).toBe("Máquina e tesoura");
    expect(sem.fotoUrl).toBeNull();
    expect(Object.keys(com)).not.toContain("fotoChave");
  });

  it("devolve o preço como string de duas casas", () => {
    const servico = serializarServico({
      id: "s1",
      nome: "Corte",
      duracaoMinutos: 45,
      preco: new BigNumber("45"),
      ativo: true,
      categoria: null,
      descricao: null,
      fotoChave: null,
    }, url);

    // O motivo de existir deste módulo: `new BigNumber("45")` sai
    // como "45" no JSON.stringify, sem as duas casas.
    expect(servico.preco).toBe("45.00");
    expect(JSON.parse(JSON.stringify(servico)).preco).toBe("45.00");
  });

  it("completa a segunda casa decimal", () => {
    expect(
      serializarServico({
        id: "s1",
        nome: "Barba",
        duracaoMinutos: 20,
        preco: new BigNumber("30.5"),
        ativo: true,
        categoria: null,
        descricao: null,
        fotoChave: null,
      }, url).preco
    ).toBe("30.50");
  });

  it("mantém ativo, que a listagem do barbeiro precisa ver", () => {
    expect(
      serializarServico({
        id: "s1",
        nome: "Antigo",
        duracaoMinutos: 30,
        preco: new BigNumber("10"),
        ativo: false,
        categoria: null,
        descricao: null,
        fotoChave: null,
      }, url).ativo
    ).toBe(false);
  });
});

describe("serializarHorario", () => {
  it("tira os segundos das colunas @db.Time", () => {
    const horario = serializarHorario({
      diaSemana: 1,
      horaAbertura: "09:00:00",
      horaFechamento: "18:30:00",
      fechado: false,
      porChegada: true,
    });

    expect(horario).toEqual({
      diaSemana: 1,
      horaAbertura: "09:00",
      horaFechamento: "18:30",
      fechado: false,
      porChegada: true,
    });
  });

  it("mantém null quando o dia está fechado", () => {
    expect(
      serializarHorario({
        diaSemana: 0,
        horaAbertura: null,
        horaFechamento: null,
        fechado: true,
        porChegada: false,
      })
    ).toEqual({
      diaSemana: 0,
      horaAbertura: null,
      horaFechamento: null,
      fechado: true,
      porChegada: false,
    });
  });
});

describe("serializarCliente", () => {
  it("troca senhaHash por temConta e nunca deixa o hash sair", () => {
    const cliente = serializarCliente({
      id: "c1",
      nome: "João",
      telefone: "11999998888",
      email: null,
      senhaHash: "scrypt$abc$def",
    });

    expect(cliente).toEqual({
      id: "c1",
      nome: "João",
      telefone: "11999998888",
      email: null,
      temConta: true,
    });
    expect(JSON.stringify(cliente)).not.toContain("scrypt$");
  });

  it("marca temConta como false quando o cliente não tem senha", () => {
    expect(
      serializarCliente({
        id: "c1",
        nome: "Maria",
        telefone: "11888887777",
        email: "maria@exemplo.com",
        senhaHash: null,
      }).temConta
    ).toBe(false);
  });
});

describe("serializarBarbearia", () => {
  it("devolve só os campos públicos, com as regras de agendamento", () => {
    expect(
      serializarBarbearia({
        id: "b1",
        nome: "Barbearia do Gu",
        slug: "barbearia-do-gu",
        telefone: null,
        endereco: null,
        logoChave: "barbearias/b1/logo/l1.webp",
        logoFormato: "redonda",
        sobre: "Corte na tesoura e barba na navalha.",
        whatsapp: "(11) 98888-7777",
        instagram: "gr.barber",
        comodidades: ["wifi"],
        formasDePagamento: ["pix"],
        capaChave: "barbearias/b1/capa/c1.png",
        aparencia: null,
        ordemCategorias: ["barba"],
        ...REGRAS_PADRAO,
      }, (chave) => `https://img.exemplo/${chave}`)
    ).toEqual({
      id: "b1",
      nome: "Barbearia do Gu",
      slug: "barbearia-do-gu",
      telefone: null,
      endereco: null,
      // Montada da chave, como a capa: o banco nunca guarda URL.
      logoUrl: "https://img.exemplo/barbearias/b1/logo/l1.webp",
      logoFormato: "redonda",
      sobre: "Corte na tesoura e barba na navalha.",
      whatsapp: "(11) 98888-7777",
      instagram: "gr.barber",
      comodidades: ["wifi"],
      formasDePagamento: ["pix"],
      capaUrl: "https://img.exemplo/barbearias/b1/capa/c1.png",
      // Nada publicado: o padrão (o tema BarChop).
      aparencia: APARENCIA_PADRAO,
      // Sempre inteira: a salva primeiro, o resto na ordem padrão.
      ordemCategorias: ["barba", "cabelo", "combo", "sobrancelha", "quimica", "infantil"],
      ...REGRAS_PADRAO,
    });
  });
});

describe("serializarAgendamento", () => {
  it("converte data, horas e preços dos serviços", () => {
    const agendamento = serializarAgendamento({
      id: "a1",
      data: dataParaDate("2026-09-10"),
      horaInicio: horaParaDate("10:00"),
      horaFim: horaParaDate("10:45"),
      status: "confirmado",
      origem: "cliente",
      observacoes: null,
      presencaConfirmadaEm: new Date("2026-09-09T15:30:00.000Z"),
      servicos: [
        {
          servicoId: "s1",
          precoNoMomento: new Prisma.Decimal("45"),
          duracaoNoMomento: 45,
          servico: { nome: "Corte" },
        },
      ],
      barbeiro: { id: "b1", nome: "Rafael" },
    });

    expect(agendamento).toEqual({
      id: "a1",
      barbeiro: { id: "b1", nome: "Rafael" },
      data: "2026-09-10",
      horaInicio: "10:00",
      horaFim: "10:45",
      status: "confirmado",
      origem: "cliente",
      observacoes: null,
      presencaConfirmadaEm: "2026-09-09T15:30:00.000Z",
      servicos: [
        {
          servicoId: "s1",
          nome: "Corte",
          precoNoMomento: "45.00",
          duracaoNoMomento: 45,
        },
      ],
    });
  });
});
