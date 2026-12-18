import { prisma } from "@barchop/database";
import type {
  AtendimentosDoPeriodo,
  ClientesDoPeriodo,
  ComparacaoDoPeriodo,
  FaturamentoDoPeriodo,
  HistoricoDoCaixa,
  PlanosDoPeriodo,
  ServicosDoPeriodo,
} from "@barchop/types";
import { garantirRecurso } from "../lib/assinatura";
import { PADRAO_DATA } from "../lib/padroes";
import { agoraNaBarbearia } from "../lib/horas";
import {
  atendimentosDoPeriodo,
  clientesDoPeriodo,
  comparacaoDoPeriodo,
  faturamentoDoPeriodo,
  historicoDoCaixa,
  periodoDoRelatorio,
  planosDoPeriodo,
  servicosDoPeriodo,
} from "../lib/relatorios";
import { agendaVisivel, exigirPapel } from "../plugins/auth";
import type { App } from "../tipos";

// Os relatórios de dinheiro (PRD relatorios, marco 1, plano
// relatorios-dinheiro). Dono vê a barbearia toda; o profissional, só o
// dele (`agendaVisivel`); a recepção não vê (403 antes de tudo). Plano
// sem `relatorios` (Grátis) é 403 `recurso_do_plano`; período inválido,
// 422 `periodo_invalido`.

const filtroDoPeriodo = {
  type: "object",
  additionalProperties: false,
  required: ["de", "ate"],
  properties: {
    de: { type: "string", pattern: PADRAO_DATA },
    ate: { type: "string", pattern: PADRAO_DATA },
  },
} as const;

export function registrarRotasRelatorios(app: App): void {
  app.get(
    "/barbearias/me/relatorios/faturamento",
    { onRequest: exigirPapel("dono", "profissional"), schema: { querystring: filtroDoPeriodo } },
    async (request): Promise<FaturamentoDoPeriodo> => {
      const { barbeariaId } = request.user;
      await garantirRecurso(prisma, barbeariaId, "relatorios", new Date());
      const periodo = periodoDoRelatorio(request.query.de, request.query.ate);
      return faturamentoDoPeriodo(prisma, { barbeariaId, periodo, somente: agendaVisivel(request).barbeiroId });
    }
  );

  app.get(
    "/barbearias/me/relatorios/caixa",
    { onRequest: exigirPapel("dono", "profissional"), schema: { querystring: filtroDoPeriodo } },
    async (request): Promise<HistoricoDoCaixa> => {
      const { barbeariaId } = request.user;
      await garantirRecurso(prisma, barbeariaId, "relatorios", new Date());
      const periodo = periodoDoRelatorio(request.query.de, request.query.ate);
      return historicoDoCaixa(prisma, { barbeariaId, periodo, somente: agendaVisivel(request).barbeiroId });
    }
  );

  // Marco 2 (plano relatorios-agenda-e-clientes): as mesmas travas.
  app.get(
    "/barbearias/me/relatorios/atendimentos",
    { onRequest: exigirPapel("dono", "profissional"), schema: { querystring: filtroDoPeriodo } },
    async (request): Promise<AtendimentosDoPeriodo> => {
      const { barbeariaId } = request.user;
      await garantirRecurso(prisma, barbeariaId, "relatorios", new Date());
      const periodo = periodoDoRelatorio(request.query.de, request.query.ate);
      return atendimentosDoPeriodo(prisma, {
        barbeariaId,
        periodo,
        hoje: agoraNaBarbearia().data,
        somente: agendaVisivel(request).barbeiroId,
      });
    }
  );

  app.get(
    "/barbearias/me/relatorios/clientes",
    { onRequest: exigirPapel("dono", "profissional"), schema: { querystring: filtroDoPeriodo } },
    async (request): Promise<ClientesDoPeriodo> => {
      const { barbeariaId } = request.user;
      await garantirRecurso(prisma, barbeariaId, "relatorios", new Date());
      const periodo = periodoDoRelatorio(request.query.de, request.query.ate);
      return clientesDoPeriodo(prisma, {
        barbeariaId,
        periodo,
        hoje: agoraNaBarbearia().data,
        somente: agendaVisivel(request).barbeiroId,
      });
    }
  );

  // Marco 3 (plano relatorios-completos): só no Completo — Essencial e
  // Grátis são 403 `recurso_do_plano`.
  const completos = [
    ["comparacao", comparacaoDoPeriodo],
    ["servicos", servicosDoPeriodo],
    ["planos", planosDoPeriodo],
  ] as const;
  for (const [rota, ler] of completos) {
    app.get(
      `/barbearias/me/relatorios/${rota}`,
      { onRequest: exigirPapel("dono", "profissional"), schema: { querystring: filtroDoPeriodo } },
      async (request): Promise<ComparacaoDoPeriodo | ServicosDoPeriodo | PlanosDoPeriodo> => {
        const { barbeariaId } = request.user;
        await garantirRecurso(prisma, barbeariaId, "relatoriosCompletos", new Date());
        const periodo = periodoDoRelatorio(request.query.de, request.query.ate);
        return ler(prisma, {
          barbeariaId,
          periodo,
          hoje: agoraNaBarbearia().data,
          somente: agendaVisivel(request).barbeiroId,
        });
      }
    );
  }
}
