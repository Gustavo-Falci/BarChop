import type { PayloadProvaDoEmail } from "../plugins/auth";
import type { App } from "../tipos";

// O código do e-mail é gasto na mesma requisição que descobre que o
// telefone já tem cadastro. Este token carrega a prova dele até a etapa
// do SMS. Vinte minutos: os 10 do código, com folga pra um reenvio.
const VALIDADE_EM_SEGUNDOS = 20 * 60;

export interface ProvaDoEmail {
  barbeariaId: string;
  email: string;
  telefone: string;
  // Quando quem provou o e-mail foi o Google: a conta já nasce ligada.
  googleSub?: string;
}

export function assinarProvaDoEmail(
  app: Pick<App, "jwt">,
  prova: ProvaDoEmail,
  agora: Date = new Date()
): string {
  const payload: PayloadProvaDoEmail = {
    tipo: "prova_do_email",
    ...prova,
    exp: Math.floor(agora.getTime() / 1000) + VALIDADE_EM_SEGUNDOS,
  };
  return app.jwt.sign(payload);
}

// null pra tudo que não for uma prova deste tipo, no prazo e DESTA
// barbearia.
export function lerProvaDoEmail(
  app: Pick<App, "jwt">,
  token: string,
  barbeariaId: string
): ProvaDoEmail | null {
  try {
    const p = app.jwt.verify<Partial<PayloadProvaDoEmail>>(token);
    if (
      p.tipo !== "prova_do_email" ||
      p.barbeariaId !== barbeariaId ||
      typeof p.email !== "string" ||
      typeof p.telefone !== "string"
    ) {
      return null;
    }
    return {
      barbeariaId,
      email: p.email,
      telefone: p.telefone,
      ...(typeof p.googleSub === "string" ? { googleSub: p.googleSub } : {}),
    };
  } catch {
    return null;
  }
}
