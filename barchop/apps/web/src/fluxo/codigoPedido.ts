// O e-mail que está esperando o código. A pessoa sai do Instagram pra ler
// o e-mail, e o aplicativo pode recarregar a página na volta: sem isto ela
// teria que pedir outro código. No sessionStorage, como o rascunho do
// `dadosDoCliente`, e só enquanto o código vale.
const CHAVE = "entrada.codigo";
const VALIDADE_MS = 10 * 60 * 1000;

export function lerCodigoPedido(slug: string, agora = Date.now()): string | null {
  if (typeof window === "undefined") return null;
  try {
    const salvo = JSON.parse(window.sessionStorage.getItem(CHAVE) ?? "null") as {
      slug?: unknown;
      email?: unknown;
      em?: unknown;
    } | null;
    if (salvo?.slug !== slug || typeof salvo.email !== "string" || typeof salvo.em !== "number") return null;
    return agora - salvo.em < VALIDADE_MS ? salvo.email : null;
  } catch {
    return null;
  }
}

export function gravarCodigoPedido(slug: string, email: string): void {
  window.sessionStorage.setItem(CHAVE, JSON.stringify({ slug, email, em: Date.now() }));
}

export function limparCodigoPedido(): void {
  window.sessionStorage.removeItem(CHAVE);
}
