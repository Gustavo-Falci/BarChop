# Login com Google no painel

Canvas aprovado em 21/12: a07a62dc, página `google` (prefixo `Ggl-`).
Decisões em `memory/login-com-google.md`.

## PR 1 — API (branch `login-com-google-api`)

- Coluna `barbeiro.google_sub VARCHAR(255) UNIQUE`, migration escrita à mão + `migrate deploy`.
- `lib/google.ts`: `VerificadorDoGoogle.conferir(credencial)` → `{ sub, email, emailVerificado, nome, dominio }` ou null.
  Real: `jose` (`createRemoteJWKSet` dos certificados do Google, `jwtVerify` com `aud` = `GOOGLE_CLIENT_ID`,
  `iss` accounts.google.com). Sem `GOOGLE_CLIENT_ID`: desligado → rotas respondem 503 `google_indisponivel`.
  Na instância (`app.google`), como o `canal`: teste usa dublê, sem rede.
- E-mail confiável pra ligar sozinho: `@gmail.com`, ou `hd` presente e igual ao domínio do e-mail (Workspace).
- Conta criada/aceita pelo Google ganha `senhaHash` de um segredo aleatório: `senhaHash` nulo continua
  significando "convite pendente" no resto do sistema.
- `POST /auth/google` `{ credencial }`:
  - comprovante inválido / e-mail não verificado → 401 `credenciais_invalidas`;
  - acha por `googleSub`; senão por e-mail;
  - nenhum → 404 `sem_conta` (com `email` e `nome`, pra tela oferecer criar);
  - inativo → 401 `credenciais_invalidas`; `googleSub` de outra conta Google → 409 `google_de_outra_conta`;
  - convite pendente → aceita (grava `googleSub` + hash aleatório, gasta códigos do convite), `aviso: "convite_aceito"`;
  - com senha e e-mail confiável → liga e entra; não confiável → 403 `confirmar_vinculo`.
- `POST /auth/google/vincular` `{ credencial, senha | codigo }`: confere a senha (mesmo custo do login) ou o código
  `senha_barbeiro` (de `POST /auth/codigo`), liga e entra. Limite por IP + por conta (chave pelo e-mail provado).
- `POST /auth/signup/google` `{ credencial, barbearia, origem? }`: e-mail com conta → mesmo caminho do entrar, com
  `aviso: "ja_tinha_conta"`; senão cria como o signup (slug reservado, `garantirSlugLivre`, convite solto, teste de 14 dias,
  `contar`), nome do Google.
- Resposta no formato do login (`token`, `barbeiro` com `papel`, `barbearia`) + `gravarSessao`.

## PR 2 — web

- `api-client`: os três métodos. Botão GIS (`NEXT_PUBLIC_GOOGLE_CLIENT_ID`; sem ele, sem botão) em Entrar, Cadastro e Convite.
- Telas: sem conta → criar com esta conta; confirmar vínculo; cadastro só com a barbearia; aviso uma vez no Hoje.
- CSP report-only: `https://accounts.google.com` em script/frame/connect/style. `Privacidade.tsx`.

## Deploy

Migration → API → web. Variáveis: `GOOGLE_CLIENT_ID` (API) e `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (web, build).
