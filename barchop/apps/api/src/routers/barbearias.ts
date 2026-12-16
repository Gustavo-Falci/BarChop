import { Prisma, prisma } from "@barchop/database";
import {
  ANTECEDENCIAS_MINUTOS,
  BOTOES,
  CANTOS,
  CARDS,
  CATEGORIAS_DE_SERVICO,
  COMODIDADES,
  FONTES_DO_TEXTO,
  FONTES_DOS_TITULOS,
  IDS_DOS_TEMAS,
  LAYOUTS_DOS_SERVICOS,
  MODOS_DE_COR,
  NOVE_CORES,
  TAMANHOS_DO_TEXTO,
  FORMAS_DE_PAGAMENTO,
  FORMATOS_DA_LOGO,
  INTERVALOS_MINUTOS,
  JANELAS_DIAS,
  PADRAO_INSTAGRAM,
  PRAZOS_HORAS,
  areasTocadas,
  juntarAreas,
  normalizarAparencia,
  type Aparencia,
} from "@barchop/formato";
import { pedirConferenciaDaAgenda } from "../lib/agenda-cheia-avisos";
import { conflito } from "../lib/erro-http";
import { foraDoLink } from "../lib/assinatura";
import { PODE_ATENDER } from "../lib/disponibilidade";
import { enfileirarLembretesFuturos } from "../lib/lembrete";
import { normalizarTelefone } from "../lib/telefone";
import { PADRAO_SLUG, PADRAO_TELEFONE } from "../lib/padroes";
import { serializarBarbearia, serializarBarbeariaDoPainel } from "../lib/serializar";
import { completarSemana } from "./horarios";
import { exigirPapel } from "../plugins/auth";
import type { App } from "../tipos";

// A tela de Configurações edita estes campos. `slug` fica fora: o link
// é único pra sempre e só o suporte troca, aprovando um pedido do dono
// (routers/solicitacao-de-link.ts e routers/suporte.ts). `id` e `barbeariaId`
// também ficam fora, e o additionalProperties: false é o que faz um
// corpo com barbeariaId virar 400 em vez de ser ignorado em silêncio.
const corpoPatchBarbearia = {
  type: "object",
  additionalProperties: false,
  minProperties: 1,
  properties: {
    nome: { type: "string", minLength: 2, maxLength: 120 },
    telefone: {
      type: ["string", "null"],
      pattern: PADRAO_TELEFONE,
      maxLength: 20,
    },
    endereco: { type: ["string", "null"], maxLength: 255 },
    // O texto que a home pública mostra. `null` limpa; o limite é o
    // mesmo da coluna, senão o banco recusaria com 500 o que o schema
    // deixou passar.
    //
    // Texto puro, nunca HTML: ele é renderizado como filho de um
    // elemento React, que escapa por padrão. Quem for dar formatação a
    // isso um dia resolve com `white-space: pre-line` no CSS — jamais
    // com dangerouslySetInnerHTML, que transformaria este campo num
    // XSS armazenado servido na página mais pública do produto.
    sobre: { type: ["string", "null"], maxLength: 1000 },
    // Só a moldura da logo: o arquivo entra por POST /barbearias/me/logo
    // (routers/imagens.ts), nunca como URL digitada — `logoUrl` aqui vira
    // 400 pelo additionalProperties.
    logoFormato: { type: "string", enum: [...FORMATOS_DA_LOGO] },
    // Quanto antes do horário sai o lembrete. Mudar não move os que já
    // estão na fila: a antecedência é lida quando o lembrete é agendado.
    lembreteAntecedenciaHoras: { type: "integer", enum: [2, 12, 24] },
    // O interruptor do lembrete (G2c). Ligar enfileira os futuros.
    lembreteAtivo: { type: "boolean" },
    // A página rica (bloco E1). WhatsApp é normalizado como o telefone.
    // Instagram é o @ sem o @, nunca URL: a página monta o link.
    // Comodidades e pagamento são listas fechadas, de @barchop/formato.
    whatsapp: { type: ["string", "null"], pattern: PADRAO_TELEFONE, maxLength: 20 },
    instagram: { type: ["string", "null"], pattern: PADRAO_INSTAGRAM },
    comodidades: {
      type: "array",
      uniqueItems: true,
      items: { type: "string", enum: [...COMODIDADES] },
    },
    formasDePagamento: {
      type: "array",
      uniqueItems: true,
      items: { type: "string", enum: [...FORMAS_DE_PAGAMENTO] },
    },
    // As regras de agendamento (painel v2, marco 3): listas fechadas de
    // @barchop/formato/regras, com o CHECK do banco nos mesmos valores.
    // `janelaDias: null` é sem limite.
    intervaloMinutos: { type: "integer", enum: [...INTERVALOS_MINUTOS] },
    antecedenciaMinutos: { type: "integer", enum: [...ANTECEDENCIAS_MINUTOS] },
    aceitaMesmoDia: { type: "boolean" },
    janelaDias: { type: ["integer", "null"], enum: [...JANELAS_DIAS, null] },
    cabeAntesDeFechar: { type: "boolean" },
    logoDepoisDoAnterior: { type: "boolean" },
    prazoRemarcarHoras: { type: "integer", enum: [...PRAZOS_HORAS] },
    prazoCancelarHoras: { type: "integer", enum: [...PRAZOS_HORAS] },
  },
} as const;

// As regras que entram na grade de horários do link (lib/regras.ts). Os
// prazos de remarcar e cancelar não mudam o que o link oferece.
const REGRAS_DA_LOTACAO = [
  "intervaloMinutos",
  "antecedenciaMinutos",
  "aceitaMesmoDia",
  "janelaDias",
  "cabeAntesDeFechar",
  "logoDepoisDoAnterior",
] as const;

// A Aparência inteira, como a tela manda: todo campo obrigatório e nada
// a mais. As cores vão parar num <style> da página pública, então o hex
// é estrito (6 dígitos, nada depois) — o que não casa nem chega ao banco.
const PADRAO_HEX = "^#[0-9A-Fa-f]{6}$";
const coresDoModo = {
  type: "object",
  additionalProperties: false,
  properties: Object.fromEntries(NOVE_CORES.map((nome) => [nome, { type: "string", pattern: PADRAO_HEX }])),
} as const;
const corpoAparencia = {
  type: "object",
  additionalProperties: false,
  required: [
    "tema",
    "modoPadrao",
    "clienteTrocaModo",
    "fonte",
    "fonteDosTitulos",
    "tamanhoDoTexto",
    "cantos",
    "botao",
    "cards",
    "cores",
    "layoutDosServicos",
  ],
  properties: {
    tema: { type: "string", enum: [...IDS_DOS_TEMAS] },
    modoPadrao: { type: "string", enum: [...MODOS_DE_COR] },
    clienteTrocaModo: { type: "boolean" },
    fonte: { type: "string", enum: [...FONTES_DO_TEXTO] },
    fonteDosTitulos: { type: ["string", "null"], enum: [...FONTES_DOS_TITULOS, null] },
    tamanhoDoTexto: { type: "string", enum: [...TAMANHOS_DO_TEXTO] },
    cantos: { type: "string", enum: [...CANTOS] },
    botao: { type: "string", enum: [...BOTOES] },
    cards: { type: "string", enum: [...CARDS] },
    cores: {
      type: "object",
      additionalProperties: false,
      required: ["claro", "escuro"],
      properties: { claro: coresDoModo, escuro: coresDoModo },
    },
    layoutDosServicos: { type: "string", enum: [...LAYOUTS_DOS_SERVICOS] },
    // Fora do `required`: o painel aberto antes do deploy manda o
    // rascunho sem ele, e o normalizarAparencia desliga.
    mostrarProximosHorarios: { type: "boolean" },
  },
} as const;

// Comparar duas aparências: normalizadas, as chaves saem sempre na mesma
// ordem, e o JSON basta.
function mesmaAparencia(a: unknown, b: unknown): boolean {
  return JSON.stringify(normalizarAparencia(a)) === JSON.stringify(normalizarAparencia(b));
}

export function registrarRotasBarbeariasProtegidas(app: App): void {
  // A leitura do painel. Antes dela, Configurações lia a própria
  // barbearia pela rota pública por slug — o painel dependia de uma
  // rota aberta pra exibir o que ele mesmo escreve.
  app.get("/barbearias/me", async (request) => {
    const barbearia = await prisma.barbearia.findUniqueOrThrow({
      where: { id: request.user.barbeariaId },
    });

    return serializarBarbeariaDoPainel(barbearia, app.armazenamento.urlPublica);
  });

  app.patch(
    "/barbearias/me",
    { schema: { body: corpoPatchBarbearia }, onRequest: exigirPapel("dono") },
    async (request) => {
      // O id sai do token. Não existe rota `/barbearias/:id` de escrita:
      // sem id na URL não há o que escopar errado.
      // `telefone` sai do corpo pra ser normalizado; o resto vai
      // direto, porque o additionalProperties: false já garantiu que só
      // há campo editável ali.
      const { telefone, whatsapp, ...resto } = request.body;

      const antes = await prisma.barbearia.findUniqueOrThrow({
        where: { id: request.user.barbeariaId },
        select: { lembreteAtivo: true, areasDecididas: true },
      });
      const barbearia = await prisma.barbearia.update({
        where: { id: request.user.barbeariaId },
        data: {
          ...resto,
          // Cada campo enviado decide a área dele (painel v2), no mesmo
          // update: um PATCH recusado pelo schema nem chega aqui.
          areasDecididas: juntarAreas(antes.areasDecididas, areasTocadas(request.body)),
          ...(telefone !== undefined
            ? { telefone: normalizarTelefone(telefone) }
            : {}),
          ...(whatsapp !== undefined ? { whatsapp: normalizarTelefone(whatsapp) } : {}),
        },
      });

      // Só na virada de desligado pra ligado, e depois de gravar: os
      // agendamentos que entraram com ele desligado ganham o lembrete.
      if (!antes.lembreteAtivo && barbearia.lembreteAtivo) {
        await enfileirarLembretesFuturos({ fila: app.fila, log: request.log }, barbearia.id);
      }
      // A lotação "parada" (plano agenda-cheia-lotacao-parada): a regra
      // que muda a grade muda os horários do link sem agendamento mudar.
      if (REGRAS_DA_LOTACAO.some((campo) => request.body[campo] !== undefined)) {
        await pedirConferenciaDaAgenda({ fila: app.fila, log: request.log }, barbearia.id);
      }

      return serializarBarbeariaDoPainel(barbearia, app.armazenamento.urlPublica);
    }
  );

  // A ordem das seções de serviço (arrastar e reordenar, PR 2). Pode vir
  // parcial: a que faltar vai pro fim, na ordem padrão — a resposta já
  // traz a lista inteira (`ordenarCategorias`). Repetida ou fora da lista
  // é 400 pelo schema; o CHECK do banco é a última barreira.
  app.put(
    "/barbearias/me/categorias/ordem",
    {
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["categorias"],
          properties: {
            categorias: {
              type: "array",
              uniqueItems: true,
              maxItems: CATEGORIAS_DE_SERVICO.length,
              items: { type: "string", enum: [...CATEGORIAS_DE_SERVICO] },
            },
          },
        },
      },
      onRequest: exigirPapel("dono"),
    },
    async (request) => {
      const barbearia = await prisma.barbearia.update({
        where: { id: request.user.barbeariaId },
        data: { ordemCategorias: request.body.categorias },
      });
      return serializarBarbeariaDoPainel(barbearia, app.armazenamento.urlPublica);
    }
  );

  // A Aparência (plano aparencia.plan.md, marco B). O rascunho fica no
  // servidor até o dono publicar ou descartar (decisão do dono,
  // 2026-10-11); a página pública só lê o que está no ar.
  app.put(
    "/barbearias/me/aparencia/rascunho",
    { schema: { body: corpoAparencia }, onRequest: exigirPapel("dono") },
    async (request) => {
      const id = request.user.barbeariaId;
      const { aparencia } = await prisma.barbearia.findUniqueOrThrow({ where: { id }, select: { aparencia: true } });
      // Hex em maiúsculas e as chaves na ordem de sempre. Igual ao que
      // está no ar = nada pendente.
      const rascunho = normalizarAparencia(request.body);
      const barbearia = await prisma.barbearia.update({
        where: { id },
        data: {
          aparenciaRascunho: mesmaAparencia(rascunho, aparencia)
            ? Prisma.DbNull
            : (rascunho as unknown as Prisma.InputJsonObject),
        },
      });
      return serializarBarbeariaDoPainel(barbearia, app.armazenamento.urlPublica);
    }
  );

  app.post(
    "/barbearias/me/aparencia/publicar",
    { onRequest: exigirPapel("dono") },
    async (request) => {
      const id = request.user.barbeariaId;
      const { aparenciaRascunho, areasDecididas } = await prisma.barbearia.findUniqueOrThrow({
        where: { id },
        select: { aparenciaRascunho: true, areasDecididas: true },
      });
      if (aparenciaRascunho === null) throw conflito("não há rascunho da aparência para publicar");
      const barbearia = await prisma.barbearia.update({
        where: { id },
        data: {
          aparencia: normalizarAparencia(aparenciaRascunho) as unknown as Prisma.InputJsonObject,
          aparenciaRascunho: Prisma.DbNull,
          // Publicar é decidir a área (como salvar, nas outras).
          areasDecididas: juntarAreas(areasDecididas, ["aparencia"]),
        },
      });
      return serializarBarbeariaDoPainel(barbearia, app.armazenamento.urlPublica);
    }
  );

  // O que salva na hora (como logo e capa), sem passar pelo Publicar: o
  // layout dos serviços e os próximos horários nos cards. Com um
  // rascunho pendente, ele também leva a mudança: o rascunho é a
  // aparência inteira, e publicar depois traria o valor antigo de volta.
  async function salvarNaHora(barbeariaId: string, mudanca: Partial<Aparencia>) {
    const antes = await prisma.barbearia.findUniqueOrThrow({
      where: { id: barbeariaId },
      select: { aparencia: true, aparenciaRascunho: true, areasDecididas: true },
    });
    const noAr = { ...normalizarAparencia(antes.aparencia), ...mudanca };
    const rascunho =
      antes.aparenciaRascunho === null ? null : { ...normalizarAparencia(antes.aparenciaRascunho), ...mudanca };
    const barbearia = await prisma.barbearia.update({
      where: { id: barbeariaId },
      data: {
        aparencia: noAr as unknown as Prisma.InputJsonObject,
        aparenciaRascunho:
          rascunho === null || mesmaAparencia(rascunho, noAr)
            ? Prisma.DbNull
            : (rascunho as unknown as Prisma.InputJsonObject),
        areasDecididas: juntarAreas(antes.areasDecididas, ["aparencia"]),
      },
    });
    return serializarBarbeariaDoPainel(barbearia, app.armazenamento.urlPublica);
  }

  app.put(
    "/barbearias/me/aparencia/layout-dos-servicos",
    {
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["layoutDosServicos"],
          properties: { layoutDosServicos: { type: "string", enum: [...LAYOUTS_DOS_SERVICOS] } },
        },
      },
      onRequest: exigirPapel("dono"),
    },
    async (request) => {
      const { layoutDosServicos } = request.body as { layoutDosServicos: (typeof LAYOUTS_DOS_SERVICOS)[number] };
      return salvarNaHora(request.user.barbeariaId, { layoutDosServicos });
    }
  );

  // Os próximos horários nos cards dos serviços (16/12): desligados por
  // padrão; o dono liga e desliga em Aparência › Serviços.
  app.put(
    "/barbearias/me/aparencia/proximos-horarios",
    {
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["mostrarProximosHorarios"],
          properties: { mostrarProximosHorarios: { type: "boolean" } },
        },
      },
      onRequest: exigirPapel("dono"),
    },
    async (request) => {
      const { mostrarProximosHorarios } = request.body as { mostrarProximosHorarios: boolean };
      return salvarNaHora(request.user.barbeariaId, { mostrarProximosHorarios });
    }
  );

  app.delete(
    "/barbearias/me/aparencia/rascunho",
    { onRequest: exigirPapel("dono") },
    async (request) => {
      const barbearia = await prisma.barbearia.update({
        where: { id: request.user.barbeariaId },
        data: { aparenciaRascunho: Prisma.DbNull },
      });
      return serializarBarbeariaDoPainel(barbearia, app.armazenamento.urlPublica);
    }
  );
}

// Mesmo pattern do slug no signup: é ele que forma o link público, e um
// slug fora do formato não chega nem a consultar o banco.
const paramsSlug = {
  type: "object",
  required: ["slug"],
  additionalProperties: false,
  properties: { slug: { type: "string", pattern: PADRAO_SLUG } },
} as const;

// Pública de propósito: é a landing que o cliente abre pelo link do
// WhatsApp, sem conta nenhuma. Fica fora do escopo protegido do app.ts.
export function registrarRotasBarbeariasPublicas(app: App): void {
  app.get(
    "/barbearias/:slug",
    { schema: { params: paramsSlug } },
    async (request) => {
      // O slug atual ou um que a barbearia já teve: o link antigo
      // circulou, e o `slug` da resposta é o atual — o site compara e
      // redireciona. Os dois nunca acham barbearias diferentes: um slug,
      // atual ou antigo, nunca vai pra outra barbearia (lib/slug.ts).
      //
      // findFirstOrThrow: slug inexistente vira P2025, que o tratador
      // central traduz pra 404.
      const { slug } = request.params;
      const barbearia = await prisma.barbearia.findFirstOrThrow({
        where: { OR: [{ slug }, { slugsAntigos: { some: { slug } } }] },
        include: {
          horariosFuncionamento: true,
          // Só id e nome, e só quem atende cliente: ativo, que não é
          // recepção, e que já aceitou o convite (com senha). O select
          // explícito é o que impede o senhaHash de sair numa rota
          // pública — o filtro por ele não o devolve.
          //
          // A ordem que o dono arrastou (PUT /equipe/ordem). Só
          // exibição: quem recebe o "qualquer um" e quem fica fora do
          // link no Grátis seguem por `criadoEm` (lib/disponibilidade.ts,
          // lib/assinatura.ts).
          barbeiros: {
            // O mesmo critério do "qualquer um" (lib/disponibilidade.ts).
            where: PODE_ATENDER,
            select: { id: true, nome: true, fotoChave: true, servicos: { select: { servicoId: true } } },
            orderBy: [{ ordem: "asc" }, { id: "asc" }],
          },
        },
      });
      // No Grátis acima do limite, quem ficou fora não aparece no link
      // (lib/assinatura.ts).
      const ocultos = await foraDoLink(prisma, barbearia.id, new Date());

      // Campos escolhidos pelo serializador: um spread traria o
      // senhaHash junto.
      return {
        ...serializarBarbearia(barbearia, app.armazenamento.urlPublica),
        horarios: completarSemana(barbearia.horariosFuncionamento),
        // O id vai pra disponibilidade e pro agendamento; os serviços de
        // cada um deixam o passo do profissional oferecer só quem faz o
        // que o cliente escolheu.
        barbeiros: barbearia.barbeiros
          .filter((barbeiro) => !ocultos.includes(barbeiro.id))
          .map((barbeiro) => ({
            id: barbeiro.id,
            nome: barbeiro.nome,
            servicoIds: barbeiro.servicos.map((servico) => servico.servicoId),
            fotoUrl: barbeiro.fotoChave ? app.armazenamento.urlPublica(barbeiro.fotoChave) : null,
          })),
      };
    }
  );
}
