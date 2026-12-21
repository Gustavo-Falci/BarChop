# Tirar um bloqueio pela agenda

Relato do dono (21/12/2026): "quando o barbeiro coloca um bloqueio ele não
consegue mais tirar". Canvas aprovado em 21/12 (página "Agenda: tirar um
bloqueio", prefixo `Blq-`, celular e computador). As propostas da nota
laranja foram aceitas junto com o "Aprovado".

## O problema

Na Agenda, o bloqueio é só desenho: um `<span>` na grade
(`GradeDeTempo.tsx`, com `pointer-events: none`) e um `<li>` só com texto na
lista (`ListaDaAgenda.tsx`). O único "Remover" fica em Mais › Folgas. A API
já apaga (`DELETE /bloqueios/:id`): o profissional só os dele, dono e
recepção os de qualquer um. O profissional só recebe os próprios bloqueios,
então todo bloqueio que aparece na agenda dele pode ser removido.

## Decisões (canvas aprovado)

1. Bloqueio de vários dias: remover tira o período inteiro. A folha avisa
   ("Remover tira os N dias, de X a Y…") e o botão vira "Remover os N dias".
   Tirar um dia só exigiria mudar a API: fica para depois.
2. A folha já é a confirmação: sem um segundo "Tem certeza?".
3. Sem editar pela folha (remove e cria outro).
4. No computador, a mesma folha fica no meio da tela (`Folha` já faz
   isso), com Voltar e Remover.
5. Na grade, bloqueio curto: o toque vale na faixa inteira e o rótulo corta
   se não couber.
6. A pausa da jornada continua sem toque. Folgas segue com o Remover de
   hoje.

## Um PR, só web, sem mudar a API

- `painel/grade.ts`: `BloqueioPosicionado` ganha o `id`.
- `GradeDeTempo`: com `aoAbrirBloqueio`, a faixa vira `<button>` ("Bloqueio: Médico").
- `ListaDaAgenda`: com `aoAbrirBloqueio`, a linha vira `<button>` com cadeado e seta.
- `agenda/FolhaDoBloqueio.tsx` (novo): quando, quem, aviso do período,
  consequência, "Remover bloqueio" (perigo) e "Voltar". Erro da API fica na folha.
- `Agenda.tsx`: abre a folha, recarrega bloqueios e ocupação ao remover e
  mostra o aviso verde ("Bloqueio removido. …"), que some ao trocar de data ou de vista.

Testes: `grade-da-equipe` (id), `lista-da-agenda` (toque abre), `agenda`
(dia e lista: abrir, remover, período, Voltar, erro da API).

Deploy: só web.
