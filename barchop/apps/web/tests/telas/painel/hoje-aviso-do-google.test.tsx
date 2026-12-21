import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { gravarAvisoDoGoogle, lerAvisoDoGoogle } from "../../../src/painel/google/passagem";
import { DashboardDoDia } from "../../../src/telas/painel/DashboardDoDia";
import { navegacaoFalsa } from "../../ajudantes/navegacao";
import { montarPainel } from "../../ajudantes/painel";

// O aviso do login com Google (canvas "Entrar com Google"): aparece uma
// vez, no topo do Hoje, e some (decisão do dono, 21/12).
const AGORA = new Date("2026-09-08T10:00:00-03:00");

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  navegacaoFalsa.redefinir({ pathname: "/painel" });
});

describe("o aviso do Google no Hoje", () => {
  it("convite aceito: conta que entrou na equipe, uma vez", async () => {
    gravarAvisoDoGoogle({ tipo: "convite_aceito", barbearia: "GR Barber", email: "ana@gmail.com" });

    montarPainel(<DashboardDoDia agora={AGORA} />);

    expect(await screen.findByText(/você entrou na equipe da/i)).toHaveTextContent("GR Barber");
    expect(lerAvisoDoGoogle()).toBeNull();
  });

  it("já tinha conta: conta que entrou nela, sem criar outra", async () => {
    gravarAvisoDoGoogle({ tipo: "ja_tinha_conta", barbearia: "GR Barber", email: "gu@gmail.com" });

    montarPainel(<DashboardDoDia agora={AGORA} />);

    expect(await screen.findByText(/você já tinha conta no barchop com/i)).toHaveTextContent("gu@gmail.com");
  });

  it("sem aviso guardado, nada", async () => {
    montarPainel(<DashboardDoDia agora={AGORA} />);
    await screen.findByRole("heading", { name: /hoje,/i });
    expect(screen.queryByText(/você entrou na equipe/i)).toBeNull();
    expect(screen.queryByText(/você já tinha conta/i)).toBeNull();
  });
});
