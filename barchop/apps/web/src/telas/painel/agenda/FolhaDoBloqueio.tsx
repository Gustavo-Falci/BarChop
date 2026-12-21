"use client";

import { useState } from "react";
import type { ErroDaApi } from "@barchop/api-client";
import type { BloqueioSerializado } from "@barchop/types";
import { Aviso } from "../../../componentes/Aviso";
import { Folha } from "../../../componentes/Folha";
import { formatarPeriodo } from "../../../formato/datas";
import { useApiDoPainel } from "../../../painel/ProvedorDoPainel";
import estilos from "./FolhaDoBloqueio.module.css";

const DIA_MS = 24 * 60 * 60 * 1000;

// Quantos dias o período cobre, as duas pontas contadas.
export function diasDoBloqueio(bloqueio: BloqueioSerializado): number {
  const inicio = Date.parse(`${bloqueio.dataInicio}T00:00:00Z`);
  const fim = Date.parse(`${bloqueio.dataFim}T00:00:00Z`);
  return Math.round((fim - inicio) / DIA_MS) + 1;
}

function horasDo(bloqueio: BloqueioSerializado): string {
  return bloqueio.horaInicio && bloqueio.horaFim ? `${bloqueio.horaInicio} às ${bloqueio.horaFim}` : "dia inteiro";
}

// O que o aviso verde da agenda diz depois de remover.
export function textoDoRemovido(bloqueio: BloqueioSerializado): string {
  if (diasDoBloqueio(bloqueio) > 1) {
    return `Bloqueio removido. De ${formatarPeriodo(bloqueio.dataInicio, bloqueio.dataFim)} voltou pra agenda.`;
  }
  if (bloqueio.horaInicio && bloqueio.horaFim) {
    return `Bloqueio removido. Das ${bloqueio.horaInicio} às ${bloqueio.horaFim} voltou a ficar livre.`;
  }
  return `Bloqueio removido. O dia ${formatarPeriodo(bloqueio.dataInicio, bloqueio.dataFim)} voltou pra agenda.`;
}

// Tocar num bloqueio da agenda (tirar um bloqueio pela agenda, canvas
// Blq-, aprovado em 21/12): o que é, quando e de quem, e o Remover. A
// folha já é a confirmação. Bloqueio de vários dias sai inteiro (a API
// apaga o período), e a folha avisa antes. Quem pode remover é a API: o
// profissional só recebe os próprios bloqueios.
export function FolhaDoBloqueio({
  bloqueio,
  nomeDeQuem,
  aoRemover,
  aoFechar,
}: {
  bloqueio: BloqueioSerializado;
  nomeDeQuem?: string;
  aoRemover: (bloqueio: BloqueioSerializado) => void;
  aoFechar: () => void;
}) {
  const api = useApiDoPainel();
  const [removendo, setRemovendo] = useState(false);
  const [erro, setErro] = useState<string | undefined>();
  const dias = diasDoBloqueio(bloqueio);
  const periodo = formatarPeriodo(bloqueio.dataInicio, bloqueio.dataFim);

  async function remover(fechar: () => void) {
    setErro(undefined);
    setRemovendo(true);
    try {
      await api.barbeiro.apagarBloqueio(bloqueio.id);
      aoRemover(bloqueio);
      fechar();
    } catch (causa) {
      setErro((causa as ErroDaApi).mensagem || "Não foi possível remover agora.");
      setRemovendo(false);
    }
  }

  return (
    <Folha titulo={bloqueio.motivo ?? "Bloqueado"} apoio="Bloqueio" aoFechar={aoFechar}>
      {(fechar) => (
        <>
          <dl className={estilos.dados}>
            <div className={estilos.linha}>
              <dt>Quando</dt>
              <dd>
                {periodo} · {horasDo(bloqueio)}
              </dd>
            </div>
            {nomeDeQuem ? (
              <div className={estilos.linha}>
                <dt>Quem</dt>
                <dd>{nomeDeQuem}</dd>
              </div>
            ) : null}
          </dl>
          {dias > 1 ? (
            <Aviso tom="atencao">
              Remover tira os {dias} dias, de {periodo}, não só o dia que você abriu.
            </Aviso>
          ) : null}
          <p className={estilos.consequencia}>
            {dias > 1
              ? "Os dias voltam pra agenda e o agendamento online volta a oferecer horários neles."
              : "O horário volta a ficar livre na agenda e no agendamento online."}
          </p>
          {erro ? <Aviso>{erro}</Aviso> : null}
          <div className={estilos.acoes}>
            <button type="button" className={estilos.voltar} onClick={fechar}>
              Voltar
            </button>
            <button
              type="button"
              className={estilos.remover}
              disabled={removendo}
              onClick={() => void remover(fechar)}
            >
              {removendo ? "Removendo…" : dias > 1 ? `Remover os ${dias} dias` : "Remover bloqueio"}
            </button>
          </div>
        </>
      )}
    </Folha>
  );
}
