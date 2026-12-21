# syntax=docker/dockerfile:1
#
# Imagem do web (Next standalone, ver apps/web/next.config.js).
# Contexto: a pasta barchop/ (ver infra/compose.yaml e .dockerignore).

FROM node:26-bookworm-slim@sha256:5df79989ed685e09f0a98019db4cebfb22fb9df1a53c0161664a011f7ff6b0f1 AS build
# A mesma versão do packageManager do package.json da raiz. Pelo npm e
# não pelo corepack: o Node parou de trazer o corepack no 25.
RUN npm install -g pnpm@9.0.0
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile --filter "@barchop/web..."

# O Next embute as NEXT_PUBLIC_* no JavaScript na hora do build: elas
# entram como argumento de build, não como variável do contêiner — a
# imagem do web é por ambiente. Sem NEXT_PUBLIC_URL_DO_SITE as
# barbearias não abrem no próprio host (ver apps/web/src/tenant/rota.ts).
# As VENDEDOR_* são quem vende nos termos e na privacidade (pessoa
# física: nome, CPF, e-mail e a comarca do foro, como "Cidade/UF";
# apps/web/src/site/controlador.ts): ficam
# no infra/.env da VM porque o repositório é público.
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_URL_DO_SITE
ARG NEXT_PUBLIC_VENDEDOR_NOME
ARG NEXT_PUBLIC_VENDEDOR_CPF
ARG NEXT_PUBLIC_VENDEDOR_EMAIL
ARG NEXT_PUBLIC_VENDEDOR_FORO
# O "Continuar com o Google" do painel: o mesmo GOOGLE_CLIENT_ID da API.
# Vazio, o botão não aparece.
ARG NEXT_PUBLIC_GOOGLE_CLIENT_ID
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
  NEXT_PUBLIC_URL_DO_SITE=$NEXT_PUBLIC_URL_DO_SITE \
  NEXT_PUBLIC_VENDEDOR_NOME=$NEXT_PUBLIC_VENDEDOR_NOME \
  NEXT_PUBLIC_VENDEDOR_CPF=$NEXT_PUBLIC_VENDEDOR_CPF \
  NEXT_PUBLIC_VENDEDOR_EMAIL=$NEXT_PUBLIC_VENDEDOR_EMAIL \
  NEXT_PUBLIC_VENDEDOR_FORO=$NEXT_PUBLIC_VENDEDOR_FORO \
  NEXT_PUBLIC_GOOGLE_CLIENT_ID=$NEXT_PUBLIC_GOOGLE_CLIENT_ID \
  NEXT_TELEMETRY_DISABLED=1
# As fontes saem do repositório (font/, ver app/fontes.ts): o build não
# baixa nada do Google Fonts.
RUN pnpm --filter @barchop/web build

FROM node:26-bookworm-slim@sha256:5df79989ed685e09f0a98019db4cebfb22fb9df1a53c0161664a011f7ff6b0f1 AS web
ENV NODE_ENV=production \
  NEXT_TELEMETRY_DISABLED=1 \
  HOSTNAME=0.0.0.0 \
  PORT=3000
WORKDIR /app
# O standalone não leva o .next/static nem o public/: sem o static, a
# página abre sem CSS nem JavaScript; sem o public/, os arquivos da home
# (public/assets/home: a cadeira, imagem e 3D) dão 404.
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
