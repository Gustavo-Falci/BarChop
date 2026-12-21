"use client";

import { useEffect, useRef, useState } from "react";
import estilos from "./Google.module.css";

// O botão "Continuar com o Google" (Google Identity Services, modo
// popup). O botão é o do Google, desenhado por ele num iframe: as cores
// e o "G" são regra do Google, por isso ele não fica dourado. O popup
// devolve o comprovante (ID token) e a tela manda pra API, que confere
// a assinatura e abre a sessão no cookie, como o login.
//
// Sem NEXT_PUBLIC_GOOGLE_CLIENT_ID no build, não aparece nada: o login
// segue como era.

const SCRIPT_DO_GOOGLE = "https://accounts.google.com/gsi/client?hl=pt-BR";

interface RespostaDoGoogle {
  credential: string;
}

interface IdDoGoogle {
  initialize(opcoes: { client_id: string; callback: (resposta: RespostaDoGoogle) => void; ux_mode: "popup" }): void;
  renderButton(elemento: HTMLElement, opcoes: Record<string, unknown>): void;
}

function idDoGoogle(): IdDoGoogle | undefined {
  return (window as unknown as { google?: { accounts?: { id?: IdDoGoogle } } }).google?.accounts?.id;
}

// Um script só por página, por mais telas que montem o botão. Com o
// Google já na página (outra tela, ou o dublê dos testes), nem espera.
let carregando: Promise<IdDoGoogle | undefined> | null = null;

function carregarGoogle(): Promise<IdDoGoogle | undefined> {
  const pronto = idDoGoogle();
  if (pronto) return Promise.resolve(pronto);
  if (!carregando) {
    carregando = new Promise((resolver) => {
      const script = document.createElement("script");
      script.src = SCRIPT_DO_GOOGLE;
      script.async = true;
      script.onload = () => resolver(idDoGoogle());
      script.onerror = () => {
        // Deixa a próxima tela tentar de novo.
        carregando = null;
        resolver(undefined);
      };
      document.head.appendChild(script);
    });
  }
  return carregando;
}

// Lido na hora, e escrito por extenso: o Next troca
// `process.env.NEXT_PUBLIC_...` pelo valor no build, e só reconhece o
// nome inteiro.
export function clienteDoGoogle(): string | undefined {
  return process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || undefined;
}

// O tema que está valendo: o data-theme que o layout pôs, ou o do sistema.
function temaEscuro(): boolean {
  const tema = document.documentElement.getAttribute("data-theme");
  if (tema) return tema === "dark";
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

// O maior que o Google aceita é 400 px; menos que isso, a largura do
// formulário, pra ficar do tamanho dos outros botões.
const LARGURA_MAXIMA = 400;
const LARGURA_MINIMA = 200;

interface Props {
  // Chamado com o comprovante depois do popup.
  aoEntrar: (credencial: string) => void;
  // O texto da linha que separa o Google do resto ("ou com e-mail e senha").
  separador: string;
}

export function BotaoDoGoogle({ aoEntrar, separador }: Props) {
  const clienteId = clienteDoGoogle();
  const lugar = useRef<HTMLDivElement>(null);
  // Por ref: o Google guarda o callback do initialize, e a tela muda de
  // estado depois. Sem ref ele chamaria a versão velha.
  const callback = useRef(aoEntrar);
  useEffect(() => {
    callback.current = aoEntrar;
  });
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    if (!clienteId) return;
    let vivo = true;
    void carregarGoogle().then((id) => {
      const elemento = lugar.current;
      if (!vivo || !elemento) return;
      if (!id) {
        setFalhou(true);
        return;
      }
      id.initialize({
        client_id: clienteId,
        callback: (resposta) => callback.current(resposta.credential),
        ux_mode: "popup",
      });
      // Montado duas vezes (StrictMode), o segundo desenho substitui o
      // primeiro em vez de empilhar dois botões.
      elemento.replaceChildren();
      id.renderButton(elemento, {
        type: "standard",
        theme: temaEscuro() ? "filled_black" : "outline",
        size: "large",
        shape: "pill",
        text: "continue_with",
        logo_alignment: "center",
        locale: "pt-BR",
        width: Math.round(Math.min(LARGURA_MAXIMA, Math.max(LARGURA_MINIMA, elemento.clientWidth))),
      });
    });
    return () => {
      vivo = false;
    };
  }, [clienteId]);

  if (!clienteId) return null;

  return (
    <div className={estilos.google}>
      <div ref={lugar} className={estilos.lugarDoBotao} />
      {falhou ? (
        <p className={estilos.falhou} role="status">
          O botão do Google não carregou. Entre com e-mail e senha, ou recarregue a página.
        </p>
      ) : null}
      <p className={estilos.separador}>
        <span>{separador}</span>
      </p>
    </div>
  );
}
