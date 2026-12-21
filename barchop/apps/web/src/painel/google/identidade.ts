// Quem o Google disse que é, lido do comprovante (o ID token, um JWT)
// só pra mostrar: o nome e o e-mail no cartão da tela. Quem confere a
// assinatura e decide é a API; aqui nada é confiado.
export interface IdentidadeLida {
  nome: string | null;
  email: string | null;
}

export function lerIdentidade(credencial: string): IdentidadeLida {
  try {
    const parte = credencial.split(".")[1] ?? "";
    const base64 = parte.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(base64), (letra) => letra.charCodeAt(0));
    // TextDecoder, e não o atob direto: o nome vem em UTF-8 ("João").
    const payload = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    return {
      nome: typeof payload.name === "string" && payload.name ? payload.name : null,
      email: typeof payload.email === "string" && payload.email ? payload.email : null,
    };
  } catch {
    return { nome: null, email: null };
  }
}
