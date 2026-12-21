"use client";

import { Folha } from "../../../componentes/Folha";
import { formatarDataLonga } from "../../../formato/datas";
import { nomeDoBloqueioDoDia, type BloqueioDoDia } from "../../../painel/grade";
import estilos from "./FolhaDosBloqueiosDoDia.module.css";

// Os bloqueios de um dia que não couberam no cabeçalho (bloqueio na
// equipe toda, canvas Blq-SemanaTodos e Blq-3Dias-Todos, aprovado em
// 21/12). Cada um abre a folha do bloqueio, que é onde se remove.
export function FolhaDosBloqueiosDoDia({
  data,
  bloqueios,
  aoEscolher,
  aoFechar,
}: {
  data: string;
  bloqueios: BloqueioDoDia[];
  aoEscolher: (id: string) => void;
  aoFechar: () => void;
}) {
  return (
    <Folha titulo={`Bloqueios de ${formatarDataLonga(data)}`} aoFechar={aoFechar}>
      {(fechar) => (
        <ul className={estilos.lista}>
          {bloqueios.map((bloqueio) => (
            <li key={bloqueio.id}>
              <button
                type="button"
                className={estilos.item}
                aria-haspopup="dialog"
                aria-label={nomeDoBloqueioDoDia(bloqueio)}
                onClick={() => {
                  fechar();
                  aoEscolher(bloqueio.id);
                }}
              >
                <svg
                  className={estilos.icone}
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
                <span className={estilos.texto}>
                  <span className={estilos.motivo}>{bloqueio.motivo}</span>
                  <span className={estilos.apoio}>
                    {bloqueio.quem ? `${bloqueio.quem} · ` : ""}
                    {bloqueio.quando}
                  </span>
                </span>
                <svg
                  className={estilos.icone}
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Folha>
  );
}
