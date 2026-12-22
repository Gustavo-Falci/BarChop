"use client";

import { Botao } from "../componentes/Botao";
import { Folha } from "../componentes/Folha";
import estilos from "./ConviteParaEntrar.module.css";
import { BotaoDoGoogleDoCliente, GoogleForaDoAplicativo } from "./GoogleDoCliente";

// O que o botão do Google precisa pra trazer a pessoa de volta.
interface Google {
  slug: string;
  query: string;
  antesDeSair: () => void;
}

// O foco abre na ação principal, e não no X, que é o primeiro controle.
const FOCO_NA_ACAO = 'button:not([aria-label="Fechar"])';

// O convite pra entrar, ao tocar em "Confirmar agendamento" sem conta
// (22/12). Sem travar ninguém: "Continuar sem entrar" segue como sempre
// foi, com cara de link de propósito — o caminho sugerido é a conta.
// Fechar volta pra confirmação sem marcar nada.
export function ConviteParaEntrar({
  google,
  aoEntrar,
  aoContinuar,
  aoFechar,
}: {
  google: Google;
  aoEntrar: () => void;
  aoContinuar: () => void;
  aoFechar: () => void;
}) {
  return (
    <Folha
      titulo="Entre pra cuidar do seu horário"
      apoio="Com a conta você vê, remarca e cancela sem guardar link."
      focoInicial={FOCO_NA_ACAO}
      aoFechar={aoFechar}
    >
      {(fechar) => (
        <div className={estilos.acoes}>
          <BotaoDoGoogleDoCliente {...google} />
          <Botao onClick={aoEntrar}>Entrar ou criar conta</Botao>
          <GoogleForaDoAplicativo />
          <button
            type="button"
            className={estilos.link}
            onClick={() => {
              fechar();
              aoContinuar();
            }}
          >
            Continuar sem entrar
          </button>
        </div>
      )}
    </Folha>
  );
}

// A API recusa agendar com o telefone de uma conta sem estar nela
// (SEC-001): o número sozinho não prova de quem ele é.
export function NumeroComConta({
  google,
  telefone,
  aoEntrar,
  aoTrocarNumero,
  aoFechar,
}: {
  google: Google;
  telefone: string;
  aoEntrar: () => void;
  aoTrocarNumero: () => void;
  aoFechar: () => void;
}) {
  return (
    <Folha
      titulo="Esse número já tem conta aqui"
      focoInicial={FOCO_NA_ACAO}
      aoFechar={aoFechar}
    >
      {(fechar) => (
        <div className={estilos.acoes}>
          <p className={estilos.apoio}>
            Pra proteger o histórico do <b className={estilos.semQuebra}>{telefone}</b>, só dá pra
            agendar com ele depois de entrar.
          </p>
          <BotaoDoGoogleDoCliente {...google} />
          <Botao onClick={aoEntrar}>Entrar na minha conta</Botao>
          <GoogleForaDoAplicativo />
          <button
            type="button"
            className={estilos.link}
            onClick={() => {
              aoTrocarNumero();
              fechar();
            }}
          >
            Usar outro número
          </button>
        </div>
      )}
    </Folha>
  );
}
