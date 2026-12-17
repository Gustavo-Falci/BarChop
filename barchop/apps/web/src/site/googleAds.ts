// A tag do Google Ads (12/2026). Carrega só depois do aceite no aviso de
// cookies (AvisoDeCookies), e só no site e no /painel/cadastro: nunca nas
// páginas das barbearias nem no painel de quem já entrou. O cadastro
// concluído é a conversão da campanha.
//
// O ID da conta e o rótulo da conversão não são segredo: aparecem no
// código-fonte de qualquer página com a tag.

export const ID_DO_GOOGLE_ADS = "AW-18620096782";

// A ação de conversão "Cadastro concluído" do Google Ads (Metas →
// Conversões → a ação → snippet de evento), principal na meta
// Assinatura. A "Assinatura (Envio de formulário ...)", que o Google
// criou sozinho, ficou secundária: contava os dois envios do cadastro
// (dados e código), até com erro.
export const ROTULO_DO_CADASTRO = "Hf2MCIy-xM4dEI7C4K5F";

type Gtag = (...args: unknown[]) => void;
type JanelaComTag = Window & { dataLayer?: unknown[]; gtag?: Gtag };

// Fora da produção (desenvolvimento, testes de tela) a tag não carrega:
// cada visita local viraria visita de verdade na conta do Google Ads.
const EM_PRODUCAO = process.env.NODE_ENV === "production" && Boolean(process.env.NEXT_PUBLIC_URL_DO_SITE);

export function carregarGoogleAds({ ativo = EM_PRODUCAO }: { ativo?: boolean } = {}): void {
  if (!ativo) return;
  const janela = window as JanelaComTag;
  if (janela.gtag) return;

  // O trecho que o Google manda colar, sem o <script> em linha: a fila
  // (dataLayer) recebe os comandos até o script chegar e lê-los.
  janela.dataLayer = janela.dataLayer ?? [];
  janela.gtag = function gtag() {
    // A tag lê o objeto `arguments`, não um array: é assim que ela
    // reconhece um comando na fila.
    // eslint-disable-next-line prefer-rest-params
    janela.dataLayer?.push(arguments);
  };
  janela.gtag("js", new Date());
  janela.gtag("config", ID_DO_GOOGLE_ADS);

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${ID_DO_GOOGLE_ADS}`;
  document.head.appendChild(script);
}

/** A barbearia foi criada: conta a conversão, se a tag estiver carregada (houve aceite). */
export function registrarCadastroNoGoogleAds({ rotulo = ROTULO_DO_CADASTRO }: { rotulo?: string } = {}): void {
  const { gtag } = window as JanelaComTag;
  if (!gtag || !rotulo) return;
  gtag("event", "conversion", { send_to: `${ID_DO_GOOGLE_ADS}/${rotulo}` });
}
