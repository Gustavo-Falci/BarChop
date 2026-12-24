"use client";

import { useState } from "react";
import Link from "next/link";
import type { SessaoCliente } from "@barchop/types";
import { lerDadosDoCliente } from "../fluxo/dadosDoCliente";
import { lerCadastroDoAgendamento } from "../fluxo/horarioConfirmado";
import { useEntradaPorCodigo } from "../fluxo/useEntradaPorCodigo";
import { IconeSeta } from "../painel/icones";
import { FormularioDoCodigo, FormularioDoEmail } from "./CamposDoCodigo";
import type { AgendamentoEmAndamento } from "./CriarConta";
import estilos from "./Entrar.module.css";

// A página de entrar dentro do Instagram e parecidos (24/12, canvas
// "Cliente: entrar pelo Instagram"): o Google não abre ali, e o código por
// e-mail entra e cria a conta. A senha segue por um link.
export function EntrarPorCodigo({
  slug,
  criando,
  noAgendamento,
  avisoInicial,
  aoEntrar,
  aoFaltarCadastro,
  aoPreferirSenha,
}: {
  slug: string;
  criando: boolean;
  noAgendamento: AgendamentoEmAndamento | null;
  avisoInicial?: string;
  aoEntrar: (sessao: SessaoCliente) => void;
  aoFaltarCadastro: (provado: { prova: string; email: string }) => void;
  aoPreferirSenha: () => void;
}) {
  const [emailInicial] = useState(
    () => (noAgendamento ? lerDadosDoCliente()?.email : lerCadastroDoAgendamento(slug)?.email) ?? ""
  );
  const entrada = useEntradaPorCodigo({ slug, emailInicial, avisoInicial, aoEntrar, aoFaltarCadastro });

  if (entrada.enviadoPara) {
    return (
      <main className={`${estilos.pagina} ${estilos.duasColunas}`}>
        <div className={estilos.lado}>
          <button type="button" className={estilos.voltar} onClick={() => entrada.trocarEmail()}>
            <IconeSeta width="16" height="16" className={estilos.setaDeVolta} />
            Trocar e-mail
          </button>
          <div className={estilos.cabecalho}>
            <h1>Digite o código</h1>
            <p className={estilos.apoio}>
              Enviamos 6 números pra <b>{entrada.enviadoPara}</b>. Vale 10 minutos.
            </p>
          </div>
        </div>
        <div className={`${estilos.principal} ${estilos.cartao}`}>
          <FormularioDoCodigo entrada={entrada} className={estilos.formulario} />
          <button
            type="button"
            className={estilos.link}
            disabled={entrada.ocupado !== null}
            onClick={() => void entrada.reenviar()}
          >
            Mandar outro código
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className={`${estilos.pagina} ${estilos.duasColunas}`}>
      <div className={estilos.lado}>
        {noAgendamento ? (
          <Link href={noAgendamento.caminho} className={estilos.voltar}>
            <IconeSeta width="16" height="16" className={estilos.setaDeVolta} />
            Voltar ao agendamento
          </Link>
        ) : null}
        <div className={estilos.cabecalho}>
          <h1>{criando ? "Criar conta" : "Entrar"}</h1>
          <p className={estilos.apoio}>
            {noAgendamento ? "Seu horário continua escolhido. " : null}
            Mandamos um código no seu <span className={estilos.semQuebra}>e-mail</span>, e você entra sem
            senha.
          </p>
        </div>
      </div>
      <div className={`${estilos.principal} ${estilos.cartao}`}>
        <FormularioDoEmail entrada={entrada} className={estilos.formulario} />
        {criando ? null : (
          <p className={estilos.pergunta}>Primeira vez aqui? O mesmo código cria sua conta.</p>
        )}
        <div className={estilos.outroCaminho}>
          <button type="button" className={estilos.link} onClick={aoPreferirSenha}>
            {criando ? "Prefiro criar com senha" : "Prefiro entrar com senha"}
          </button>
        </div>
      </div>
    </main>
  );
}
