import { nomeParaEmail } from "./texto-de-email";
import { apenasDigitos } from "./telefone";

// O SMS que confirma o número de quem cria a conta e já tem cadastro na
// barbearia (ADR-0014). Separado do `app.canal` de propósito: o canal
// anuncia por quais meios o código de ACESSO sai, e pôr "telefone" nele
// ligaria a troca de senha só com o número, em cima de conta existente.
export interface EmissorDeSms {
  nome: string;
  // `telefone` no formato guardado, "(11) 99999-8888".
  enviar(telefone: string, texto: string): Promise<void>;
}

export interface SmsDeMemoria extends EmissorDeSms {
  enviados: { telefone: string; texto: string }[];
}

export function smsDeMemoria(): SmsDeMemoria {
  const enviados: { telefone: string; texto: string }[] = [];
  return {
    nome: "memoria",
    enviados,
    async enviar(telefone, texto) {
      enviados.push({ telefone, texto });
    },
  };
}

export interface ConfigDaComtele {
  chave: string;
  // O id da rota de códigos na conta (GET /routes). Sem padrão: a rota
  // errada é a de marketing, que atrasa ou nem entrega código.
  rota: number;
  // Injetável pros testes; em produção é o fetch global do Node.
  fetch?: typeof fetch;
}

const URL_DA_COMTELE = "https://api.comtele.com.br/messages/sms/send";
// Quem pediu está com a tela aberta esperando.
const ESPERA_MS = 10_000;

export function smsDaComtele(config: ConfigDaComtele): EmissorDeSms {
  const enviarHttp = config.fetch ?? fetch;
  return {
    nome: "comtele",
    async enviar(telefone, texto) {
      const resposta = await enviarHttp(URL_DA_COMTELE, {
        method: "POST",
        headers: { "x-api-key": config.chave, "Content-Type": "application/json" },
        body: JSON.stringify({
          // DDD e número, sem o 55.
          receivers: [apenasDigitos(telefone)],
          contactGroups: [],
          message: texto,
          route: config.rota,
        }),
        signal: AbortSignal.timeout(ESPERA_MS),
      });
      // O corpo do erro não entra na mensagem: ele pode ecoar o número ou
      // o código, e quem chama joga isto no log.
      if (!resposta.ok) throw new Error(`Comtele respondeu ${resposta.status}`);
      const corpo = (await resposta.json().catch(() => null)) as { hasError?: unknown } | null;
      // Só o `false` explícito é sucesso: a recusa pode vir com HTTP 200.
      if (corpo?.hasError !== false) throw new Error("Comtele recusou o envio");
    },
  };
}

interface Log {
  info(objeto: object, mensagem: string): void;
}

// Ausente = desligado (null), e a tela segue mandando a pessoa pedir à
// barbearia. Valor torto ou credencial faltando é erro na subida.
export function smsDoAmbiente(
  log: Log,
  env: Record<string, string | undefined> = process.env
): EmissorDeSms | null {
  const provedor = env.SMS_PROVEDOR;
  if (!provedor) return null;
  tetoDeSmsPorDia(env);
  if (provedor === "log") {
    if (env.NODE_ENV === "production") {
      throw new Error("SMS_PROVEDOR=log em produção — código no log é conta de quem lê o log.");
    }
    return {
      nome: "log",
      async enviar(telefone, texto) {
        log.info({ para: telefone, texto }, "SMS (canal de log)");
      },
    };
  }
  if (provedor === "comtele") {
    if (!env.COMTELE_CHAVE) throw new Error("SMS_PROVEDOR=comtele sem COMTELE_CHAVE");
    const rota = Number(env.COMTELE_ROTA);
    if (!Number.isInteger(rota) || rota <= 0) {
      throw new Error("SMS_PROVEDOR=comtele sem COMTELE_ROTA (o id numérico da rota)");
    }
    return smsDaComtele({ chave: env.COMTELE_CHAVE, rota });
  }
  throw new Error(`SMS_PROVEDOR desconhecido: "${provedor}"`);
}

const TETO_PADRAO = 100;

// O teto de gasto do dia, da plataforma toda.
export function tetoDeSmsPorDia(env: Record<string, string | undefined> = process.env): number {
  if (!env.SMS_TETO_POR_DIA) return TETO_PADRAO;
  const teto = Number(env.SMS_TETO_POR_DIA);
  if (!Number.isInteger(teto) || teto <= 0) {
    throw new Error("SMS_TETO_POR_DIA deve ser um número inteiro maior que zero");
  }
  return teto;
}

const TAMANHO_DO_NOME = 40;

// Um SMS só: até 160 caracteres e sem acento. Acento muda a codificação
// e corta o limite pra 70, o que dobraria o preço. O nome é texto livre
// de quem cadastrou a barbearia: passa pela mesma limpeza do e-mail.
export function textoDoCodigoPorSms(nomeDaBarbearia: string, codigo: string): string {
  const nome =
    nomeParaEmail(nomeDaBarbearia, "")
      .normalize("NFD")
      .replace(/[^\x20-\x7e]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, TAMANHO_DO_NOME)
      .trim() || "BarChop";
  return `${nome}: seu codigo e ${codigo}. Vale 10 minutos. Nao passe pra ninguem.`;
}

// Fixo não recebe SMS. No formato guardado, o celular tem 9 dígitos
// depois do DDD.
export function recebeSms(telefone: string): boolean {
  return apenasDigitos(telefone).length === 11;
}
