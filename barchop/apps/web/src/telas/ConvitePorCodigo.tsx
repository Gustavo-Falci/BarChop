"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ErroDaApi } from "@barchop/api-client";
import type { SessaoCliente } from "@barchop/types";
import { useApi } from "../api/ProvedorDaApi";
import { Aviso } from "../componentes/Aviso";
import { Botao } from "../componentes/Botao";
import { Campo } from "../componentes/Campo";
import { Carregando } from "../componentes/Carregando";
import { Folha } from "../componentes/Folha";
import { mensagemDoLimite } from "../fluxo/contaDoCliente";
import type { DadosDoCliente } from "../fluxo/dadosDoCliente";
import { useEntradaPorCodigo } from "../fluxo/useEntradaPorCodigo";
import { FormularioDoCodigo, FormularioDoEmail } from "./CamposDoCodigo";
import estilos from "./ConviteParaEntrar.module.css";

// O convite da confirmação dentro do Instagram e parecidos (24/12, canvas
// "Cliente: entrar pelo Instagram"). Tudo acontece na folha: e-mail,
// código e, se for o caso, o SMS. Na primeira vez, o nome e o telefone são
// os que a pessoa acabou de digitar, e nada mais é perguntado.
// O e-mail que o código já provou, sem conta ainda. Quem abre a folha guarda:
// trocar o número não pode pedir outro código.
export interface EmailProvado {
  prova: string;
  email: string;
}

type Desvio = { tipo: "sms"; prova: string } | { tipo: "comConta" } | { tipo: "historico" };

export function ConvitePorCodigo({
  slug,
  cliente,
  email,
  nomeDaBarbearia,
  provado,
  aoProvar,
  aoEntrar,
  aoContinuar,
  aoTrocarNumero,
  aoFechar,
}: {
  slug: string;
  cliente: DadosDoCliente;
  // O do lembrete, se a pessoa digitou.
  email: string;
  nomeDaBarbearia?: string;
  provado: EmailProvado | null;
  aoProvar: (provado: EmailProvado | null) => void;
  aoEntrar: (sessao: SessaoCliente) => void;
  aoContinuar: () => void;
  aoTrocarNumero: () => void;
  aoFechar: () => void;
}) {
  const api = useApi();
  const [desvio, setDesvio] = useState<Desvio | null>(null);
  const [avisoDoSms, setAvisoDoSms] = useState<string | undefined>();
  const corpo = useRef<HTMLDivElement>(null);
  const fecharFolha = useRef<() => void>(() => {});

  function concluir(sessao: SessaoCliente) {
    aoEntrar(sessao);
    fecharFolha.current();
  }

  const entrada = useEntradaPorCodigo({
    slug,
    emailInicial: email,
    aoEntrar: concluir,
    async aoFaltarCadastro(novo) {
      aoProvar(novo);
      await completar(novo.prova);
    },
  });

  async function completar(prova: string) {
    try {
      const resposta = await api.publico.completarCadastroPorCodigo(slug, {
        prova,
        nome: cliente.nome,
        telefone: cliente.telefone,
      });
      if (!("telefoneAConfirmar" in resposta)) concluir(resposta);
      else await mandarPrimeiroSms(resposta.prova);
    } catch (causa) {
      recusar(causa as ErroDaApi);
    }
  }

  // Voltou com outro número: o e-mail já está provado.
  const continuando = useRef(false);
  const [retomando, setRetomando] = useState(provado !== null);
  useEffect(() => {
    if (!provado || continuando.current) return;
    continuando.current = true;
    void completar(provado.prova).finally(() => setRetomando(false));
    // Só ao abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function recusar(erro: ErroDaApi) {
    if (erro.codigo === "telefone_com_conta") setDesvio({ tipo: "comConta" });
    else if (erro.codigo === "telefone_ja_cadastrado" || erro.codigo === "sms_indisponivel") {
      setDesvio({ tipo: "historico" });
    } else {
      // O código já foi gasto: recomeça pelo e-mail, com o motivo.
      setDesvio(null);
      aoProvar(null);
      entrada.trocarEmail(
        erro.codigo === "tentativas_excedidas"
          ? mensagemDoLimite(erro)
          : erro.mensagem || "Não foi possível entrar agora. Tente de novo."
      );
    }
  }

  async function mandarPrimeiroSms(prova: string) {
    try {
      await api.publico.pedirSmsDoCadastro(slug, prova);
    } catch (causa) {
      const erro = causa as ErroDaApi;
      // No limite do número, um SMS de antes pode ainda valer.
      if (erro.codigo !== "tentativas_excedidas") return recusar(erro);
      setAvisoDoSms(mensagemDoLimite(erro));
    }
    setDesvio({ tipo: "sms", prova });
  }

  // Trocar de etapa tira do lugar o botão que tinha o foco.
  const etapa = desvio?.tipo ?? (retomando ? "retomando" : entrada.enviadoPara ? "codigo" : "email");
  const etapaAnterior = useRef(etapa);
  useEffect(() => {
    if (etapaAnterior.current === etapa) return;
    etapaAnterior.current = etapa;
    corpo.current?.querySelector<HTMLElement>("input, button")?.focus();
  }, [etapa]);

  const titulo = {
    email: "Entre pra cuidar do seu horário",
    retomando: "Entrando",
    codigo: "Digite o código",
    sms: "Confirme seu número",
    comConta: "Esse número já tem conta aqui",
    historico: "Esse telefone já tem histórico aqui",
  }[etapa];
  const numero = <b className={estilos.semQuebra}>{cliente.telefone}</b>;

  return (
    <Folha
      titulo={titulo}
      // Com o e-mail já digitado falta só mandar; focar o campo abriria o
      // teclado por cima da folha.
      focoInicial='button[type="submit"]'
      aoFechar={aoFechar}
    >
      {(fechar) => {
        fecharFolha.current = fechar;
        const trocarNumero = (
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
        );
        return (
          <div className={estilos.acoes} ref={corpo}>
            {etapa === "retomando" ? <Carregando /> : null}

            {etapa === "email" ? (
              <>
                <p className={estilos.apoio}>
                  Com a conta você vê, remarca e cancela sem guardar link. Não precisa de senha.
                </p>
                <FormularioDoEmail entrada={entrada} className={estilos.formulario} />
              </>
            ) : null}

            {etapa === "codigo" ? (
              <>
                <p className={estilos.apoio}>
                  Enviamos 6 números pra <b className={estilos.email}>{entrada.enviadoPara}</b>. Vale 10
                  minutos.
                </p>
                <FormularioDoCodigo entrada={entrada} className={estilos.formulario} />
                <div className={estilos.saidas}>
                  <button
                    type="button"
                    className={estilos.link}
                    disabled={entrada.ocupado !== null}
                    onClick={() => void entrada.reenviar()}
                  >
                    Mandar outro código
                  </button>
                  <button
                    type="button"
                    className={estilos.link}
                    disabled={entrada.ocupado !== null}
                    onClick={() => entrada.trocarEmail()}
                  >
                    Trocar e-mail
                  </button>
                </div>
              </>
            ) : null}

            {desvio?.tipo === "sms" ? (
              <>
                <p className={estilos.apoio}>
                  O {numero} já tem histórico {nomeDaBarbearia ? `na ${nomeDaBarbearia}` : "aqui"}. Mandamos um código por SMS.
                </p>
                <CodigoDoSms
                  slug={slug}
                  prova={desvio.prova}
                  avisoInicial={avisoDoSms}
                  aoConfirmar={concluir}
                  aoRecusar={recusar}
                  trocarNumero={trocarNumero}
                />
              </>
            ) : null}

            {etapa === "comConta" ? (
              <>
                <p className={estilos.apoio}>
                  O {numero} é de uma conta com outro e-mail. Entre com o e-mail dela, ou use outro número.
                </p>
                <Botao
                  onClick={() => {
                    setDesvio(null);
                    aoProvar(null);
                    entrada.trocarEmail();
                  }}
                >
                  Trocar e-mail
                </Botao>
                {trocarNumero}
              </>
            ) : null}

            {etapa === "historico" ? (
              <>
                <p className={estilos.apoio}>
                  Pra juntar o histórico do {numero} à sua conta, peça pra barbearia incluir o seu e-mail no
                  cadastro. Por agora, dá pra agendar sem entrar.
                </p>
                {trocarNumero}
              </>
            ) : null}

            {/* No número que já é conta a API recusa agendar sem entrar. */}
            {etapa === "comConta" ? null : (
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
            )}
          </div>
        );
      }}
    </Folha>
  );
}

function CodigoDoSms({
  slug,
  prova,
  avisoInicial,
  aoConfirmar,
  aoRecusar,
  trocarNumero,
}: {
  slug: string;
  prova: string;
  avisoInicial?: string;
  aoConfirmar: (sessao: SessaoCliente) => void;
  aoRecusar: (erro: ErroDaApi) => void;
  trocarNumero: ReactNode;
}) {
  const api = useApi();
  const [codigo, setCodigo] = useState("");
  const [erroCodigo, setErroCodigo] = useState<string | undefined>();
  const [aviso, setAviso] = useState(avisoInicial);
  const [reenviado, setReenviado] = useState(false);
  const [ocupado, setOcupado] = useState<"confirmando" | "reenviando" | null>(null);

  async function tentar(qual: "confirmando" | "reenviando", fazer: () => Promise<void>) {
    // Cada reenvio custa um SMS.
    if (ocupado) return;
    setAviso(undefined);
    setErroCodigo(undefined);
    setReenviado(false);
    setOcupado(qual);
    try {
      await fazer();
    } catch (causa) {
      const erro = causa as ErroDaApi;
      if (erro.codigo === "codigo_invalido") {
        setErroCodigo("Código inválido ou vencido. Confira ou peça outro.");
      } else if (erro.codigo === "tentativas_excedidas") {
        setAviso(mensagemDoLimite(erro));
      } else {
        aoRecusar(erro);
      }
    }
    setOcupado(null);
  }

  async function confirmar() {
    const limpo = codigo.replace(/\D/g, "");
    if (limpo.length !== 6) {
      setErroCodigo("O código tem 6 dígitos");
      return;
    }
    await tentar("confirmando", async () => {
      aoConfirmar(await api.publico.confirmarTelefoneDoCadastro(slug, { prova, codigo: limpo }));
    });
  }

  return (
    <>
      <form
        className={estilos.formulario}
        noValidate
        onSubmit={(evento) => {
          evento.preventDefault();
          void confirmar();
        }}
      >
        <Campo
          rotulo="Código do SMS"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          valor={codigo}
          onChange={(proximo) => {
            setCodigo(proximo);
            setErroCodigo(undefined);
          }}
          erro={erroCodigo}
        />
        {aviso ? <Aviso>{aviso}</Aviso> : null}
        {reenviado ? <Aviso tom="sucesso">Mandamos outro código.</Aviso> : null}
        <Botao type="submit" carregando={ocupado === "confirmando"}>
          Confirmar número
        </Botao>
      </form>
      <div className={estilos.saidas}>
        <button
          type="button"
          className={estilos.link}
          disabled={ocupado !== null}
          onClick={() =>
            void tentar("reenviando", async () => {
              await api.publico.pedirSmsDoCadastro(slug, prova);
              setReenviado(true);
            })
          }
        >
          Mandar outro SMS
        </button>
        {trocarNumero}
      </div>
    </>
  );
}
