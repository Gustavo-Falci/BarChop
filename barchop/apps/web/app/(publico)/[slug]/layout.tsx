import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ProvedorDaApi } from "../../../src/api/ProvedorDaApi";
import { BarraDaBarbearia } from "../../../src/fluxo/BarraDaBarbearia";
import { metadataDaBarbearia } from "../../../src/fluxo/metadataDaBarbearia";
import { cssDaAparencia, scriptDoModo } from "../../../src/fluxo/aparenciaDaPagina";
import { OuvinteDaPrevia } from "../../../src/fluxo/OuvinteDaPrevia";
import { RetomarSessao } from "../../../src/fluxo/RetomarSessao";
import { EntradaDaTela } from "../../../src/movimento/EntradaDaTela";
import { ID_DA_PUBLICADA } from "../../../src/fluxo/previa";
import { procurarBarbearia } from "../../../src/fluxo/slugAtual";
import { canonicalDaBarbearia, destinoDoSlugAntigo } from "../../../src/tenant/endereco";
import { ProvedorDoHost } from "../../../src/tenant/ProvedorDoHost";
import { CABECALHO_DA_BARBEARIA, CABECALHO_DO_CAMINHO } from "../../../src/tenant/rota";
import estilos from "./layout.module.css";

// No layout, e não em cada página: todas as telas do fluxo são da mesma
// barbearia, e a aba de qualquer passo deve dizer de qual. As telas são
// client components e não podem exportar metadata; o layout é server.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const cabecalhos = await headers();
  // Fora da busca à API: o canonical vale mesmo com ela fora do ar.
  const canonical = canonicalDaBarbearia({
    slug,
    caminho: cabecalhos.get(CABECALHO_DO_CAMINHO) ?? `/${slug}`,
    site: process.env.NEXT_PUBLIC_URL_DO_SITE,
  });
  const metadata = await metadataDaBarbearia(slug);
  return canonical ? { ...metadata, alternates: { canonical } } : metadata;
}

// A barra da barbearia mora aqui, e não em cada tela, pelo mesmo motivo
// do shell do painel: identidade por repetição depende de ninguém
// esquecer, e quem esquecesse publicaria mais uma tela sem dizer de
// quem ela é. No layout ela também não remonta a cada passo do
// agendamento — o App Router preserva o layout entre as rotas filhas,
// então o nome é buscado uma vez por visita.
//
// Também é aqui que se resolve o host (ADR-0002): o proxy.ts diz, por
// cabeçalho, se a página veio pelo host da barbearia — aí os links das
// telas saem sem o slug — e qual caminho o navegador pediu. Slug antigo
// redireciona com 307, e não 308: o 308 fica no cache do navegador, e
// uma barbearia que voltasse ao nome anterior entraria em loop pra quem
// já tivesse visitado.
export default async function LayoutDaBarbearia({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const cabecalhos = await headers();
  const barbeariaDoHost = cabecalhos.get(CABECALHO_DA_BARBEARIA);

  // Só a barbearia que não existe (ou o nome que não pode ser uma) vira
  // 404 de verdade, no app/not-found.tsx. API sem resposta segue: a tela
  // abre e explica.
  const procurada = await procurarBarbearia(slug);
  if (procurada.tipo === "nao_existe") notFound();
  const barbearia = procurada.tipo === "achada" ? procurada : null;
  const destino =
    barbearia &&
    destinoDoSlugAntigo({
      pedido: slug,
      atual: barbearia.slug,
      caminho: cabecalhos.get(CABECALHO_DO_CAMINHO) ?? `/${slug}`,
      barbeariaDoHost,
      site: process.env.NEXT_PUBLIC_URL_DO_SITE,
    });
  if (destino) redirect(destino);

  // A Aparência publicada (marco C): a paleta num <style> e o modo num
  // <script>, antes do conteúdo — o visual certo já na primeira pintura.
  // Barbearia que nunca mexeu: os dois vazios, e nada é escrito.
  const css = barbearia ? cssDaAparencia(barbearia.aparencia) : "";
  const modo = barbearia ? scriptDoModo(barbearia.slug, barbearia.aparencia) : "";

  return (
    <ProvedorDoHost barbearia={barbeariaDoHost}>
      {css ? <style id={ID_DA_PUBLICADA} dangerouslySetInnerHTML={{ __html: css }} /> : null}
      {/* Dentro do iframe da prévia do painel (marco E), troca o visual
          pelo rascunho. Fora dele, não faz nada. */}
      <OuvinteDaPrevia />
      {modo ? <script dangerouslySetInnerHTML={{ __html: modo }} /> : null}
      <RetomarSessao />
      <ProvedorDaApi>
        {/* O wrapper só existe pra declarar as larguras do fluxo (ver o
            CSS): a barra e a coluna leem a mesma variável daqui. */}
        <div className={estilos.fluxo}>
          <BarraDaBarbearia />
          {/* A coluna sai das telas e vem pra cá: as oito declaravam a
              largura e nenhuma a margem, então o fluxo inteiro encostava
              na esquerda no desktop. Aqui ela também fica na mesma vertical
              da barra acima, em vez de os dois combinarem por acaso. */}
          <EntradaDaTela className={estilos.conteudo}>{children}</EntradaDaTela>
        </div>
      </ProvedorDaApi>
    </ProvedorDoHost>
  );
}
