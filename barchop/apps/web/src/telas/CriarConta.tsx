"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { ErroDaApi } from "@barchop/api-client";
import type { SessaoCliente } from "@barchop/types";
import { useApi } from "../api/ProvedorDaApi";
import { useRequisicao } from "../api/useRequisicao";
import { Aviso } from "../componentes/Aviso";
import { Botao, BotaoLink } from "../componentes/Botao";
import { Campo } from "../componentes/Campo";
import { LogoDoGoogle } from "../componentes/LogoDoGoogle";
import { MarcaDeConfirmado } from "../componentes/MarcaDeConfirmado";
import {
  conferirEmail,
  conferirTelefone,
  EMAIL_MAX,
  mensagemDoLimite,
  NOME_MAX,
  SENHA_MAX,
  SENHA_MIN,
  TELEFONE_MAX,
} from "../fluxo/contaDoCliente";
import { lerDadosDoCliente } from "../fluxo/dadosDoCliente";
import { lerCadastroDoAgendamento, limparHorarioConfirmado } from "../fluxo/horarioConfirmado";
import { formatarDataComSemana } from "../formato/datas";
import type { QuemVeioDoGoogle } from "../fluxo/entradaPeloGoogle";
import doGoogle from "../painel/google/Google.module.css";
import { IconeSeta } from "../painel/icones";
import { sessaoDoCliente } from "../sessao/armazenamento";
import { linkDoWhatsApp } from "./AvisoDoPrazo";
import proprios from "./CriarConta.module.css";
import estilos from "./Entrar.module.css";
import { EntradaComGoogle } from "./GoogleDoCliente";

// Criar conta (06/11), separado de "recuperar senha": antes os dois eram
// a mesma tela, escondida atrás do "Receber um código no e-mail", e
// ninguém achava onde criar a conta.
//
// Etapas: os dados (nome, telefone, e-mail, senha e a confirmação dela)
// → o código que chegou no e-mail → pronta (a conta, com os horários que a API juntou)
// ou sms (o telefone já tem cadastro sem conta: um código no celular
// prova que é da pessoa, ADR-0014), ou histórico (o SMS não resolve: quem
// junta é a barbearia), ou comConta (o número já é de uma conta).
//
// Quem veio do Google (ADR-0015) já provou o e-mail e não cria senha:
// começa em "telefone", a única coisa que falta, e segue dali igual.
//
// Quem entrou com o código do e-mail (ADR-0016) também: começa em
// "quemE", com nome e telefone, e no meio de um agendamento volta direto
// pra ele, sem a tela de conta criada.
//
// Duas colunas no desktop (11/12): título e etapas à esquerda, o
// formulário à direita, os campos um embaixo do outro.
//
// Vindo do "Criar conta" da tela de sucesso, o formulário chega
// preenchido com o que a pessoa digitou ao agendar, e o token daquele
// agendamento vai junto pra API juntar o cadastro que nasceu nele.
type Etapa = "dados" | "telefone" | "quemE" | "codigo" | "sms" | "pronta" | "historico" | "comConta";

// O que foi pedido na etapa dos dados, já conferido: é o que vai pra API
// na etapa do código, mesmo que a pessoa volte e mexa nos campos.
interface Pedido {
  nome: string;
  telefone: string;
  email: string;
  // Quem veio do Google ou do código não tem.
  senha?: string;
}

// Vindo do convite da confirmação (22/12), o horário ainda não foi
// marcado: o formulário traz o rascunho de lá, e toda saída leva de
// volta pro agendamento.
export interface AgendamentoEmAndamento {
  caminho: string;
  data?: string;
  hora?: string;
}

export function CriarConta({
  slug,
  destino,
  noAgendamento = null,
  query = "",
  google = null,
  porCodigo = null,
  sugestao = null,
  aoEntrar,
  aoVencer,
}: {
  slug: string;
  // A da página, pro botão do Google trazer a pessoa de volta.
  query?: string;
  google?: QuemVeioDoGoogle | null;
  // O e-mail já provado pelo código, sem cadastro.
  porCodigo?: { prova: string; email: string } | null;
  // Nome e e-mail do Google quando ele não basta como prova: só
  // preenchem os campos, e o código por e-mail segue valendo.
  sugestao?: { nome: string; email: string } | null;
  // A prova do Google ou do código venceu.
  aoVencer: (porque: string) => void;
  noAgendamento?: AgendamentoEmAndamento | null;
  // Pra onde o "Ver meus horários" leva: o mesmo destino do Entrar.
  destino: string;
  aoEntrar: () => void;
}) {
  const api = useApi();
  const router = useRouter();
  // Um horário confirmado antes, na mesma aba, não é o que está em
  // andamento agora: os dois nunca se misturam.
  const [doAgendamento] = useState(() => (noAgendamento ? null : lerCadastroDoAgendamento(slug)));
  const [inicial] = useState(() => (noAgendamento ? lerDadosDoCliente() : doAgendamento));

  const inicio: Etapa = google ? "telefone" : porCodigo ? "quemE" : "dados";
  const [etapa, setEtapa] = useState<Etapa>(inicio);
  const [nome, setNome] = useState(inicial?.nome || sugestao?.nome || "");
  const [telefone, setTelefone] = useState(inicial?.telefone ?? "");
  const [email, setEmail] = useState(sugestao?.email || inicial?.email || "");
  const [pedido, setPedido] = useState<Pedido | null>(null);
  // O e-mail provado, à espera do código do SMS.
  const [prova, setProva] = useState("");
  const [codigo, setCodigo] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");

  const [erroNome, setErroNome] = useState<string | undefined>();
  const [erroTelefone, setErroTelefone] = useState<string | undefined>();
  const [erroEmail, setErroEmail] = useState<string | undefined>();
  const [erroCodigo, setErroCodigo] = useState<string | undefined>();
  const [erroSenha, setErroSenha] = useState<string | undefined>();
  const [erroConfirmacao, setErroConfirmacao] = useState<string | undefined>();
  const [aviso, setAviso] = useState<string | undefined>();
  const [enviando, setEnviando] = useState(false);

  function limparErros() {
    setAviso(undefined);
    setErroNome(undefined);
    setErroTelefone(undefined);
    setErroEmail(undefined);
    setErroCodigo(undefined);
    setErroSenha(undefined);
    setErroConfirmacao(undefined);
  }

  async function mandarCodigo() {
    limparErros();
    const nomeAparado = nome.trim();
    const numero = conferirTelefone(telefone);
    const endereco = conferirEmail(email);
    const senhaCurta = senha.length < SENHA_MIN;
    const confirmacaoErrada = confirmacao !== senha;
    if (nomeAparado.length < 2) setErroNome("Informe seu nome");
    if (numero.erro) setErroTelefone(numero.erro);
    if (endereco.erro) setErroEmail(endereco.erro);
    if (senhaCurta) setErroSenha(`A senha deve ter pelo menos ${SENHA_MIN} caracteres`);
    // A confirmação só é acusada com a senha certa: com a senha curta, o
    // erro dela já diz o que fazer, e "não conferem" seria ruído.
    if (!confirmacao) setErroConfirmacao("Repita a senha");
    else if (!senhaCurta && confirmacaoErrada) setErroConfirmacao("As senhas não conferem");
    if (
      nomeAparado.length < 2 ||
      !numero.valor ||
      !endereco.valor ||
      senhaCurta ||
      confirmacaoErrada
    ) {
      return;
    }

    setEnviando(true);
    try {
      await api.publico.pedirCodigoDoCliente(slug, { email: endereco.valor });
      setPedido({ nome: nomeAparado, telefone: numero.valor, email: endereco.valor, senha });
      setCodigo("");
      setEtapa("codigo");
    } catch (causa) {
      const erro = causa as ErroDaApi;
      setAviso(
        erro.codigo === "tentativas_excedidas"
          ? mensagemDoLimite(erro)
          : erro.mensagem || "Não foi possível mandar o código agora."
      );
    }
    setEnviando(false);
  }

  // Só se o telefone ainda é o do agendamento: com outro número, o token
  // não prova nada, e a API o ignoraria de qualquer jeito.
  function tokenDoHorario(numero: string): { tokenDaConta?: string } {
    return doAgendamento?.tokenDaConta && mesmoTelefone(doAgendamento.telefone, numero)
      ? { tokenDaConta: doAgendamento.tokenDaConta }
      : {};
  }

  async function continuarComGoogle(quem: QuemVeioDoGoogle) {
    limparErros();
    const numero = conferirTelefone(telefone);
    if (!numero.valor) {
      setErroTelefone(numero.erro);
      return;
    }
    setPedido({ nome: quem.nome ?? "", telefone: numero.valor, email: quem.email });
    setEnviando(true);
    let sessao: SessaoCliente | undefined;
    let aConfirmar: string | undefined;
    try {
      const resposta = await api.publico.informarTelefoneDoGoogle(slug, {
        prova: quem.prova,
        telefone: numero.valor,
        ...tokenDoHorario(numero.valor),
      });
      if ("telefoneAConfirmar" in resposta) aConfirmar = resposta.prova;
      else sessao = resposta;
    } catch (causa) {
      tratarRecusa(causa as ErroDaApi);
    }
    if (aConfirmar) await mandarPrimeiroSms(aConfirmar);
    setEnviando(false);
    if (sessao) concluir(sessao);
  }

  async function completarPorCodigo(quem: { prova: string; email: string }) {
    limparErros();
    const nomeAparado = nome.trim();
    const numero = conferirTelefone(telefone);
    if (nomeAparado.length < 2) setErroNome("Informe seu nome");
    if (!numero.valor) setErroTelefone(numero.erro);
    if (nomeAparado.length < 2 || !numero.valor) return;

    setPedido({ nome: nomeAparado, telefone: numero.valor, email: quem.email });
    setEnviando(true);
    let sessao: SessaoCliente | undefined;
    let aConfirmar: string | undefined;
    try {
      const resposta = await api.publico.completarCadastroPorCodigo(slug, {
        prova: quem.prova,
        nome: nomeAparado,
        telefone: numero.valor,
        ...tokenDoHorario(numero.valor),
      });
      if ("telefoneAConfirmar" in resposta) aConfirmar = resposta.prova;
      else sessao = resposta;
    } catch (causa) {
      tratarRecusa(causa as ErroDaApi);
    }
    if (aConfirmar) await mandarPrimeiroSms(aConfirmar);
    setEnviando(false);
    if (sessao) concluir(sessao);
  }

  // As recusas que o código do e-mail e o Google têm em comum.
  function tratarRecusa(erro: ErroDaApi) {
    if (erro.codigo === "telefone_ja_cadastrado") {
      setEtapa("historico");
    } else if (erro.codigo === "telefone_com_conta") {
      setEtapa("comConta");
    } else if (erro.codigo === "prova_vencida") {
      aoVencer(erro.mensagem || "A confirmação venceu. Comece de novo.");
    } else if (erro.codigo === "google_vencido" || erro.codigo === "google_de_outra_conta") {
      aoVencer(erro.mensagem || "A entrada com o Google venceu. Tente de novo.");
    } else if (erro.codigo === "tentativas_excedidas") {
      setAviso(mensagemDoLimite(erro));
    } else {
      setAviso(erro.mensagem || "Não foi possível criar a conta agora.");
    }
  }

  async function reenviar() {
    if (!pedido) return;
    limparErros();
    try {
      await api.publico.pedirCodigoDoCliente(slug, { email: pedido.email });
    } catch (causa) {
      const erro = causa as ErroDaApi;
      setAviso(
        erro.codigo === "tentativas_excedidas"
          ? mensagemDoLimite(erro)
          : erro.mensagem || "Não foi possível mandar o código agora."
      );
    }
  }

  async function criar() {
    if (!pedido) return;
    limparErros();
    const codigoLimpo = codigo.replace(/\D/g, "");
    if (codigoLimpo.length !== 6) {
      setErroCodigo("O código tem 6 dígitos");
      return;
    }

    setEnviando(true);
    let sessao: SessaoCliente | undefined;
    let aConfirmar: string | undefined;
    try {
      const resposta = await api.publico.definirSenhaDoCliente(slug, {
        email: pedido.email,
        telefone: pedido.telefone,
        nome: pedido.nome,
        codigo: codigoLimpo,
        senha: pedido.senha ?? "",
        ...tokenDoHorario(pedido.telefone),
      });
      if ("telefoneAConfirmar" in resposta) aConfirmar = resposta.prova;
      else sessao = resposta;
    } catch (causa) {
      const erro = causa as ErroDaApi;
      if (erro.codigo === "codigo_invalido") {
        setErroCodigo("Código inválido ou vencido. Confira ou peça outro.");
      } else {
        tratarRecusa(erro);
      }
    }
    if (aConfirmar) await mandarPrimeiroSms(aConfirmar);
    setEnviando(false);
    if (sessao) concluir(sessao);
  }

  function concluir(sessao: SessaoCliente) {
    sessaoDoCliente(slug).gravar(sessao.token);
    // Com a conta, o cartão do link na tela de sucesso perdeu a razão
    // de existir: o horário está na Minha conta.
    limparHorarioConfirmado();
    if (porCodigo && noAgendamento) router.push(destino);
    else setEtapa("pronta");
  }

  async function mandarPrimeiroSms(novaProva: string) {
    setProva(novaProva);
    try {
      await api.publico.pedirSmsDoCadastro(slug, novaProva);
      setEtapa("sms");
    } catch (causa) {
      const erro = causa as ErroDaApi;
      // No limite do número, um SMS de antes pode ainda valer: a tela do
      // código abre, com a espera. No resto, a saída é a barbearia.
      if (erro.codigo === "tentativas_excedidas") {
        setAviso(mensagemDoLimite(erro));
        setEtapa("sms");
      } else {
        setEtapa(erro.codigo === "telefone_com_conta" ? "comConta" : "historico");
      }
    }
  }

  if (etapa === "pronta") {
    return <ContaPronta destino={destino} noAgendamento={noAgendamento} />;
  }

  if (etapa === "sms" && pedido) {
    return (
      <ConfirmarNumero
        slug={slug}
        pedido={pedido}
        prova={prova}
        avisoInicial={aviso}
        aoConfirmar={concluir}
        aoCorrigir={(porque) => {
          limparErros();
          setAviso(porque);
          setEtapa(inicio);
        }}
        aoPedirAjuda={() => setEtapa("historico")}
        aoTerConta={() => setEtapa("comConta")}
      />
    );
  }

  if (etapa === "comConta" && pedido) {
    return (
      <Moldura
        titulo="Esse número já tem conta aqui"
        apoio={
          <>
            Pra usar o <b className={estilos.semQuebra}>{pedido.telefone}</b>, entre com o e-mail
            {porCodigo ? "" : " e a senha"} dessa conta.
          </>
        }
      >
        <div className={estilos.acoes}>
          <Botao onClick={aoEntrar}>Entrar na minha conta</Botao>
          <Botao
            variante="fantasma"
            onClick={() => {
              limparErros();
              setEtapa(inicio);
            }}
          >
            Usar outro telefone
          </Botao>
        </div>
      </Moldura>
    );
  }

  if (etapa === "telefone" && google) {
    return (
      <Moldura
        passo={0}
        voltar={
          <button type="button" className={estilos.voltar} onClick={aoEntrar}>
            <IconeSeta width="16" height="16" className={estilos.setaDeVolta} />
            Entrar de outro jeito
          </button>
        }
        titulo="Falta só o seu telefone"
        apoio="É por ele que a barbearia te reconhece."
      >
        <div className={`${doGoogle.identidade} ${proprios.conta}`}>
          <span className={doGoogle.inicial} aria-hidden="true">
            {(google.nome ?? google.email)[0].toUpperCase()}
          </span>
          <span className={doGoogle.quem}>
            <span className={doGoogle.nome}>{google.nome ?? google.email}</span>
            {google.nome ? <span className={doGoogle.detalhe}>{google.email}</span> : null}
            <span className={doGoogle.contaGoogle}>
              <LogoDoGoogle />
              Conta Google
            </span>
          </span>
        </div>
        <form
          className={estilos.formulario}
          noValidate
          onSubmit={(evento) => {
            evento.preventDefault();
            void continuarComGoogle(google);
          }}
        >
          <Campo
            rotulo="Telefone"
            formato="telefone"
            inputMode="tel"
            autoComplete="tel"
            maxLength={TELEFONE_MAX}
            apoio="Use o mesmo dos seus agendamentos: o histórico vem junto."
            valor={telefone}
            onChange={(proximo) => {
              setTelefone(proximo);
              setErroTelefone(undefined);
            }}
            erro={erroTelefone}
          />

          {aviso ? <Aviso>{aviso}</Aviso> : null}

          <Botao type="submit" carregando={enviando}>
            Continuar
          </Botao>
        </form>
      </Moldura>
    );
  }

  if (etapa === "quemE" && porCodigo) {
    return (
      <Moldura
        voltar={
          <button type="button" className={estilos.voltar} onClick={aoEntrar}>
            <IconeSeta width="16" height="16" className={estilos.setaDeVolta} />
            Trocar e-mail
          </button>
        }
        titulo="Falta só dizer quem é você"
        apoio="É a sua primeira vez aqui. É pelo telefone que a barbearia te reconhece."
      >
        <form
          className={estilos.formulario}
          noValidate
          onSubmit={(evento) => {
            evento.preventDefault();
            void completarPorCodigo(porCodigo);
          }}
        >
          <Campo
            rotulo="Nome"
            autoComplete="name"
            maxLength={NOME_MAX}
            valor={nome}
            onChange={(proximo) => {
              setNome(proximo);
              setErroNome(undefined);
            }}
            erro={erroNome}
          />
          <Campo
            rotulo="Telefone (WhatsApp)"
            formato="telefone"
            inputMode="tel"
            autoComplete="tel"
            maxLength={TELEFONE_MAX}
            apoio="Use o mesmo dos seus agendamentos: o histórico vem junto."
            valor={telefone}
            onChange={(proximo) => {
              setTelefone(proximo);
              setErroTelefone(undefined);
            }}
            erro={erroTelefone}
          />

          {aviso ? <Aviso>{aviso}</Aviso> : null}

          <Botao type="submit" carregando={enviando}>
            Criar conta e continuar
          </Botao>
        </form>
      </Moldura>
    );
  }

  if (etapa === "historico" && pedido) {
    return (
      <TelefoneComHistorico
        slug={slug}
        pedido={pedido}
        noAgendamento={noAgendamento}
        aoEntrar={aoEntrar}
        aoTrocarTelefone={() => {
          limparErros();
          setEtapa(inicio);
        }}
      />
    );
  }

  if (etapa === "codigo" && pedido) {
    return (
      <Moldura
        passo={1}
        voltar={
          <button
            type="button"
            className={estilos.voltar}
            onClick={() => {
              limparErros();
              setEtapa("dados");
            }}
          >
            <IconeSeta width="16" height="16" className={estilos.setaDeVolta} />
            Corrigir os dados
          </button>
        }
        titulo="Confirme seu e-mail"
        apoio={
          <>
            Enviamos um código pra <b>{pedido.email}</b>. Ele vale 10 minutos.
          </>
        }
      >
        <form
          className={estilos.formulario}
          noValidate
          onSubmit={(evento) => {
            evento.preventDefault();
            void criar();
          }}
        >
          {/* `one-time-code` faz o teclado do celular sugerir o código
              que acabou de chegar; `numeric` abre o teclado de números. */}
          <Campo
            rotulo="Código"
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

          <Botao type="submit" carregando={enviando}>
            Criar conta
          </Botao>
        </form>

        <div className={estilos.outroCaminho}>
          <p className={estilos.pergunta}>Não chegou? Olhe o spam.</p>
          <button type="button" className={estilos.link} onClick={() => void reenviar()}>
            Mandar outro código
          </button>
        </div>
      </Moldura>
    );
  }

  return (
    <Moldura
      passo={0}
      voltar={
        <button type="button" className={estilos.voltar} onClick={aoEntrar}>
          <IconeSeta width="16" height="16" className={estilos.setaDeVolta} />
          Já tenho conta
        </button>
      }
      titulo="Criar conta"
      apoio="Com a conta você vê, remarca e cancela seus horários sem precisar guardar link."
    >
      {doAgendamento ? (
        <Aviso tom="sucesso">
          Trouxemos o que você digitou no agendamento. O horário de{" "}
          {formatarDataComSemana(doAgendamento.agendamento.data)}, às{" "}
          {doAgendamento.agendamento.horaInicio}, entra na conta.
        </Aviso>
      ) : null}

      <EntradaComGoogle slug={slug} query={query} />

      <form
        className={estilos.formulario}
        noValidate
        onSubmit={(evento) => {
          evento.preventDefault();
          void mandarCodigo();
        }}
      >
        <Campo
          rotulo="Nome"
          autoComplete="name"
          maxLength={NOME_MAX}
          valor={nome}
          onChange={(proximo) => {
            setNome(proximo);
            setErroNome(undefined);
          }}
          erro={erroNome}
        />
        {/* `inputMode="tel"` e não `type="tel"`: o teclado abre numérico
            do mesmo jeito, e o Campo reescreve a máscara a cada tecla. */}
        <Campo
          rotulo="Telefone"
          formato="telefone"
          inputMode="tel"
          autoComplete="tel"
          maxLength={TELEFONE_MAX}
          apoio="O mesmo que você usa pra agendar: é por ele que a barbearia te reconhece."
          valor={telefone}
          onChange={(proximo) => {
            setTelefone(proximo);
            setErroTelefone(undefined);
          }}
          erro={erroTelefone}
        />
        <Campo
          rotulo="E-mail"
          inputMode="email"
          autoComplete="email"
          maxLength={EMAIL_MAX}
          apoio="Mandamos um código pra confirmar que é seu."
          valor={email}
          onChange={(proximo) => {
            setEmail(proximo);
            setErroEmail(undefined);
          }}
          erro={erroEmail}
        />
        {/* `new-password` nos dois: o gerenciador de senhas sugere uma e
            preenche a confirmação junto. */}
        <Campo
          rotulo="Senha"
          type="password"
          autoComplete="new-password"
          maxLength={SENHA_MAX}
          apoio={`Pelo menos ${SENHA_MIN} caracteres.`}
          valor={senha}
          onChange={(proximo) => {
            setSenha(proximo);
            setErroSenha(undefined);
          }}
          erro={erroSenha}
        />
        <Campo
          rotulo="Confirmar senha"
          type="password"
          autoComplete="new-password"
          maxLength={SENHA_MAX}
          valor={confirmacao}
          onChange={(proximo) => {
            setConfirmacao(proximo);
            setErroConfirmacao(undefined);
          }}
          erro={erroConfirmacao}
        />

        {aviso ? <Aviso>{aviso}</Aviso> : null}

        <Botao type="submit" carregando={enviando}>
          Mandar o código
        </Botao>
      </form>
    </Moldura>
  );
}

// Curtas de propósito: no celular as três cabem numa linha só.
const ETAPAS = ["Seus dados", "Código", "Pronto"] as const;

// A moldura das telas do Criar conta: no desktop, título, apoio e etapas
// à esquerda, e o resto (formulário, horários, ações) à direita, num
// cartão. No celular, uma coluna na mesma ordem. Sem `passo`, as etapas
// somem: é o desvio do telefone com histórico, fora do caminho de três
// passos.
function Moldura({
  passo,
  voltar,
  marca,
  titulo,
  apoio,
  semCartao = false,
  children,
}: {
  passo?: number;
  voltar?: ReactNode;
  marca?: ReactNode;
  titulo: string;
  apoio: ReactNode;
  // A tela do fim mostra os próprios cartões: um dentro do outro, não.
  semCartao?: boolean;
  children: ReactNode;
}) {
  return (
    <main className={`${estilos.pagina} ${estilos.duasColunas}`}>
      <div className={estilos.lado}>
        {voltar}
        {marca}
        <div className={estilos.cabecalho}>
          <h1>{titulo}</h1>
          <p className={estilos.apoio}>{apoio}</p>
        </div>
        {passo === undefined ? null : (
          <ol className={proprios.etapas} aria-label="Etapas">
            {ETAPAS.map((nomeDaEtapa, indice) => (
              <li
                key={nomeDaEtapa}
                aria-current={indice === passo ? "step" : undefined}
                className={indice < passo ? proprios.feita : undefined}
              >
                {nomeDaEtapa}
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className={semCartao ? estilos.principal : `${estilos.principal} ${estilos.cartao}`}>
        {children}
      </div>
    </main>
  );
}

// O código do SMS. Sem sessão nem dado do cadastro até aqui: só quem lê o
// celular prova que o histórico é dele.
function ConfirmarNumero({
  slug,
  pedido,
  prova,
  avisoInicial,
  aoConfirmar,
  aoCorrigir,
  aoPedirAjuda,
  aoTerConta,
}: {
  slug: string;
  pedido: Pedido;
  prova: string;
  avisoInicial?: string;
  aoConfirmar: (sessao: SessaoCliente) => void;
  aoCorrigir: (porque?: string) => void;
  aoPedirAjuda: () => void;
  aoTerConta: () => void;
}) {
  const api = useApi();
  const [codigo, setCodigo] = useState("");
  const [erroCodigo, setErroCodigo] = useState<string | undefined>();
  const [aviso, setAviso] = useState(avisoInicial);
  const [reenviado, setReenviado] = useState(false);
  const [ocupado, setOcupado] = useState<"confirmando" | "reenviando" | null>(null);

  function tratar(erro: ErroDaApi) {
    if (erro.codigo === "codigo_invalido") {
      setErroCodigo("Código inválido ou vencido. Confira ou peça outro.");
    } else if (erro.codigo === "tentativas_excedidas") {
      setAviso(mensagemDoLimite(erro));
    } else if (erro.codigo === "prova_vencida") {
      aoCorrigir(erro.mensagem || "A confirmação venceu. Comece de novo.");
    } else if (erro.codigo === "telefone_com_conta") {
      aoTerConta();
    } else if (erro.codigo === "sms_indisponivel" || erro.codigo === "telefone_ja_cadastrado") {
      aoPedirAjuda();
    } else {
      setAviso(erro.mensagem || "Não foi possível confirmar agora. Tente de novo.");
    }
  }

  function limpar() {
    setAviso(undefined);
    setErroCodigo(undefined);
    setReenviado(false);
  }

  async function confirmar() {
    if (ocupado) return;
    limpar();
    const codigoLimpo = codigo.replace(/\D/g, "");
    if (codigoLimpo.length !== 6) {
      setErroCodigo("O código tem 6 dígitos");
      return;
    }
    setOcupado("confirmando");
    let sessao: SessaoCliente | undefined;
    try {
      sessao = await api.publico.confirmarTelefoneDoCadastro(slug, {
        prova,
        codigo: codigoLimpo,
        ...(pedido.senha ? { senha: pedido.senha } : {}),
      });
    } catch (causa) {
      tratar(causa as ErroDaApi);
    }
    setOcupado(null);
    if (sessao) aoConfirmar(sessao);
  }

  async function reenviar() {
    // Cada toque custa um SMS.
    if (ocupado) return;
    limpar();
    setOcupado("reenviando");
    try {
      await api.publico.pedirSmsDoCadastro(slug, prova);
      setReenviado(true);
    } catch (causa) {
      tratar(causa as ErroDaApi);
    }
    setOcupado(null);
  }

  return (
    <Moldura
      passo={1}
      voltar={
        <button type="button" className={estilos.voltar} onClick={() => aoCorrigir()}>
          <IconeSeta width="16" height="16" className={estilos.setaDeVolta} />
          Corrigir o número
        </button>
      }
      titulo="Confirme seu número"
      apoio={
        <>
          Esse número já tem histórico aqui. Enviamos um SMS com um código pra{" "}
          <b className={estilos.semQuebra}>{pedido.telefone}</b>. Vale 10 minutos.
        </>
      }
    >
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

      <div className={proprios.outrasSaidas}>
        <button
          type="button"
          className={estilos.link}
          disabled={ocupado !== null}
          onClick={() => void reenviar()}
        >
          Mandar outro SMS
        </button>
        <button type="button" className={estilos.link} onClick={aoPedirAjuda}>
          Pedir ajuda à barbearia
        </button>
      </div>
    </Moldura>
  );
}

function mesmoTelefone(a: string, b: string): boolean {
  return a.replace(/\D/g, "") === b.replace(/\D/g, "");
}

const MARCADO = new Set(["pendente", "confirmado"]);

// A conta pronta, com os horários que a API juntou a ela. Sem nenhum
// (telefone novo, cadastro sem horário marcado), carregando ou com a
// lista falhando, só a confirmação: a sessão já está gravada, e o botão
// leva pra Minha conta, que mostra o erro se houver.
function ContaPronta({
  destino,
  noAgendamento,
}: {
  destino: string;
  noAgendamento: AgendamentoEmAndamento | null;
}) {
  const api = useApi();
  const { dados } = useRequisicao(() => api.cliente.meusAgendamentos(), []);
  const marcados = (dados ?? [])
    .filter((a) => MARCADO.has(a.status))
    .sort((a, b) => `${a.data} ${a.horaInicio}`.localeCompare(`${b.data} ${b.horaInicio}`));

  return (
    <Moldura
      semCartao
      passo={2}
      marca={
        <span className={proprios.marca}>
          <MarcaDeConfirmado />
        </span>
      }
      titulo="Conta criada"
      apoio={
        marcados.length > 0
          ? "Os horários que você marcou com este telefone já estão nela."
          : "Sua conta está pronta."
      }
    >
      {marcados.length > 0 ? (
        <ul className={estilos.horarios} aria-label="Horários na conta">
          {marcados.map((agendamento) => (
            <li key={agendamento.id}>
              <span className={estilos.quando}>
                {agendamento.horaInicio} · {formatarDataComSemana(agendamento.data)}
              </span>
              <span className={estilos.oQue}>
                {agendamento.servicos.map((s) => s.nome).join(", ")} · com{" "}
                {agendamento.barbeiro.nome}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {noAgendamento?.data && noAgendamento.hora ? (
        <section className={proprios.falta} aria-labelledby="falta-confirmar">
          <h2 id="falta-confirmar">Falta confirmar este horário</h2>
          <p>
            {noAgendamento.hora} · {formatarDataComSemana(noAgendamento.data)}
          </p>
        </section>
      ) : null}

      <BotaoLink href={destino}>
        {noAgendamento ? "Voltar e confirmar" : "Ver meus horários"}
      </BotaoLink>
    </Moldura>
  );
}

// O telefone tem cadastro que a API não junta sozinha (do balcão, com
// horário marcado sem este e-mail, ou com plano). Quem junta é a
// barbearia, incluindo o e-mail no cadastro; depois, criar a conta com o
// mesmo e-mail acha o cadastro por ele.
function TelefoneComHistorico({
  slug,
  pedido,
  noAgendamento,
  aoEntrar,
  aoTrocarTelefone,
}: {
  slug: string;
  pedido: Pedido;
  noAgendamento: AgendamentoEmAndamento | null;
  aoEntrar: () => void;
  aoTrocarTelefone: () => void;
}) {
  const api = useApi();
  const perfil = useRequisicao(() => api.publico.perfilDaBarbearia(slug), [slug]);
  const nomeDaBarbearia = perfil.dados?.nome ?? "A barbearia";
  const whatsapp = perfil.dados?.whatsapp ?? null;
  const telefoneDaCasa = perfil.dados?.telefone ?? null;
  const texto =
    `Oi! Quero criar minha conta no site. Podem incluir o e-mail ${pedido.email} ` +
    `no meu cadastro, do telefone ${pedido.telefone}?`;

  return (
    <Moldura
      titulo="Esse telefone já tem histórico aqui"
      apoio={
        <>
          {nomeDaBarbearia} já atende o <b className={estilos.semQuebra}>{pedido.telefone}</b>. Pra
          proteger esse histórico, quem junta ele à sua conta é a barbearia.
        </>
      }
    >
      <ol className={estilos.passos}>
        <li>
          <span>
            <b>Peça pra barbearia</b> incluir o seu e-mail no cadastro.
            {whatsapp ? " A mensagem já vai pronta." : null}
          </span>
        </li>
        <li>
          <span>
            <b>Depois, volte aqui</b> e crie a conta com o mesmo e-mail. Tudo o que você já fez na
            barbearia aparece nela.
          </span>
        </li>
      </ol>

      <div className={estilos.acoes}>
        {whatsapp ? (
          <BotaoLink href={`${linkDoWhatsApp(whatsapp)}?text=${encodeURIComponent(texto)}`} externo>
            Pedir pelo WhatsApp
          </BotaoLink>
        ) : telefoneDaCasa ? (
          <BotaoLink href={`tel:${telefoneDaCasa.replace(/\D/g, "")}`}>
            Ligar pra barbearia
          </BotaoLink>
        ) : null}
        <Botao variante="fantasma" onClick={aoTrocarTelefone}>
          Usar outro telefone
        </Botao>
        {noAgendamento ? (
          <BotaoLink href={noAgendamento.caminho} variante="contorno">
            Voltar ao agendamento
          </BotaoLink>
        ) : null}
      </div>

      {/* A API não diz se o número já tem senha (de propósito), e com
          senha o agendar sem entrar é recusado: sem este caminho, a
          pessoa ficaria indo e voltando entre as duas telas. */}
      {noAgendamento ? (
        <p className={estilos.semConta}>
          Já criou conta com esse número?{" "}
          <button type="button" className={proprios.link} onClick={aoEntrar}>
            Entre com o e-mail dela
          </button>
          . Se não, volte e confirme sem entrar.
        </p>
      ) : (
        <p className={estilos.semConta}>
          Seus horários continuam marcados. Pra agendar não precisa de conta.
        </p>
      )}
    </Moldura>
  );
}
