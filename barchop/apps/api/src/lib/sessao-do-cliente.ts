import type { FastifyReply, FastifyRequest } from "fastify";
import type { Cliente } from "@barchop/database";
import { assinarSessao } from "../plugins/auth";
import type { App } from "../tipos";
import { serializarCliente } from "./serializar";
import { gravarSessao } from "./sessao-por-cookie";

// O fim de todo caminho que põe o cliente na conta dele. O slug é o da
// rota: é por ele que a página da barbearia acha o cookie.
export function abrirSessaoDoCliente(
  app: App,
  request: FastifyRequest,
  reply: FastifyReply,
  cliente: Cliente,
  status = 200
) {
  const token = assinarSessao(app, {
    tipo: "cliente",
    clienteId: cliente.id,
    barbeariaId: cliente.barbeariaId,
  });
  gravarSessao(request, reply, "cliente", token, (request.params as { slug: string }).slug);
  return reply.code(status).send({ token, cliente: serializarCliente(cliente) });
}
