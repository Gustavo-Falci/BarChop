// O Prisma 8 dá toda relação incluída como anulável, mesmo a de chave
// obrigatória. Aqui ela existe por força da chave estrangeira: vir vazia
// é defeito nosso, e por isso lança em vez de virar um 404 ou um zero.
export function obrigatoria<T>(relacao: T | null): T {
  if (relacao === null) throw new Error("relação obrigatória veio vazia do banco");
  return relacao;
}

// Lista (`text[]`) também vem anulável, ela e cada item; as colunas são
// NOT NULL.
export function listaDeTextos(lista: readonly (string | null)[] | null): string[] {
  return (lista ?? []).filter((item) => item !== null);
}
