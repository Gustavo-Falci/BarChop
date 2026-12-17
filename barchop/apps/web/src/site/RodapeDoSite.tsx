import Link from "next/link";
import { MarcaDoBarChop } from "../componentes/MarcaDoBarChop";
import { BotaoDosCookies } from "./AvisoDeCookies";
import estilos from "./RodapeDoSite.module.css";

export function RodapeDoSite() {
  return (
    <footer className={estilos.rodape}>
      <div className={estilos.conteudo}>
        <p className={estilos.marca}>
          <MarcaDoBarChop tamanho={30} />
          BarChop
        </p>
        <p className={estilos.linha}>Agenda online para barbearias.</p>
        <nav aria-label="Links do site" className={estilos.documentos}>
          <Link href="/precos" className={estilos.link}>
            Preços
          </Link>
          <Link href="/gratis" className={estilos.link}>
            Plano grátis
          </Link>
          <Link href="/termos" className={estilos.link}>
            Termos de uso
          </Link>
          <Link href="/privacidade" className={estilos.link}>
            Privacidade
          </Link>
          <BotaoDosCookies className={`${estilos.link} ${estilos.botaoDeLink}`} />
        </nav>
      </div>
    </footer>
  );
}
