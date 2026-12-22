import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Sem conta, o "Confirmar agendamento" abre o convite pra entrar
// (22/12), e quem não quer segue pelo "Continuar sem entrar".
export async function confirmarSemEntrar(
  usuario: Pick<ReturnType<typeof userEvent.setup>, "click"> = userEvent
): Promise<void> {
  await usuario.click(await screen.findByRole("button", { name: /confirmar agendamento/i }));
  await usuario.click(await screen.findByRole("button", { name: "Continuar sem entrar" }));
}
