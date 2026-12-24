"use client";

import { Aviso } from "../componentes/Aviso";
import { Botao } from "../componentes/Botao";
import { Campo } from "../componentes/Campo";
import { EMAIL_MAX } from "../fluxo/contaDoCliente";
import type { EntradaPorCodigo } from "../fluxo/useEntradaPorCodigo";

// Os dois formulários de entrar com o código do e-mail, iguais no popup da
// confirmação e na página de entrar. O <form> é pro Enter do teclado.
export function FormularioDoEmail({ entrada, className }: { entrada: EntradaPorCodigo; className?: string }) {
  return (
    <form
      className={className}
      noValidate
      onSubmit={(evento) => {
        evento.preventDefault();
        void entrada.pedirCodigo();
      }}
    >
      <Campo
        rotulo="E-mail"
        inputMode="email"
        autoComplete="email"
        maxLength={EMAIL_MAX}
        valor={entrada.email}
        onChange={entrada.mudarEmail}
        erro={entrada.erroEmail}
      />
      {entrada.aviso ? <Aviso>{entrada.aviso}</Aviso> : null}
      <Botao type="submit" carregando={entrada.ocupado === "enviando"}>
        Receber código
      </Botao>
    </form>
  );
}

export function FormularioDoCodigo({ entrada, className }: { entrada: EntradaPorCodigo; className?: string }) {
  return (
    <form
      className={className}
      noValidate
      onSubmit={(evento) => {
        evento.preventDefault();
        void entrada.entrar();
      }}
    >
      {/* `one-time-code` faz o teclado do celular sugerir o código que
          acabou de chegar; `numeric` abre o teclado de números. */}
      <Campo
        rotulo="Código do e-mail"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        valor={entrada.codigo}
        onChange={entrada.mudarCodigo}
        erro={entrada.erroCodigo}
      />
      {entrada.aviso ? <Aviso>{entrada.aviso}</Aviso> : null}
      {entrada.reenviado ? <Aviso tom="sucesso">Mandamos outro código.</Aviso> : null}
      <Botao type="submit" carregando={entrada.ocupado === "enviando"}>
        Entrar
      </Botao>
    </form>
  );
}
