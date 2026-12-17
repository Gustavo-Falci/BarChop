// A escolha de quem visita no aviso de cookies (Google Ads, 12/2026).
// Mora num cookie do domínio do site inteiro (`.barchop.com.br`): quem
// aceita na home não é perguntado de novo no painel.<site>/painel/cadastro,
// onde a conversão acontece. Sem escolha, nada do Google carrega — é o
// consentimento da LGPD (art. 7, I), e a política de privacidade diz isso.
//
// O cookie em si não é de rastreio: guarda só "aceito" ou "recusado", e
// o navegador o manda pro nosso servidor como manda os de sessão.

export const COOKIE_DO_CONSENTIMENTO = "barchop_cookies";

export type Consentimento = "aceito" | "recusado";

// Seis meses: perguntar de novo depois disso é o que o guia de cookies
// da ANPD sugere, e menos que isso vira aviso a cada visita.
const SEIS_MESES_EM_SEGUNDOS = 60 * 60 * 24 * 180;

/** `.barchop.com.br` com o site configurado; sem ele (desenvolvimento), o cookie fica no host da página. */
export function dominioDoConsentimento(urlDoSite: string | undefined): string | undefined {
  if (!urlDoSite) return undefined;
  return `.${new URL(urlDoSite).hostname}`;
}

export function lerConsentimento(cookies: string): Consentimento | undefined {
  for (const par of cookies.split(";")) {
    const [nome, valor] = par.trim().split("=");
    if (nome === COOKIE_DO_CONSENTIMENTO && (valor === "aceito" || valor === "recusado")) return valor;
  }
  return undefined;
}

export function cookieDoConsentimento(escolha: Consentimento, urlDoSite: string | undefined): string {
  const dominio = dominioDoConsentimento(urlDoSite);
  return [
    `${COOKIE_DO_CONSENTIMENTO}=${escolha}`,
    "Path=/",
    `Max-Age=${SEIS_MESES_EM_SEGUNDOS}`,
    "SameSite=Lax",
    ...(dominio ? [`Domain=${dominio}`, "Secure"] : []),
  ].join("; ");
}

// Quem recusa depois de ter aceitado: os cookies que a tag já gravou
// (`_gcl_au`, `_gcl_aw`...) saem também. A tag grava no domínio mais alto
// que consegue (o `.barchop.com.br`), então apaga nele e no host.
export function apagarCookiesDoGoogle(urlDoSite: string | undefined): void {
  const dominio = dominioDoConsentimento(urlDoSite);
  for (const par of document.cookie.split(";")) {
    const nome = par.split("=")[0]?.trim();
    if (!nome?.startsWith("_gcl_")) continue;
    document.cookie = `${nome}=; Max-Age=0; Path=/`;
    if (dominio) document.cookie = `${nome}=; Max-Age=0; Path=/; Domain=${dominio}`;
  }
}
