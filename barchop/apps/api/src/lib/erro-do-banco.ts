import { Prisma } from "@barchop/database";

// O que o Postgres disse, lido do erro do Prisma. Dois formatos enquanto
// os dois clientes convivem (.claude/plans/prisma-8.plan.md):
//
// Prisma 8 (medido em 2026-12-28, 8.0.1): SqlQueryError, com `sqlState` e
// `constraint` no próprio erro. "Não achei" é um Error de código
// RUNTIME.NO_ROWS, só no `firstOrThrow` — `updateFirst` e `deleteFirst`
// devolvem null, sem lançar.
//
// Prisma 7 (medido em 2026-11-25, 7.10.1): PrismaClientKnownRequestError
// com o original em `meta.driverAdapterError.cause`:
//
//   22P02 (uuid torto)    → P2007
//   23505 (unique)        → P2002, com `constraint.index`
//   40P01 (impasse)       → P2034
//   23P01 (EXCLUDE) e o resto → P2039 (P2010 no $queryRaw)
//
// Daí ler o SQLSTATE e não o código P: ele é do Postgres e não muda com a
// versão do Prisma.
interface CausaNoSete {
  originalCode?: unknown;
  originalMessage?: unknown;
  constraint?: { index?: unknown; fields?: unknown };
}

interface ErroNoOito extends Error {
  sqlState?: unknown;
  constraint?: unknown;
}

function causaNoSete(erro: unknown): CausaNoSete | undefined {
  if (!(erro instanceof Prisma.PrismaClientKnownRequestError)) return undefined;
  const adapter = (erro.meta as { driverAdapterError?: { cause?: unknown } } | undefined)
    ?.driverAdapterError;
  const c = adapter?.cause;
  return c && typeof c === "object" ? (c as CausaNoSete) : undefined;
}

function erroNoOito(erro: unknown): ErroNoOito | undefined {
  return erro instanceof Error && erro.name === "SqlQueryError" ? erro : undefined;
}

// O código de cinco caracteres do Postgres (23P01, 40P01...).
export function sqlstate(erro: unknown): string | undefined {
  const codigo = erroNoOito(erro)?.sqlState ?? causaNoSete(erro)?.originalCode;
  return typeof codigo === "string" ? codigo : undefined;
}

// Se o erro é desta EXCLUDE ou CHECK. No 7 o nome dela só vem na mensagem
// crua do Postgres, que nunca sai numa resposta: traz valores da linha de
// outra pessoa.
export function violou(erro: unknown, restricao: string): boolean {
  const oito = erroNoOito(erro);
  if (oito) return oito.constraint === restricao;
  const mensagem = causaNoSete(erro)?.originalMessage;
  return typeof mensagem === "string" && mensagem.includes(restricao);
}

// Violação de unique (slug, e-mail, telefone do cliente).
export function ehUnicaViolada(erro: unknown): boolean {
  if (sqlstate(erro) === "23505") return true;
  return erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002";
}

// O `...OrThrow` (e, no 7, também o update e o delete) não achou a linha.
export function ehNaoEncontrado(erro: unknown): boolean {
  if (erro instanceof Prisma.PrismaClientKnownRequestError) return erro.code === "P2025";
  return erro instanceof Error && (erro as { code?: unknown }).code === "RUNTIME.NO_ROWS";
}

// Valor que a coluna não aceita — na prática, um id que não é UUID.
export function ehValorTorto(erro: unknown): boolean {
  if (sqlstate(erro) === "22P02") return true;
  return (
    erro instanceof Prisma.PrismaClientKnownRequestError &&
    (erro.code === "P2007" || erro.code === "P2023")
  );
}

// Qual unique foi violada: o nome do índice, ou as colunas quando o
// Postgres não diz o nome.
export function indiceDaUnica(erro: unknown): string | undefined {
  const nome = erroNoOito(erro)?.constraint;
  if (typeof nome === "string") return nome;
  const restricao = causaNoSete(erro)?.constraint;
  if (!restricao) return undefined;
  if (typeof restricao.index === "string") return restricao.index;
  if (Array.isArray(restricao.fields)) return restricao.fields.join(", ");
  return undefined;
}
