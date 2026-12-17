"use client";

import { AvisoDeCookies } from "../../../../src/site/AvisoDeCookies";
import { ProvedorDoPainel } from "../../../../src/painel/ProvedorDoPainel";
import { CadastroDoDono } from "../../../../src/telas/painel/CadastroDoDono";

// Fora do subgrupo (guardado), como o /painel/entrar: quem chega aqui
// ainda não tem sessão, e a guarda o mandaria pro login.
// O aviso de cookies (Google Ads, 12/2026) também mora aqui: o cadastro
// concluído é a conversão, e quem chega pelo anúncio pode cair direto
// nesta página, sem passar pelo site.
export default function Pagina() {
  return (
    <ProvedorDoPainel>
      <CadastroDoDono />
      <AvisoDeCookies />
    </ProvedorDoPainel>
  );
}
