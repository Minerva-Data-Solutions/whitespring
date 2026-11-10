## Question

AGENTS.md diu que proposar i executar són accions diferents. Com es concreta per als agents: tot directe amb un token `write`, un mode de previsualització (dry-run) per a les ordres amb efectes, o propostes que una persona aprova abans d'executar (p. ex. canvis massius, publicar al portal, correccions d'hores alienes)?

## Done means

Política confirmada: quines accions d'agent s'executen directament, quines requereixen aprovació humana i com queda a l'auditoria.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10): **execució directa, amb permisos.**

- Un agent (o una persona amb token) executa tot el que el seu token i els seus permisos permeten, igual que a la UI. No hi ha cua de propostes.
- El control és el mateix que a la resta del producte: abast del token (`read`/`write`), permisos sensibles desactivats per defecte als agents (imports, publicació, hores alienes), rutes només de sessió (cap token), àmbits de visibilitat, `version` i `Idempotency-Key`, i auditoria amb `token_id`.
- Les eines amb efectes admeten `dryRun: true`: validen l'entrada, comproven l'abast i els permisos de ruta i retornen què s'executaria, sense executar res.
- «Proposar i executar són accions diferents» (AGENTS.md) es concreta així: proposar = `dryRun` o respondre a la persona; executar = cridar l'eina sense `dryRun`. Propostes amb aprovació humana: FUTUR.
