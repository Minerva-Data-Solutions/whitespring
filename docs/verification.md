# Verificació

Proves executades i estat dels criteris d'acceptació (§21 del macro prompt). Només es marca «Complert» amb una prova executada.

## v0.3.0 — economia i portal (en curs)

| Tiquet | Prova | Resultat |
|---|---|---|
| OR-1 revisions de pressupost (P9) | `tests/finance.test.ts` (5 proves) + navegador (revisar a Edita → historial; Hores → desviació respecte de l'inicial) | En verd; suite completa 113/113, tipus nets |
| OR-9 exportació portable i errors (P21, P2) | `tests/export.test.ts` (5 proves: contingut visible i res més, només JSON pla, imports només amb permís, el client no exporta, cada codi d'error té missatge català) + `curl` i navegador: exportació com a admin (adjunt JSON, el SHA-256 del fitxer coincideix amb el volum), client → 403, ruta inexistent → pàgina 404 en català | En verd; suite completa 158/158, tipus nets |
| OR-8 comentaris (P6, P20) | `tests/deliverables.test.ts` (4 proves més: separació d'audiències, immutabilitat també per SQL, el client no comenta el que no veu, sanitització) + `curl` i navegador: el client comenta, l'equip escriu al fil intern i respon al del client; el client rep només el seu fil i cap text intern | En verd; suite completa 153/153, tipus nets |
| OR-7 lliurables, versions i fitxers (P2, P5, P7, P19) | `tests/deliverables.test.ts` (7 proves: tipus per contingut, privat fins a publicar, una versió no en publica cap altra, descàrrega només publicada i retirada, 404 per a client aliè, clau generada, SHA-256, límit i tipus refusats, immutabilitat, descàrrega interna per visibilitat) + `curl` i navegador: pujada multipart amb token, un `.exe` amb nom `.pdf` → 400, capçaleres d'adjunt/`no-store`/`sandbox`, publicar a la UI, el client descarrega els mateixos bytes i no veu la descripció interna | En verd; suite completa 149/149, tipus nets |
| OR-6 actualitzacions publicades (P4, P5, P20) | `tests/portal.test.ts` (4 proves més: privada fins a publicar, retirada sense rastre, 404 per a projecte aliè, sanitització) + navegador i `curl`: redactar i publicar des de la pestanya → el client rep HTML net (el `<script>` arriba escapat, l'enllaç amb `noopener`) → retirar → el client ja no la veu | En verd; suite completa 142/142, tipus nets |
| OR-5 portal: projectes i seguiment (P1–P3, P8) | `tests/portal.test.ts` (6 proves més, inclosa la de frontera de serveis) + navegador i `curl`: activar el portal, desar l'esborrany, publicar i compartir una fita des de la UI interna → el client veu objectiu, estat i fita a `/portal`; id desconegut → 404; la càrrega SSR del client no conté configuració interna | En verd; suite completa 138/138, tipus nets |
| OR-4 accés de client (P17, P18, P4) | `tests/portal.test.ts` (6 proves) + `curl` i navegador: invitar des de la fitxa del client → acceptar → el client només veu `/portal` i `/me` (rutes internes 403, pàgines internes → `/portal`); revocar → la sessió respon 401 i no pot tornar a entrar; tornar a donar accés → entra | En verd; suite completa 132/132, tipus nets |
| OR-3 resum econòmic (P12–P15) | `tests/finance.test.ts` (5 proves més: cas complet, cas incomplet amb motius i sessió oberta, import desconegut i sense hores, cap via sense permís, resum per moneda) + navegador (pàgina Resum econòmic i pestanya Economia: 105.00 de treball + 89.90 directes) | En verd; suite completa 126/126, tipus nets |
| OR-2 tarifes i costos directes (P10, P11, P16, P23) | `tests/finance.test.ts` (8 proves més: aritmètica en cèntims, períodes, correcció retroactiva, exclusió a la BD, tarifa general i moneda, agents, costos directes, àrea personal) + navegador (tarifa general retroactiva amb motiu; cost directe al projecte) | En verd; suite completa 121/121, tipus nets |

## v0.2.0 — accés per API i agents (publicada 2026-11-09)

Spec: [acces-api](../product/specs/acces-api.md). Proves a `tests/api-access.test.ts`.

| Prova | Ordre | Resultat |
|---|---|---|
| Proves de comportament (totes) | `bun run test` | **108/108** en verd (8 fitxers) |
| Tipus | `bun run typecheck` | Sense errors |
| Compilació de producció | `bun run build` | Correcta; cap token ni secret al bundle |
| Tokens per HTTP | `curl` contra `nuxt dev` | Token de lectura: `GET` 200, `POST` 403 `insufficient_scope`; `/me/tokens` amb token 403 `token_not_allowed`; token desconegut 401 `invalid_token`; cos invàlid 400 `validation_error` amb camps |
| CSRF | `curl` | `Bearer` amb `Origin` aliè passa el CSRF; cookie amb `Origin` aliè → 403 |
| Agents per HTTP | `curl` | `POST /agents` retorna agent + token; repetir amb la mateixa `Idempotency-Key` → mateix agent, `token: null` |
| Totes les rutes de lectura amb token | `curl` (20 rutes, CSV i ICS inclosos) | 200; `status=bogus` → 400; id mal format → 400 (abans 500) |
| OpenAPI | `GET /api/v1/openapi.json` | OpenAPI 3.1.0, 57 rutes, 79 operacions, `operationId` únics; `/api/docs` 200 sense scripts (CSP `default-src 'none'`) |
| UI (navegador) | Configuració → API | Crear token (es mostra un cop), llistar, revocar; secció d'agents per a l'admin; selector de responsable de projecte sense agents; participants amb l'etiqueta «agent» |

| Comportament | Prova |
|---|---|
| B1 un token veu exactament el que veu el propietari | `api-access` B1 |
| B2 secret un sol cop; només hash i prefix | B2 |
| B3 caducat, revocat, desconegut o mal format → 401 | B3 |
| B4 desactivar revoca; reactivar no recupera | B4 |
| B5 `read` no muta | B5 |
| B6 rutes de sessió refusen qualsevol token | B6 |
| B7 caducitat 1–365 dies, mai nul per a persones | B7 |
| B8 cadascú els seus; l'admin revoca, auditat | B8 |
| B9 `audit_events.token_id` | B9 |
| B10 CSRF amb `Bearer` | `curl` (taula superior) |
| B11–B16 agents | `api-access` OR-3 |
| B17 `validation_error` | `api-access` B17 + `curl` |
| B18–B20 OpenAPI i cobertura de rutes | `api-access` OR-4 + navegador |

No verificat encara: desplegament a Dokploy de la v0.2.0 (la migració `0003_api_access` és additiva: taula nova, columnes amb valor per defecte, cap esborrat).

## Execució del 2026-11-09 (v0.1.0, no publicada)

| Prova | Ordre | Resultat |
|---|---|---|
| Proves de comportament contra PostgreSQL 18.6 real | `bun run test:db:up && bun run test` | **87/87** en verd (7 fitxers) |
| Tipus (app + servidor, TS estricte) | `bun run typecheck` | Sense errors |
| Imatge de producció | `docker build .` | Correcta (Bun 1.4.4 → Node 26.13.0, usuari `node`) |
| Instal·lació neta amb Compose | `docker compose up -d --wait` | `migrate` surt amb 0, `app` healthy, `/ready` = 200 |
| Persistència | `down` + `up` | Dades conservades (l'estat del bootstrap sobreviu) |
| Còpia i restauració en instal·lació neta | `pg_dump -Fc` + `tar` del volum → projecte nou | Dades, fitxer, diari de migracions i estat del bootstrap restaurats; `/ready` = 200 |
| Migració fallida en desplegar | `migrate` forçat a sortir amb 1 | `app` queda aturada (vegeu [deployment](deployment.md#deploys-failed-migrations-and-rollback)) |
| CSRF, sessió i registre | `curl` contra `nuxt dev` | `Origin` aliè → 403; `Sec-Fetch-Site: cross-site` → 403; sense sessió → 401; `/api/auth/sign-up/email` → 404 |
| Capçaleres | `curl -I` | `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin` |
| Bundle del navegador | `grep` a `.output/public` | Cap rastre de `BETTER_AUTH_SECRET`, `DATABASE_URL`, `drizzle` ni `pg` |
| Recorregut a la UI (navegador) | bootstrap → entrar → client → projecte → tasques per llista → temporitzador → planificació (arrossegar) → temps → invitació | Funciona; arrossegar desa el bloc; amplada mòbil (375 px) usable |

## Revisió externa (nasty judge, Codex `gpt-6-astra`, 2026-11-09)

11 defectes trobats i corregits, cadascun amb una prova a `tests/review-findings.test.ts` o `tests/time-math.test.ts`:

| # | Sev. | Defecte | Correcció |
|---|---|---|---|
| 1 | alta | Els participants veien un projecte mogut a una àrea personal | L'excepció de participant només val en àrees d'empresa; moure un projecte a una àrea personal n'esborra els participants |
| 2 | alta | Qui perdia l'accés veia noms actualitzats a les seves hores, als blocs, al CSV i a l'ICS | Projecció amb noms ocults (`null` → «(sense accés)»); les hores es conserven |
| 3 | alta | Els 409 de solapament revelaven sessions i blocs personals d'altri | Només es detallen conflictes visibles; la resta, error genèric |
| 4 | alta | `stop` demanava una segona connexió dins la transacció: risc de bloquejar el pool | `getSettings(tx)` |
| 5 | alta | Dues desactivacions simultànies podien deixar la instal·lació sense administració | Bloqueig consultiu dins la transacció |
| 6 | mitja | Una correcció concurrent amb `stop` podia reobrir la sessió | `SELECT … FOR UPDATE` |
| 7 | mitja | Editar només la nota reescrivia els instants (segons, dies, hora repetida del canvi d'horari) | Només s'envien els camps modificats; data final explícita |
| 8 | mitja | Arrossegar un bloc nocturn l'escurçava | La durada surt dels instants desats |
| 9 | mitja | Les sessions de diumenge a dilluns es comptaven a les dues setmanes | Totals partits a mitjanit local i retallats a la setmana |
| 10 | mitja | Les exportacions es tallaven a 1.000 tasques / 2.000 sessions | Les exportacions no tenen límit i l'ordre és estable |
| 11 | mitja | Algú sense permís d'imports podia canviar la moneda | Cal permís d'imports, i la moneda queda bloquejada si ja hi ha un import |

## Segona revisió externa (nasty judge, Codex `gpt-5.6-sol`, 2026-11-09)

Confirma que les 11 correccions anteriors es mantenen. Hi ha 10 troballes noves, totes corregides; les proves són a `tests/review-findings.test.ts` («review 2») i a `tests/time-math.test.ts`:

| # | Sev. | Defecte | Correcció |
|---|---|---|---|
| 1 | alta | Hores o blocs per a una altra persona en una tasca personal li filtraven la nota i l'id de la tasca | Les tasques personals només admeten hores i blocs del propietari; l'id de la tasca també s'oculta amb els noms |
| 2 | alta | Els membres podien llegir les entitats de facturació (NIF) | Només l'administració |
| 3 | mitja | Acceptar una invitació no era atòmic | Compensació: s'esborra l'usuari creat a mitges i l'enllaç torna a ser vàlid (sense prova automàtica: cal simular una fallada de BD) |
| 4 | mitja | Dues correccions del pressupost inicial es trepitjaven | Usa la `version` del projecte; una pestanya antiga rep 409 |
| 5 | mitja | Les hores inexistents o repetides pel canvi d'horari es resolien en silenci | Les hores inexistents es rebutgen; les repetides demanen quina de les dues |
| 6 | mitja | La data de la revisió inicial es calculava en UTC | Data del dia a la zona de la instal·lació |
| 7 | mitja | El repositori de GitHub de Minerva era el valor per defecte del producte | Buit per defecte; es configura per instal·lació amb `NUXT_PUBLIC_GITHUB_REPO` |
| 8 | mitja | `WHITESPRING_IMAGE` no evitava reconstruir la imatge al servidor | `compose.image.yaml` treu el `build` i usa una imatge fixada |
| 9 | baixa | Promocionar a administració no aplicava els permisos per defecte | S'apliquen si la petició no els fixa |
| 10 | baixa | La landing deia «codi obert» sense llicència | S'ha retirat fins que hi hagi llicència |

## Criteris d'acceptació

| ID | Estat | Evidència |
|---|---|---|
| A01 | **Complert (local)** | Compose net + bootstrap d'un sol ús (`tests/access.test.ts`) + persistència. Falta a Dokploy (OR-12). |
| A02 | Complert | Marca i dades configurables sense codi (`tests/areas.test.ts › branding`); res de Minerva al codi. |
| A03 | Complert | `tests/work.test.ts` (client + projecte amb pressupost + fita + tasca; relacions creuades → 400). |
| A04 | Complert | Projectes personals i àrees privades invisibles en llistes, per ID, a la fitxa de client, a CSV, a blocs i a Avui (`work`, `planning`). |
| A05 | Complert | `tests/planning.test.ts › a task has several blocks…`. |
| A06 | Complert | Estat recuperat del servidor (`time.test.ts`); la UI el refresca en carregar i en tornar a la pestanya. |
| A07 | Complert | Starts concurrents → 1 sessió; stop duplicat no suma; switch sense forat ni solapament (`time.test.ts`). |
| A08 | Complert | Intervals negatius rebutjats; solapaments rebutjats també en concurrència (restricció `EXCLUDE`). |
| A09 | Complert | Sessió que travessa mitjanit i canvi d'hora del 25/10/2026 a Europe/Andorra (`time.test.ts`). |
| A10 | Parcial (hores) | Tancat vs provisional, sense pressupost → desconegut, sense dividir per zero (`planning.test.ts`). Pressupost revisat i costos: v0.3.0. |
| A11 | v0.3.0 | Tarifes no implementades. |
| A12–A15 | v0.3.0 | Portal no implementat. |
| A16 | Complert | ICS de blocs i de sessions separats, UID estable, plegat i escapat RFC 5545; la UI parla de «subscripció», no de «sincronització». |
| A17 | Complert | Funciona sense SMTP, Akaunting, Minervaly ni API de calendari; Configuració → Integracions ho diu. |
| A18 | Complert localment | Restauració en instal·lació neta (taula de dalt). La prova formal amb dades de client queda per a la v0.3.0. |
| A19 | Parcial | Formulari alternatiu a l'arrossegament, accessible amb teclat (Retorn en un bloc); UI usable a 375 px. Sense auditoria d'accessibilitat automatitzada. |
| A20 | Complert (v0.1) | Imports ocults sense permís a API, CSV i ICS (`work`, `planning`); secrets fora del bundle; logs sense descripcions. |

## Comportaments (spec `nucli-intern`) sense prova automàtica

- B24 (tot el drag-and-drop amb teclat): verificat a mà.
- B31 (textos de la UI): revisió manual de `i18n/locales/ca.json`.
- B36 (marca en directe): servei provat; el canvi de color a la UI s'ha comprovat a mà.
- B39 (còpia a Dokploy): **fet**. Còpia manual de Dokploy (`2026-11-09T18-18-41-735Z.sql.gz`) baixada i restaurada en una instal·lació neta: 3 migracions, 24 taules, configuració i invitació; `/ready` = 200.

## Desplegament a Dokploy (2026-11-09)

| Element | Estat |
|---|---|
| Projecte `APP - Whitespring` → servei Compose `whitespring` al servidor Vaporeon | Desplegat des de GitHub `main` (`9936a69`): `migrate` ha sortit amb 0; `db` i `app` estan healthy |
| Secrets (`BETTER_AUTH_SECRET`, `POSTGRES_PASSWORD`) | Generats nous, només viuen a l'entorn de Dokploy |
| Còpia de la BD (Compose → `db`) | Diària a les 03:00, se'n conserven 14. Manual provada: `whitespring/db/…sql.gz` (7,8 kB) al bucket |
| Còpia de fitxers (`app_files`) | Diària a les 03:30, se'n conserven 14, sense aturar l'app |
| Domini | `whitespring.app` al servei `app` (port 3000, HTTPS, Let's Encrypt). `APP_URL=https://whitespring.app` i redesplegat: `app` healthy, BD conservada. El domini de prova `sslip.io` s'ha eliminat |
| Accés públic | **Actiu**: `https://whitespring.app` (certificat de Let's Encrypt fins al 7/2/2027); HTTP→HTTPS 301; `/health` i `/ready` = 200. Calia instal·lar Traefik a Vaporeon i redesplegar perquè Traefik s'unís a la xarxa aïllada |
| Caddy fora de Dokploy | `compose.caddy.yaml` provat en local: HTTPS 200, redirecció 308, HSTS |
| Primer administrador | Pendent: `node dist/bootstrap.mjs` al terminal del contenidor `app` quan sigui accessible |

## Pendent per tancar la v0.1.0

- Res de bloquejant. Pendent del propietari: decidir la llicència abans de publicar el repositori.
