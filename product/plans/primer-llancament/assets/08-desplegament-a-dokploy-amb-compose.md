# 08 — Desplegament a Dokploy amb Compose (recerca)

Tiquet: [08-desplegament-a-dokploy-amb-compose](../decisions/08-desplegament-a-dokploy-amb-compose.md) · Data de comprovació: **2026-11-09** · Estat: pendent de revisió.

Fonts primàries consultades (2026-11-09):

- [D1] Dokploy, Docker Compose — https://docs.dokploy.com/docs/core/docker-compose
- [D2] Dokploy, Domains for Docker Compose — https://docs.dokploy.com/docs/core/docker-compose/domains
- [D3] Dokploy, Compose Example — https://docs.dokploy.com/docs/core/docker-compose/example
- [D4] Dokploy, Utilities (Isolated Deployments) — https://docs.dokploy.com/docs/core/docker-compose/utilities
- [D5] Dokploy, Volume Backups — https://docs.dokploy.com/docs/core/volume-backups
- [D6] Dokploy, Troubleshooting Volumes & Mounts — https://docs.dokploy.com/docs/core/troubleshooting/volumes-mounts
- [D7] Dokploy, Domains — https://docs.dokploy.com/docs/core/domains
- [D8] Dokploy, Zero Downtime (Applications) — https://docs.dokploy.com/docs/core/applications/zero-downtime · Going Production — https://docs.dokploy.com/docs/core/applications/going-production
- [D9] Dokploy, Schedule Jobs — https://docs.dokploy.com/docs/core/schedule-jobs
- [D10] Dokploy, API backup.create — https://docs.dokploy.com/docs/api/backup · Blog v0.22.0 (Compose backups, 2025-05-05) — https://dokploy.com/blog/v0-22-0-docker-compose-backups-schedule-tasks-logs
- [S] Codi font de Dokploy, `github.com/Dokploy/dokploy`, commit `3c6d5f6` (v0.31.0, 2026-11-07): `packages/server/src/utils/builders/compose.ts`, `utils/docker/domain.ts`, `utils/docker/collision.ts`, `utils/backups/{compose,utils}.ts`, `utils/restore/utils.ts`, `utils/volume-backups/backup.ts`, `db/schema/compose.ts`, `db/schema/postgres.ts`, `constants/index.ts`
- [C] Docker, Compose file reference (services) — https://docs.docker.com/reference/compose-file/services/
- [N1] Nuxt 4, Deployment — https://nuxt.com/docs/4.x/getting-started/deployment · [N2] Runtime config — https://nuxt.com/docs/4.x/guide/going-further/runtime-config

## 1. Fets verificats

### Recurs Compose i fitxer

- Dos tipus: **Docker Compose** i **Stack** (Swarm); Stack no admet `build:` [D1, D2].
- Ordre per defecte (tipus docker-compose): `docker compose -p <appName> [--env-file <dir>/.env] -f <composePath> up -d --build --remove-orphans` [S compose.ts]. El projecte Compose es diu `appName` (el `name:` del fitxer queda substituït per `-p`).
- `composePath` per defecte: `./docker-compose.yml`; és configurable (podem posar `./compose.yaml`) [S schema/compose.ts; D3].
- Una ordre personalitzada **substitueix** la per defecte; ha de començar per `docker`/`compose` i no admet caràcters de shell (`;|$()`…), només `&&` entre ordres `docker compose` [D1; S compose.ts].
- No hi ha cap ganxo *pre-deploy* / *post-deploy* per a recursos Compose (cap camp així a l'esquema) [S schema/compose.ts].
- No posar `container_name`: trenca logs, mètriques i altres funcions [D3].

### Domini i TLS (Traefik de Dokploy)

- **Mètode recomanat: dominis a la UI** (pestanya Domains, triant el servei i el port). Dokploy injecta en el moment del desplegament les etiquetes Traefik (`traefik.enable`, router `Host(...)`, entrypoint `web` i, amb HTTPS, `websecure` + `tls.certresolver=letsencrypt` i redirecció `redirect-to-https@file`) i la xarxa [D2; S domain.ts]. "Preview Compose" mostra el fitxer final [D2].
- Mètode manual (etiquetes al fitxer + xarxa externa `dokploy-network`) només si cal control fi [D2, D3]. Lliga el fitxer a Dokploy → **no l'usem**.
- Sense Isolated Deployments, Dokploy afegeix `dokploy-network` només al servei amb domini [D2; S domain.ts].
- **Isolated Deployments**: Dokploy crea una xarxa amb nom `appName`, l'enganxa a tots els serveis i hi connecta Traefik; no cal declarar `dokploy-network` [D4; S compose.ts]. Opcionalment també sufixa els volums (`isolatedDeploymentsVolume`) [S collision.ts].
- Canviar un domini en Compose requereix redesplegar [D7]. Certificat: `letsencrypt`, `custom` o cap [D7]. "Container Port" només és per a l'enrutament de Traefik, no publica el port [D7].
- Usar `expose`, no `ports`, per no publicar a l'host [D2; C].
- DNS: registre A cap al servidor; Traefik genera el certificat en uns segons [D3].

### Volums

- **Named volumes**: gestionats per Docker, compatibles amb **Volume Backups** de Dokploy (a S3). Recomanats per a BD i dades grans [D1, D5].
- **Bind mounts**: usar `../files/...` (a l'host, `/etc/dokploy/compose/<appName>/files`, germà de `code/`); els camins absoluts es netegen i els relatius `./` es perden perquè cada desplegament fa `git clone` [D1, D6; S constants]. Els bind mounts **no** entren a Volume Backups [D1, D5].
- Nom real d'un volum Compose a Dokploy: `{appName}_{volum}` [D5].

### Variables i secrets

- Les variables de la UI es desen a `.env` al costat del fitxer Compose; **no s'injecten soles**: cal `env_file: .env` o `${VAR}` a `environment` [D1]. Dokploy hi afegeix `APP_NAME` i `COMPOSE_PROJECT_NAME` [S compose.ts]; no s'ha de canviar `COMPOSE_PROJECT_NAME` [D9].
- Nuxt: un servidor construït **no llegeix `.env`**; `runtimeConfig` se sobreescriu en temps d'execució amb variables `NUXT_*` [N2].
- Dokploy no té un gestor de secrets separat per a Compose documentat: els secrets viuen a la UI i en un `.env` a disc del servidor. **UNVERIFIED**: xifratge en repòs d'aquestes variables.

### Còpies de seguretat

- **Backups de BD dins d'un Compose: sí** (des de v0.22.0) per a PostgreSQL, MySQL, MariaDB, MongoDB, amb restauració [D10]. API: `backupType: "compose"`, `composeId`, `serviceName`, `database`, `keepLatestCount` [D10].
- Mecanisme real: troba el contenidor en marxa amb etiquetes `com.docker.compose.project=<appName>` + `com.docker.compose.service=<serviceName>` i executa `docker exec … bash -c 'pg_dump -Fc --no-acl --no-owner -h localhost -U $USER $DB | gzip'` → S3 [S backups/utils.ts]. Requereix `bash` al contenidor i Postgres al port per defecte (problema conegut amb ports no estàndard, issue #1874). Restauració: `pg_restore -O --clean --if-exists` [S restore/utils.ts].
- **Volume Backups**: Applications i Compose; només named volumes; destí S3; cron; `tar` del volum amb un contenidor `ubuntu`. Opció "Turn off container": si s'activa, atura el contenidor del servei durant la còpia (`docker stop`/`start`) [D5; S volume-backups/backup.ts]. La doc diu literalment que la opció desactivada és "recommended", però el codi mostra que la consistència la dóna activar-la → **ambigu a la doc; fiar-se del codi**. La doc el desaconsella per a BD amb backup dedicat [D5]. Restaurar exigeix que el volum no existeixi i que cap contenidor l'usi [D5].

### Healthchecks i zero-downtime

- Zero-downtime documentat **només per a Applications** (Swarm: healthcheck + `Update Config` amb `start-first` i `FailureAction: rollback`) [D8].
- Compose s'executa amb `docker compose up -d`: recrea el contenidor de l'app → **tall breu** a cada desplegament; no hi ha rolling update ni rollback automàtic per a Compose (no documentat; el codi no l'implementa) [S compose.ts].
- `up -d` sense `--wait` no espera que els serveis estiguin *healthy* [S compose.ts]. `depends_on` amb `condition: service_healthy` / `service_completed_successfully` sí que ordena l'arrencada [C].

### Postgres fora d'internet

- Sense `ports:` el servei només és accessible per la xarxa interna del projecte [C]. Un Postgres gestionat per Dokploy té `externalPort` opcional (nul·la per defecte) i imatge per defecte `postgres:18` [S schema/postgres.ts].

### Nuxt node-server

- `nuxt build` → `.output/server/index.mjs`; arrencada `NODE_ENV=production node .output/server/index.mjs`; port `NITRO_PORT`/`PORT` (3000), host `NITRO_HOST`/`HOST` (0.0.0.0); TLS millor al proxy [N1]. Cap nota Docker a la doc de Nuxt [N1].

## 2. Compose vs Application + Database

Recomanació **INICIAL: un sol recurs Compose** amb el `compose.yaml` del repo.

- Pro: el mateix fitxer serveix per a `docker compose up` fora de Dokploy (§18: Dokploy no és dependència); backups de BD i volums disponibles també per a Compose [D5, D10].
- Contra: sense zero-downtime ni rollback (només Applications/Swarm) [D8]. Acceptable per a una instal·lació per empresa amb pocs usuaris; si mai cal, es reavalua (Application amb imatge preconstruïda + Database gestionada).

## 3. Forma recomanada de `compose.yaml` (esbós, no és un fitxer real)

```yaml
# Esbós — versions a fixar al tiquet 02; noms orientatius
services:
  db:
    image: postgres:<MAJOR.MINOR>          # Debian (inclou bash per al backup de Dokploy); mai latest
    restart: unless-stopped
    environment:
      POSTGRES_DB: ${POSTGRES_DB:-whitespring}
      POSTGRES_USER: ${POSTGRES_USER:-whitespring}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?cal definir POSTGRES_PASSWORD}
    volumes:
      - db_data:/var/lib/postgresql        # PG 18: PGDATA=/var/lib/postgresql/18/docker (vegeu asset 02)
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 10
    # sense ports: → no exposat

  migrate:                                  # one-shot, mateixa imatge que app
    build: .                                # o image: registre/whitespring:<tag>
    command: ["<comanda de migracions versionades>"]   # mai seed
    restart: "no"
    environment:
      DATABASE_URL: postgres://${POSTGRES_USER:-whitespring}:${POSTGRES_PASSWORD}@db:5432/${POSTGRES_DB:-whitespring}
    depends_on:
      db: { condition: service_healthy }

  app:
    build: .
    restart: unless-stopped
    environment:
      NODE_ENV: production
      PORT: "3000"
      DATABASE_URL: postgres://${POSTGRES_USER:-whitespring}:${POSTGRES_PASSWORD}@db:5432/${POSTGRES_DB:-whitespring}
      FILES_DIR: /data/files
      NUXT_...: ${...}                      # runtimeConfig per variables NUXT_* [N2]
    volumes:
      - app_files:/data/files               # volum privat, mai servit estàticament
    expose: ["3000"]                        # Traefik hi arriba per xarxa; no ports:
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:3000/<ruta-salut>').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 15s
      timeout: 5s
      start_period: 20s
      retries: 3
    depends_on:
      db: { condition: service_healthy }
      migrate: { condition: service_completed_successfully }

volumes:
  db_data:
  app_files:
```

Regles de l'esbós:

- Sense etiquetes Traefik, sense `dokploy-network`, sense `container_name`, sense `ports` a `db`. A Dokploy: domini per UI (servei `app`, port 3000, HTTPS + Let's Encrypt) i **Isolated Deployments activat**. Fora de Dokploy: `docker compose up -d` + un `compose.override.yaml` opcional (local) amb `ports: ["3000:3000"]` o el proxy propi.
- Variables per `${VAR}` explícites (no `env_file: .env` global, per no injectar secrets on no calen). A Dokploy les omple la UI; fora, un `.env` copiat de `.env.example` (sense secrets).
- `composePath` de Dokploy → `./compose.yaml`.
- Named volumes (no `../files`), perquè funcionin igual fora de Dokploy i entrin a Volume Backups.

## 4. Migracions

Recomanació **INICIAL: servei one-shot `migrate`** amb la mateixa imatge, `restart: "no"`, i `app` amb `depends_on: migrate: service_completed_successfully` [C].

- Funciona igual a Dokploy (no hi ha pre-deploy per a Compose [S]) i amb `docker compose up`.
- Només aplica migracions versionades pendents (idempotent: re-executar-lo cada desplegament no fa res si no n'hi ha). **Mai seed** ni operacions destructives; el primer admin, per mecanisme d'un sol ús separat (§17).
- Migracions compatibles enrere (expand/contract): l'app vella pot continuar viva mentre corre la migració.
- Si `migrate` falla, `up` falla i `app` no es recrea. **UNVERIFIED**: que el contenidor vell de l'app continuï en marxa en aquest cas, i que `up -d` re-executi un one-shot ja sortit sense canvis de configuració — cal provar-ho amb la versió de Docker Compose del servidor.
- Descartat: migrar a l'entrypoint de l'app (barreja arrencada i migració, contra §18 i més risc en reinicis) i ordre personalitzada de Dokploy (no portable).

## 5. Còpia i restauració

- **BD**: Backup de Compose de Dokploy (servei `db`, BD, usuari, destí S3, cron, `keepLatestCount`) — `pg_dump -Fc` [D10, S]. Fora de Dokploy, procediment equivalent documentat: `docker compose exec db pg_dump -Fc …` / `pg_restore --clean --if-exists`.
- **Fitxers** (`app_files`): Volume Backup de Dokploy amb "Turn off container" activat (atura `app` uns segons; acceptable fora d'hores) [D5, S]. Fora: `docker run --rm -v <proj>_app_files:/v … tar`.
- Ordre recomanat: BD i fitxers a la mateixa finestra; si hi ha desfasament, la BD pot referenciar fitxers inexistents → l'app ha de tolerar fitxer absent.
- Restauració de volum: crear el volum de nou exigeix aturar i eliminar l'existent [D5]. **Provar restauració en entorn net** abans de dades de client (§18, A-criteris).
- Còpia de Dokploy mateix (instància) és una altra cosa (`/etc/dokploy` + la seva BD) i no cobreix les dades de Whitespring [Dokploy Backups, https://docs.dokploy.com/docs/core/backups].

## 6. Riscos i limitacions

1. **Tall breu a cada desplegament** (Compose = `up -d`, sense rolling ni rollback) [S, D8]. Mitigació: desplegar fora d'hores; reavaluar Application/Swarm si cal.
2. **Build al servidor** (`up -d --build`) pot esgotar RAM/CPU; Dokploy recomana construir a CI i desplegar imatge [D8]. Opció: `image:` amb tag fix des de registre (també millor per a versions fixades).
3. Backup de BD depèn de `bash` dins la imatge i del port 5432 [S, issue #1874].
4. Doc de Volume Backups ambigua sobre "Turn off container" — verificar a la UI real.
5. Canvi de ruta `PGDATA` en Postgres 18: verificat a l'asset 02 → muntar a `/var/lib/postgresql`.
6. `isolatedDeploymentsVolume` canvia el nom dels volums: decidir-ho **abans** del primer desplegament i no tocar-ho (risc de "perdre" dades en volum nou) [S collision.ts].
7. Secrets en `.env` en clar al servidor (UNVERIFIED xifratge); restringir accés a Dokploy.
8. Executar a infraestructura real cal elevar-ho al propietari (AGENTS.md).
