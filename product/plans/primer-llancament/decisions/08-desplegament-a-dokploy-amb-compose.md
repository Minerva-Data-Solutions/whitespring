## Question

Com es desplega un `compose.yaml` (app Nuxt/Nitro + PostgreSQL + volum de fitxers) a Dokploy de manera verificada: domini i TLS amb el proxy de Dokploy, xarxes, healthchecks, volums persistents i còpies, variables/secrets, execució controlada de migracions i com evitar exposar PostgreSQL?

## Done means

Hi ha un asset amb els fets verificats (fonts primàries + data), una forma de `compose.yaml` compatible amb Dokploy i també executable fora de Dokploy, i els riscos o limitacions coneguts.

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

Asset: [08-desplegament-a-dokploy-amb-compose](../assets/08-desplegament-a-dokploy-amb-compose.md) (consultat 2026-11-09, Dokploy v0.31.0).

INICIAL: **un sol recurs Compose** amb `compose.yaml` portable (sense etiquetes Traefik, `dokploy-network`, `container_name` ni `ports` a `db`); domini i TLS per la UI de Dokploy amb Isolated Deployments; named volumes (`db_data`, `app_files`); variables per `${VAR}` explícites i `NUXT_*` en temps d'execució; servei one-shot **`migrate`** (mai seed) i `app` amb `depends_on: service_completed_successfully`; còpies amb el backup de Compose de Dokploy (`pg_dump`) + Volume Backup dels fitxers, i procediment equivalent fora de Dokploy.

Acceptat: tall breu a cada desplegament (Compose no té zero-downtime ni rollback).

No verificat (provar a l'scaffold/primer desplegament): comportament de l'app vella si `migrate` falla i re-execució del one-shot; xifratge de les variables a Dokploy; opció «Turn off container». Decidir `isolatedDeploymentsVolume` abans del primer desplegament i no tocar-lo.
