"use client";

import { useEffect } from "react";
import { useParams } from "next/navigation";
import { retomarSessaoDoCliente } from "../sessao/retomarSessao";

// Antes das telas no layout: o efeito dela roda primeiro, e quem pergunta
// pela sessão espera a resposta em vez de mandar pro login.
export function RetomarSessao() {
  const { slug } = useParams<{ slug: string }>();
  useEffect(() => {
    void retomarSessaoDoCliente(slug);
  }, [slug]);
  return null;
}
