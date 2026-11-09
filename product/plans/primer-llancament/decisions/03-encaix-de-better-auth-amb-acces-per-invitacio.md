## Question

Better Auth cobreix, de manera verificada amb Nuxt/Nitro i Drizzle/Postgres: registre públic desactivat, invitacions amb caducitat i ús únic, bootstrap d'un sol ús del primer administrador, sessions revocables amb cookies segures, CSRF, rate limiting a l'autenticació, defensa davant enumeració d'usuaris, i usuaris interns i de client a la mateixa taula amb rols propis?

## Done means

Hi ha un asset amb una matriu capacitat → suportat / parcial / no (amb font), els forats que caldria cobrir amb codi propi i una recomanació: adoptar Better Auth o alternativa.

## Type

research

## Status

closed

## Claimed by

none

## Blocked by

- none

## Forge

- Gitea: TBD (sense repo)
- GitHub: TBD (sense repo)

## Answer

Asset: [03-encaix-de-better-auth-amb-acces-per-invitacio](../assets/03-encaix-de-better-auth-amb-acces-per-invitacio.md) (consultat 2026-11-09).

INICIAL: **adoptar Better Auth 1.7.18** amb `emailAndPassword` (`disableSignUp` + `disabledPaths`), plugin **`admin`** (rols `admin`/`member`/`client`, ban, revocació, `createUser` al servidor), sessions a Postgres sense `cookieCache`, rate limiting `storage: "database"` (sense Redis) amb capçaleres de proxy de confiança, `revokeSessionsOnPasswordReset`, `useSecureCookies`, adaptador amb `transaction: true`. **No** el plugin `organization` (invitació exigeix compte previ i porta model multiorganització).

Codi propi: taula d'invitacions (token hashejat, caducitat, ús únic, abast intern/client), preferiblement com a plugin de Better Auth; enllaç mostrat una vegada a l'admin si no hi ha SMTP; bootstrap del primer admin que falla si ja n'hi ha cap; CSRF i rate limiting a les rutes Nitro pròpies; abast de client i auditoria d'accessos.

No verificat: CLI dins la imatge de producció i transacció compartida amb l'adaptador → dissenyar compensació.

**Revisió a la implementació (2026-11-09):** tampoc s'usa el plugin `admin`. La seva superfície HTTP inclou `/admin/impersonate-user`: un administrador podria fer-se passar per un altre usuari i veure'n l'àrea personal, cosa que trenca la decisió de [visibilitat de l'admin](./05-visibilitat-de-l-administrador-sobre-arees-privades.md). Els comptes es creen amb `internalAdapter` (el mateix camí que fa servir el plugin), `role` i `banned` són camps addicionals amb `input: false`, i un hook de sessió impedeix entrar als usuaris desactivats. Codi: `server/services/auth.ts`.
