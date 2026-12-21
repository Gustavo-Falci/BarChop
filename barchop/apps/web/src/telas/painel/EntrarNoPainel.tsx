"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ErroDaApi } from "@barchop/api-client";
import type { SessaoBarbeiro } from "@barchop/types";
import { Aviso } from "../../componentes/Aviso";
import { Botao } from "../../componentes/Botao";
import { Campo } from "../../componentes/Campo";
import { TelaDeEntrada } from "../../componentes/TelaDeEntrada";
import { BotaoDoGoogle, clienteDoGoogle } from "../../painel/google/BotaoDoGoogle";
import { ConfirmarVinculo } from "../../painel/google/ConfirmarVinculo";
import { guardarCredencialPendente } from "../../painel/google/passagem";
import estilosDoGoogle from "../../painel/google/Google.module.css";
import { useEntradaPeloGoogle } from "../../painel/google/useEntradaPeloGoogle";
import { useApiDoPainel } from "../../painel/ProvedorDoPainel";
import {
  sessaoDaBarbearia,
  sessaoDoBarbeiro,
} from "../../sessao/armazenamento";
import estilos from "./EntrarNoPainel.module.css";
import { RecuperarSenhaDoPainel } from "./RecuperarSenhaDoPainel";

// Os mesmos limites dos schemas da API. Cortar na digitação evita o 400
// que voltaria sem dizer qual campo passou do tamanho.
const EMAIL_MAX = 160;
const SENHA_MAX = 200;

// Só o login. O cadastro do dono era um modo desta tela e virou a dele,
// /painel/cadastro (Onda 1, F1): quem chega pra entrar não precisa ler
// o que a barbearia ganha, e quem chega pra criar precisa.
export function EntrarNoPainel() {
  const router = useRouter();
  const api = useApiDoPainel();

  const [recuperando, setRecuperando] = useState(false);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  // Erros de e-mail e senha são do campo, não da tentativa. Com o Enter
  // enviando o formulário, envio com campo vazio ficou mais fácil de
  // acontecer — e sem estes dois ele ia até a API e voltava 400 do AJV
  // em inglês, no lugar reservado pra "e-mail ou senha incorretos". É o
  // mesmo conserto que a tela do cliente (telas/Entrar.tsx) já tem.
  const [erroEmail, setErroEmail] = useState<string | undefined>();
  const [erroSenha, setErroSenha] = useState<string | undefined>();
  const [aviso, setAviso] = useState<string | undefined>();
  const [enviando, setEnviando] = useState(false);
  // O login com Google (21/12): o botão do Google em cima, o e-mail e a
  // senha embaixo. Sem o client id no build, a tela fica como era.
  const google = useEntradaPeloGoogle();
  const comGoogle = Boolean(clienteDoGoogle());

  async function submeter() {
    setAviso(undefined);
    setErroEmail(undefined);
    setErroSenha(undefined);

    // O pattern da API exige algo antes e depois do "@"; barrar o vazio
    // aqui é o que mantém a mensagem em português e no campo certo.
    if (!email.trim()) {
      setErroEmail("Informe seu e-mail");
      return;
    }

    // Sem mínimo de tamanho: o login aceita qualquer senha já cadastrada
    // e exigir 8 recusaria quem cadastrou antes desse mínimo existir.
    if (!senha) {
      setErroSenha("Informe sua senha");
      return;
    }

    setEnviando(true);

    let sessao: SessaoBarbeiro | undefined;
    try {
      sessao = await api.barbeiro.login({ email, senha });
    } catch (causa) {
      const erro = causa as ErroDaApi;
      // `credenciais_invalidas` é o código das DUAS rotas de login desde
      // que o do cliente foi alinhado. Esta tela já ramificou só em
      // `nao_autenticado`, que é o código de token, e por isso senha
      // errada caía no aviso genérico "não foi possível continuar
      // agora" — o teste não pegava porque o dublê lançava o código do
      // cliente. Ao escrever teste de erro, confira o código no router
      // da API, não no falso.ts.
      if (erro.codigo === "credenciais_invalidas") {
        setAviso("E-mail ou senha incorretos.");
      } else if (erro.codigo === "tentativas_excedidas") {
        // Dizer que foi o limite, e não "senha incorreta", é o que evita
        // a pessoa certa trocar uma senha que estava certa. A mensagem
        // da API já diz quanto esperar.
        setAviso(
          erro.mensagem ||
            "Muitas tentativas. Espere um pouco antes de tentar de novo."
        );
      } else {
        setAviso(erro.mensagem || "Não foi possível continuar agora.");
      }
    }

    setEnviando(false);

    // Fora do try: falha ao guardar não é recusa da API, e mostrá-la
    // como tal mandaria a pessoa duvidar da senha que estava certa.
    if (sessao) {
      sessaoDoBarbeiro.gravar(sessao.token);
      sessaoDaBarbearia.gravar(sessao.barbearia.slug);
      router.push("/painel");
    }
  }

  if (recuperando) {
    return (
      <RecuperarSenhaDoPainel
        emailInicial={email}
        aoVoltar={() => setRecuperando(false)}
      />
    );
  }

  if (google.estado.fase === "confirmar") {
    return (
      <ConfirmarVinculo
        credencial={google.estado.credencial}
        email={google.estado.email}
        comSenha={google.estado.comSenha}
        avisoInicial={google.estado.avisoInicial}
        aoVoltar={google.voltar}
        aoEntrar={google.entrar}
      />
    );
  }

  if (google.estado.fase === "semConta") {
    const { credencial, email: doGoogle } = google.estado;
    return (
      <TelaDeEntrada
        titulo="Entrar no painel"
        apoio="A agenda, os clientes e o caixa da sua barbearia."
      >
        {/* Não cria sozinho (decisão do dono): quem errou de conta Google
            não ganha uma barbearia vazia. */}
        <div className={estilos.formulario}>
          <Aviso tom="atencao">
            Não achamos conta no BarChop com <strong>{doGoogle}</strong>.
          </Aviso>
          <Botao
            onClick={() => {
              guardarCredencialPendente(credencial);
              router.push("/painel/cadastro");
            }}
          >
            Criar barbearia com esta conta
          </Botao>
          <button type="button" className={estilosDoGoogle.acaoDeTexto} onClick={google.voltar}>
            Usar outra conta Google
          </button>
        </div>
        <p className={estilos.pergunta}>
          Foi convidado pra equipe com outro e-mail? Entre com a conta Google desse e-mail, ou use o código do
          convite.
        </p>
      </TelaDeEntrada>
    );
  }

  return (
    <TelaDeEntrada
      titulo="Entrar no painel"
      apoio="A agenda, os clientes e o caixa da sua barbearia."
    >
      <BotaoDoGoogle aoEntrar={(credencial) => void google.aoCredencial(credencial)} separador="ou com e-mail e senha" />
      {google.entrando ? (
        <p className={estilosDoGoogle.pe} role="status">
          Entrando com o Google…
        </p>
      ) : null}
      {google.aviso ? <Aviso>{google.aviso}</Aviso> : null}

      {/* <form> e não um <div> com onClick no botão: sem ele o Enter não
          envia — num formulário de dois campos, é como quase todo mundo
          entra — e o gerenciador de senhas não reconhece o par
          usuário/senha, então não preenche nem oferece salvar. O
          `noValidate` desliga a validação do navegador: com
          `type="email"` ela barraria o envio antes do nosso handler e
          mostraria a bolha dela, na língua dela, em vez das mensagens
          que esta tela escolheu. */}
      <form
        className={estilos.formulario}
        noValidate
        onSubmit={(evento) => {
          evento.preventDefault();
          void submeter();
        }}
      >
        {/* `autoComplete="username"` e não "email": é o token que faz o
            gerenciador de senhas emparelhar este campo com o de senha
            abaixo. Com "email" ele trata o campo como contato solto e
            não oferece a credencial salva. */}
        <Campo
          rotulo="E-mail"
          type="email"
          name="email"
          inputMode="email"
          autoComplete="username"
          maxLength={EMAIL_MAX}
          // A tela existe pra uma coisa só: quem chegou aqui já quer
          // digitar.
          autoFocus
          valor={email}
          onChange={(proximo) => {
            setEmail(proximo);
            setErroEmail(undefined);
          }}
          erro={erroEmail}
        />
        {/* O "Esqueci a senha" fica colado no campo de que ele trata,
            à direita, e não numa linha de links solta. `type="button"`:
            dentro do <form>, sem type, ele enviaria o login. */}
        <div className={estilos.campoComAjuda}>
          <Campo
            rotulo="Senha"
            type="password"
            name="senha"
            autoComplete="current-password"
            maxLength={SENHA_MAX}
            valor={senha}
            onChange={(proximo) => {
              setSenha(proximo);
              setErroSenha(undefined);
            }}
            erro={erroSenha}
          />
          <button
            type="button"
            className={estilos.ajudaDoCampo}
            onClick={() => setRecuperando(true)}
          >
            Esqueci a senha
          </button>
        </div>

        {aviso ? <Aviso>{aviso}</Aviso> : null}

        <div className={estilos.acoes}>
          {/* Com o Google em cima, o Entrar com senha vira contorno: um
              destaque só por tela (canvas aprovado em 21/12). */}
          <Botao type="submit" carregando={enviando} variante={comGoogle ? "contorno" : "primario"}>
            Entrar
          </Botao>
        </div>
      </form>

      {/* A porta de quem recebeu o convite sem link — a API só põe o link
          no e-mail quando tem URL_DO_PAINEL. Separada por uma linha: é
          outro caminho, e não mais um campo do login. */}
      <div className={estilos.outroCaminho}>
        <p className={estilos.pergunta}>Alguém da barbearia te convidou pra equipe?</p>
        <Link href="/painel/convite" className={estilos.link}>
          Entrar com o código do convite
        </Link>
      </div>

      <p className={estilos.pergunta}>
        Ainda não tem uma barbearia aqui?{" "}
        <Link href="/painel/cadastro" className={estilos.link}>
          Criar barbearia
        </Link>
      </p>
    </TelaDeEntrada>
  );
}
