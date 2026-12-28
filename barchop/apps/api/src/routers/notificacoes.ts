import { db } from "@barchop/database";
import { naoEncontrado } from "../lib/erro-http";
import { PADRAO_UUID } from "../lib/padroes";
import type { App } from "../tipos";

// O sino da barra de topo do painel (plano barra-do-topo). Tudo pelo
// barbeiroId do token, nunca da URL: é o que impede um membro de ler ou
// marcar a notificação de outro.

// "Não lidas", "Todas" e "Avisos" — as abas do sino.
const FILTROS = ["nao-lidas", "todas", "avisos"] as const;
type Filtro = (typeof FILTROS)[number];

const consultaDaLista = {
  type: "object",
  additionalProperties: false,
  properties: { filtro: { type: "string", enum: FILTROS } },
} as const;

const paramsComId = {
  type: "object",
  required: ["id"],
  additionalProperties: false,
  properties: { id: { type: "string", pattern: PADRAO_UUID } },
} as const;

// As 50 mais novas bastam pro sino; histórico mais longo é pra outra tela.
const LIMITE = 50;

function doMembro(barbeiroId: string) {
  return db.orm.public.Notificacao.where({ barbeiroId });
}

function doFiltro(barbeiroId: string, filtro: Filtro) {
  const todas = doMembro(barbeiroId);
  if (filtro === "nao-lidas") return todas.where({ lidaEm: null });
  if (filtro === "avisos") return todas.where({ tipo: "plataforma" });
  return todas;
}

export function registrarRotasNotificacoes(app: App): void {
  app.get(
    "/me/notificacoes",
    { schema: { querystring: consultaDaLista } },
    async (request) => {
      const filtro = request.query.filtro ?? "todas";
      const linhas = await doFiltro(request.user.barbeiroId, filtro)
        .orderBy([(n) => n.criadaEm.desc(), (n) => n.id.desc()])
        .limit(LIMITE)
        .all();
      return {
        notificacoes: linhas.map((linha) => ({
          id: linha.id,
          tipo: linha.tipo,
          titulo: linha.titulo,
          texto: linha.texto,
          link: linha.link,
          lida: linha.lidaEm !== null,
          criadaEm: linha.criadaEm.toISOString(),
        })),
      };
    }
  );

  // A conta do número no sino: roda a cada minuto em cada painel aberto,
  // e cai no índice parcial das não lidas (migration 20261013120000).
  app.get("/me/notificacoes/contagem", async (request) => {
    return doMembro(request.user.barbeiroId)
      .where({ lidaEm: null })
      .aggregate((conta) => ({ naoLidas: conta.count() }));
  });

  app.post(
    "/me/notificacoes/:id/lida",
    { schema: { params: paramsComId } },
    async (request, reply) => {
      const notificacao = doMembro(request.user.barbeiroId).where({ id: request.params.id });
      // `lidaEm: null` no WHERE: ler de novo não troca a hora da leitura.
      const marcadas = await notificacao.where({ lidaEm: null }).updateAndCount({ lidaEm: new Date() });
      // 404 só pra a de outro membro (ou id que não existe); a já lida
      // responde como a recém-lida.
      if (marcadas === 0 && !(await notificacao.select("id").first())) {
        throw naoEncontrado("notificação não encontrada");
      }
      return reply.code(204).send();
    }
  );

  app.post("/me/notificacoes/ler-todas", async (request) => {
    const lidas = await doMembro(request.user.barbeiroId)
      .where({ lidaEm: null })
      .updateAndCount({ lidaEm: new Date() });
    return { lidas };
  });
}
