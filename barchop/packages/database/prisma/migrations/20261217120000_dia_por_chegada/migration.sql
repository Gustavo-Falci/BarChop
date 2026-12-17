-- Dia por ordem de chegada (PRD ordem-de-chegada, marco 1): a barbearia
-- abre, mas o link não agenda. Na semana (todo sábado) e na data (uma
-- terça); a data vence a semana, como o resto da exceção.
--
-- Escrita à mão, como as anteriores: aplicar com `migrate deploy`.
-- Só acrescenta colunas com padrão false: a API anterior as ignora.
-- Só dia aberto e com horas pode ser por ordem de chegada — os mesmos
-- estados que os PUTs deixam gravar (fechado ganha e zera a coluna).

ALTER TABLE "horario_funcionamento" ADD COLUMN "por_chegada" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "horario_funcionamento" ADD CONSTRAINT "horario_por_chegada_aberto" CHECK (
    NOT "por_chegada"
    OR (NOT "fechado" AND "hora_abertura" IS NOT NULL AND "hora_fechamento" IS NOT NULL)
);

ALTER TABLE "excecao_horario" ADD COLUMN "por_chegada" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "excecao_horario" ADD CONSTRAINT "excecao_por_chegada_aberta" CHECK (
    NOT "por_chegada"
    OR (NOT "fechado" AND "hora_abertura" IS NOT NULL AND "hora_fechamento" IS NOT NULL)
);
