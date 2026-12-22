"use client";

import { useState } from "react";
import type { ErroDaApi, SessaoPeloGoogle } from "@barchop/api-client";
import { Aviso } from "../../componentes/Aviso";
import { Botao } from "../../componentes/Botao";
import { Campo } from "../../componentes/Campo";
import { TelaDeEntrada } from "../../componentes/TelaDeEntrada";
import estilosDaEntrada from "../../telas/painel/EntrarNoPainel.module.css";
import { IconeSeta } from "../icones";
import { useApiDoPainel } from "../ProvedorDoPainel";
import estilos from "./Google.module.css";
import { LogoDoGoogle } from "../../componentes/LogoDoGoogle";
import { lerIdentidade } from "./identidade";
import { mensagemDoErroDoGoogle } from "./useEntradaPeloGoogle";

const SENHA_MAX = 200;
const FORMATO_DO_CODIGO = /^\d{6}$/;

// Quem o Google disse que é: inicial, nome, e-mail. "Trocar" volta pro
// botão do Google, pra escolher outra conta.
export function IdentidadeDoGoogle({
  credencial,
  email,
  aoTrocar,
}: {
  credencial: string;
  email?: string;
  aoTrocar: () => void;
}) {
  const lida = lerIdentidade(credencial);
  const oEmail = email || lida.email || "";
  const nome = lida.nome ?? oEmail.split("@")[0] ?? "";
  return (
    <div className={estilos.identidade}>
      <span className={estilos.inicial} aria-hidden="true">
        {(nome[0] ?? "?").toUpperCase()}
      </span>
      <span className={estilos.quem}>
        <span className={estilos.nome}>{nome}</span>
        <span className={estilos.detalhe}>{oEmail}</span>
        <span className={estilos.contaGoogle}>
          <LogoDoGoogle />
          Conta Google
        </span>
      </span>
      <button type="button" className={estilos.acaoDeTexto} onClick={aoTrocar}>
        Trocar
      </button>
    </div>
  );
}

interface Props {
  credencial: string;
  email: string;
  comSenha: boolean;
  avisoInicial?: string;
  aoVoltar: () => void;
  aoEntrar: (sessao: SessaoPeloGoogle) => void;
}

// A confirmação de uma vez (canvas "Entrar com Google", tela vincular):
// o e-mail não é Gmail nem Workspace, então o Google sozinho não prova
// que a conta do BarChop é de quem está entrando. Com a senha da conta,
// ou com o código que chega no e-mail; o convite (sem senha), só o
// código, que a tela anterior já mandou.
export function ConfirmarVinculo({ credencial, email, comSenha, avisoInicial, aoVoltar, aoEntrar }: Props) {
  const api = useApiDoPainel();
  const [modo, setModo] = useState<"senha" | "codigo">(comSenha ? "senha" : "codigo");
  const [senha, setSenha] = useState("");
  const [codigo, setCodigo] = useState("");
  const [erroSenha, setErroSenha] = useState<string | undefined>();
  const [erroCodigo, setErroCodigo] = useState<string | undefined>();
  const [aviso, setAviso] = useState<string | undefined>(avisoInicial);
  const [reenviado, setReenviado] = useState(false);
  const [enviando, setEnviando] = useState(false);

  function limpar() {
    setAviso(undefined);
    setErroSenha(undefined);
    setErroCodigo(undefined);
    setReenviado(false);
  }

  async function pedirCodigo(): Promise<boolean> {
    try {
      await api.barbeiro.pedirCodigo(email, "google");
      return true;
    } catch (causa) {
      setAviso(mensagemDoErroDoGoogle(causa as ErroDaApi));
      return false;
    }
  }

  async function irProCodigo() {
    limpar();
    if (await pedirCodigo()) {
      setCodigo("");
      setModo("codigo");
    }
  }

  async function reenviar() {
    limpar();
    if (await pedirCodigo()) {
      setCodigo("");
      setReenviado(true);
    }
  }

  async function confirmar() {
    limpar();
    if (modo === "senha" && !senha) {
      setErroSenha("Informe sua senha");
      return;
    }
    if (modo === "codigo" && !FORMATO_DO_CODIGO.test(codigo)) {
      setErroCodigo("Digite os 6 números do código");
      return;
    }

    setEnviando(true);
    let sessao: SessaoPeloGoogle | undefined;
    try {
      sessao = await api.barbeiro.vincularGoogle(
        modo === "senha" ? { credencial, senha } : { credencial, codigo }
      );
    } catch (causa) {
      const erro = causa as ErroDaApi;
      if (erro.codigo === "credenciais_invalidas") {
        if (modo === "senha") setErroSenha("Senha incorreta.");
        else setErroCodigo("Código inválido ou vencido. Confira o e-mail ou peça outro.");
      } else {
        setAviso(mensagemDoErroDoGoogle(erro));
      }
    }
    setEnviando(false);
    if (sessao) aoEntrar(sessao);
  }

  const apoio =
    modo === "senha"
      ? "Esse e-mail já entra no BarChop com senha. Digite a senha uma vez pra ligar o Google à sua conta. Depois, é só tocar no botão."
      : comSenha
        ? "Digite o código que chegou no seu e-mail pra ligar o Google à sua conta. Depois, é só tocar no botão."
        : "Pra entrar na equipe com o Google, confirme o e-mail uma vez com o código que chegou nele. Depois, é só tocar no botão.";

  return (
    <TelaDeEntrada
      titulo="Confirme que é você"
      apoio={apoio}
      voltar={
        <button type="button" className={estilosDaEntrada.voltar} onClick={aoVoltar}>
          <IconeSeta width="16" height="16" className={estilosDaEntrada.setaDeVolta} />
          Entrar de outro jeito
        </button>
      }
    >
      <IdentidadeDoGoogle credencial={credencial} email={email} aoTrocar={aoVoltar} />

      <form
        className={estilosDaEntrada.formulario}
        noValidate
        onSubmit={(evento) => {
          evento.preventDefault();
          void confirmar();
        }}
      >
        {modo === "senha" ? (
          <>
            {/* O par usuário/senha pro gerenciador de senhas preencher. */}
            <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
            <Campo
              key="senha"
              rotulo="Senha do BarChop"
              type="password"
              name="senha"
              autoComplete="current-password"
              maxLength={SENHA_MAX}
              autoFocus
              valor={senha}
              onChange={(proximo) => {
                setSenha(proximo);
                setErroSenha(undefined);
              }}
              erro={erroSenha}
            />
          </>
        ) : (
          <>
            {avisoInicial === undefined || reenviado ? (
              <p className={estilos.enviado} role="status">
                {reenviado ? "Código reenviado para " : "Enviamos um código para "}
                <strong>{email}</strong>. Ele vale 10 minutos.
              </p>
            ) : null}
            <Campo
              key="codigo"
              rotulo="Código"
              name="codigo"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              valor={codigo}
              onChange={(proximo) => {
                setCodigo(proximo.replace(/\D/g, ""));
                setErroCodigo(undefined);
              }}
              erro={erroCodigo}
            />
          </>
        )}

        {aviso ? <Aviso>{aviso}</Aviso> : null}

        <div className={estilosDaEntrada.acoes}>
          <Botao type="submit" carregando={enviando}>
            {modo === "senha" ? "Ligar e entrar" : "Confirmar e entrar"}
          </Botao>
        </div>
      </form>

      {modo === "senha" ? (
        <p className={estilos.pe}>
          Não lembra a senha?{" "}
          <button type="button" className={estilos.acaoDeTexto} onClick={() => void irProCodigo()}>
            Receber um código por e-mail
          </button>
        </p>
      ) : (
        <p className={estilos.pe}>
          Não chegou?{" "}
          <button type="button" className={estilos.acaoDeTexto} onClick={() => void reenviar()}>
            Reenviar código
          </button>
          {comSenha ? (
            <>
              {" · "}
              <button
                type="button"
                className={estilos.acaoDeTexto}
                onClick={() => {
                  limpar();
                  setModo("senha");
                }}
              >
                Usar a senha
              </button>
            </>
          ) : null}
        </p>
      )}
    </TelaDeEntrada>
  );
}
