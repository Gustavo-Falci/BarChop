-- Login com Google do cliente (ADR-0015): o `sub` da conta Google,
-- ligado ao cadastro. Único por barbearia, como o telefone e o e-mail:
-- a mesma pessoa tem um cadastro em cada barbearia.
--
-- Escrita à mão, como as anteriores: aplicar com `migrate deploy`.
-- Só acrescenta uma coluna nula: a API anterior a ignora.

ALTER TABLE "cliente" ADD COLUMN "google_sub" VARCHAR(255);
CREATE UNIQUE INDEX "cliente_barbearia_id_google_sub_key" ON "cliente"("barbearia_id", "google_sub");
