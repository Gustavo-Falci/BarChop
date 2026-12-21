-- Login com Google no painel (plano login-com-google): o `sub` do
-- comprovante do Google, que é o que liga a conta Google à do barbeiro.
-- Depois de ligada, a conta é achada por ele, e não pelo e-mail: o
-- e-mail de uma conta Google pode mudar, o `sub` não.
--
-- Escrita à mão, como as anteriores: aplicar com `migrate deploy`.
-- Só acrescenta uma coluna nula: a API anterior a ignora.

ALTER TABLE "barbeiro" ADD COLUMN "google_sub" VARCHAR(255);
CREATE UNIQUE INDEX "barbeiro_google_sub_key" ON "barbeiro"("google_sub");
