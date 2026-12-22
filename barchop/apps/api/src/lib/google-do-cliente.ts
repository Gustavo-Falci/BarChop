import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyBaseLogger } from "fastify";
import type {
  PayloadEntregaDoGoogle,
  PayloadEstadoDoGoogle,
  PayloadProvaDoGoogle,
} from "../plugins/auth";
import type { App } from "../tipos";
import { ErroHttp } from "./erro-http";
import { verificadorDoGoogle, type IdentidadeDoGoogle, type VerificadorDoGoogle } from "./google";

// O Google do cliente das barbearias (ADR-0015). O botão do painel não
// serve aqui: o Google exige cada endereço cadastrado e não aceita
// curinga, e cada barbearia tem o seu host. Então é por navegação, com
// uma volta só, na API:
//
//   página → /iniciar → Google → /retorno → página (#google=<entrega>)
//          → POST da entrega → sessão
//
// Na instância (app.googleDoCliente), como o app.google.
export interface GoogleDoCliente {
  enderecoDeEntrada(pedido: { estado: string; nonce: string }): string;
  // Null quando o código ou o comprovante não confere. Lança 503 quando
  // quem falhou foi o caminho até o Google.
  trocar(codigo: string, nonce: string): Promise<IdentidadeDoGoogle | null>;
}

const AUTORIZACAO = "https://accounts.google.com/o/oauth2/v2/auth";
const TROCA = "https://oauth2.googleapis.com/token";
const ESPERA_MAXIMA = 8_000;

export const CAMINHO_DO_RETORNO = "/auth/google/cliente/retorno";

type Log = Pick<FastifyBaseLogger, "error">;

export function googleDoCliente(
  config: { clienteId: string; segredo: string; urlDaApi: string },
  log?: Log,
  // Só os testes passam.
  verificador: VerificadorDoGoogle = verificadorDoGoogle(config.clienteId, undefined, log)
): GoogleDoCliente {
  // Do ambiente, nunca do Host do pedido: tem que ser igual, letra por
  // letra, ao cadastrado no Google Cloud.
  const retorno = `${config.urlDaApi.replace(/\/+$/, "")}${CAMINHO_DO_RETORNO}`;
  return {
    enderecoDeEntrada({ estado, nonce }) {
      const query = new URLSearchParams({
        client_id: config.clienteId,
        redirect_uri: retorno,
        response_type: "code",
        scope: "openid email profile",
        state: estado,
        nonce,
        // Celular emprestado: a pessoa escolhe a conta, sempre.
        prompt: "select_account",
      });
      return `${AUTORIZACAO}?${query}`;
    },
    async trocar(codigo, nonce) {
      let resposta: Response;
      let corpo: { id_token?: unknown; error?: unknown } | null;
      try {
        resposta = await fetch(TROCA, {
          method: "POST",
          body: new URLSearchParams({
            code: codigo,
            client_id: config.clienteId,
            client_secret: config.segredo,
            redirect_uri: retorno,
            grant_type: "authorization_code",
          }),
          signal: AbortSignal.timeout(ESPERA_MAXIMA),
        });
        corpo = (await resposta.json().catch(() => null)) as typeof corpo;
      } catch {
        log?.error({}, "sem resposta do Google na troca do código");
        throw indisponivel();
      }
      if (!resposta.ok) {
        const motivo = typeof corpo?.error === "string" ? corpo.error : "desconhecido";
        // `invalid_grant` é código velho ou repetido (a pessoa recarregou
        // a volta). O resto é configuração nossa ou o Google fora do ar.
        if (motivo === "invalid_grant") return null;
        log?.error({ status: resposta.status, motivo }, "o Google recusou a troca do código");
        throw indisponivel();
      }
      if (typeof corpo?.id_token !== "string") return null;
      return verificador.conferir(corpo.id_token, nonce);
    },
  };
}

function indisponivel() {
  return new ErroHttp(503, "google_indisponivel", "Não foi possível falar com o Google agora.");
}

// Sem uma das três, só o Google do cliente fica desligado: o do painel
// usa apenas o Client ID.
export function googleDoClienteDoAmbiente(
  ambiente: Record<string, string | undefined>,
  log?: Log
): GoogleDoCliente | null {
  const clienteId = ambiente.GOOGLE_CLIENT_ID?.trim();
  const segredo = ambiente.GOOGLE_CLIENT_SECRET?.trim();
  const urlDaApi = ambiente.URL_DA_API?.trim();
  if (!clienteId || !segredo || !urlDaApi) return null;
  return googleDoCliente({ clienteId, segredo, urlDaApi }, log);
}

// Os três bilhetes do caminho. São JWT sem tabela: o que impede o
// reuso da entrega por outra pessoa é o verificador, que nunca sai da
// aba que começou.
const MINUTO = 60;
// A pessoa pode ter que achar a senha do Google no meio.
const VALIDADE_DO_ESTADO = 30 * MINUTO;
const VALIDADE_DA_ENTREGA = 2 * MINUTO;
// O tempo de digitar o telefone.
const VALIDADE_DA_PROVA = 20 * MINUTO;

type ComJwt = Pick<App, "jwt">;
type SemCarimbo<T> = Omit<T, "tipo" | "exp">;

const vence = (segundos: number, agora: Date) => Math.floor(agora.getTime() / 1000) + segundos;

function ler<T extends { tipo: string }>(app: ComJwt, token: string, tipo: T["tipo"]): T | null {
  try {
    const payload = app.jwt.verify<T>(token);
    return payload.tipo === tipo ? payload : null;
  } catch {
    return null;
  }
}

export function assinarEstado(app: ComJwt, dados: SemCarimbo<PayloadEstadoDoGoogle>, agora = new Date()): string {
  const payload: PayloadEstadoDoGoogle = {
    tipo: "estado_do_google",
    ...dados,
    exp: vence(VALIDADE_DO_ESTADO, agora),
  };
  return app.jwt.sign(payload);
}

export function lerEstado(app: ComJwt, token: string): PayloadEstadoDoGoogle | null {
  return ler<PayloadEstadoDoGoogle>(app, token, "estado_do_google");
}

export function assinarEntrega(app: ComJwt, dados: SemCarimbo<PayloadEntregaDoGoogle>, agora = new Date()): string {
  const payload: PayloadEntregaDoGoogle = {
    tipo: "entrega_do_google",
    ...dados,
    exp: vence(VALIDADE_DA_ENTREGA, agora),
  };
  return app.jwt.sign(payload);
}

// Sem o verificador, um link com a entrega de outra pessoa poria quem
// clicasse dentro da conta dela (e os horários marcados iriam pra lá).
export function lerEntrega(
  app: ComJwt,
  token: string,
  verificador: string,
  barbeariaId: string
): PayloadEntregaDoGoogle | null {
  const entrega = ler<PayloadEntregaDoGoogle>(app, token, "entrega_do_google");
  if (!entrega || entrega.barbeariaId !== barbeariaId) return null;
  const esperado = Buffer.from(entrega.desafio);
  const veio = Buffer.from(desafioDe(verificador));
  return esperado.length === veio.length && timingSafeEqual(esperado, veio) ? entrega : null;
}

export function desafioDe(verificador: string): string {
  return createHash("sha256").update(verificador).digest("base64url");
}

export function assinarProvaDoGoogle(app: ComJwt, dados: SemCarimbo<PayloadProvaDoGoogle>, agora = new Date()): string {
  const payload: PayloadProvaDoGoogle = {
    tipo: "prova_do_google",
    ...dados,
    exp: vence(VALIDADE_DA_PROVA, agora),
  };
  return app.jwt.sign(payload);
}

export function lerProvaDoGoogle(app: ComJwt, token: string, barbeariaId: string): PayloadProvaDoGoogle | null {
  const prova = ler<PayloadProvaDoGoogle>(app, token, "prova_do_google");
  return prova?.barbeariaId === barbeariaId ? prova : null;
}

// O endereço da volta leva o código e o estado: não vão pro log.
export function ocultarRetornoDoGoogle(url: string): string {
  return url.startsWith(`${CAMINHO_DO_RETORNO}?`) ? `${CAMINHO_DO_RETORNO}?***` : url;
}
