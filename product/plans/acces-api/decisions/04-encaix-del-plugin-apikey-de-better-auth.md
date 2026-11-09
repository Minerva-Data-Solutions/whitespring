## Question

El plugin `apiKey` de Better Auth 1.7.x cobreix tokens amb hash, prefix, caducitat, revocació, permisos/metadades i límit de peticions, amb Drizzle i Nitro, sense obrir superfície que trenqui la privacitat (com passava amb `admin`)? O cal una taula pròpia?

## Done means

Hi ha un asset amb una matriu de capacitats del plugin (amb font i versió), els riscos de superfície HTTP, i la recomanació: plugin o implementació pròpia.

## Type

research

## Status

closed

## Claimed by

none

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Asset: [04-encaix-del-plugin-apikey-de-better-auth](../assets/04-encaix-del-plugin-apikey-de-better-auth.md) (consultat 2026-11-09, `@better-auth/api-key` 1.7.18).

INICIAL: **taula pròpia `api_tokens`, sense el plugin.** El plugin és un paquet a part, i la seva sessió a partir d'una clau converteix el token en la persona sencera davant de Better Auth: pot crear més claus, llegir sessions i editar el perfil, se salta els abasts i `banned`, permet que el propietari tregui la caducitat i esborra la fila en revocar (es perd l'historial i trenca l'auditoria). És el mateix tipus de risc que va fer descartar el plugin `admin`.

Disseny base: token aleatori amb prefix visible, hash SHA-256 a la BD, mostrat un sol cop, `scopes`, `expires_at`, `revoked_at`, `last_used_at`, propietari (persona o compte de servei). Es resol a `requireActor` (cookie **o** `Authorization: Bearer`) i passa pels mateixos serveis i àmbits. Els comptes de servei necessiten codi propi en qualsevol cas, perquè `loadActor` només accepta `admin`/`member`.
