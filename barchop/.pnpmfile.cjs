// Temporário, até o @prisma/client 7 sair (.claude/plans/prisma-8.plan.md).
//
// O @prisma/client 7 declara o CLI `prisma` como peer opcional, e agora
// `prisma` é o do 8. Os dois não se usam, mas o pnpm os ligaria — e o CLI
// do 8, com as ferramentas de publicação que ele traz, passaria a contar
// como dependência de produção na auditoria (scripts/auditar-dependencias.mjs).
function readPackage(pkg) {
  if (pkg.name === "@prisma/client") {
    delete pkg.peerDependencies?.prisma;
    delete pkg.peerDependenciesMeta?.prisma;
  }
  return pkg;
}

module.exports = { hooks: { readPackage } };
