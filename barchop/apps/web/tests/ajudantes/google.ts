import { vi } from "vitest";

// O Google de mentira das telas: no lugar do script de
// accounts.google.com/gsi/client, um `window.google.accounts.id` cujo
// renderButton desenha um botão de verdade. Clicar nele chama o
// callback do initialize com a credencial da vez, como o Google faz
// depois do popup.

export const CLIENTE_DO_GOOGLE = "cliente-de-teste.apps.googleusercontent.com";

// Um JWT com o payload legível e assinatura de enfeite: a tela só lê o
// nome e o e-mail pra mostrar; quem confere a assinatura é a API.
export function credencialDe(payload: Record<string, unknown>): string {
  const base64url = (texto: string) =>
    Buffer.from(texto, "utf-8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${base64url(JSON.stringify({ alg: "RS256" }))}.${base64url(JSON.stringify(payload))}.assinatura`;
}

interface Opcoes {
  client_id: string;
  callback: (resposta: { credential: string }) => void;
  [chave: string]: unknown;
}

export function instalarGoogleFalso(
  payload: Record<string, unknown> = { email: "gu@gmail.com", name: "Gustavo Falci" }
) {
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", CLIENTE_DO_GOOGLE);
  const estado = {
    credencial: credencialDe(payload),
    initialize: vi.fn<(opcoes: Opcoes) => void>(),
    renderButton: vi.fn<(elemento: HTMLElement, opcoes: Record<string, unknown>) => void>(),
    opcoes: null as Opcoes | null,
  };
  estado.initialize.mockImplementation((opcoes) => {
    estado.opcoes = opcoes;
  });
  estado.renderButton.mockImplementation((elemento) => {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.textContent = "Continuar com o Google";
    botao.addEventListener("click", () => estado.opcoes?.callback({ credential: estado.credencial }));
    elemento.appendChild(botao);
  });
  (window as unknown as { google: unknown }).google = {
    accounts: { id: { initialize: estado.initialize, renderButton: estado.renderButton } },
  };
  return estado;
}

export function desinstalarGoogleFalso() {
  delete (window as unknown as { google?: unknown }).google;
  vi.unstubAllEnvs();
}
