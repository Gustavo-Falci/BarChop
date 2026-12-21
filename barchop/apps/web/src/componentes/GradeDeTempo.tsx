"use client";

import {
  DndContext,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useSensor,
  useSensors,
  type DragMoveEvent,
} from "@dnd-kit/core";
import { useRef, useState, type CSSProperties } from "react";
import type { AgendamentoComCliente } from "@barchop/types";
import { destinoDoArrasto, type DestinoDoArrasto } from "../painel/arrasto";
// O tipo e o componente têm o mesmo nome de propósito — um descreve o
// que o outro desenha. O alias existe só para os dois conviverem aqui.
import type { BloqueioDoDia, GradeDeTempo as Grade } from "../painel/grade";
import { MINUTOS_POR_LINHA, nomeDoBloqueioDoDia } from "../painel/grade";
import { formatarDataLonga, hojeIso, horaJaPassou } from "../formato/datas";
import estilos from "./GradeDeTempo.module.css";

const NOMES_CURTOS = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."];

function nomeDoDia(data: string): string {
  // Meio-dia UTC pra leitura do dia da semana não escorregar de fuso —
  // a mesma precaução do `diaDaSemanaDe` em painel/grade.ts.
  return NOMES_CURTOS[new Date(`${data}T12:00:00Z`).getUTCDay()];
}

function emHora(minuto: number): string {
  const h = String(Math.floor(minuto / 60)).padStart(2, "0");
  const m = String(minuto % 60).padStart(2, "0");
  return `${h}:${m}`;
}

// O cadeado do "Bloquear": diz que a faixa é um bloqueio, que abre.
function IconeCadeado() {
  return (
    <svg
      className={estilos.cadeado}
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

// De quanto em quanto tempo o eixo se marca entre as pontas, e de
// quanto em quanto a grade se divide: uma hora (pedido do dono em
// 2026-10-08 — a divisão de 15 em 15 virava uma parede de linhas). Os
// horários livres continuam de 15 em 15: é o que a API aceita marcar.
const PASSO_DO_EIXO = 60;

// As horas cheias dentro da janela, menos a primeira linha (o topo já
// tem a borda do cabeçalho) — onde a grade traça a divisão.
function linhasDasHoras(grade: Grade): number[] {
  const linhas: number[] = [];
  const primeira = Math.floor(grade.minutoInicial / 60) * 60 + 60;
  for (let minuto = primeira; minuto < grade.minutoFinal; minuto += 60) {
    linhas.push((minuto - grade.minutoInicial) / MINUTOS_POR_LINHA + 1);
  }
  return linhas;
}

// Perto demais de uma ponta, o rótulo do meio colide com ela: em
// `--altura-da-linha: 12px`, duas linhas são 24px para dois textos de
// --texto-xs. Quem cede é o do meio, que é a informação repetida.
const FOLGA_EM_MINUTOS = MINUTOS_POR_LINHA * 2;

// Rótulos do eixo da esquerda: as duas pontas da janela, SEMPRE, mais as
// marcas de meia em meia hora que couberem entre elas.
//
// As pontas são o que abre e o que fecha — abrindo 09:30 e fechando
// 18:30, só as horas cheias deixavam o barbeiro sem nenhuma marca de
// quando o dia começa e termina, justo os dois números que ele procura.
// Quando um agendamento cai fora do horário a janela estica pra cobri-lo
// (ver grade.ts), e aí a ponta mostra o limite dele, não o da barbearia:
// é a mesma verdade que a grade desenha, e o rótulo não pode mentir
// sobre onde a primeira linha está.
function rotulosDoEixo(
  grade: Grade
): { minuto: number; rotulo: string; linha: number }[] {
  const linhaDe = (minuto: number) =>
    (minuto - grade.minutoInicial) / MINUTOS_POR_LINHA + 1;

  const pontas = [grade.minutoInicial, grade.minutoFinal];
  const minutos = [...pontas];

  const primeira =
    Math.ceil(grade.minutoInicial / PASSO_DO_EIXO) * PASSO_DO_EIXO;
  for (
    let minuto = primeira;
    minuto < grade.minutoFinal;
    minuto += PASSO_DO_EIXO
  ) {
    const encosta = pontas.some(
      (ponta) => Math.abs(ponta - minuto) < FOLGA_EM_MINUTOS
    );
    if (!encosta) minutos.push(minuto);
  }

  return minutos
    .sort((um, outro) => um - outro)
    .map((minuto) => ({
      minuto,
      rotulo: emHora(minuto),
      // O fechamento cai na linha DEPOIS da última, que não existe na
      // grade: pedi-la abriria uma linha implícita só no eixo, e ele
      // ficaria mais alto que as colunas irmãs. Fica na última linha,
      // empurrado para a base dela pelo CSS.
      linha: minuto === grade.minutoFinal ? grade.totalLinhas : linhaDe(minuto),
    }));
}

// Os bloqueios do dia, no cabeçalho (bloqueio na equipe toda, 21/12).
// Cabendo, uma pílula por bloqueio; sobrando, as que cabem menos uma e o
// resto num botão que abre a lista. Com uma só (celular), a pílula diz só
// o motivo e o nome fica pro leitor de tela; sobrando, o cadeado e o
// número.
function PilulasDoDia({
  bloqueios,
  cabem,
  aoAbrir,
  aoAbrirLista,
}: {
  bloqueios: BloqueioDoDia[];
  cabem: number;
  aoAbrir: (id: string) => void;
  aoAbrirLista?: () => void;
}) {
  const sobra = bloqueios.length > cabem && aoAbrirLista !== undefined;
  const mostrados = sobra ? bloqueios.slice(0, cabem - 1) : bloqueios;
  const resto = bloqueios.length - mostrados.length;
  return (
    <div className={estilos.pilulas}>
      {mostrados.map((bloqueio) => (
        <button
          key={bloqueio.id}
          type="button"
          className={estilos.pilula}
          aria-haspopup="dialog"
          aria-label={nomeDoBloqueioDoDia(bloqueio)}
          // O texto corta na coluna estreita: o mouse mostra inteiro.
          title={nomeDoBloqueioDoDia(bloqueio)}
          onClick={() => aoAbrir(bloqueio.id)}
        >
          <IconeCadeado />
          <span className={estilos.textoDaPilula}>
            {cabem > 1 && bloqueio.quem ? `${bloqueio.motivo} · ${bloqueio.quem}` : bloqueio.motivo}
          </span>
        </button>
      ))}
      {sobra && cabem === 1 ? (
        <button
          type="button"
          className={estilos.pilula}
          aria-haspopup="dialog"
          aria-label={`${resto} bloqueios neste dia`}
          onClick={aoAbrirLista}
        >
          <IconeCadeado />
          {resto}
        </button>
      ) : sobra ? (
        <button type="button" className={estilos.maisBloqueios} aria-haspopup="dialog" onClick={aoAbrirLista}>
          +{resto} bloqueios
        </button>
      ) : null}
    </div>
  );
}

export function GradeDeTempo({
  grade,
  aoAbrir,
  aoCriar,
  aoAbrirDia,
  tons,
  agora,
  podeMover,
  aoSoltar,
  aoAbrirBloqueio,
  aoAbrirBloqueiosDoDia,
  pilulasPorDia = 2,
}: {
  grade: Grade;
  // Arrastar pra remarcar (arrastar e reordenar, PR 7). Sem `aoSoltar`,
  // nada arrasta. `podeMover` diz quais blocos pegam (futuros e ainda
  // alteráveis); `agora` é o da agenda, pra o destino no passado sair
  // inválido.
  agora?: Date;
  podeMover?: (agendamento: AgendamentoComCliente) => boolean;
  aoSoltar?: (agendamento: AgendamentoComCliente, destino: DestinoDoArrasto) => void;
  // O tom de cada profissional (0 a 5), pela ordem da equipe. Sem ele (ou
  // com uma pessoa só) todo agendamento sai na cor da casa.
  tons?: Record<string, number>;
  aoAbrir: (id: string) => void;
  // O dia vai junto da hora: na vista de semana a hora sozinha não diz
  // qual coluna foi clicada.
  // `barbeiroId` vem quando a coluna é de um profissional (equipe);
  // `profissionais`, quando a coluna junta a equipe: quem pode atender.
  aoCriar: (data: string, hora: string, barbeiroId?: string, profissionais?: string[]) => void;
  // Só a vista de semana passa: é o cabeçalho clicável de cada coluna.
  aoAbrirDia?: (data: string) => void;
  // Tocar na faixa do bloqueio abre ele (tirar um bloqueio pela agenda,
  // 21/12). Sem ele, a faixa é só desenho.
  aoAbrirBloqueio?: (id: string) => void;
  // Bloqueio na equipe toda (21/12): o dia que junta a equipe leva os
  // bloqueios no cabeçalho, até `pilulasPorDia` (2 no computador, 1 no
  // celular); o resto abre a lista do dia.
  aoAbrirBloqueiosDoDia?: (data: string, bloqueios: BloqueioDoDia[]) => void;
  pilulasPorDia?: number;
}) {
  // O arrasto: o mouse anda 4px antes de pegar (o clique continua
  // abrindo o agendamento) e o toque segura 250ms (rolar a agenda
  // continua rolando). Sem teclado: o caminho dele é o "Mudar horário"
  // do detalhe, que mostra os horários livres.
  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } })
  );
  const corpo = useRef<HTMLDivElement>(null);
  const medidas = useRef({ linha: 1, coluna: 1 });
  const [arrastando, setArrastando] = useState<{ id: string; destino: DestinoDoArrasto | null } | null>(null);

  function comecar(id: string) {
    const coluna = corpo.current?.querySelector<HTMLElement>("[data-coluna]")?.getBoundingClientRect();
    medidas.current = {
      linha: coluna && grade.totalLinhas > 0 ? coluna.height / grade.totalLinhas || 1 : 1,
      coluna: coluna?.width || 1,
    };
    setArrastando({ id, destino: null });
  }

  function mover({ active, delta }: DragMoveEvent) {
    const destino = destinoDoArrasto(
      grade,
      String(active.id),
      { linhas: delta.y / medidas.current.linha, colunas: Math.round(delta.x / medidas.current.coluna) },
      agora ?? new Date()
    );
    setArrastando({ id: String(active.id), destino });
  }

  // O clique que o navegador manda depois de soltar não abre o
  // agendamento: o próprio dnd-kit o engole (escuta o documento por
  // 50ms depois de um arrasto de verdade).
  function soltar() {
    const atual = arrastando;
    setArrastando(null);
    if (!atual?.destino?.valido || !aoSoltar) return;
    const agendamento = grade.colunas
      .flatMap((coluna) => coluna.eventos)
      .find((evento) => evento.agendamento.id === atual.id)?.agendamento;
    if (agendamento) aoSoltar(agendamento, atual.destino);
  }

  if (grade.totalLinhas === 0) {
    return <p className={estilos.vazio}>Fechado neste dia.</p>;
  }

  // O número de colunas vai por custom property, e não por `auto-fit`:
  // cabeçalho e corpo são duas grades irmãs que precisam ter exatamente
  // as mesmas trilhas, e `auto-fit` as derivaria da contagem de filhos
  // de cada uma — que é diferente.
  const estiloDaGrade = {
    "--total-linhas": grade.totalLinhas,
    "--colunas": grade.colunas.length,
  } as CSSProperties;
  // No celular, o dia de uma equipe grande não cabe espremido: com 4 ou
  // mais profissionais as colunas ficam com 110px e o quadro rola de lado
  // (agenda no celular, PR 5). Semana e 3 dias cabem na largura.
  const largas = grade.colunas.length >= 4 && grade.colunas.every((coluna) => coluna.rotulo);
  const hoje = agora ? hojeIso(agora) : undefined;

  return (
    <div
      className={estilos.quadro}
      style={estiloDaGrade}
      data-testid="quadro-da-grade"
      data-largas={largas ? "true" : undefined}
    >
      {/* Fora do invólucro que rola, e não dentro: assim a barra de
          rolagem começa abaixo do cabeçalho em vez de correr ao lado dos
          dias. O preço seria o cabeçalho sobrar mais largo que o corpo
          pela largura da barra — e quem paga é o CSS, reservando a mesma
          calha nos dois (ver `.cabecalho` e `.rolagem`). */}
      <div className={estilos.cabecalho} data-testid="cabecalho-da-grade">
        <span className={estilos.canto} />
        {grade.colunas.map((coluna) => {
          const doDia = !coluna.rotulo && aoAbrirBloqueio ? coluna.bloqueiosDoDia : [];
          const dia = coluna.rotulo ? (
            // Coluna de profissional: o cabeçalho é o nome; o dia é o
            // mesmo em todas e já está no título da agenda.
            <span key={coluna.chave} className={estilos.diaDoCabecalho}>
              <span className={estilos.nomeDoProfissional}>{coluna.rotulo}</span>
            </span>
          ) : aoAbrirDia ? (
            <button
              key={coluna.chave}
              type="button"
              className={estilos.diaDoCabecalho}
              // A data por extenso é o nome acessível: "8" sozinho não
              // distingue uma coluna da outra numa lista de sete.
              aria-label={formatarDataLonga(coluna.data)}
              aria-current={coluna.data === hoje ? "date" : undefined}
              onClick={() => aoAbrirDia(coluna.data)}
            >
              <span className={estilos.nomeDoDia}>
                {nomeDoDia(coluna.data)}
              </span>
              <span className={estilos.numeroDoDia}>
                {Number(coluna.data.slice(8))}
              </span>
            </button>
          ) : (
            // Sem navegação a vista de dia ainda precisa dizer que dia
            // está na tela — o que some é o clique, não o rótulo.
            <span
              key={coluna.chave}
              className={estilos.diaDoCabecalho}
              aria-current={coluna.data === hoje ? "date" : undefined}
            >
              <span className={estilos.nomeDoDia}>
                {nomeDoDia(coluna.data)}
              </span>
              <span className={estilos.numeroDoDia}>
                {Number(coluna.data.slice(8))}
              </span>
            </span>
          );
          if (doDia.length === 0 || !aoAbrirBloqueio) return dia;
          return (
            <div key={coluna.chave} className={estilos.celulaDoDia}>
              {dia}
              <PilulasDoDia
                bloqueios={doDia}
                cabem={Math.max(1, pilulasPorDia)}
                aoAbrir={aoAbrirBloqueio}
                aoAbrirLista={aoAbrirBloqueiosDoDia ? () => aoAbrirBloqueiosDoDia(coluna.data, doDia) : undefined}
              />
            </div>
          );
        })}
      </div>

      <div className={estilos.rolagem} data-testid="rolagem-da-grade">
        <DndContext
          sensors={sensores}
          onDragStart={({ active }) => comecar(String(active.id))}
          onDragMove={mover}
          onDragEnd={soltar}
          onDragCancel={() => setArrastando(null)}
        >
          <div ref={corpo} className={estilos.corpo} data-testid="corpo-da-grade">
            <div className={estilos.eixo}>
              {rotulosDoEixo(grade).map((hora) => (
                <span
                  key={hora.minuto}
                  className={estilos.hora}
                  // O rótulo da primeira linha fica embaixo do cabeçalho
                  // grudado e não pode subir meia linha como os outros.
                  // Continua sendo `linha === 1`, e não "o primeiro da
                  // lista": a abertura sempre abre a lista, mas a marca é
                  // sobre encostar no topo, não sobre ser o primeiro.
                  data-no-topo={hora.linha === 1 ? "true" : undefined}
                  // O fechamento é o único que se mede pela base da linha
                  // em vez do topo — é o fim da janela, não o começo de
                  // mais uma faixa.
                  data-no-fim={
                    hora.minuto === grade.minutoFinal ? "true" : undefined
                  }
                  // Hora cheia: no celular o CSS desenha só o "09" (a ponta
                  // quebrada, "09:30", fica inteira).
                  data-curta={hora.rotulo.endsWith(":00") ? hora.rotulo.slice(0, 2) : undefined}
                  style={{ "--linha": hora.linha } as CSSProperties}
                >
                  {hora.rotulo}
                </span>
              ))}
            </div>

            {grade.colunas.map((coluna, indiceDaColuna) => (
              <div key={coluna.chave} className={estilos.coluna} data-coluna={indiceDaColuna}>
                {/* A divisão por hora, atrás de tudo. Decorativa: quem
                    diz a hora é o eixo. */}
                {linhasDasHoras(grade).map((linha) => (
                  <span
                    key={`hora-${linha}`}
                    className={estilos.linhaDaHora}
                    data-testid="linha-da-hora"
                    aria-hidden="true"
                    style={{ "--linha": linha } as CSSProperties}
                  />
                ))}
                {coluna.fechado ? (
                  <p className={estilos.fechado}>Fechado neste dia.</p>
                ) : null}

                {coluna.livres.map((faixa) =>
                  // Faixa passada não vira botão: oferecer 09:00 às 10h é
                  // ruído. A linha continua ocupada pra grade não ganhar
                  // buraco.
                  faixa.passada ? (
                    <span
                      key={faixa.hora}
                      className={estilos.passada}
                      style={
                        {
                          "--linha": faixa.linha,
                          "--linhas": faixa.linhas,
                        } as CSSProperties
                      }
                    />
                  ) : (
                    <button
                      key={faixa.hora}
                      type="button"
                      className={estilos.livre}
                      style={
                        {
                          "--linha": faixa.linha,
                          "--linhas": faixa.linhas,
                        } as CSSProperties
                      }
                      onClick={() =>
                        coluna.barbeiroId
                          ? aoCriar(coluna.data, faixa.hora, coluna.barbeiroId)
                          : faixa.profissionais
                            ? aoCriar(coluna.data, faixa.hora, undefined, faixa.profissionais)
                            : aoCriar(coluna.data, faixa.hora)
                      }
                    >
                      {faixa.hora}
                    </button>
                  ),
                )}

                {/* Antes dos eventos no DOM: um agendamento que já existia
                    quando o bloqueio foi criado continua clicável por cima. */}
                {/* O que está fechado no expediente (antes de abrir, depois
                    de fechar, a pausa): hachura atrás de tudo, e só um
                    rótulo curto. Agendamento que caia ali continua por
                    cima — esconder um atendimento é a pior falha desta
                    tela. */}
                {coluna.fechadas.map((faixa, indice) => (
                  <div
                    key={`fechada-${indice}`}
                    className={estilos.fechada}
                    style={
                      {
                        "--linha": faixa.linha,
                        "--linhas": faixa.linhas,
                      } as CSSProperties
                    }
                  >
                    {faixa.rotulo}
                  </div>
                ))}
                {coluna.bloqueios.map((bloqueio, indice) => {
                  const posicao = {
                    "--linha": bloqueio.linha,
                    "--linhas": bloqueio.linhas,
                  } as CSSProperties;
                  // A faixa inteira é o alvo: um bloqueio de 15 min fica
                  // baixo, e o rótulo corta antes do toque sumir.
                  return aoAbrirBloqueio ? (
                    <button
                      key={`bloqueio-${bloqueio.id}-${indice}`}
                      type="button"
                      className={estilos.bloqueio}
                      data-abre="true"
                      aria-haspopup="dialog"
                      style={posicao}
                      onClick={() => aoAbrirBloqueio(bloqueio.id)}
                    >
                      <span className={estilos.somenteLeitor}>Bloqueio:</span>{" "}
                      <IconeCadeado />
                      {bloqueio.rotulo}
                    </button>
                  ) : (
                    <span key={`bloqueio-${indice}`} className={estilos.bloqueio} style={posicao}>
                      {bloqueio.rotulo}
                    </span>
                  );
                })}

                {coluna.eventos.map((evento) => (
                  <BlocoDoEvento
                    key={evento.agendamento.id}
                    evento={evento}
                    tom={tons?.[evento.agendamento.barbeiro.id]}
                    agora={agora}
                    movivel={Boolean(aoSoltar && podeMover?.(evento.agendamento))}
                    arrastando={arrastando?.id === evento.agendamento.id}
                    aoAbrir={aoAbrir}
                  />
                ))}

                {/* Onde o bloco vai cair, com o horário novo escrito. Riscado
                    quando o destino não aceita: a tela não deixa soltar ali. */}
                {arrastando?.destino?.coluna === indiceDaColuna ? (
                  <div
                    className={estilos.fantasma}
                    data-invalido={arrastando.destino.valido ? undefined : "true"}
                    aria-hidden="true"
                    style={
                      {
                        "--linha": arrastando.destino.linha,
                        "--linhas": arrastando.destino.linhas,
                      } as CSSProperties
                    }
                  >
                    {arrastando.destino.horaInicio} – {arrastando.destino.horaFim}
                  </div>
                ) : null}

                {grade.agora?.data === coluna.data ? (
                  <span
                    data-testid="regua-do-agora"
                    className={estilos.agora}
                    style={
                      {
                        "--linha": grade.agora.linha,
                        "--fracao": grade.agora.fracao,
                      } as CSSProperties
                    }
                  />
                ) : null}
              </div>
            ))}
          </div>
        </DndContext>
      </div>
    </div>
  );
}

// O que o bloco diz além do horário e do nome (agenda no celular, PR 1).
// "Em atendimento" não é status: é o relógio dentro do horário de um
// agendamento que ainda vale. Confirmado sem atendimento em curso não
// diz nada — é o caso comum, e o bloco cheio já é ele.
export function situacaoDoAgendamento(
  agendamento: AgendamentoComCliente,
  agora?: Date
): "aguardando confirmação" | "atendido" | "faltou" | "em atendimento" | null {
  if (agendamento.status === "concluido") return "atendido";
  if (agendamento.status === "no_show") return "faltou";
  if (
    agora &&
    (agendamento.status === "pendente" || agendamento.status === "confirmado") &&
    horaJaPassou(agendamento.data, agendamento.horaInicio, agora) &&
    !horaJaPassou(agendamento.data, agendamento.horaFim, agora)
  ) {
    return "em atendimento";
  }
  if (agendamento.status === "pendente") return "aguardando confirmação";
  return null;
}

// Um agendamento na grade. Arrastável quando `movivel`: só os listeners
// do dnd-kit, e não os atributos — eles chamariam o botão de
// "arrastável" e ensinariam um teclado que esta grade não tem (o dele é
// o "Mudar horário" do detalhe). O bloco fica onde está durante o
// arrasto, apagado; quem anda é o fantasma, já encaixado.
function BlocoDoEvento({
  evento,
  tom,
  agora,
  movivel,
  arrastando,
  aoAbrir,
}: {
  evento: Grade["colunas"][number]["eventos"][number];
  tom?: number;
  agora?: Date;
  movivel: boolean;
  arrastando: boolean;
  aoAbrir: (id: string) => void;
}) {
  const { listeners, setNodeRef } = useDraggable({ id: evento.agendamento.id, disabled: !movivel });
  const { agendamento } = evento;
  const situacao = situacaoDoAgendamento(agendamento, agora);
  return (
    <button
      type="button"
      className={estilos.evento}
      data-tom={tom}
      data-status={agendamento.status}
      data-agora={situacao === "em atendimento" ? "true" : undefined}
      data-arrastando={arrastando ? "true" : undefined}
      ref={setNodeRef}
      {...(movivel ? listeners : {})}
      style={
        {
          "--linha": evento.linha,
          "--linhas": evento.linhas,
          "--pista": evento.pista,
          "--pistas": evento.pistas,
        } as CSSProperties
      }
      onClick={() => aoAbrir(evento.agendamento.id)}
    >
      {/* O nome completo entra no texto, e quem encurta é o CSS:
      na coluna larga da vista de dia ele cabe inteiro, na
      coluna estreita da semana trunca com reticências.
      Cortar no JavaScript esconderia o sobrenome também na
      vista de dia, onde há espaço de sobra. */}
      <strong className={estilos.horaDoEvento}>
        {evento.agendamento.horaInicio}
      </strong>{" "}
      {evento.agendamento.cliente.nome}
      {/* O cliente confirmou pelo link do lembrete. O ✓ é
          pro olho; quem ouve recebe a frase, que entra no
          nome do botão. */}
      {evento.agendamento.presencaConfirmadaEm ? (
        <>
          <span className={estilos.selo} aria-hidden="true">
            {" "}✓
          </span>
          <span className={estilos.somenteLeitor}>, confirmou presença</span>
        </>
      ) : null}
      {/* O tracejado, o apagado e o anel são pro olho; quem ouve recebe
          a situação no nome do botão. */}
      {situacao ? <span className={estilos.somenteLeitor}>, {situacao}</span> : null}
      <span className={estilos.servicos}>
        {evento.agendamento.servicos.map((s) => s.nome).join(" + ")}
      </span>
    </button>
  );
}
