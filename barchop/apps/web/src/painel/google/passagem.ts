import type { AvisoDoGoogle, SessaoPeloGoogle } from "@barchop/api-client";
import { sessaoDaBarbearia, sessaoDoBarbeiro } from "../../sessao/armazenamento";

// O que passa de uma tela pra outra no login com Google, na aba e não
// no aparelho (sessionStorage): some quando a aba fecha.
//
// - a credencial do "Criar barbearia com esta conta": o Entrar achou a
//   conta Google sem conta no BarChop e o cadastro abre já no passo do
//   Google, sem pedir o Google de novo;
// - o aviso que o Hoje mostra uma vez (convite aceito, ou o "criar" que
//   achou a conta que já existia).
const CHAVE_DA_CREDENCIAL = "painel.credencialDoGoogle";
const CHAVE_DO_AVISO = "painel.avisoDoGoogle";

export interface AvisoGuardado {
  tipo: AvisoDoGoogle;
  barbearia: string;
  email: string;
}

function armazenamento(): Storage | null {
  return typeof window === "undefined" ? null : window.sessionStorage;
}

export function guardarCredencialPendente(credencial: string): void {
  armazenamento()?.setItem(CHAVE_DA_CREDENCIAL, credencial);
}

// Lida uma vez só: voltar ao cadastro depois não reabre o passo do Google.
export function tomarCredencialPendente(): string | null {
  const guardada = armazenamento()?.getItem(CHAVE_DA_CREDENCIAL) ?? null;
  armazenamento()?.removeItem(CHAVE_DA_CREDENCIAL);
  return guardada;
}

export function gravarAvisoDoGoogle(aviso: AvisoGuardado): void {
  armazenamento()?.setItem(CHAVE_DO_AVISO, JSON.stringify(aviso));
}

export function lerAvisoDoGoogle(): AvisoGuardado | null {
  const guardado = armazenamento()?.getItem(CHAVE_DO_AVISO);
  if (!guardado) return null;
  try {
    const aviso = JSON.parse(guardado) as Partial<AvisoGuardado>;
    if (
      (aviso.tipo === "convite_aceito" || aviso.tipo === "ja_tinha_conta") &&
      typeof aviso.barbearia === "string" &&
      typeof aviso.email === "string"
    ) {
      return { tipo: aviso.tipo, barbearia: aviso.barbearia, email: aviso.email };
    }
  } catch {
    // Guardado torto: como se não houvesse.
  }
  return null;
}

export function apagarAvisoDoGoogle(): void {
  armazenamento()?.removeItem(CHAVE_DO_AVISO);
}

// A sessão aberta pelo Google, como a do login, mais o aviso pro Hoje.
// Sem aviso nesta entrada, apaga o de uma entrada anterior que o Hoje
// não chegou a mostrar.
export function guardarSessaoDoGoogle(sessao: SessaoPeloGoogle): void {
  sessaoDoBarbeiro.gravar(sessao.token);
  sessaoDaBarbearia.gravar(sessao.barbearia.slug);
  if (sessao.aviso) {
    gravarAvisoDoGoogle({ tipo: sessao.aviso, barbearia: sessao.barbearia.nome, email: sessao.barbeiro.email ?? "" });
  } else {
    apagarAvisoDoGoogle();
  }
}
