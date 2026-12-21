"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ErroDaApi, SessaoPeloGoogle } from "@barchop/api-client";
import { useApiDoPainel } from "../ProvedorDoPainel";
import { lerIdentidade } from "./identidade";
import { guardarSessaoDoGoogle } from "./passagem";

// O que acontece depois do popup do Google, no Entrar e no Convite: a
// API entra, ou diz que não há conta (404 sem_conta), ou pede a
// confirmação de uma vez (403 confirmar_vinculo: e-mail fora do Gmail
// e do Workspace). Cada tela decide como mostrar o "sem conta"; a
// confirmação é a mesma (ConfirmarVinculo).

export type EstadoDoGoogle =
  | { fase: "inicio" }
  | { fase: "semConta"; credencial: string; email: string }
  | {
      fase: "confirmar";
      credencial: string;
      email: string;
      // false: convite pendente, que não tem senha — só o código.
      comSenha: boolean;
      // O aviso de quando o código do convite não pôde ser enviado.
      avisoInicial?: string;
    };

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor ? valor : null;
}

// As mensagens das recusas que valem pras telas do Google.
export function mensagemDoErroDoGoogle(erro: ErroDaApi): string {
  if (erro.codigo === "credenciais_invalidas") return "Não foi possível entrar com essa conta Google.";
  if (erro.codigo === "tentativas_excedidas") {
    return erro.mensagem || "Muitas tentativas. Espere um pouco antes de tentar de novo.";
  }
  return erro.mensagem || "Não foi possível continuar agora.";
}

export function useEntradaPeloGoogle() {
  const router = useRouter();
  const api = useApiDoPainel();
  const [estado, setEstado] = useState<EstadoDoGoogle>({ fase: "inicio" });
  const [aviso, setAviso] = useState<string | undefined>();
  const [entrando, setEntrando] = useState(false);
  // Por ref, e não pelo estado: dois toques no mesmo instante leem o
  // mesmo estado velho. Um segundo toque com a API ainda respondendo
  // seria outra entrada (no convite, outro e-mail com código).
  const ocupado = useRef(false);

  function entrar(sessao: SessaoPeloGoogle) {
    guardarSessaoDoGoogle(sessao);
    router.push("/painel");
  }

  async function aoCredencial(credencial: string) {
    if (ocupado.current) return;
    ocupado.current = true;
    setAviso(undefined);
    setEntrando(true);
    let sessao: SessaoPeloGoogle | undefined;
    try {
      sessao = await api.barbeiro.entrarComGoogle(credencial);
    } catch (causa) {
      const erro = causa as ErroDaApi;
      const email = texto(erro.dados?.email) ?? lerIdentidade(credencial).email ?? "";
      if (erro.codigo === "sem_conta") {
        setEstado({ fase: "semConta", credencial, email });
      } else if (erro.codigo === "confirmar_vinculo") {
        const comSenha = erro.dados?.comSenha !== false;
        let avisoInicial: string | undefined;
        // O convite não tem senha: o código vai sozinho, aqui no
        // handler e não num efeito — efeito roda duas vezes no
        // StrictMode, e seriam dois e-mails e o dobro do orçamento.
        if (!comSenha) {
          try {
            await api.barbeiro.pedirCodigo(email, "google");
          } catch (causaDoCodigo) {
            avisoInicial = mensagemDoErroDoGoogle(causaDoCodigo as ErroDaApi);
          }
        }
        setEstado({ fase: "confirmar", credencial, email, comSenha, avisoInicial });
      } else {
        setAviso(mensagemDoErroDoGoogle(erro));
      }
    }
    ocupado.current = false;
    setEntrando(false);
    // Fora do try: falha ao guardar não é recusa da API.
    if (sessao) entrar(sessao);
  }

  function voltar() {
    setAviso(undefined);
    setEstado({ fase: "inicio" });
  }

  return { estado, aviso, entrando, aoCredencial, voltar, entrar };
}
