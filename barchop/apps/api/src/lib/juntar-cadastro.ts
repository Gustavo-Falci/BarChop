import { type Cliente, type Prisma, prisma } from "@barchop/database";
import { normalizarEmail } from "@barchop/formato";
import type { App } from "../tipos";
import { lerTokenDaConta } from "./conta-do-agendamento";
import { ErroDeNegocio } from "./erro-negocio";
import { assinarProvaDoEmail } from "./prova-do-email";
import { recebeSms } from "./sms";

// Quem provou o e-mail (pelo código ou pelo Google) deu um telefone que
// talvez já tenha cadastro. O que acontece com ele é decidido aqui, igual
// pros dois caminhos.

// O cadastro do telefone pode virar a conta de quem provou o e-mail?
// O telefone nunca é provado (o código só sai por e-mail), então juntar
// pelo número sozinho entregaria o histórico de outra pessoa a quem
// soubesse o número dela. Junta só um cadastro que é, por inteiro, de
// quem marcou pela página (06/11):
//   - sem senha e sem e-mail (ninguém entrou nele ainda);
//   - sem assinatura (plano é coisa do balcão ou de quem tem conta);
//   - com ao menos um horário — o "todos batem" de um conjunto vazio é
//     verdade à toa, e cadastro sem horário é do balcão;
//   - e uma das provas:
//     A) todos os horários marcados pela página com o e-mail provado;
//     B) o token da criação do agendamento, e o cadastro nasceu nele
//        (é o único horário).
// O painel remarcando grava origem "barbeiro" e derruba a A: na dúvida,
// a barbearia junta.
async function podeJuntar(
  tx: Prisma.TransactionClient,
  clienteId: string,
  email: string,
  agendamentoDoToken: string | null
): Promise<boolean> {
  const cadastro = await tx.cliente.findUnique({
    where: { id: clienteId },
    select: {
      senhaHash: true,
      email: true,
      _count: { select: { assinaturas: true } },
      agendamentos: { select: { id: true, origem: true, emailLembrete: true } },
    },
  });
  if (!cadastro || cadastro.senhaHash || cadastro.email || cadastro._count.assinaturas > 0) {
    return false;
  }
  const { agendamentos } = cadastro;
  if (agendamentos.length === 0) return false;

  const provaDoEmail = agendamentos.every(
    (a) => a.origem === "cliente" && normalizarEmail(a.emailLembrete) === email
  );
  const provaDoToken =
    agendamentoDoToken !== null &&
    agendamentos.length === 1 &&
    agendamentos[0].id === agendamentoDoToken &&
    agendamentos[0].origem === "cliente";
  return provaDoEmail || provaDoToken;
}

// Por que o cadastro do telefone não pode ser juntado nem com o número
// provado, ou null se pode (ADR-0014). Com senha, já é a conta de
// alguém: entra-se nela, nunca se sobrescreve. Com outro e-mail, foi a
// barbearia que o pôs lá, e é ela quem troca.
export function recusaDeJuntar(cadastro: { senhaHash: string | null; email: string | null }) {
  if (cadastro.senhaHash) {
    return new ErroDeNegocio(
      "Esse telefone já tem conta nesta barbearia. Entre com o e-mail dela.",
      "telefone_com_conta"
    );
  }
  return cadastro.email ? telefoneJaCadastrado() : null;
}

function telefoneJaCadastrado() {
  return new ErroDeNegocio(
    "este telefone já tem cadastro na barbearia; peça pra incluírem seu e-mail nele",
    "telefone_ja_cadastrado"
  );
}

type Desfecho =
  | { tipo: "livre" }
  | { tipo: "juntado"; cliente: Cliente }
  // O número tem cadastro, e um SMS prova que é da pessoa (ADR-0014).
  | { tipo: "confirmar"; prova: string };

export async function tratarTelefone(
  app: App,
  quem: {
    barbeariaId: string;
    telefone: string;
    email: string;
    googleSub?: string;
    semSenha?: boolean;
    tokenDaConta?: string;
    // Só é chamado quando há o que juntar.
    gerarHash: () => Promise<string>;
  }
): Promise<Desfecho> {
  const { barbeariaId, telefone, email, googleSub, semSenha } = quem;
  const outro = await prisma.cliente.findUnique({
    where: { barbeariaId_telefone: { barbeariaId, telefone } },
    select: { id: true, senhaHash: true, email: true },
  });
  if (!outro) return { tipo: "livre" };

  const agendamentoDoToken = lerTokenDaConta(app, quem.tokenDaConta);
  // O hash antes: é lento de propósito, e não deve segurar a transação
  // aberta.
  const senhaHash = await quem.gerarHash();
  // A conferência e a gravação na mesma transação: um horário que entre
  // no meio não escapa da conferência.
  const juntado = await prisma.$transaction(async (tx) => {
    if (!(await podeJuntar(tx, outro.id, email, agendamentoDoToken))) return null;
    // O nome do cadastro fica, como em todo cadastro que já existe; o
    // carimbo segue a regra da troca de senha. O predicado decide a
    // corrida: conta que nasceu no meio nunca é sobrescrita.
    const { count } = await tx.cliente.updateMany({
      where: { id: outro.id, senhaHash: null, email: null },
      data: { email, senhaHash, senhaAlteradaEm: new Date(), ...(googleSub ? { googleSub } : {}) },
    });
    return count === 1 ? tx.cliente.findUniqueOrThrow({ where: { id: outro.id } }) : null;
  });
  if (juntado) return { tipo: "juntado", cliente: juntado };

  // Com o SMS ligado, dá pra provar o número em vez de pedir à barbearia.
  // Desligado, a recusa é uma só: dizer por que não juntou ensinaria a
  // contornar.
  if (!app.sms) throw telefoneJaCadastrado();
  const recusa = recusaDeJuntar(outro);
  if (recusa) throw recusa;
  if (!recebeSms(telefone)) throw telefoneJaCadastrado();
  return {
    tipo: "confirmar",
    prova: assinarProvaDoEmail(app, {
      barbeariaId,
      email,
      telefone,
      ...(googleSub ? { googleSub } : {}),
      ...(semSenha ? { semSenha } : {}),
    }),
  };
}
