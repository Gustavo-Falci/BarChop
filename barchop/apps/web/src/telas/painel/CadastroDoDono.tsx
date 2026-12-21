"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ErroDaApi, SessaoPeloGoogle } from "@barchop/api-client";
import { PADRAO_SLUG, slugReservado, sugerirSlug } from "@barchop/formato";
import type { SessaoBarbeiro } from "@barchop/types";
import { Aviso } from "../../componentes/Aviso";
import { Botao } from "../../componentes/Botao";
import { Campo } from "../../componentes/Campo";
import { BarraDaEntrada, classeDaTelaDeEntrada } from "../../componentes/TelaDeEntrada";
import { BotaoDoGoogle, clienteDoGoogle } from "../../painel/google/BotaoDoGoogle";
import { IdentidadeDoGoogle } from "../../painel/google/ConfirmarVinculo";
import { guardarSessaoDoGoogle, tomarCredencialPendente } from "../../painel/google/passagem";
import { IconeCheck, IconeSeta } from "../../painel/icones";
import { useApiDoPainel } from "../../painel/ProvedorDoPainel";
import { sessaoDaBarbearia, sessaoDoBarbeiro } from "../../sessao/armazenamento";
import { registrarCadastroNoGoogleAds } from "../../site/googleAds";
import { enderecoDaBarbearia, enderecoNoSite, enderecoSemProtocolo } from "../../tenant/endereco";
import estilos from "./CadastroDoDono.module.css";

// O mesmo pattern e a mesma lista de reservados que a API usa (vêm do
// @barchop/formato). Barrar aqui mantém o erro no campo, em vez de
// voltar 400 do AJV em inglês ou 422 genérico.
const FORMATO_DO_SLUG = new RegExp(PADRAO_SLUG);

// Os mesmos limites dos schemas da API.
const NOME_MAX = 120;
const SLUG_MAX = 80;
const EMAIL_MAX = 160;
const SENHA_MAX = 200;
const SENHA_MIN = 8;
const FORMATO_DO_CODIGO = /^\d{6}$/;

// O que a barbearia ganha, dito em frase de dono, não em nome de
// funcionalidade. É o lado esquerdo da tela (screens.md, Onda 1).
const GANHOS = [
  "Link próprio pros clientes marcarem sozinhos, a qualquer hora",
  "Lembrete por e-mail, com confirmar ou cancelar num toque",
  "A agenda de cada profissional da equipe, num lugar só",
];

// De onde o dono veio (home nova, marco 1): o "Criar barbearia" da home
// leva ?origem=home, e a API conta esse cadastro à parte. Lido do
// endereço na hora de criar, e não por useSearchParams: assim a página
// não precisa de Suspense, e o redirect do www pro painel já preserva a
// busca. Qualquer outro valor fica de fora — é contagem, não rastreio.
function origemDoCadastro(): { origem?: "home" } {
  return new URLSearchParams(window.location.search).get("origem") === "home" ? { origem: "home" } : {};
}

// O cadastro do dono (Onda 1, F1). Era o modo "criar" do /painel/entrar;
// virou tela própria porque quem chega pra criar uma conta precisa saber
// o que vai ganhar, e quem chega pra entrar não precisa ler isso.
export function CadastroDoDono() {
  const router = useRouter();
  const api = useApiDoPainel();

  const [nomeDaBarbearia, setNomeDaBarbearia] = useState("");
  const [slug, setSlug] = useState("");
  // Enquanto o dono não mexe no link, ele acompanha o nome. Depois que
  // mexe, o nome não sobrescreve mais o que ele escolheu — e apagar o
  // campo inteiro devolve a sugestão.
  const [slugEditado, setSlugEditado] = useState(false);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erroSlug, setErroSlug] = useState<string | undefined>();
  const [erroEmail, setErroEmail] = useState<string | undefined>();
  const [erroSenha, setErroSenha] = useState<string | undefined>();
  const [erroConfirmacao, setErroConfirmacao] = useState<string | undefined>();
  const [aviso, setAviso] = useState<string | undefined>();
  const [enviando, setEnviando] = useState(false);
  // O e-mail é provado ANTES de a barbearia existir (decisão do dono,
  // Onda 1 F3): primeiro os dados, depois o código que chegou nele. Na
  // mesma tela, e não em outra rota — numa rota nova a senha digitada
  // se perderia.
  // "google": depois do Google, só falta a barbearia (21/12).
  const [etapa, setEtapa] = useState<"dados" | "codigo" | "google">("dados");
  const [credencialDoGoogle, setCredencialDoGoogle] = useState<string | null>(null);
  // O 403 do criar com Google: o e-mail já tem conta com senha fora do
  // Gmail e do Workspace, e a confirmação de uma vez é no Entrar.
  const [jaTemContaComSenha, setJaTemContaComSenha] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [erroCodigo, setErroCodigo] = useState<string | undefined>();
  // Pra qual e-mail o código já foi pedido. Voltar dos dados sem trocar
  // o e-mail (um link já usado, por exemplo) não pede outro: o código
  // digitado continua valendo, porque o 409 desfez a criação inteira.
  const [emailDoCodigo, setEmailDoCodigo] = useState<string | undefined>();
  const [reenviado, setReenviado] = useState(false);

  // Vindo do Entrar ("Criar barbearia com esta conta"): abre já no passo
  // do Google. Num efeito, e não no useState: no servidor não há
  // sessionStorage, e a primeira pintura tem que ser a mesma dos dois lados.
  useEffect(() => {
    const pendente = tomarCredencialPendente();
    if (pendente) {
      setCredencialDoGoogle(pendente);
      setEtapa("google");
    }
  }, []);

  function mudarNomeDaBarbearia(proximo: string) {
    setNomeDaBarbearia(proximo);
    if (!slugEditado) {
      setSlug(sugerirSlug(proximo));
      setErroSlug(undefined);
    }
  }

  function limparErros() {
    setAviso(undefined);
    setErroSlug(undefined);
    setErroEmail(undefined);
    setErroSenha(undefined);
    setErroConfirmacao(undefined);
    setErroCodigo(undefined);
    setReenviado(false);
    setJaTemContaComSenha(false);
  }

  function avisarErro(erro: ErroDaApi, padrao: string) {
    // Dizer que foi o limite, e não erro de dado, é o que evita a pessoa
    // mudar o que estava certo. A mensagem da API já diz quanto esperar.
    if (erro.codigo === "tentativas_excedidas") {
      setAviso(erro.mensagem || "Muitas tentativas. Espere um pouco antes de tentar de novo.");
    } else {
      setAviso(erro.mensagem || padrao);
    }
  }

  async function pedirCodigo(): Promise<boolean> {
    try {
      await api.barbeiro.pedirCodigoDeCadastro(email.trim());
      return true;
    } catch (causa) {
      avisarErro(causa as ErroDaApi, "Não foi possível enviar o código agora.");
      return false;
    }
  }

  function slugValido(): boolean {
    if (!FORMATO_DO_SLUG.test(slug)) {
      setErroSlug("Use letras minúsculas, números e hífen, de 3 a 80 caracteres");
      return false;
    }
    if (slugReservado(slug)) {
      setErroSlug("Esse link é reservado pelo BarChop. Escolha outro");
      return false;
    }
    return true;
  }

  async function submeterDados() {
    limparErros();

    if (!slugValido()) return;
    if (!email.trim()) {
      setErroEmail("Informe seu e-mail");
      return;
    }
    if (senha.length < SENHA_MIN) {
      setErroSenha("A senha deve ter pelo menos 8 caracteres");
      return;
    }
    // Como no cadastro do cliente (CriarConta): a confirmação só é
    // acusada com a senha certa — com a senha curta, o erro dela já diz
    // o que fazer.
    if (!confirmacao) {
      setErroConfirmacao("Repita a senha");
      return;
    }
    if (confirmacao !== senha) {
      setErroConfirmacao("As senhas não conferem");
      return;
    }

    if (emailDoCodigo !== email.trim()) {
      setEnviando(true);
      const pediu = await pedirCodigo();
      setEnviando(false);
      if (!pediu) return;
      setEmailDoCodigo(email.trim());
      setCodigo("");
    }
    setEtapa("codigo");
  }

  async function reenviar() {
    limparErros();
    if (await pedirCodigo()) {
      setCodigo("");
      setReenviado(true);
    }
  }

  async function submeterCodigo() {
    limparErros();

    if (!FORMATO_DO_CODIGO.test(codigo)) {
      setErroCodigo("Digite os 6 números do código");
      return;
    }

    setEnviando(true);
    let sessao: SessaoBarbeiro | undefined;
    try {
      sessao = await api.barbeiro.signup({
        barbearia: { nome: nomeDaBarbearia.trim(), slug },
        barbeiro: { nome: nome.trim(), email: email.trim(), senha },
        codigo,
        ...origemDoCadastro(),
      });
    } catch (causa) {
      const erro = causa as ErroDaApi;
      if (erro.codigo === "codigo_invalido") {
        setErroCodigo("Código inválido ou vencido. Confira o e-mail ou peça outro.");
      } else if (erro.codigo === "conflito") {
        // Com o e-mail provado, o que repetiu é o link: o código só sai
        // pra e-mail sem conta. Volta pros dados, com o erro no campo.
        setEtapa("dados");
        setErroSlug("Esse endereço já está em uso. Escolha outro");
      } else {
        avisarErro(erro, "Não foi possível criar a barbearia agora.");
      }
    }
    setEnviando(false);

    // Fora do try: falha ao guardar não é recusa da API.
    if (sessao) {
      sessaoDoBarbeiro.gravar(sessao.token);
      sessaoDaBarbearia.gravar(sessao.barbearia.slug);
      // A conversão do Google Ads: só a barbearia criada conta, não o
      // pedido do código. Sem aceite no aviso de cookies, não manda nada.
      registrarCadastroNoGoogleAds();
      router.push("/painel");
    }
  }

  // Criar com o Google: sem senha e sem código. A API confere o
  // comprovante; se o e-mail já tinha conta, entra nela (aviso no Hoje).
  async function submeterGoogle() {
    limparErros();
    if (!credencialDoGoogle || !slugValido()) return;

    setEnviando(true);
    let sessao: SessaoPeloGoogle | undefined;
    try {
      sessao = await api.barbeiro.criarComGoogle({
        credencial: credencialDoGoogle,
        barbearia: { nome: nomeDaBarbearia.trim(), slug },
        ...origemDoCadastro(),
      });
    } catch (causa) {
      const erro = causa as ErroDaApi;
      if (erro.codigo === "conflito") {
        setErroSlug("Esse endereço já está em uso. Escolha outro");
      } else if (erro.codigo === "confirmar_vinculo") {
        setJaTemContaComSenha(true);
      } else if (erro.codigo === "credenciais_invalidas") {
        // O comprovante do Google vale uma hora. Volta pro começo, onde
        // está o botão do Google.
        setCredencialDoGoogle(null);
        setEtapa("dados");
        setAviso("A conexão com o Google venceu. Toque em Continuar com o Google de novo.");
      } else {
        avisarErro(erro, "Não foi possível criar a barbearia agora.");
      }
    }
    setEnviando(false);

    if (sessao) {
      guardarSessaoDoGoogle(sessao);
      // A conversão é a barbearia criada; entrar na que já existia não é.
      if (sessao.aviso !== "ja_tinha_conta") registrarCadastroNoGoogleAds();
      router.push("/painel");
    }
  }

  function voltarAosDados() {
    limparErros();
    setCredencialDoGoogle(null);
    setEtapa("dados");
  }

  const noCodigo = etapa === "codigo";
  const noGoogle = etapa === "google" && credencialDoGoogle !== null;
  const comGoogle = Boolean(clienteDoGoogle());

  // Os campos da barbearia e o aceite: os mesmos no formulário inteiro e
  // no passo do Google.
  const camposDaBarbearia = (
    <>
      <h2 className={estilos.grupo}>A barbearia</h2>
      <Campo
        rotulo="Nome da barbearia"
        name="nomeDaBarbearia"
        autoComplete="organization"
        maxLength={NOME_MAX}
        // A tela existe pra uma coisa só: quem chegou já quer digitar.
        autoFocus
        valor={nomeDaBarbearia}
        onChange={mudarNomeDaBarbearia}
      />
      {/* A prévia no `apoio`: pertence ao campo e o leitor de tela a
          anuncia junto do rótulo. É este endereço que vai no WhatsApp;
          escrito sem o "https://", que não ajuda a ler. */}
      <Campo
        rotulo="Endereço do link"
        apoio={`O link dos seus clientes: ${enderecoSemProtocolo(enderecoDaBarbearia(slug || "sua-barbearia", process.env.NEXT_PUBLIC_URL_DO_SITE))}. Escolha com calma: depois de criado, ele só muda com um pedido ao suporte.`}
        name="slug"
        autoComplete="off"
        maxLength={SLUG_MAX}
        valor={slug}
        onChange={(proximo) => {
          setSlug(proximo);
          setSlugEditado(proximo !== "");
          setErroSlug(undefined);
        }}
        erro={erroSlug}
      />
    </>
  );

  // O aceite (onda 1s-b): os documentos moram no site, e abrem em outra
  // aba pra voltar aqui não apagar o que foi digitado.
  const aceite = (
    <p className={estilos.aceite}>
      Ao criar a barbearia, você concorda com os{" "}
      <a
        href={enderecoNoSite("/termos", process.env.NEXT_PUBLIC_URL_DO_SITE)}
        target="_blank"
        rel="noopener noreferrer"
        className={estilos.link}
      >
        Termos de uso
      </a>{" "}
      e com a{" "}
      <a
        href={enderecoNoSite("/privacidade", process.env.NEXT_PUBLIC_URL_DO_SITE)}
        target="_blank"
        rel="noopener noreferrer"
        className={estilos.link}
      >
        Política de privacidade
      </a>
      .
    </p>
  );

  return (
    <div className={classeDaTelaDeEntrada}>
      {/* A barra do BarChop no celular (onda C); no computador ela some e
          a marca volta ao topo da promessa, ao lado do formulário. */}
      <BarraDaEntrada />

      <main className={estilos.pagina} data-etapa={etapa}>
        {/* No passo do código, o celular mostra só o código: a promessa já
            foi lida. No computador ela continua ao lado. */}
        <section className={estilos.promessa}>
          <p className={estilos.marca}>BarChop</p>
          {/* Um h1 por tela: no código o título é "Confirme seu e-mail", e
              o da promessa vira texto com a mesma cara. */}
          {noCodigo || noGoogle ? (
            <p className={estilos.titulo}>Crie sua barbearia</p>
          ) : (
            <h1 className={estilos.titulo}>Crie sua barbearia</h1>
          )}
          <p className={estilos.subtitulo}>
            Em dois minutos ela está no ar. Depois, o painel mostra os próximos passos.
          </p>
          <ul className={estilos.ganhos}>
            {GANHOS.map((ganho) => (
              <li key={ganho}>
                <IconeCheck width="18" height="18" className={estilos.marcaDoGanho} />
                <span>{ganho}</span>
              </li>
            ))}
          </ul>
          <MiniPainel />
        </section>

        <section className={estilos.cadastro} aria-label="Seus dados">
          {noGoogle ? (
            <>
              <button type="button" className={estilos.voltar} onClick={voltarAosDados}>
                <IconeSeta width="16" height="16" className={estilos.setaDeVolta} />
                Preencher com e-mail e senha
              </button>
              <div className={estilos.cabecalho}>
                <h1>Crie sua barbearia</h1>
                <p className={estilos.enviado}>
                  Falta só a barbearia. Seu nome e e-mail vieram do Google: sem senha e sem código.
                </p>
              </div>
              <h2 className={estilos.grupo}>Você</h2>
              <IdentidadeDoGoogle credencial={credencialDoGoogle} aoTrocar={voltarAosDados} />
            </>
          ) : null}

          {etapa === "dados" ? (
            <BotaoDoGoogle
              aoEntrar={(credencial) => {
                limparErros();
                setCredencialDoGoogle(credencial);
                setEtapa("google");
              }}
              separador="ou preencha com e-mail e senha"
            />
          ) : null}

          {noCodigo ? (
            <>
              {/* No topo, como o voltar das outras entradas. */}
              <button
                type="button"
                className={estilos.voltar}
                onClick={() => {
                  limparErros();
                  setEtapa("dados");
                }}
              >
                <IconeSeta width="16" height="16" className={estilos.setaDeVolta} />
                Trocar e-mail
              </button>
              <div className={estilos.cabecalho}>
                <h1>Confirme seu e-mail</h1>
                <p className={estilos.enviado} role="status">
                  Enviamos um código para <strong>{email.trim()}</strong>. Ele vale 10 minutos.
                </p>
              </div>
            </>
          ) : null}

          {/* <form> pelo Enter e pelo gerenciador de senhas; `noValidate`
              pras mensagens desta tela, e não a bolha do navegador. */}
          <form
            className={estilos.formulario}
            noValidate
            onSubmit={(evento) => {
              evento.preventDefault();
              void (noGoogle ? submeterGoogle() : noCodigo ? submeterCodigo() : submeterDados());
            }}
          >
            {/* Uma key por passo: sem ela o React reaproveita o input do link
                como o do código, e o autoFocus (que só vale na montagem) não
                leva o foco pra lá. */}
            {noGoogle ? (
              <Fragment key="google">
                {camposDaBarbearia}
                {jaTemContaComSenha ? (
                  <Aviso tom="atencao">
                    Esse e-mail já tem conta no BarChop.{" "}
                    <Link href="/painel/entrar" className={estilos.link}>
                      Entrar
                    </Link>{" "}
                    com o Google e confirmar uma vez liga as duas.
                  </Aviso>
                ) : null}
                {aviso ? <Aviso>{aviso}</Aviso> : null}
                {aceite}
                <Botao type="submit" carregando={enviando}>
                  Criar barbearia
                </Botao>
              </Fragment>
            ) : noCodigo ? (
              <Fragment key="codigo">
                {/* "one-time-code": o celular oferece o código que chegou,
                    sem a pessoa trocar de app pra copiar. */}
                <Campo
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
                {reenviado ? (
                  <p className={estilos.troca} role="status">
                    Código reenviado.
                  </p>
                ) : null}
                {aviso ? <Aviso>{aviso}</Aviso> : null}
                <Botao type="submit" carregando={enviando}>
                  Criar e entrar
                </Botao>
              </Fragment>
            ) : (
              <Fragment key="dados">
                {camposDaBarbearia}
                <h2 className={estilos.grupo}>Você</h2>
                <Campo
                  rotulo="Seu nome"
                  name="nome"
                  autoComplete="name"
                  maxLength={NOME_MAX}
                  valor={nome}
                  onChange={setNome}
                />
                {/* "username" e "new-password": o par que faz o gerenciador de
                    senhas oferecer uma senha forte e salvar a conta nova.
                    `new-password` também na confirmação: ele preenche junto. */}
                <Campo
                  rotulo="E-mail"
                  type="email"
                  name="email"
                  inputMode="email"
                  autoComplete="username"
                  maxLength={EMAIL_MAX}
                  valor={email}
                  onChange={(proximo) => {
                    setEmail(proximo);
                    setErroEmail(undefined);
                  }}
                  erro={erroEmail}
                />
                <Campo
                  rotulo="Senha"
                  type="password"
                  name="senha"
                  autoComplete="new-password"
                  apoio="Mínimo de 8 caracteres"
                  maxLength={SENHA_MAX}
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
                  name="confirmar-senha"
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

                {aceite}

                {/* Com o Google em cima, o Continuar vira contorno: um destaque
                    só por tela (canvas aprovado em 21/12). */}
                <Botao type="submit" carregando={enviando} variante={comGoogle ? "contorno" : "primario"}>
                  Continuar
                </Botao>
              </Fragment>
            )}
          </form>

          {noCodigo ? (
            <p className={estilos.troca}>
              Não chegou?{" "}
              <button type="button" className={estilos.link} onClick={() => void reenviar()}>
                Reenviar código
              </button>
            </p>
          ) : (
            <p className={estilos.troca}>
              Já tem conta?{" "}
              <Link href="/painel/entrar" className={estilos.link}>
                Entrar
              </Link>
            </p>
          )}
        </section>
      </main>
    </div>
  );
}

// Um pedaço do painel que a barbearia vai ter: o dia com os clientes e
// o selo de quem confirmou. Ilustração — o leitor de tela pula, porque
// os ganhos acima já dizem o mesmo em texto.
function MiniPainel() {
  const linhas = [
    { hora: "09:00", cliente: "João", servico: "Corte", confirmou: true },
    { hora: "10:30", cliente: "Pedro", servico: "Barba", confirmou: true },
    { hora: "11:15", cliente: "Lucas", servico: "Corte e barba", confirmou: false },
  ];
  return (
    <div className={estilos.mini} aria-hidden="true">
      <p className={estilos.miniTitulo}>Hoje</p>
      <ul className={estilos.miniLista}>
        {linhas.map((linha) => (
          <li key={linha.hora} className={estilos.miniLinha}>
            <span className={estilos.miniHora}>{linha.hora}</span>
            <span>
              {linha.cliente} · {linha.servico}
            </span>
            {linha.confirmou ? <span className={estilos.selo}>✓ confirmou</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
