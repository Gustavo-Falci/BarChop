# Caddy com o módulo de DNS da Cloudflare: o certificado coringa
# (*.barchop.com.br) só sai pelo desafio DNS-01, e a imagem oficial não
# traz provedor de DNS nenhum (ADR-0002).
#
# Tudo preso (auditoria de 15/11, SEC-016): as imagens por digest e o
# módulo por versão. Sem isso cada build pegava o que houvesse de mais
# novo na hora, e um módulo trocado na origem entrava no binário que
# segura o certificado de todo mundo. Quem propõe digest novo é o
# Dependabot (.github/dependabot.yml); a versão do módulo sobe à mão.
FROM caddy:2-builder@sha256:409a9e515de42fb07fda78ac23b0c37f75d6a039858c399cad3de5c1c97eeeeb AS build
RUN xcaddy build --with github.com/caddy-dns/cloudflare@v0.2.4

FROM caddy:2@sha256:ba5419d52b77fc3e52d78418342ed27f009d9d36dbae790d12a5dfbbde1b4ab7
COPY --from=build /usr/bin/caddy /usr/bin/caddy
