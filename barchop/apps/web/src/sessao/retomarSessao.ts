import { criarApiClient, ErroDaApi } from "@barchop/api-client";
import { EVENTO_DE_SESSAO, nuncaSoubeDaSessao, sessaoDoCliente } from "./armazenamento";
import { ENDERECO_DA_API } from "./cliente-da-api";

// O Safari apaga o localStorage de um site depois de 7 dias de uso sem
// visita (https://webkit.org/tracking-prevention/), e a marca de sessão
// vai junto. O cookie da API fica: vale 90 dias. Sem marca nenhuma, uma
// pergunta à API decide, e a resposta vira marca: quem nunca entrou é
// perguntado uma vez só, e quem saiu nunca volta por aqui.
const LIMITE_MS = 4000;
const emCurso = new Set<string>();

export function retomandoSessao(slug: string): boolean {
  return emCurso.has(slug);
}

export async function retomarSessaoDoCliente(
  slug: string,
  fetchInjetado?: typeof globalThis.fetch
): Promise<void> {
  if (emCurso.has(slug) || !nuncaSoubeDaSessao(slug)) return;
  emCurso.add(slug);

  // Um client só dela, sem `aoExpirarSessao`: a pessoa pode entrar
  // enquanto a pergunta corre, e o 401 atrasado apagaria a marca nova.
  const { cliente } = criarApiClient({
    baseUrl: ENDERECO_DA_API,
    sessaoPorCookie: true,
    barbeariaDaSessao: slug,
    fetch: fetchInjetado,
  });
  const pergunta = cliente.meuCadastro().then(
    () => true,
    // Rede ou API fora não dizem nada: pergunta de novo na próxima.
    (causa) => (causa instanceof ErroDaApi && causa.status === 401 ? false : null)
  );
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<null>((resolver) => {
    relogio = setTimeout(() => resolver(null), LIMITE_MS);
  });
  const tem = await Promise.race([pergunta, limite]);
  clearTimeout(relogio);

  emCurso.delete(slug);
  if (tem !== null && nuncaSoubeDaSessao(slug)) {
    if (tem) sessaoDoCliente(slug).gravar("");
    else sessaoDoCliente(slug).limpar();
  } else {
    window.dispatchEvent(new Event(EVENTO_DE_SESSAO));
  }
}
