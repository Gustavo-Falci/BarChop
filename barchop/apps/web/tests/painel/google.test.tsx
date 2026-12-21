import { beforeEach, describe, expect, it } from "vitest";
import { lerIdentidade } from "../../src/painel/google/identidade";
import {
  apagarAvisoDoGoogle,
  gravarAvisoDoGoogle,
  guardarCredencialPendente,
  lerAvisoDoGoogle,
  tomarCredencialPendente,
} from "../../src/painel/google/passagem";
import { credencialDe } from "../ajudantes/google";

describe("lerIdentidade", () => {
  it("lê o nome e o e-mail do comprovante, com acento", () => {
    expect(lerIdentidade(credencialDe({ email: "joao@gmail.com", name: "João Ávila" }))).toEqual({
      nome: "João Ávila",
      email: "joao@gmail.com",
    });
  });

  it("comprovante torto não quebra: devolve vazio", () => {
    expect(lerIdentidade("nao-e-jwt")).toEqual({ nome: null, email: null });
    expect(lerIdentidade("a.%%%.c")).toEqual({ nome: null, email: null });
  });
});

describe("passagem entre as telas", () => {
  beforeEach(() => sessionStorage.clear());

  it("a credencial pendente é lida uma vez só", () => {
    guardarCredencialPendente("c1");
    expect(tomarCredencialPendente()).toBe("c1");
    expect(tomarCredencialPendente()).toBeNull();
  });

  it("o aviso do Hoje fica até ser apagado", () => {
    gravarAvisoDoGoogle({ tipo: "convite_aceito", barbearia: "GR Barber", email: "ana@gmail.com" });
    expect(lerAvisoDoGoogle()).toEqual({ tipo: "convite_aceito", barbearia: "GR Barber", email: "ana@gmail.com" });
    apagarAvisoDoGoogle();
    expect(lerAvisoDoGoogle()).toBeNull();
  });

  it("aviso guardado torto é ignorado", () => {
    sessionStorage.setItem("painel.avisoDoGoogle", "{lixo");
    expect(lerAvisoDoGoogle()).toBeNull();
  });
});
