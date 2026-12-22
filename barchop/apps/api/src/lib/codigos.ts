import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { prisma, type Prisma } from "@barchop/database";
import { chaveDosCodigos, segredoDoServidor } from "./segredos";

// O código de verificação que vai pro telefone (cliente) ou pro e-mail
// (barbeiro) e volta pra provar posse do destino — no primeiro acesso e
// na recuperação de senha.
//
// Pro cliente, primeiro acesso e esqueci a senha são a mesma coisa —
// provar o telefone e definir a senha —, então são uma finalidade só.
// O convite do membro da equipe é outra: vale mais tempo, e por isso
// não pode servir de redefinição de senha (nem o contrário). O cadastro
// do dono é outra ainda: prova o e-mail antes de a conta existir.
export type Finalidade =
  | "senha_cliente"
  | "senha_barbeiro"
  | "convite_profissional"
  | "cadastro_dono"
  // O SMS que junta um cadastro à conta (ADR-0014). Própria: como
  // "senha_cliente", o código do SMS definiria senha só com o número.
  | "juntar_cadastro";

export interface AlvoDoCodigo {
  finalidade: Finalidade;
  // Já normalizado (telefone ou e-mail): é o mesmo valor que a busca usa,
  // senão "(11) 99999-8888" e "11999998888" seriam dois alvos.
  destino: string;
  // Nulo no barbeiro, cujo e-mail é único na plataforma.
  barbeariaId: string | null;
}

export const VALIDADE_DO_CODIGO_MS = 10 * 60 * 1000;

// O convite espera o convidado abrir o e-mail — o dono convida na
// segunda, o profissional olha no fim de semana. Continua seguro pelo
// mesmo teto de tentativas, e só o dono emite um novo.
export const VALIDADE_DO_CONVITE_MS = 7 * 24 * 60 * 60 * 1000;

function validade(finalidade: Finalidade): number {
  return finalidade === "convite_profissional" ? VALIDADE_DO_CONVITE_MS : VALIDADE_DO_CODIGO_MS;
}

// Seis dígitos são um milhão de combinações: com 5 tentativas por código
// e um código novo custando um envio (que tem limite próprio por
// destino), adivinhar deixa de ser viável.
export const MAX_TENTATIVAS = 5;

// HMAC com o segredo do servidor, e não scrypt como a senha: o código
// vive dez minutos e tem só um milhão de valores, então o que protege é
// o segredo — sem ele, o hash vazado num backup não se testa offline. E
// é rápido, o que importa numa rota que qualquer um chama.
//
// A chave é derivada do segredo com rótulo próprio (lib/segredos.ts), e
// não o JWT_SECRET cru: a chave que assina os tokens não faz mais nada.
function hashDoCodigo(codigo: string): string {
  return createHmac("sha256", chaveDosCodigos()).update(codigo).digest("hex");
}

// Até 15/11 o HMAC era feito com o próprio JWT_SECRET. Os códigos que
// estavam no ar na troca — o convite da equipe vive 7 dias — foram
// gravados assim e continuam valendo. Nada novo é gravado com ela:
// passada uma semana do deploy, este ramo não tem mais o que conferir e
// pode sair.
function hashDoCodigoComAChaveAntiga(codigo: string): string {
  return createHmac("sha256", segredoDoServidor()).update(codigo).digest("hex");
}

function iguais(calculadoEmHex: string, guardado: Buffer): boolean {
  const calculado = Buffer.from(calculadoEmHex, "hex");
  return calculado.length === guardado.length && timingSafeEqual(calculado, guardado);
}

function confere(codigo: string, hash: string): boolean {
  const guardado = Buffer.from(hash, "hex");
  // As duas comparações sempre, sem atalho: o tempo não diz com qual
  // chave o código foi gravado.
  const comANova = iguais(hashDoCodigo(codigo), guardado);
  const comAAntiga = iguais(hashDoCodigoComAChaveAntiga(codigo), guardado);
  return comANova || comAAntiga;
}

function ondeEstaOAlvo(alvo: AlvoDoCodigo) {
  return {
    finalidade: alvo.finalidade,
    destino: alvo.destino,
    barbeariaId: alvo.barbeariaId,
  };
}

// Gera, guarda o hash e devolve o código em texto — que só existe na
// memória até o canal de mensagem o entregar.
//
// Invalida os anteriores do mesmo alvo: senão cada reenvio somaria mais
// um código válido no ar, e mais MAX_TENTATIVAS chances pra quem chuta.
export async function emitirCodigo(
  alvo: AlvoDoCodigo,
  agora: Date = new Date()
): Promise<string> {
  const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0");

  await prisma.$transaction([
    prisma.codigoVerificacao.updateMany({
      where: { ...ondeEstaOAlvo(alvo), usadoEm: null },
      data: { usadoEm: agora },
    }),
    prisma.codigoVerificacao.create({
      data: {
        ...ondeEstaOAlvo(alvo),
        codigoHash: hashDoCodigo(codigo),
        expiraEm: new Date(agora.getTime() + validade(alvo.finalidade)),
      },
    }),
  ]);

  return codigo;
}

// true uma vez só por código. Errar gasta tentativa; vencido, esgotado
// ou já usado é sempre false — quem chama não precisa (e não deve)
// distinguir os casos pra quem está do outro lado.
//
// `db` deixa consumir dentro da transação de quem cria algo com o
// código (o signup): se a criação falha, o código volta a valer. Quem
// passa a transação NÃO pode lançar quando o código não confere — o
// rollback desfaria a tentativa gasta, e o código se chutaria sem fim.
export async function consumirCodigo(
  alvo: AlvoDoCodigo,
  codigo: string,
  agora: Date = new Date(),
  db: Prisma.TransactionClient = prisma
): Promise<boolean> {
  const ativo = await db.codigoVerificacao.findFirst({
    where: {
      ...ondeEstaOAlvo(alvo),
      usadoEm: null,
      expiraEm: { gt: agora },
      tentativas: { lt: MAX_TENTATIVAS },
    },
    orderBy: { criadoEm: "desc" },
  });
  if (!ativo) return false;

  // A tentativa é gasta ANTES de comparar, com o teto no predicado do
  // próprio update. Comparar primeiro e gastar depois deixava uma rajada
  // de pedidos simultâneos ler a mesma contagem e comparar todos: o teto
  // de 5 virava o tamanho da rajada (auditoria de 15/11, SEC-018). Aqui
  // só MAX_TENTATIVAS updates encontram a linha abaixo do teto, e quem
  // não reservou não compara. O acerto também gasta a dele, o que não
  // muda nada: o código acertado deixa de valer logo abaixo.
  const reservada = await db.codigoVerificacao.updateMany({
    where: { id: ativo.id, usadoEm: null, tentativas: { lt: MAX_TENTATIVAS } },
    data: { tentativas: { increment: 1 } },
  });
  if (reservada.count !== 1) return false;

  if (!confere(codigo, ativo.codigoHash)) return false;

  // Marcar usado com `usadoEm: null` no predicado é o que decide a
  // corrida entre dois consumos do mesmo código: só um update encontra a
  // linha ainda livre.
  const marcado = await db.codigoVerificacao.updateMany({
    where: { id: ativo.id, usadoEm: null },
    data: { usadoEm: agora },
  });
  return marcado.count === 1;
}

// A faxina diária (lib/faxina.ts): código usado ou vencido há mais de um
// dia não serve pra mais nada, e a linha guarda o e-mail ou o telefone
// de quem pediu — inclusive de quem só digitou um endereço e nunca virou
// cliente (auditoria de 15/11, SEC-009). O dia de folga é a janela em
// que a linha ainda ajuda a apurar um abuso.
const FOLGA_DOS_CODIGOS_MS = 24 * 60 * 60 * 1000;

export async function apagarCodigosVelhos(agora: Date = new Date()): Promise<number> {
  const corte = new Date(agora.getTime() - FOLGA_DOS_CODIGOS_MS);
  const { count } = await prisma.codigoVerificacao.deleteMany({
    where: { OR: [{ usadoEm: { lt: corte } }, { expiraEm: { lt: corte } }] },
  });
  return count;
}
