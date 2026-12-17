"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Botao } from "../componentes/Botao";
import {
  apagarCookiesDoGoogle,
  cookieDoConsentimento,
  lerConsentimento,
  type Consentimento,
} from "./consentimento";
import { carregarGoogleAds } from "./googleAds";
import estilos from "./AvisoDeCookies.module.css";

// O link "Cookies" do rodapé fala com o aviso por este evento: os dois
// moram em partes diferentes da página, e o rodapé é do servidor.
const EVENTO_DE_REABRIR = "barchop:cookies";

const URL_DO_SITE = process.env.NEXT_PUBLIC_URL_DO_SITE;

// O aviso de cookies (Google Ads, 12/2026), no site e no cadastro. Não
// é janela: fica no pé da tela, sem tapar a página nem prender o foco —
// quem não escolhe segue navegando, só que sem a tag. Recusar tem o
// mesmo peso de aceitar (guia de cookies da ANPD).
export function AvisoDeCookies({
  carregar = carregarGoogleAds,
  recarregar = () => window.location.reload(),
}: {
  carregar?: () => void;
  recarregar?: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  // A tag não sai da página depois de carregada: recusar depois de
  // aceitar recarrega a página, que volta sem ela.
  const tagCarregada = useRef(false);

  // A escolha é lida depois de montar: o servidor não vê o cookie da
  // página estática, e ler no render daria HTML diferente do servidor.
  useEffect(() => {
    const escolha = lerConsentimento(document.cookie);
    if (escolha === "aceito") {
      tagCarregada.current = true;
      carregar();
    } else if (!escolha) {
      setAberto(true);
    }

    const reabrir = () => setAberto(true);
    window.addEventListener(EVENTO_DE_REABRIR, reabrir);
    return () => window.removeEventListener(EVENTO_DE_REABRIR, reabrir);
  }, [carregar]);

  // Aberto, o aviso fica por cima do pé da página: a página ganha essa
  // altura embaixo, pra o fim dela (o "Continuar" do cadastro, o rodapé)
  // poder rolar pra cima do aviso em vez de ficar tapado.
  const caixa = useRef<HTMLElement>(null);
  useEffect(() => {
    const aviso = caixa.current;
    if (!aberto || !aviso) return;
    const reservar = () => {
      document.body.style.paddingBottom = `${aviso.offsetHeight + 32}px`;
    };
    reservar();
    const observador = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(reservar);
    observador?.observe(aviso);
    return () => {
      observador?.disconnect();
      document.body.style.paddingBottom = "";
    };
  }, [aberto]);

  function escolher(escolha: Consentimento) {
    document.cookie = cookieDoConsentimento(escolha, URL_DO_SITE);
    setAberto(false);
    if (escolha === "aceito" && !tagCarregada.current) {
      tagCarregada.current = true;
      carregar();
    }
    if (escolha === "recusado" && tagCarregada.current) {
      apagarCookiesDoGoogle(URL_DO_SITE);
      recarregar();
    }
  }

  if (!aberto) return null;

  return (
    <section ref={caixa} aria-label="Aviso de cookies" className={estilos.aviso}>
      <p className={estilos.texto}>
        Usamos cookies do Google Ads pra saber quais anúncios trazem barbearias ao BarChop. Eles só entram se você
        aceitar.{" "}
        <Link href="/privacidade#cookies" className={estilos.link}>
          Saiba mais
        </Link>
      </p>
      <div className={estilos.acoes}>
        <Botao type="button" variante="contorno" onClick={() => escolher("recusado")}>
          Recusar
        </Botao>
        <Botao type="button" onClick={() => escolher("aceito")}>
          Aceitar
        </Botao>
      </div>
    </section>
  );
}

/** O link "Cookies" do rodapé: reabre o aviso pra trocar a escolha. */
export function BotaoDosCookies({ className }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(EVENTO_DE_REABRIR))}>
      Cookies
    </button>
  );
}
