import { useState } from "react";
import type { ErroDaApi } from "@barchop/api-client";
import type { SessaoCliente } from "@barchop/types";
import { useApi } from "../api/ProvedorDaApi";
import { gravarCodigoPedido, lerCodigoPedido, limparCodigoPedido } from "./codigoPedido";
import { conferirEmail, mensagemDoLimite } from "./contaDoCliente";

// Entrar com o código do e-mail, sem senha (ADR-0016): as duas etapas que
// o popup da confirmação e a página de entrar têm em comum. Só monta no
// navegador (o primeiro estado lê o sessionStorage).
export function useEntradaPorCodigo({
  slug,
  emailInicial = "",
  avisoInicial,
  aoEntrar,
  aoFaltarCadastro,
}: {
  slug: string;
  emailInicial?: string;
  avisoInicial?: string;
  aoEntrar: (sessao: SessaoCliente) => void;
  // O e-mail foi provado e não tem cadastro: falta nome e telefone.
  aoFaltarCadastro: (provado: { prova: string; email: string }) => void | Promise<void>;
}) {
  const api = useApi();
  const [pedido] = useState(() => lerCodigoPedido(slug));
  const [email, setEmail] = useState(pedido ?? emailInicial);
  const [enviadoPara, setEnviadoPara] = useState(pedido);
  const [codigo, setCodigo] = useState("");
  const [erroEmail, setErroEmail] = useState<string | undefined>();
  const [erroCodigo, setErroCodigo] = useState<string | undefined>();
  const [aviso, setAviso] = useState(avisoInicial);
  const [reenviado, setReenviado] = useState(false);
  const [ocupado, setOcupado] = useState<"enviando" | "reenviando" | null>(null);

  function limpar() {
    setErroEmail(undefined);
    setErroCodigo(undefined);
    setAviso(undefined);
    setReenviado(false);
  }

  function avisar(erro: ErroDaApi, padrao: string) {
    setAviso(erro.codigo === "tentativas_excedidas" ? mensagemDoLimite(erro) : erro.mensagem || padrao);
  }

  async function mandar(endereco: string, reenvio: boolean) {
    setOcupado(reenvio ? "reenviando" : "enviando");
    try {
      await api.publico.pedirCodigoDoCliente(slug, { email: endereco });
      gravarCodigoPedido(slug, endereco);
      setEnviadoPara(endereco);
      setCodigo("");
      setReenviado(reenvio);
    } catch (causa) {
      avisar(causa as ErroDaApi, "Não foi possível mandar o código agora.");
    }
    setOcupado(null);
  }

  async function pedirCodigo() {
    if (ocupado) return;
    limpar();
    const conferido = conferirEmail(email);
    if (!conferido.valor) {
      setErroEmail(conferido.erro);
      return;
    }
    await mandar(conferido.valor, false);
  }

  async function reenviar() {
    if (ocupado || !enviadoPara) return;
    limpar();
    await mandar(enviadoPara, true);
  }

  async function entrar() {
    if (ocupado || !enviadoPara) return;
    limpar();
    const limpo = codigo.replace(/\D/g, "");
    if (limpo.length !== 6) {
      setErroCodigo("O código tem 6 dígitos");
      return;
    }
    setOcupado("enviando");
    let resposta: Awaited<ReturnType<typeof api.publico.entrarComCodigo>> | undefined;
    try {
      resposta = await api.publico.entrarComCodigo(slug, { email: enviadoPara, codigo: limpo });
    } catch (causa) {
      const erro = causa as ErroDaApi;
      if (erro.codigo === "codigo_invalido") {
        setErroCodigo("Código inválido ou vencido. Confira ou peça outro.");
      } else {
        avisar(erro, "Não foi possível entrar agora. Tente de novo.");
      }
    }
    if (resposta) {
      // Usado: voltar a esta tela pede outro.
      limparCodigoPedido();
      if ("faltaCadastro" in resposta) await aoFaltarCadastro({ prova: resposta.prova, email: enviadoPara });
      else aoEntrar(resposta);
    }
    setOcupado(null);
  }

  // Volta pro e-mail, por escolha da pessoa ou porque a prova venceu.
  function trocarEmail(porque?: string) {
    limpar();
    limparCodigoPedido();
    setAviso(porque);
    setEnviadoPara(null);
    setCodigo("");
  }

  return {
    email,
    mudarEmail: (valor: string) => {
      setEmail(valor);
      setErroEmail(undefined);
    },
    erroEmail,
    enviadoPara,
    codigo,
    mudarCodigo: (valor: string) => {
      setCodigo(valor);
      setErroCodigo(undefined);
    },
    erroCodigo,
    aviso,
    reenviado,
    ocupado,
    pedirCodigo,
    reenviar,
    entrar,
    trocarEmail,
  };
}

export type EntradaPorCodigo = ReturnType<typeof useEntradaPorCodigo>;
