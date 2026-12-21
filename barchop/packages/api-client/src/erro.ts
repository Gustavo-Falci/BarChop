// O corpo de erro da API é sempre { erro, mensagem? } — garantido pelo
// tratador central em apps/api/src/plugins/erros.ts. As telas ramificam
// no `codigo`, nunca no status solto: 409 pode ser telefone repetido
// (`conflito`) ou horário tomado (`horario_ocupado`), e a reação certa
// é diferente.
export class ErroDaApi extends Error {
  readonly status: number;
  readonly codigo: string;
  readonly mensagem: string;
  // O corpo inteiro da resposta de erro: algumas rotas mandam mais que o
  // código (o login com Google manda o e-mail e se a confirmação pede a
  // senha). Vazio quando o corpo não é JSON.
  readonly dados: Record<string, unknown>;

  constructor(status: number, codigo: string, mensagem: string, dados: Record<string, unknown> = {}) {
    super(mensagem || codigo);
    this.name = "ErroDaApi";
    this.status = status;
    this.codigo = codigo;
    this.mensagem = mensagem;
    this.dados = dados;
  }
}
