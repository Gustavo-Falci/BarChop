import { useSyncExternalStore } from "react";
import { clienteDoGoogle } from "../painel/google/BotaoDoGoogle";
import { ENDERECO_DA_API } from "../sessao/cliente-da-api";

// O login com Google do cliente (ADR-0015). Por navegação, e não pelo
// botão do painel: o Google exige cada endereço cadastrado, e cada
// barbearia tem o seu. A página sai pra API, que leva ao Google e
// devolve a pessoa em `/entrar#google=<entrega>`.
//
// O verificador fica nesta aba, e a API só recebe o resumo dele: sem o
// verificador a entrega não vale nada, então um link com a entrega de
// outra pessoa não põe ninguém na conta dela.
const CHAVE = "google.passagem";

interface Passagem {
  slug: string;
  verificador: string;
  // As escolhas da página de entrar (horário, `voltar`), pra pessoa
  // voltar pro mesmo ponto.
  query: string;
}

export type MotivoDaVolta = "cancelado" | "limite" | "indisponivel" | "falhou";

export type VoltaDoGoogle =
  | { tipo: "entrega"; entrega: string; verificador: string; query: string }
  | { tipo: "erro"; motivo: MotivoDaVolta; query: string };

// O que se sabe de quem voltou do Google e ainda não tem conta aqui.
export interface QuemVeioDoGoogle {
  prova: string;
  email: string;
  nome: string | null;
}

const MENSAGENS: Record<MotivoDaVolta, string> = {
  cancelado: "Você não terminou a entrada com o Google. Tente de novo, ou entre com e-mail e senha.",
  limite: "Muitas tentativas com o Google. Espere uns minutos, ou entre com e-mail e senha.",
  indisponivel: "O login com o Google não está disponível agora. Entre com e-mail e senha.",
  falhou: "Não deu pra entrar com o Google. Tente de novo, ou entre com e-mail e senha.",
};

export function mensagemDaVolta(motivo: MotivoDaVolta): string {
  return MENSAGENS[motivo];
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Objeto, e não chamada direta: o jsdom não navega, e o teste troca.
export const navegador = {
  abrir(url: string) {
    window.location.assign(url);
  },
};

export async function irAoGoogle(slug: string, query: string): Promise<void> {
  const verificador = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const resumo = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verificador));
  const passagem: Passagem = { slug, verificador, query };
  window.sessionStorage.setItem(CHAVE, JSON.stringify(passagem));
  navegador.abrir(
    `${ENDERECO_DA_API}/barbearias/${slug}/auth/cliente/google/iniciar?desafio=${base64url(new Uint8Array(resumo))}`
  );
}

function pegarPassagem(slug: string): Passagem | null {
  const bruto = window.sessionStorage.getItem(CHAVE);
  window.sessionStorage.removeItem(CHAVE);
  if (!bruto) return null;
  try {
    const salva = JSON.parse(bruto) as Partial<Passagem>;
    if (salva?.slug !== slug || typeof salva.verificador !== "string") return null;
    return { slug, verificador: salva.verificador, query: typeof salva.query === "string" ? salva.query : "" };
  } catch {
    return null;
  }
}

// Lê a volta e limpa o endereço: a entrega não fica no histórico, e
// recarregar não tenta usá-la de novo. Null = não veio do Google.
export function recolherVoltaDoGoogle(slug: string): VoltaDoGoogle | null {
  const fragmento = new URLSearchParams(window.location.hash.slice(1));
  const entrega = fragmento.get("google");
  const motivo = fragmento.get("google_erro");
  if (!entrega && !motivo) return null;

  const passagem = pegarPassagem(slug);
  const query = passagem?.query ?? "";
  window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);

  if (entrega && passagem) return { tipo: "entrega", entrega, verificador: passagem.verificador, query };
  return {
    tipo: "erro",
    motivo: motivo && Object.hasOwn(MENSAGENS, motivo) ? (motivo as MotivoDaVolta) : "falhou",
    query,
  };
}

// O Google recusa login no navegador embutido dos aplicativos, e é por
// ele que se abre o link da bio: Instagram, Facebook e o WebView do
// Android, que se identifica com `wv` seja qual for o aplicativo.
export function ehNavegadorEmbutido(agente: string): boolean {
  return /Instagram/i.test(agente) || /FBAN|FBAV|FB_IAB/.test(agente) || /; wv\)/.test(agente);
}

const semMudanca = () => () => {};

// Null enquanto monta no servidor, que não sabe quem é o navegador.
export function useNavegadorEmbutido(): boolean | null {
  return useSyncExternalStore(semMudanca, () => ehNavegadorEmbutido(navigator.userAgent), () => null);
}

// Dá pra entrar com o Google? Não no build sem o Client ID, nem dentro de
// um aplicativo: ali quem entra é o código por e-mail (ADR-0016).
export function useGoogleDoCliente(): boolean {
  const embutido = useNavegadorEmbutido();
  return embutido === false && Boolean(clienteDoGoogle());
}
