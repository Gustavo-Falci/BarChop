"use client";

import { useState, type ReactNode } from "react";
import type { AgendamentoComCliente, BloqueioSerializado, HorarioSerializado } from "@barchop/types";
import { Chip } from "../../../componentes/Chip";
import { situacaoDoAgendamento } from "../../../componentes/GradeDeTempo";
import { ehPassado, formatarDataComSemana, formatarDataLonga, hojeIso, horaJaPassou } from "../../../formato/datas";
import { buracosDoDia, encaixeDe, textoDoEncaixe, type Buraco, type ExpedienteDoDia } from "../../../painel/encaixe";
import { diaAberto } from "../../../painel/grade";
import estilos from "./ListaDaAgenda.module.css";

export interface ProfissionalDaLista {
  id: string;
  nome: string;
  // O mesmo tom dos blocos da grade (data-tom 0–5).
  tom: number;
}

type Item =
  | { tipo: "agendamento"; inicio: string; fim: string; agendamento: AgendamentoComCliente }
  | { tipo: "bloqueio"; inicio: string; fim: string; bloqueio: BloqueioSerializado }
  | { tipo: "pausa"; inicio: string; fim: string }
  | ({ tipo: "livre" } & Buraco);

function chave(item: Item): string {
  if (item.tipo === "agendamento") return item.agendamento.id;
  if (item.tipo === "bloqueio") return `b-${item.bloqueio.id}`;
  return `${item.tipo}-${item.inicio}`;
}

const DIA_CURTO = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function diaDaSemana(data: string): number {
  return new Date(`${data}T12:00:00Z`).getUTCDay();
}

function somarUmDia(data: string, dias: number): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// "13 – 19 set", ou "27 set – 3 out" quando a semana vira o mês.
function rotuloDaSemana(domingo: string): string {
  const sabado = somarUmDia(domingo, 6);
  const [m1, m2] = [domingo, sabado].map((d) => MES_CURTO[Number(d.slice(5, 7)) - 1]);
  const [d1, d2] = [domingo, sabado].map((d) => Number(d.slice(8)));
  return m1 === m2 ? `${d1} – ${d2} ${m1}` : `${d1} ${m1} – ${d2} ${m2}`;
}

// Os itens de um dia, em ordem de horário: os agendamentos (cancelado
// some, como na grade) e os bloqueios que tocam o dia. Bloqueio do dia
// inteiro vai na frente. Com o expediente do dia (um profissional só na
// lista), também a pausa e os buracos entre dois ocupados (o encaixe,
// pedido do barbeiro, 08/11/2026). `desde`: hoje, a hora de agora.
function itensDoDia(
  dia: string,
  agendamentos: AgendamentoComCliente[],
  bloqueios: BloqueioSerializado[],
  expediente?: ExpedienteDoDia,
  desde?: string
): Item[] {
  const ocupados: Item[] = [
    ...agendamentos
      .filter((a) => a.data === dia && a.status !== "cancelado")
      .map((a): Item => ({ tipo: "agendamento", inicio: a.horaInicio, fim: a.horaFim, agendamento: a })),
    ...bloqueios
      .filter((b) => b.dataInicio <= dia && dia <= b.dataFim)
      .map(
        (b): Item => ({ tipo: "bloqueio", inicio: b.horaInicio ?? "00:00", fim: b.horaFim ?? "23:59", bloqueio: b })
      ),
  ];
  const doExpediente: Item[] =
    expediente && ocupados.length > 0
      ? [
          ...expediente.pausas.map((pausa): Item => ({ tipo: "pausa", ...pausa })),
          ...buracosDoDia(ocupados, expediente, desde).map((buraco): Item => ({ tipo: "livre", ...buraco })),
        ]
      : [];
  return [...ocupados, ...doExpediente].sort((a, b) => a.inicio.localeCompare(b.inicio));
}

// A vista "Lista" da agenda (agenda no celular, PR 4), no jeito do
// Google Agenda: um bloco por dia, os cartões em ordem de horário, os
// bloqueios listrados entre eles e a régua do agora no dia de hoje. O
// que já acabou hoje fica recolhido em "Mais cedo".
export function ListaDaAgenda({
  dias,
  agendamentos,
  bloqueios,
  horarios,
  agora,
  profissionais,
  aoAbrir,
  aoMarcar,
  expediente,
  aoEncaixar,
  aoMostrarMais,
  aoAbrirBloqueio,
}: {
  dias: string[];
  // Já com o filtro de profissionais aplicado.
  agendamentos: AgendamentoComCliente[];
  bloqueios: BloqueioSerializado[];
  horarios: HorarioSerializado[];
  agora: Date;
  // Com dois ou mais, cada cartão diz com quem; um só, não repete.
  profissionais?: ProfissionalDaLista[];
  aoAbrir: (id: string) => void;
  // Dia aberto e vazio: tocar leva pro novo agendamento naquela data.
  aoMarcar: (data: string) => void;
  // O expediente de cada dia, só com um profissional na lista e só de
  // hoje em diante: sem ele, nem pausa nem buraco (melhor não oferecer
  // um buraco que oferecer o almoço).
  expediente?: Record<string, ExpedienteDoDia>;
  // O "Encaixar"/"Marcar" da linha Livre.
  aoEncaixar?: (data: string, buraco: Buraco) => void;
  aoMostrarMais: () => void;
  // Tocar no bloqueio abre ele (tirar um bloqueio pela agenda, 21/12).
  aoAbrirBloqueio?: (bloqueio: BloqueioSerializado) => void;
}) {
  const [verMaisCedo, setVerMaisCedo] = useState(false);
  const hoje = hojeIso(agora);
  // O relógio do aparelho, como o `horaJaPassou`.
  const horaDeAgora = `${String(agora.getHours()).padStart(2, "0")}:${String(agora.getMinutes()).padStart(2, "0")}`;
  const comEtiqueta = (profissionais?.length ?? 0) > 1;
  const daPessoa = (id: string) => profissionais?.find((p) => p.id === id);
  // A etiqueta com o primeiro nome ("Rafael", não "Rafael Dono"): no
  // celular o nome inteiro empurrava o horário pra duas linhas. Se dois
  // da equipe têm o mesmo primeiro nome, vai o nome inteiro.
  const curto = (pessoa: ProfissionalDaLista) => {
    const primeiro = pessoa.nome.split(" ")[0];
    const repete = (profissionais ?? []).some((p) => p.id !== pessoa.id && p.nome.split(" ")[0] === primeiro);
    return repete ? pessoa.nome : primeiro;
  };

  function cartao(item: Item, dia: string) {
    if (item.tipo === "pausa") {
      return (
        <li key={chave(item)} className={estilos.bloqueio}>
          {item.inicio} – {item.fim} · Pausa
        </li>
      );
    }
    if (item.tipo === "livre") {
      const encaixar = item.duracao !== undefined;
      return (
        <li key={chave(item)} className={estilos.livre}>
          <span className={estilos.textoDoLivre}>
            {/* O "min" preso ao número: no 360 ele caía sozinho na linha de baixo. */}
            Livre {item.inicio} – {item.fim} · {`${item.minutos}\u00a0min`}
          </span>
          {aoEncaixar ? (
            <button
              type="button"
              className={estilos.acaoDoLivre}
              aria-label={`${encaixar ? "Encaixar" : "Marcar"} às ${item.inicio}`}
              onClick={() => aoEncaixar(dia, item)}
            >
              {encaixar ? "Encaixar" : "Marcar"}
            </button>
          ) : null}
        </li>
      );
    }
    if (item.tipo === "bloqueio") {
      const { bloqueio } = item;
      const quem = daPessoa(bloqueio.barbeiroId);
      const motivo = bloqueio.motivo ?? "Bloqueado";
      const quando = bloqueio.horaInicio && bloqueio.horaFim ? `${bloqueio.horaInicio} – ${bloqueio.horaFim}` : "Dia inteiro";
      // "Almoço · Ana", e não "do/da Ana": o nome não diz o gênero.
      const texto = `${quando} · ${motivo}${comEtiqueta && quem ? ` · ${curto(quem)}` : ""}`;
      if (!aoAbrirBloqueio) {
        return (
          <li key={`b-${bloqueio.id}`} className={estilos.bloqueio} data-tom={quem?.tom}>
            {texto}
          </li>
        );
      }
      // Botão, com cadeado e seta: o barbeiro não achava como tirar um
      // bloqueio (21/12). A pausa da jornada continua sem toque.
      return (
        <li key={`b-${bloqueio.id}`}>
          <button
            type="button"
            className={`${estilos.bloqueio} ${estilos.bloqueioQueAbre}`}
            data-tom={quem?.tom}
            aria-haspopup="dialog"
            onClick={() => aoAbrirBloqueio(bloqueio)}
          >
            <svg className={estilos.cadeado} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
            <span className={estilos.textoDoBloqueio}>
              <span className={estilos.somenteLeitor}>Bloqueio:</span>{" "}
              {texto}
            </span>
            <svg className={estilos.seta} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </li>
      );
    }
    const { agendamento } = item;
    const situacao = situacaoDoAgendamento(agendamento, dia === hoje ? agora : undefined);
    const quem = daPessoa(agendamento.barbeiro.id);
    const encaixe = encaixeDe(agendamento);
    return (
      <li key={agendamento.id}>
        <button
          type="button"
          className={estilos.cartao}
          data-tom={quem?.tom ?? 0}
          data-status={agendamento.status}
          data-agora={situacao === "em atendimento" ? "true" : undefined}
          onClick={() => aoAbrir(agendamento.id)}
        >
          <span className={estilos.texto}>
            <span className={estilos.quem}>
              {agendamento.cliente.nome}
              {/* O ✓ logo depois do nome, e não no fim: o serviço longo
                  corta a linha com reticências e o levaria junto. */}
              {agendamento.presencaConfirmadaEm ? (
                <>
                  <span aria-hidden="true"> ✓</span>
                  <span className={estilos.somenteLeitor}>, confirmou presença</span>
                </>
              ) : null}{" "}
              · {agendamento.servicos.map((s) => s.nome).join(" + ")}
            </span>
            <span className={estilos.quando}>
              {agendamento.horaInicio} – {agendamento.horaFim}
              {encaixe ? ` · ${textoDoEncaixe(encaixe)}` : ""}
              {situacao ? ` · ${situacao}` : ""}
            </span>
          </span>
          {encaixe ? (
            <Chip tom="acento" tamanho="pequeno">
              Encaixe
            </Chip>
          ) : null}
          {comEtiqueta && quem ? <span className={estilos.etiqueta}>{curto(quem)}</span> : null}
        </button>
      </li>
    );
  }

  return (
    <div className={estilos.lista} data-testid="lista-da-agenda">
      {dias.map((dia, indice) => {
        const ehHoje = dia === hoje;
        const itens = itensDoDia(
          dia,
          agendamentos,
          bloqueios,
          ehPassado(dia, agora) ? undefined : expediente?.[dia],
          ehHoje ? horaDeAgora : undefined
        );
        // Hoje, o que já acabou sai da frente; o que está acontecendo fica.
        const acabados = ehHoje ? itens.filter((item) => horaJaPassou(dia, item.fim, agora)) : [];
        const seguintes = itens.filter((item) => !acabados.includes(item));
        const atendidos = acabados.filter((item) => item.tipo === "agendamento").length;
        // A régua vai antes do primeiro que ainda não começou.
        const posicaoDaRegua = ehHoje
          ? (() => {
              const i = seguintes.findIndex((item) => item.inicio > horaDeAgora);
              return i === -1 ? seguintes.length : i;
            })()
          : -1;
        const novaSemana = indice > 0 && diaDaSemana(dia) === 0;

        return (
          <div key={dia} className={estilos.bloco}>
            {novaSemana ? (
              <p className={estilos.semana} role="separator" aria-label={`Semana de ${rotuloDaSemana(dia)}`}>
                {rotuloDaSemana(dia)}
              </p>
            ) : null}
            <section className={estilos.dia} aria-label={formatarDataLonga(dia)} data-hoje={ehHoje || undefined}>
              <h2 className={estilos.data}>
                <span className={estilos.diaDaSemana} aria-hidden="true">
                  {DIA_CURTO[diaDaSemana(dia)]}
                </span>
                <span className={estilos.numero} aria-hidden="true">
                  {Number(dia.slice(8))}
                </span>
                <span className={estilos.somenteLeitor}>{formatarDataComSemana(dia)}</span>
              </h2>

              <div className={estilos.itens}>
                {itens.length === 0 ? (
                  !diaAberto(dia, horarios) ? (
                    <p className={estilos.vazio}>Fechado</p>
                  ) : ehPassado(dia, agora) ? (
                    <p className={estilos.vazio}>Nenhum agendamento.</p>
                  ) : (
                    <button type="button" className={estilos.marcar} onClick={() => aoMarcar(dia)}>
                      Nenhum horário. Toque para marcar.
                    </button>
                  )
                ) : (
                  <>
                    {acabados.length > 0 ? (
                      <>
                        <button
                          type="button"
                          className={estilos.maisCedo}
                          aria-expanded={verMaisCedo}
                          onClick={() => setVerMaisCedo((aberto) => !aberto)}
                        >
                          Mais cedo
                          {atendidos > 0 ? ` · ${atendidos} ${atendidos === 1 ? "atendido" : "atendidos"}` : ""}
                        </button>
                        {verMaisCedo ? (
                          <ul className={estilos.cartoes} aria-label="Mais cedo">
                            {acabados.map((item) => cartao(item, dia))}
                          </ul>
                        ) : null}
                      </>
                    ) : null}
                    <ul className={estilos.cartoes}>
                      {seguintes.map((item, i) => (
                        <ItemComRegua
                          key={chave(item)}
                          regua={i === posicaoDaRegua ? horaDeAgora : undefined}
                        >
                          {cartao(item, dia)}
                        </ItemComRegua>
                      ))}
                      {posicaoDaRegua === seguintes.length ? <Regua hora={horaDeAgora} /> : null}
                    </ul>
                  </>
                )}
              </div>
            </section>
          </div>
        );
      })}

      <button type="button" className={estilos.mostrarMais} onClick={aoMostrarMais}>
        Mostrar mais 14 dias
      </button>
    </div>
  );
}

function ItemComRegua({ regua, children }: { regua?: string; children: ReactNode }) {
  return (
    <>
      {regua ? <Regua hora={regua} /> : null}
      {children}
    </>
  );
}

// A régua do agora entre os cartões de hoje, como a linha vermelha da
// grade. `li` porque mora dentro da lista de cartões.
function Regua({ hora }: { hora: string }) {
  return (
    <li className={estilos.regua} role="separator" aria-label={`Agora, ${hora}`} data-testid="regua-da-lista" />
  );
}
