import type { FastifyBaseLogger } from "fastify";
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";
import { ErroHttp } from "./erro-http";

// O login com Google do painel (plano login-com-google). O botão do
// Google, na tela, devolve um comprovante (um ID token: JWT assinado
// pelo Google), e a tela o manda pra cá. Aqui ele é conferido: a
// assinatura com as chaves públicas do Google, o `aud` (o comprovante
// foi emitido pro BarChop, e não pra outro site que o repassou), o
// `iss` e o prazo.
//
// Na instância (app.google), como o canal: cada teste com o seu dublê,
// sem ir à rede.

export interface IdentidadeDoGoogle {
  // O identificador da conta Google, que não muda. É por ele que a conta
  // fica ligada; o e-mail de uma conta Google pode mudar.
  sub: string;
  email: string;
  emailVerificado: boolean;
  nome: string | null;
  // `hd`: o domínio da empresa, só em conta do Google Workspace.
  dominio: string | null;
}

export interface VerificadorDoGoogle {
  // Null pra todo comprovante que não confere: assinatura, destino,
  // emissor, prazo ou formato. Quem chama responde igual a todos.
  // Lança 503 quando quem falhou foi o caminho até o Google (as chaves
  // não vieram), e não o comprovante.
  // `nonce`: quando o login começou aqui, o comprovante tem que ser o
  // deste pedido, e não um de outro.
  conferir(credencial: string, nonce?: string): Promise<IdentidadeDoGoogle | null>;
}

// O comprovante é que não confere? Os erros do jose são do token, menos
// os de buscar as chaves: o Google não respondeu a tempo, ou respondeu
// torto. Erro que não é do jose (o fetch sem rede) também é do caminho.
function recusaDoComprovante(erro: unknown): boolean {
  return (
    erro instanceof errors.JOSEError &&
    !(erro instanceof errors.JWKSTimeout) &&
    !(erro instanceof errors.JWKSInvalid)
  );
}

const EMISSORES = ["accounts.google.com", "https://accounts.google.com"];
const CHAVES_DO_GOOGLE = "https://www.googleapis.com/oauth2/v3/certs";

export function verificadorDoGoogle(
  clienteId: string,
  // Só os testes passam: as chaves de um par gerado na hora.
  chaves: JWTVerifyGetKey = createRemoteJWKSet(new URL(CHAVES_DO_GOOGLE)),
  log?: Pick<FastifyBaseLogger, "error">
): VerificadorDoGoogle {
  return {
    async conferir(credencial, nonce) {
      let payload;
      try {
        ({ payload } = await jwtVerify(credencial, chaves, {
          audience: clienteId,
          issuer: EMISSORES,
          // O botão emite o comprovante e a tela o manda na hora; só o
          // cadastro o segura enquanto o dono escreve o nome da
          // barbearia, e o Google já o emite com 1 hora de prazo.
          clockTolerance: 30,
        }));
      } catch (erro) {
        if (recusaDoComprovante(erro)) return null;
        // Sem isto, a VM sem saída pro Google faria todo login com Google
        // parecer "credencial errada", sem uma linha no log.
        log?.error({ erro }, "falha ao buscar as chaves do Google");
        throw new ErroHttp(
          503,
          "google_indisponivel",
          "Não foi possível falar com o Google agora. Tente de novo, ou entre com e-mail e senha."
        );
      }
      if (nonce !== undefined && payload.nonce !== nonce) return null;
      const { sub, email, email_verified, name, hd } = payload;
      if (typeof sub !== "string" || !sub || typeof email !== "string" || !email) return null;
      return {
        sub,
        email,
        // O Google manda boolean; contas antigas já mandaram a string.
        emailVerificado: email_verified === true || email_verified === "true",
        nome: typeof name === "string" && name.trim() ? name.trim() : null,
        dominio: typeof hd === "string" && hd ? hd.toLowerCase() : null,
      };
    },
  };
}

// Sem GOOGLE_CLIENT_ID, o login com Google fica desligado: as rotas
// respondem 503 e a tela não mostra o botão (ela lê a variável dela).
// Não impede a API de subir: o resto do login segue igual.
export function googleDoAmbiente(
  ambiente: Record<string, string | undefined>,
  log?: Pick<FastifyBaseLogger, "error">
): VerificadorDoGoogle | null {
  const clienteId = ambiente.GOOGLE_CLIENT_ID?.trim();
  return clienteId ? verificadorDoGoogle(clienteId, undefined, log) : null;
}

// O Google só responde de verdade pela posse do e-mail no Gmail e nas
// empresas do Workspace (o `hd` vem e é o domínio do próprio e-mail).
// Uma conta Google aberta com e-mail de outro provedor teve o endereço
// verificado uma vez, e a pessoa pode tê-lo perdido depois: essa não
// liga sozinha a uma conta com senha (decisão do dono, 21/12).
export function emailConfiavel(identidade: IdentidadeDoGoogle, email: string): boolean {
  if (!identidade.emailVerificado) return false;
  const dominio = email.slice(email.lastIndexOf("@") + 1);
  if (dominio === "gmail.com" || dominio === "googlemail.com") return true;
  return identidade.dominio !== null && identidade.dominio === dominio;
}
