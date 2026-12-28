import { db } from "@barchop/database";
import { exigirLinha } from "../lib/erro-http";
import { exigirPapel } from "../plugins/auth";
import type { App } from "../tipos";

// A trilha de primeiros passos do dono (Onda 1, F2). Na ordem em que a
// barbearia fica pronta pra receber cliente: quando abre, o que faz, com
// quem, o link no ar, e a prova de que o link funciona — alguém marcou
// sozinho.
const ORDEM = ["horarios", "servicos", "equipe", "link", "primeira_reserva"] as const;
type Passo = (typeof ORDEM)[number];

// Derivado do que existe, menos as duas marcas que não se deduzem (link
// copiado e "trabalho sozinho", migration 20261004190000_onboarding).
// Cinco consultas pequenas e independentes, em paralelo.
async function estadoDaTrilha(barbeariaId: string) {
  const { Agendamento, Barbearia, Barbeiro, HorarioFuncionamento, Servico } = db.orm.public;
  const [barbearia, horarios, servicos, membros, reserva] = await Promise.all([
    Barbearia.where({ id: barbeariaId }).select("linkCompartilhadoEm", "trabalhaSozinho").firstOrThrow(),
    HorarioFuncionamento.where({ barbeariaId, fechado: false })
      .where((h) => h.horaAbertura.isNotNull())
      .where((h) => h.horaFechamento.isNotNull())
      .aggregate((conta) => ({ total: conta.count() })),
    Servico.where({ barbeariaId, ativo: true }).aggregate((conta) => ({ total: conta.count() })),
    Barbeiro.where({ barbeariaId, ativo: true }).aggregate((conta) => ({ total: conta.count() })),
    // Só a do cliente: agendamento lançado pelo barbeiro não prova que o
    // link funciona.
    Agendamento.where({ barbeariaId, origem: "cliente" }).select("id").first(),
  ]);

  const feito: Record<Passo, boolean> = {
    horarios: horarios.total > 0,
    servicos: servicos.total > 0,
    equipe: membros.total > 1 || barbearia.trabalhaSozinho,
    link: barbearia.linkCompartilhadoEm !== null,
    primeira_reserva: reserva !== null,
  };

  return {
    passos: ORDEM.map((id) => ({ id, feito: feito[id] })),
    completo: ORDEM.every((id) => feito[id]),
  };
}

const corpoDaTrilha = {
  type: "object",
  required: ["trabalhoSozinho"],
  additionalProperties: false,
  properties: { trabalhoSozinho: { type: "boolean" } },
} as const;

export function registrarRotasOnboarding(app: App): void {
  // Do dono: é ele quem configura a barbearia, e a trilha aponta pra
  // telas que só ele abre (Equipe, Configurações).
  app.get(
    "/barbearias/me/onboarding",
    { onRequest: exigirPapel("dono") },
    async (request) => estadoDaTrilha(request.user.barbeariaId)
  );

  // "Trabalho sozinho" — e o desfazer, pra quem contratou depois ou
  // marcou sem querer. Devolve o estado novo, que é o que a tela redesenha.
  app.patch(
    "/barbearias/me/onboarding",
    { schema: { body: corpoDaTrilha }, onRequest: exigirPapel("dono") },
    async (request) => {
      exigirLinha(
        await db.orm.public.Barbearia.where({ id: request.user.barbeariaId })
          .select("id")
          .updateFirst({ trabalhaSozinho: request.body.trabalhoSozinho })
      );
      return estadoDaTrilha(request.user.barbeariaId);
    }
  );

  // Qualquer um da equipe: quem copia o link e manda pro cliente pode
  // ser o profissional. Guarda a primeira vez — o passo é "já
  // compartilhou", e copiar de novo não muda nada.
  app.post("/barbearias/me/link-copiado", async (request, reply) => {
    await db.orm.public.Barbearia.where({
      id: request.user.barbeariaId,
      linkCompartilhadoEm: null,
    }).updateAndCount({ linkCompartilhadoEm: new Date() });
    return reply.code(204).send();
  });
}
