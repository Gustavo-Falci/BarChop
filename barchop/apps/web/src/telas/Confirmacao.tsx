"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ErroDaApi } from "@barchop/api-client";
import type { AgendamentoSerializado } from "@barchop/types";
import { useApi } from "../api/ProvedorDaApi";
import { useRequisicao } from "../api/useRequisicao";
import { Aviso } from "../componentes/Aviso";
import { Botao, BotaoLink } from "../componentes/Botao";
import { Campo } from "../componentes/Campo";
import { formatarPreco } from "../componentes/ItemDeServico";
import { caminhoDoLogin, caminhoDoPasso } from "../fluxo/passos";
import {
  gravarDadosDoCliente,
  lerDadosDoCliente,
  limparDadosDoCliente,
  type DadosDoCliente,
} from "../fluxo/dadosDoCliente";
import {
  gravarHorarioConfirmado,
  lerHorarioConfirmado,
  limparHorarioConfirmado,
} from "../fluxo/horarioConfirmado";
import { useNavegadorEmbutido } from "../fluxo/entradaPeloGoogle";
import { gerarIcs } from "../fluxo/ics";
import { profissionaisQueFazem } from "../fluxo/profissionais";
import { useContaDoCliente, validarDados } from "../fluxo/identificacao";
import { usePassoDoFluxo } from "../fluxo/usePassoDoFluxo";
import {
  ehPassado,
  formatarDataComSemana,
  formatarDataLonga,
  horaJaPassou,
} from "../formato/datas";
import estilos from "./Confirmacao.module.css";
import { useNoHost } from "../tenant/ProvedorDoHost";
import { Carregando } from "../componentes/Carregando";
import { IndicadorDePasso } from "../componentes/IndicadorDePasso";
import { m } from "motion/react";
import { useDeslizeDoPasso } from "../movimento/passo";
import { MarcaDeConfirmado } from "../componentes/MarcaDeConfirmado";
import { DESLIZE, DURACAO } from "../movimento/tokens";
import { CartaoDoLink } from "./CartaoDoLink";
import { ConviteParaEntrar, NumeroComConta } from "./ConviteParaEntrar";
import { ConvitePorCodigo, type EmailProvado } from "./ConvitePorCodigo";

// O último passo, e também onde a pessoa diz quem é. Eram duas telas —
// "Quem é você?" com dois botões, depois o resumo — e a pergunta
// custava um toque só pra escolher o caminho. Aqui a identificação fica
// no mesmo lugar do botão que a usa, e continua vindo DEPOIS do
// horário: pedir dados antes de a pessoa ver se há horário bom é o que
// faz desistir.
//
// Três estados de identidade, os mesmos de antes:
// - logada: cartão com nome e telefone, sem formulário;
// - sem conta: formulário, com "Já tem conta? Entrar" ao lado;
// - sessão que a API recusa: formulário, nunca o cartão pela metade.
// No remarcar não há nenhum dos três: o cliente vem do token.
//
// `agora` fica opcional e sem valor padrão fixado aqui, ao contrário
// das outras telas do fluxo: o padrão precisa nascer dentro de
// `confirmar`, no instante do clique, não no instante do render. Esta
// é a tela em que a pessoa pode ficar parada minutos com a página
// aberta antes de decidir — um padrão resolvido no render ficaria
// congelado desde a montagem e não pegaria esse intervalo.
export function Confirmacao({ agora }: { agora?: Date } = {}) {
  const { slug, servicoIds, data, hora, remarcar, profissional, aviso: recado, pronto } = usePassoDoFluxo(
    "confirmar",
    agora ?? new Date()
  );
  const deslize = useDeslizeDoPasso("confirmar");
  const router = useRouter();
  const noHost = useNoHost();
  const api = useApi();
  const { conta, esquecer, entrar } = useContaDoCliente(slug);
  const embutido = useNavegadorEmbutido();
  const [entrouAqui, setEntrouAqui] = useState(false);
  const [provado, setProvado] = useState<EmailProvado | null>(null);

  // O cartão do link do horário (06/11) volta depois de recarregar a
  // página, até o Concluir: lido uma vez, na montagem, só se a URL é a
  // do mesmo agendamento.
  const [salvo] = useState(() => (remarcar ? null : lerHorarioConfirmado(slug, servicoIds, data, hora)));
  const [criado, setCriado] = useState<AgendamentoSerializado | null>(salvo?.agendamento ?? null);
  // O link do horário que a API devolveu (null sem endereço configurado)
  // e o WhatsApp de quem agendou sem conta. Telefone null = sem cartão:
  // quem tem conta ou remarcou cancela pela Minha conta.
  const [linkDoHorario, setLinkDoHorario] = useState<string | null>(salvo?.linkDoHorario ?? null);
  const [telefoneDoCartao, setTelefoneDoCartao] = useState<string | null>(salvo?.telefone ?? null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | undefined>();

  // O rascunho do sessionStorage preenche o formulário: sobrevive a
  // recarregar a página e a uma confirmação que falhou.
  const [nome, setNome] = useState(() => lerDadosDoCliente()?.nome ?? "");
  const [telefone, setTelefone] = useState(
    () => lerDadosDoCliente()?.telefone ?? ""
  );
  const [erroNome, setErroNome] = useState<string | undefined>();
  const [erroTelefone, setErroTelefone] = useState<string | undefined>();
  // Opcional, só pro lembrete deste horário. A API o grava no
  // agendamento, nunca no cadastro — o e-mail do cadastro é o login.
  const [email, setEmail] = useState(() => lerDadosDoCliente()?.email ?? "");
  const [erroEmail, setErroEmail] = useState<string | undefined>();
  // A janela aberta: o convite pra entrar, ou o aviso de que o número já
  // tem conta. Guarda quem o formulário identificou, já conferido.
  const [janela, setJanela] = useState<{
    tipo: "convite" | "numero";
    cliente: DadosDoCliente;
  } | null>(null);
  const formulario = useRef<HTMLFormElement>(null);
  const focarTelefone = useRef(false);

  const { dados: servicos, carregando, erro } = useRequisicao(
    () => api.publico.servicos(slug),
    [slug]
  );
  // Do perfil saem o nome do profissional escolhido e o endereço da tela
  // de sucesso. Falhar aqui não bloqueia nada: o resumo diz só "com quem
  // estiver livre" e o sucesso deixa de mostrar o endereço.
  const perfil = useRequisicao(() => api.publico.perfilDaBarbearia(slug), [slug]);

  const nomeDoProfissional = profissional
    ? perfil.dados?.barbeiros.find((barbeiro) => barbeiro.id === profissional)?.nome
    : undefined;
  // "Mudar" o profissional só quando o passo dele existe (onda B): com
  // uma pessoa só ele pula pro dia, e o remarcar mantém quem atendeu.
  const temPassoDoProfissional =
    !remarcar &&
    Boolean(perfil.dados && profissionaisQueFazem(perfil.dados.barbeiros, servicoIds).length > 1);

  if (!pronto || !data || !hora) return null;

  // O estreitamento de `data`/`hora` acima não atravessa fronteira de
  // função: dentro das funções aninhadas abaixo, `data`/`hora` capturadas
  // do escopo continuariam com o tipo opcional. Constantes novas, cujo
  // tipo é fixado na própria declaração, resolvem sem asserção.
  const diaConfirmado = data;
  const horaConfirmada = hora;

  if (carregando) return <main className={estilos.pagina}><Carregando /></main>;

  if (erro) {
    return (
      <main className={estilos.pagina}>
        <h1>Não foi possível carregar os serviços</h1>
      </main>
    );
  }

  const escolhidos = (servicos ?? []).filter((s) => servicoIds.includes(s.id));
  // Centavo somado como float é o defeito que o preço em string existe
  // pra evitar: soma em centavos inteiros e só converte na borda.
  const totalEmCentavos = escolhidos.reduce(
    (soma, s) => soma + Math.round(Number(s.preco) * 100),
    0
  );

  // Quem vai ser atendido, ou `null` se o formulário não passou (os
  // erros já ficam nos campos). Logada, é o cadastro — o telefone de lá
  // já vem no formato que a API guarda.
  function identificar(): DadosDoCliente | null {
    if (conta) return { nome: conta.nome, telefone: conta.telefone };

    const validacao = validarDados(nome, telefone);
    setErroNome(validacao.ok ? undefined : validacao.erros.nome);
    setErroTelefone(validacao.ok ? undefined : validacao.erros.telefone);
    // O mesmo formato que a API exige (PADRAO_EMAIL): sem isto, um
    // e-mail torto viraria um 400 genérico depois do clique.
    const emailValido = !email.trim() || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
    setErroEmail(emailValido ? undefined : "Confira o e-mail: algo como nome@exemplo.com");
    if (!validacao.ok || !emailValido) return null;

    // Guardado antes de enviar: se a API falhar, o que foi digitado
    // continua aí na próxima tentativa, mesmo recarregando a página.
    gravarRascunho(validacao.dados);
    return validacao.dados;
  }

  function gravarRascunho(dados: { nome: string; telefone: string }) {
    gravarDadosDoCliente({ ...dados, ...(email.trim() ? { email: email.trim() } : {}) });
  }

  // O login leva as escolhas todas, o profissional junto: sem ele, quem
  // escolheu com quem cortar voltava com "quem estiver livre".
  const login = caminhoDoLogin(slug, "confirmar", { servicoIds, data, hora, remarcar, profissional });
  // O Google sai do site e volta na página de entrar, com a mesma query.
  const google = { slug, query: login.slice(login.indexOf("?") + 1), antesDeSair: guardarDigitado };

  function guardarDigitado() {
    if (nome.trim() && telefone.trim()) gravarRascunho({ nome, telefone });
  }

  function irEntrar() {
    guardarDigitado();
    router.push(noHost(login));
  }

  // Só fecha a janela que pediu: a saída anima, e a resposta da API pode
  // abrir a outra antes de a primeira terminar de sair.
  function fecharJanela(tipo: "convite" | "numero") {
    setJanela((atual) => (atual?.tipo === tipo ? null : atual));
    if (focarTelefone.current) {
      focarTelefone.current = false;
      formulario.current?.querySelector<HTMLInputElement>('input[name="telefone"]')?.focus();
    }
  }

  async function confirmar(evento: FormEvent) {
    evento.preventDefault();
    // Enter repetido ou toque duplo: o `disabled` do botão não segura o
    // Enter, que dispara o submit do form direto.
    if (enviando || (!remarcar && conta === null)) return;

    const cliente = remarcar ? null : identificar();
    if (!remarcar && !cliente) return;

    // Antes do convite: não faz sentido pedir pra entrar por um horário
    // que já passou.
    if (horarioExpirou()) return;
    if (cliente && !conta) {
      setJanela({ tipo: "convite", cliente });
      return;
    }
    await enviar(cliente);
  }

  function horarioExpirou(): boolean {
    // Recalculado aqui, e não lido do `agora` capturado no render: a
    // pessoa pode ter chegado nesta tela minutos atrás e só decidido
    // confirmar agora — sem isso, um horário que passou enquanto a
    // tela ficava aberta viraria um agendamento inalterável.
    const instanteDoEnvio = agora ?? new Date();
    if (
      ehPassado(diaConfirmado, instanteDoEnvio) ||
      horaJaPassou(diaConfirmado, horaConfirmada, instanteDoEnvio)
    ) {
      router.push(
        noHost(caminhoDoPasso(slug, "data", {
          servicoIds,
          data,
          remarcar,
          aviso: "horario_expirou",
          profissional,
        }))
      );
      return true;
    }
    return false;
  }

  async function enviar(cliente: DadosDoCliente | null) {
    // De novo: a pessoa pode ter ficado parada no convite.
    if (enviando || horarioExpirou()) return;

    setEnviando(true);
    setAviso(undefined);

    try {
      // Só a criação devolve o link do horário; o remarcar, não.
      const agendamento: AgendamentoSerializado & {
        linkDoHorario?: string | null;
        tokenDaConta?: string;
      } = cliente
        ? await api.publico.agendar(
            slug,
            {
              // Ausente é "qualquer um": a API escolhe e devolve quem.
              barbeiroId: profissional,
              servicoIds,
              data: diaConfirmado,
              horaInicio: horaConfirmada,
              // Logada, sem campo: o lembrete vai pro e-mail do cadastro.
              cliente: email.trim() && !conta ? { ...cliente, email: email.trim() } : cliente,
            },
            // Logada, o token vai junto: a API só põe o horário num
            // cadastro com senha pra quem prova que é o dono dele — o
            // telefone sozinho não prova (SEC-001).
            { comToken: Boolean(conta) }
          )
        : await api.cliente.remarcar(remarcar as string, {
            data: diaConfirmado,
            horaInicio: horaConfirmada,
            servicoIds,
          });

      // Só no caminho de criação: quem remarca pode ter um rascunho de
      // OUTRO agendamento em andamento, e apagar aqui destruiria nome e
      // telefone de algo que essa confirmação não tem nada a ver.
      if (!remarcar) limparDadosDoCliente();

      const link = agendamento.linkDoHorario ?? null;
      if (link && cliente && !conta) {
        gravarHorarioConfirmado({
          slug,
          agendamento,
          linkDoHorario: link,
          telefone: cliente.telefone,
          // Pro "Criar conta" logo abaixo: o formulário já vem preenchido,
          // e o token prova pra API que foi esta pessoa quem marcou.
          nome: cliente.nome,
          email: email.trim() || null,
          tokenDaConta: agendamento.tokenDaConta ?? null,
        });
        setTelefoneDoCartao(cliente.telefone);
      }
      setLinkDoHorario(link);
      setCriado(agendamento);
    } catch (causa) {
      const erro = causa as ErroDaApi;

      // O único erro que uma tela correta ainda encontra: a corrida que
      // a trava do banco pega depois de a disponibilidade ter dito que
      // cabia. Reenviar daria o mesmo 409 — o certo é ver a lista nova.
      // O aviso vai na URL, não em `setAviso`: a outra tela monta do
      // zero, e o estado local desta morre com ela.
      if (erro.codigo === "horario_ocupado") {
        router.push(
          noHost(caminhoDoPasso(slug, "data", {
            servicoIds,
            data,
            remarcar,
            aviso: "horario_ocupado",
            profissional,
          }))
        );
        return;
      }

      if (erro.codigo === "telefone_com_conta" && cliente && !conta) {
        setJanela({ tipo: "numero", cliente });
        return;
      }

      setAviso(
        erro.mensagem || "Não foi possível confirmar. Tente de novo em instantes."
      );
    } finally {
      setEnviando(false);
    }
  }

  if (criado) {
    const nomes = escolhidos.map((s) => s.nome).join(", ");
    const endereco = perfil.dados?.endereco ?? null;

    function adicionarAAgenda(agendamento: AgendamentoSerializado) {
      const ics = gerarIcs({
        uid: agendamento.id,
        titulo: [nomes, perfil.dados?.nome].filter(Boolean).join(" · "),
        data: agendamento.data,
        horaInicio: agendamento.horaInicio,
        horaFim: agendamento.horaFim,
        local: endereco,
        // Quem só adiciona à agenda também fica com o link (06/11).
        descricao: linkDoHorario ? `Pra confirmar ou cancelar: ${linkDoHorario}` : null,
      });
      // Arquivo baixado, e não link pra um serviço de calendário: o
      // .ics abre no calendário que a pessoa já usa, seja qual for.
      const url = URL.createObjectURL(
        new Blob([ics], { type: "text/calendar;charset=utf-8" })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "agendamento.ics";
      link.click();
      // Com folga: revogar logo depois do click cancela o download em
      // navegador que ainda não começou a ler o arquivo.
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }

    const cabecalho = (
      <>
        <MarcaDeConfirmado />
        {/* O texto entra logo depois do ✓ começar (motion PR 5). */}
        <m.h1
          initial={{ opacity: 0, y: DESLIZE.curto }}
          animate={{ opacity: 1, y: 0, transition: { duration: DURACAO.curta, delay: DURACAO.instante } }}
        >
          Agendamento confirmado
        </m.h1>
        {/* O dia numa frase (onda B), pra ler de relance antes da lista.
            "No" sábado e domingo, "na" nos outros dias. */}
        <p className={estilos.frase}>
          {(() => {
            const dia = formatarDataComSemana(criado.data);
            const artigo = /^(sábado|domingo)/.test(dia) ? "no" : "na";
            return `Te esperamos ${artigo} ${dia}, às ${criado.horaInicio}.`;
          })()}
        </p>
      </>
    );

    const linhas = (
      <>
        <div className={estilos.linha}>
          <span>Quando</span>
          <b>
            {criado.horaInicio} · {formatarDataComSemana(criado.data)}
          </b>
        </div>
        <div className={estilos.linha}>
          <span>Serviços</span>
          <b>{nomes}</b>
        </div>
        {/* No "qualquer um" é aqui que o cliente descobre com quem. */}
        <div className={estilos.linha}>
          <span>Profissional</span>
          <b>Com {criado.barbeiro.nome}</b>
        </div>
        <div className={estilos.linha}>
          <span>Total</span>
          <b>{formatarPreco((totalEmCentavos / 100).toFixed(2))}</b>
        </div>
        {endereco ? (
          <div className={estilos.linha}>
            <span>Onde</span>
            <b className={estilos.onde}>
              <span>{endereco}</span>
              {/* O mesmo link do "Ver no mapa" do perfil (onda B). */}
              <a
                className={estilos.mapa}
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Mapa
              </a>
            </b>
          </div>
        ) : null}
      </>
    );

    // Sem conta, com o link (06/11): duas colunas a partir de 900px
    // (prancha Pub-ConfirmadoLinkDesktop). O resumo e o "Adicionar à
    // agenda" à esquerda; o cartão do link à direita, parado na tela, com
    // instruções e Concluir à vista sem rolar. No celular as colunas não
    // existem (display: contents) e a ordem é a de sempre.
    if (linkDoHorario && telefoneDoCartao) {
      return (
        <main className={`${estilos.pagina} ${estilos.comLink}`}>
          <div className={estilos.colunaDoResumo}>
            {cabecalho}
            <div className={estilos.resumo}>
              {linhas}
            </div>
            {/* O Concluir do cartão fecha a tela, e fica como o único
                botão cheio. */}
            <Botao variante="contorno" onClick={() => adicionarAAgenda(criado)}>
              Adicionar à agenda
            </Botao>
            {/* A alternativa ao link (06/11): com a conta, a pessoa vê,
                remarca e cancela sem guardar nada. Leva o que ela já
                digitou, e a API junta este horário à conta. */}
            <section className={estilos.criarConta} aria-labelledby="criar-conta">
              <h2 id="criar-conta">Prefere não guardar link?</h2>
              <p>
                Crie sua conta com o que você já digitou: nome, telefone e e-mail vão
                preenchidos. Este horário entra nela, e você vê, remarca e cancela por lá.
              </p>
              <BotaoLink href={noHost(`/${slug}/entrar?criar=1`)} variante="contorno">
                Criar conta
              </BotaoLink>
            </section>
          </div>
          <div className={estilos.colunaDoCartao}>
            <CartaoDoLink
              link={linkDoHorario}
              telefone={telefoneDoCartao}
              data={criado.data}
              horaInicio={criado.horaInicio}
              nomeDaBarbearia={perfil.dados?.nome}
              prazoCancelarHoras={perfil.dados?.prazoCancelarHoras}
              whatsappDaBarbearia={perfil.dados?.whatsapp ?? null}
              telefoneDaBarbearia={perfil.dados?.telefone ?? null}
              aoConcluir={() => {
                limparHorarioConfirmado();
                router.push(noHost(`/${slug}`));
              }}
            />
          </div>
        </main>
      );
    }

    // Tudo o que a pessoa precisa pra aparecer na hora certa, no lugar
    // certo. Antes era só "Quando": quem voltava pra esta tela depois
    // (print, aba esquecida) não sabia o que tinha marcado nem pra onde
    // ir.
    return (
      <main className={estilos.pagina}>
        {cabecalho}
        {linhas}
        <Botao onClick={() => adicionarAAgenda(criado)}>Adicionar à agenda</Botao>

        {/* Só pra quem tem conta: sem ela, "meus agendamentos" abriria
            uma tela de login no lugar da lista. Quem remarcou está
            logado por definição. */}
        {conta || remarcar ? (
          <Link className={estilos.linkDeTexto} href={noHost(`/${slug}/minha-conta`)}>
            Ver meus agendamentos
          </Link>
        ) : null}

        <Botao variante="contorno" onClick={() => router.push(noHost(`/${slug}`))}>
          Voltar ao início
        </Botao>
      </main>
    );
  }

  return (
    <m.main className={`${estilos.pagina} ${estilos.duasColunas}`} {...deslize}>
      <IndicadorDePasso atual={4} />
      <h1 className={estilos.titulo}>Confirmar</h1>

      {/* O que vai ser agendado. No desktop é a coluna da esquerda, ao
          lado de quem vai ser atendido; no celular vem em cima. */}
      {/* Cada linha com o seu "Mudar" (onda B): volta ao passo dela sem
          perder o resto da escolha. O nome do link diz o quê, pro leitor
          de tela não ouvir três "Mudar" iguais. */}
      <div className={estilos.resumo}>
        <div className={`${estilos.linha} ${estilos.comMudar}`}>
          <span>Serviços</span>
          <b>{escolhidos.map((s) => s.nome).join(", ")}</b>
          <Link
            className={estilos.mudar}
            aria-label="Mudar os serviços"
            href={noHost(caminhoDoPasso(slug, "servicos", { servicoIds, remarcar, profissional }))}
          >
            Mudar
          </Link>
        </div>
        <div className={`${estilos.linha} ${estilos.comMudar}`}>
          <span>Quando</span>
          <b>
            <span>{hora}</span> · <span>{formatarDataLonga(data)}</span>
          </b>
          <Link
            className={estilos.mudar}
            aria-label="Mudar o dia e o horário"
            href={noHost(caminhoDoPasso(slug, "data", { servicoIds, data, remarcar, profissional }))}
          >
            Mudar
          </Link>
        </div>
        <div className={`${estilos.linha} ${estilos.comMudar}`}>
          <span>Profissional</span>
          {/* Com profissional escolhido e o perfil ainda chegando, nada
              de "quem estiver livre": seria falso por um instante. */}
          {/* No remarcar, o profissional pode ter saído da lista pública
              (Grátis acima do limite): o nome não chega, mas é o mesmo. */}
          <b>
            {!profissional
              ? "Com quem estiver livre"
              : nomeDoProfissional
                ? `Com ${nomeDoProfissional}`
                : remarcar && perfil.dados
                  ? "Com o mesmo profissional"
                  : "…"}
          </b>
          {temPassoDoProfissional ? (
            <Link
              className={estilos.mudar}
              aria-label="Mudar o profissional"
              href={noHost(caminhoDoPasso(slug, "profissional", { servicoIds }))}
            >
              Mudar
            </Link>
          ) : null}
        </div>
        <div className={`${estilos.linha} ${estilos.total}`}>
          <span>Total</span>
          <b>{formatarPreco((totalEmCentavos / 100).toFixed(2))}</b>
        </div>
      </div>

      {/* <form> de verdade: o Enter do teclado do celular confirma, o
          que nenhuma tela do fluxo fazia. `noValidate` porque quem
          valida é o validarDados, com as mensagens deste produto. */}
      <form ref={formulario} className={estilos.formulario} onSubmit={confirmar} noValidate>
        {(recado === "entrou" || entrouAqui) && conta ? (
          <Aviso tom="sucesso">Você entrou. Confira o horário e confirme.</Aviso>
        ) : null}
        {remarcar ? null : conta === null ? (
          // Enquanto a conta não foi apurada, nada de identidade: o
          // formulário apareceria por um instante e seria trocado pelo
          // cartão de quem já estava logada.
          <p className={estilos.apurando}>Carregando…</p>
        ) : conta ? (
          <section className={estilos.identidade} aria-label="Quem vai ser atendido">
            <p className={estilos.identidadeNome}>{conta.nome}</p>
            <p className={estilos.identidadeTelefone}>{conta.telefone}</p>
            {/* Sai da conta SEM navegar: a URL carrega os serviços, o
                dia e a hora, e trocar de rota custaria refazer o fluxo.
                Num celular emprestado é o que impede de marcar pra dona
                do aparelho. */}
            <p className={estilos.troca}>
              Não é você?{" "}
              <button
                type="button"
                className={estilos.link}
                onClick={() => {
                  esquecer();
                  setNome("");
                  setTelefone("");
                }}
              >
                Agendar para outra pessoa
              </button>
            </p>
          </section>
        ) : (
          <>
            <Campo
              rotulo="Nome"
              valor={nome}
              // Mensagem que sobrevive à correção faz o formulário
              // parecer travado: some assim que a pessoa volta a digitar.
              onChange={(proximo) => {
                setNome(proximo);
                setErroNome(undefined);
              }}
              erro={erroNome}
            />
            <Campo
              rotulo="Telefone (WhatsApp)"
              name="telefone"
              formato="telefone"
              valor={telefone}
              onChange={(proximo) => {
                setTelefone(proximo);
                setErroTelefone(undefined);
              }}
              erro={erroTelefone}
            />
            <Campo
              rotulo="E-mail (opcional)"
              type="email"
              autoComplete="email"
              apoio="Pra te mandar o lembrete do horário, com o link pra confirmar ou cancelar."
              valor={email}
              onChange={(proximo) => {
                setEmail(proximo);
                setErroEmail(undefined);
              }}
              erro={erroEmail}
            />
          </>
        )}

        {aviso ? <Aviso>{aviso}</Aviso> : null}

        <Botao
          type="submit"
          carregando={enviando}
          disabled={!remarcar && conta === null}
        >
          Confirmar agendamento
        </Botao>

        {/* Link e não um botão do mesmo peso: agendar sem conta é o
            caminho principal, e entrar é pra quem já sabe que tem uma.
            O caminho de volta viaja como NOME de passo — ver
            caminhoDoLogin. */}
        {!remarcar && conta === false ? (
          <p className={estilos.troca}>
            Já tem conta?{" "}
            <button
              type="button"
              className={estilos.link}
              onClick={irEntrar}
            >
              Entrar
            </button>
          </p>
        ) : null}
      </form>

      {janela?.tipo === "convite" && embutido ? (
        <ConvitePorCodigo
          slug={slug}
          cliente={janela.cliente}
          email={email.trim()}
          nomeDaBarbearia={perfil.dados?.nome}
          provado={provado}
          aoProvar={setProvado}
          aoEntrar={(sessao) => {
            setProvado(null);
            entrar(sessao);
            setEntrouAqui(true);
          }}
          aoContinuar={() => void enviar(janela.cliente)}
          aoTrocarNumero={() => {
            focarTelefone.current = true;
          }}
          aoFechar={() => fecharJanela("convite")}
        />
      ) : null}
      {janela?.tipo === "convite" && !embutido ? (
        <ConviteParaEntrar
          google={google}
          aoEntrar={irEntrar}
          aoContinuar={() => void enviar(janela.cliente)}
          aoFechar={() => fecharJanela("convite")}
        />
      ) : null}
      {janela?.tipo === "numero" ? (
        <NumeroComConta
          google={google}
          telefone={janela.cliente.telefone}
          aoEntrar={irEntrar}
          aoTrocarNumero={() => {
            focarTelefone.current = true;
          }}
          aoFechar={() => fecharJanela("numero")}
        />
      ) : null}
    </m.main>
  );
}
