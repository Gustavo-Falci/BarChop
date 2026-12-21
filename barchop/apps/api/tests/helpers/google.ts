import type { IdentidadeDoGoogle, VerificadorDoGoogle } from "../../src/lib/google";

// O Google de mentira das rotas: cada comprovante emitido aqui confere
// e devolve a identidade com que foi emitido; qualquer outro texto não
// confere. A conferência de verdade (assinatura, aud, iss, prazo) tem o
// teste dela em tests/lib/google.test.ts.
export function googleDeTeste() {
  const emitidos = new Map<string, IdentidadeDoGoogle>();
  let n = 0;
  const verificador: VerificadorDoGoogle = {
    async conferir(credencial) {
      return emitidos.get(credencial) ?? null;
    },
  };
  function emitir(identidade: Partial<IdentidadeDoGoogle> & { email: string }): string {
    n += 1;
    const credencial = `comprovante-${n}`;
    emitidos.set(credencial, {
      sub: `sub-${identidade.email}`,
      emailVerificado: true,
      nome: "Gustavo Falci",
      dominio: null,
      ...identidade,
    });
    return credencial;
  }
  return { verificador, emitir };
}
