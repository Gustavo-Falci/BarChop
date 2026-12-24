"use client";

import { useState } from "react";
import { Aviso } from "../componentes/Aviso";
import { LogoDoGoogle } from "../componentes/LogoDoGoogle";
import { irAoGoogle, useGoogleDoCliente } from "../fluxo/entradaPeloGoogle";
import estilos from "./GoogleDoCliente.module.css";

interface Props {
  slug: string;
  // A query da página de entrar pra onde a pessoa volta.
  query: string;
  // Antes de sair da página: guardar o que foi digitado.
  antesDeSair?: () => void;
}

// O "Continuar com o Google" do cliente. Some no build sem o Client ID e
// no navegador embutido dos aplicativos, onde o Google recusa a entrada.
export function BotaoDoGoogleDoCliente({ slug, query, antesDeSair }: Props) {
  const google = useGoogleDoCliente();
  const [falhou, setFalhou] = useState(false);
  if (!google) return null;

  return (
    <>
      <button
        type="button"
        className={estilos.botao}
        onClick={() => {
          setFalhou(false);
          antesDeSair?.();
          irAoGoogle(slug, query).catch(() => setFalhou(true));
        }}
      >
        <LogoDoGoogle tamanho={18} />
        Continuar com o Google
      </button>
      {falhou ? <Aviso>Não deu pra abrir o Google. Entre com e-mail e senha.</Aviso> : null}
    </>
  );
}

// O bloco do alto do Entrar e do Criar conta.
export function EntradaComGoogle(props: Props) {
  const google = useGoogleDoCliente();
  if (!google) return null;
  return (
    <div className={estilos.bloco}>
      <BotaoDoGoogleDoCliente {...props} />
      <p className={estilos.separador}>
        <span>ou com e-mail e senha</span>
      </p>
    </div>
  );
}
