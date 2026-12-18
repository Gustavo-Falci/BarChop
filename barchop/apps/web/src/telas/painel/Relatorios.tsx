"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { periodoDoAtalho, periodoValido, type AtalhoDoPeriodo } from "@barchop/formato";
import type { AtendimentosDoPeriodo, ClientesDoPeriodo, DiaDoHistorico, FaturamentoDoPeriodo } from "@barchop/types";
import { Aviso } from "../../componentes/Aviso";
import { CabecalhoDaPagina } from "../../componentes/CabecalhoDaPagina";
import { Carregando } from "../../componentes/Carregando";
import { useRequisicao } from "../../api/useRequisicao";
import { formatarDataComSemana, formatarDataLonga, formatarPeriodo, hojeIso } from "../../formato/datas";
import { ROTULO_DA_FORMA, fraseDoRepasse, fraseDoSaldo, reais } from "../../painel/caixa";
import { IconeZap } from "../../painel/IconeZap";
import { useApiDoPainel } from "../../painel/ProvedorDoPainel";
import { usePainel } from "../../painel/SessaoDoPainel";
import { useAgora } from "../../painel/useAgora";
import { linkDoZap } from "../../painel/whatsapp";
import estilos from "./Relatorios.module.css";

// Os Relatórios (PRD relatorios): o período fica na URL (`?de=&ate=`,
// padrão este mês). Duas faixas, cada uma lado a lado: o faturamento e o
// histórico do caixa (marco 1, plano relatorios-dinheiro); os
// atendimentos e faltas e os clientes (marco 2, plano
// relatorios-agenda-e-clientes). Só leitura: as contas são da API.

const ATALHOS: { atalho: AtalhoDoPeriodo; rotulo: string }[] = [
  { atalho: "hoje", rotulo: "Hoje" },
  { atalho: "semana", rotulo: "Esta semana" },
  { atalho: "mes", rotulo: "Este mês" },
  { atalho: "mesPassado", rotulo: "Mês passado" },
];

const PERIODO_INVALIDO = "Período inválido: o fim vem depois do começo, em até 366 dias.";

function urlDoPeriodo(de: string, ate: string): string {
  return `/painel/relatorios?de=${de}&ate=${ate}`;
}

function maiuscula(texto: string) {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function horaDoFechamento(instante: string): string {
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(instante));
}

function quantos(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

const PORCENTO = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 0 });

function taxa(valor: number | null): string {
  return valor === null ? "—" : PORCENTO.format(valor);
}

// `agora` por parâmetro, como o Caixa: o "hoje" do teste não depende do
// relógio de quem roda.
export function Relatorios({ agora: agoraFixo }: { agora?: Date }) {
  const agora = useAgora(agoraFixo);
  const query = useSearchParams();
  const api = useApiDoPainel();
  const { perfil } = usePainel();
  const dono = perfil.papel === "dono";

  const hoje = hojeIso(agora);
  const doMes = periodoDoAtalho("mes", hoje);
  const de = query.get("de") ?? doMes.de;
  const ate = query.get("ate") ?? doMes.ate;

  const faturamento = useRequisicao(() => api.barbeiro.faturamento(de, ate), [de, ate]);
  const historico = useRequisicao(() => api.barbeiro.historicoDoCaixa(de, ate), [de, ate]);
  const atendimentos = useRequisicao(() => api.barbeiro.atendimentos(de, ate), [de, ate]);
  const clientes = useRequisicao(() => api.barbeiro.clientesDoPeriodo(de, ate), [de, ate]);
  const erro = faturamento.erro ?? historico.erro ?? atendimentos.erro ?? clientes.erro;

  if (erro?.codigo === "recurso_do_plano") {
    return (
      <div className={estilos.pagina}>
        <CabecalhoDaPagina titulo="Relatórios" />
        <div className={estilos.convite}>
          <p>
            Os relatórios são dos planos Essencial e Completo: veja quanto entrou no mês, de quem, e como fechou cada
            dia do caixa.
          </p>
          {dono ? (
            <Link className={estilos.principal} href="/painel/faturas">
              Ver os planos
            </Link>
          ) : null}
        </div>
      </div>
    );
  }

  if (erro?.codigo === "sem_permissao") {
    return (
      <div className={estilos.pagina}>
        <CabecalhoDaPagina titulo="Relatórios" />
        <p className={estilos.vazio}>Os relatórios são do dono e dos profissionais.</p>
      </div>
    );
  }

  return (
    <div className={estilos.pagina}>
      <CabecalhoDaPagina titulo="Relatórios" apoio={maiuscula(formatarPeriodo(de, ate))} />

      <div className={estilos.periodo}>
        <nav className={estilos.atalhos} aria-label="Período">
          {ATALHOS.map(({ atalho, rotulo }) => {
            const alvo = periodoDoAtalho(atalho, hoje);
            const atual = alvo.de === de && alvo.ate === ate;
            return (
              <Link
                key={atalho}
                className={estilos.atalho}
                href={urlDoPeriodo(alvo.de, alvo.ate)}
                aria-current={atual ? "true" : undefined}
              >
                {rotulo}
              </Link>
            );
          })}
        </nav>
        {/* A chave refaz os campos quando o período muda por um atalho. */}
        <EscolherPeriodo key={`${de}:${ate}`} de={de} ate={ate} />
      </div>

      {erro ? <Aviso>{erro.mensagem || "Não foi possível carregar os relatórios."}</Aviso> : null}
      {erro ? null : !faturamento.dados || !historico.dados || !atendimentos.dados || !clientes.dados ? (
        <Carregando />
      ) : (
        <>
          <div className={estilos.corpo}>
            <SecaoDoFaturamento faturamento={faturamento.dados} />
            <SecaoDoHistorico dias={historico.dados.dias} dono={dono} />
          </div>
          <div className={`${estilos.corpo} ${estilos.faixa}`}>
            <SecaoDosAtendimentos atendimentos={atendimentos.dados} />
            <SecaoDosClientes clientes={clientes.dados} hoje={hoje} />
          </div>
        </>
      )}
    </div>
  );
}

function EscolherPeriodo({ de, ate }: { de: string; ate: string }) {
  const router = useRouter();
  const [aviso, setAviso] = useState<string | undefined>();

  function ver(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const campos = new FormData(evento.currentTarget);
    const novoDe = String(campos.get("de") ?? "");
    const novoAte = String(campos.get("ate") ?? "");
    if (!periodoValido(novoDe, novoAte)) {
      setAviso(PERIODO_INVALIDO);
      return;
    }
    setAviso(undefined);
    router.push(urlDoPeriodo(novoDe, novoAte));
  }

  return (
    <form className={estilos.escolher} onSubmit={ver} noValidate>
      <label className={estilos.campo}>
        <span>De</span>
        <input type="date" name="de" defaultValue={de} required />
      </label>
      <label className={estilos.campo}>
        <span>Até</span>
        <input type="date" name="ate" defaultValue={ate} required />
      </label>
      <button type="submit" className={estilos.secundaria}>
        Ver
      </button>
      {aviso ? (
        <p className={estilos.avisoDoPeriodo} role="alert">
          {aviso}
        </p>
      ) : null}
    </form>
  );
}

function SecaoDoFaturamento({ faturamento }: { faturamento: FaturamentoDoPeriodo }) {
  // A linha Online só quando entrou mensalidade pelo provedor, como no Caixa.
  const formas = faturamento.porForma.filter((f) => f.forma !== "online" || f.quantidade > 0);
  const resumo = [
    quantos(faturamento.atendimentos, "atendimento", "atendimentos"),
    faturamento.gorjetaCentavos > 0 ? `${reais(faturamento.gorjetaCentavos)} de gorjeta` : null,
    faturamento.descontoCentavos > 0 ? `${reais(faturamento.descontoCentavos)} de desconto` : null,
    faturamento.mensalidades.quantidade > 0
      ? `${quantos(faturamento.mensalidades.quantidade, "mensalidade", "mensalidades")}: ${reais(faturamento.mensalidades.valorCentavos)}`
      : null,
  ].filter(Boolean);

  return (
    <section className={estilos.grupo} aria-labelledby="relatorio-faturamento">
      <h2 id="relatorio-faturamento" className={estilos.rotulo}>
        Faturamento
      </h2>
      <div className={estilos.topoDoFaturamento}>
        <div className={estilos.destaque}>
          <p className={estilos.total}>{reais(faturamento.totalCentavos)}</p>
          <p className={estilos.detalhe}>{resumo.join(" · ")}</p>
        </div>
        <dl className={estilos.formas}>
          {formas.map((total) => (
            <div key={total.forma} className={estilos.forma} data-vazia={total.quantidade === 0 || undefined}>
              <dt>{ROTULO_DA_FORMA[total.forma]}</dt>
              <dd>{reais(total.valorCentavos)}</dd>
            </div>
          ))}
        </dl>
      </div>

      {faturamento.pessoas.length > 0 ? (
        <div className={estilos.rolagem}>
          <table className={estilos.tabela}>
            <caption className={estilos.rotulo}>Por profissional</caption>
            <thead>
              <tr>
                <th scope="col">Quem</th>
                <th scope="col">Atend.</th>
                <th scope="col">Atendeu</th>
                <th scope="col">Gorjeta</th>
                <th scope="col">Cabe</th>
              </tr>
            </thead>
            <tbody>
              {faturamento.pessoas.map((linha) => {
                const casa = linha.pessoa === null;
                return (
                  <tr key={linha.pessoa?.id ?? "casa"} data-casa={casa || undefined}>
                    <th scope="row">{linha.pessoa?.nome ?? "A casa"}</th>
                    <td>{casa ? "—" : linha.atendimentos}</td>
                    <td>{casa ? "—" : reais(linha.atendeuCentavos)}</td>
                    <td>{casa ? "—" : reais(linha.gorjetaCentavos)}</td>
                    <td className={estilos.cabe}>{reais(linha.cabeCentavos)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
      <p className={estilos.nota}>
        &ldquo;Atendeu&rdquo; é o que os clientes pagaram nos atendimentos de cada um; &ldquo;cabe&rdquo; é o que a
        divisão deu a ele, com a parte dos clientes dele e as mensalidades.
      </p>
    </section>
  );
}

function SecaoDoHistorico({ dias, dono }: { dias: DiaDoHistorico[]; dono: boolean }) {
  return (
    <section className={estilos.grupo} aria-labelledby="relatorio-historico">
      <h2 id="relatorio-historico" className={estilos.rotulo}>
        Histórico do caixa
      </h2>
      {dias.length === 0 ? (
        <p className={estilos.vazio}>Nada registrado neste período.</p>
      ) : (
        <ul className={estilos.lista}>
          {dias.map((dia) => {
            const minhaLinha = dia.acerto.pessoas[0];
            return (
              <li key={dia.data}>
                <Link className={estilos.dia} href={`/painel/caixa?data=${dia.data}`}>
                  <span className={estilos.quando}>{maiuscula(formatarDataComSemana(dia.data))}</span>
                  <span className={estilos.valor}>{reais(dia.entrouCentavos)}</span>
                  <span className={estilos.situacao} data-fechado={dia.fechamento ? true : undefined}>
                    {dia.fechamento
                      ? `Fechado por ${dia.fechamento.fechadoPor.nome} às ${horaDoFechamento(dia.fechamento.fechadoEm)}`
                      : "Aberto"}
                  </span>
                </Link>
                {dono ? (
                  dia.acerto.repasses.length > 0 ? (
                    <ul className={estilos.repasses}>
                      {dia.acerto.repasses.map((repasse) => (
                        <li key={`${repasse.de?.id ?? "casa"}-${repasse.para?.id ?? "casa"}`}>{fraseDoRepasse(repasse)}</li>
                      ))}
                    </ul>
                  ) : null
                ) : minhaLinha ? (
                  <p className={estilos.repasses}>{fraseDoSaldo(minhaLinha.saldoCentavos)}.</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function SecaoDosAtendimentos({ atendimentos }: { atendimentos: AtendimentosDoPeriodo }) {
  const contas = [
    { rotulo: "Faltas", valor: atendimentos.faltas },
    { rotulo: "Cancelados", valor: atendimentos.cancelados },
    { rotulo: "Sem marcar", valor: atendimentos.semMarcar },
  ];

  return (
    <section className={estilos.grupo} aria-labelledby="relatorio-atendimentos">
      <h2 id="relatorio-atendimentos" className={estilos.rotulo}>
        Atendimentos e faltas
      </h2>
      {atendimentos.pessoas.length === 0 ? (
        <p className={estilos.vazio}>Nenhum atendimento neste período.</p>
      ) : (
        <>
          <div className={estilos.topoDoFaturamento}>
            <div className={estilos.destaque}>
              <p className={estilos.total}>{quantos(atendimentos.atendidos, "atendido", "atendidos")}</p>
              <p className={estilos.detalhe}>{taxa(atendimentos.taxaDeFalta)} de falta</p>
            </div>
            <dl className={estilos.formas}>
              {contas.map(({ rotulo, valor }) => (
                <div key={rotulo} className={estilos.forma} data-vazia={valor === 0 || undefined}>
                  <dt>{rotulo}</dt>
                  <dd>{valor}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className={estilos.rolagem}>
            <table className={estilos.tabela}>
              <caption className={estilos.rotulo}>Por profissional</caption>
              <thead>
                <tr>
                  <th scope="col">Quem</th>
                  <th scope="col">Atend.</th>
                  <th scope="col">Faltas</th>
                  <th scope="col">Canc.</th>
                  <th scope="col">Sem marcar</th>
                  <th scope="col">Falta</th>
                </tr>
              </thead>
              <tbody>
                {atendimentos.pessoas.map((linha) => (
                  <tr key={linha.pessoa.id}>
                    <th scope="row">{linha.pessoa.nome}</th>
                    <td>{linha.atendidos}</td>
                    <td>{linha.faltas}</td>
                    <td>{linha.cancelados}</td>
                    <td data-atencao={linha.semMarcar > 0 || undefined}>{linha.semMarcar}</td>
                    <td className={estilos.cabe}>{taxa(linha.taxaDeFalta)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {atendimentos.semMarcar > 0 ? (
            <p className={estilos.nota}>
              &ldquo;Sem marcar&rdquo; é horário que já passou e ficou como confirmado: marque na agenda se foi
              atendido ou falta.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

function SecaoDosClientes({ clientes, hoje }: { clientes: ClientesDoPeriodo; hoje: string }) {
  // O ano só quando não é o de hoje: "20 de julho" ou "3 de maio de 2025".
  const quando = (data: string) =>
    data.slice(0, 4) === hoje.slice(0, 4) ? formatarDataLonga(data) : `${formatarDataLonga(data)} de ${data.slice(0, 4)}`;

  return (
    <section className={estilos.grupo} aria-labelledby="relatorio-clientes">
      <h2 id="relatorio-clientes" className={estilos.rotulo}>
        Clientes
      </h2>
      <div className={estilos.numeros}>
        <p>
          <strong>{clientes.novos}</strong>
          <span>Novos</span>
        </p>
        <p>
          <strong>{clientes.recorrentes}</strong>
          <span>Voltaram</span>
        </p>
      </div>

      <h3 id="relatorio-sumiram" className={estilos.rotulo}>
        Sumiram há mais de 30 dias
      </h3>
      {clientes.sumiram.length === 0 ? (
        <p className={estilos.vazio}>Ninguém sumiu: nenhum cliente está há mais de 30 dias sem vir.</p>
      ) : (
        <ul className={estilos.lista} aria-labelledby="relatorio-sumiram">
          {clientes.sumiram.map((cliente) => (
            <li key={cliente.id} className={estilos.sumiu}>
              <Link className={estilos.nomeDoCliente} href={`/painel/clientes/${cliente.id}`}>
                {cliente.nome}
              </Link>
              <a
                className={estilos.zap}
                href={linkDoZap(cliente.telefone)}
                target="_blank"
                rel="noreferrer"
                aria-label={`Conversar com ${cliente.nome} no WhatsApp`}
              >
                <IconeZap />
              </a>
              <span className={estilos.ultimaVisita}>
                Última visita em {quando(cliente.ultimaVisita)} · {quantos(cliente.visitas, "visita", "visitas")}
              </span>
            </li>
          ))}
        </ul>
      )}
      {clientes.maisSumiram > 0 ? (
        <p className={estilos.nota}>E mais {quantos(clientes.maisSumiram, "cliente", "clientes")}.</p>
      ) : null}
    </section>
  );
}
