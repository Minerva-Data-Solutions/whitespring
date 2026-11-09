# Economia i portal — spec

## Version & scope

**v0.3.0** · brief [features/economia-i-portal.md](../features/economia-i-portal.md) · mapa [primer-llancament](../plans/primer-llancament/map.md) · parteix de [nucli-intern](nucli-intern.md).

Dins: increment 2 + exportació JSON, gestió d'errors, prova de restauració en net i friccions de l'increment 3.
Fora: acceptació formal de lliurables, peticions de suport, hores publicades al client, alertes, facturació per hores, multimoneda, importador CSV, tot el §3.1.

## Decisions locked

- [Talls de versió](../plans/primer-llancament/decisions/01-talls-de-versio-del-primer-llancament.md) — v0.3.0 = economia + portal + restauració en net; apte per a client pilot.
- [Tarifes i cost històric](../plans/primer-llancament/decisions/06-politica-de-tarifes-internes-i-cost-historic.md) — períodes de vigència, correcció retroactiva explícita, tarifa general etiquetada, sense tarifa → incomplet, import net.
- [Better Auth](../plans/primer-llancament/decisions/03-encaix-de-better-auth-amb-acces-per-invitacio.md) — invitacions pròpies amb abast `client` + `client_account_id`; rol `client`.
- [Dokploy](../plans/primer-llancament/decisions/08-desplegament-a-dokploy-amb-compose.md) — còpia de BD + volum `app_files`; restauració de volum.
- [Visibilitat admin](../plans/primer-llancament/decisions/05-visibilitat-de-l-administrador-sobre-arees-privades.md) — els projectes d'àrea personal mai poden activar portal.
- La resta (estructura, idioma, versions) com a [nucli-intern](nucli-intern.md#decisions-locked).

INICIAL fixades aquí: portal sota `/portal/*` (UI) i `/api/v1/portal/*` (API) amb un servei de projeccions propi; fitxers fins a 50 MB, tipus permesos PDF, imatges, ofimàtica, ZIP, text; Markdown de comentaris i actualitzacions renderitzat i sanititzat; un usuari de client pertany a un sol compte de client al MVP.

### Fixades en implementar (2026-11-09)

- INICIAL: revisar el pressupost exigeix el permís «Imports», també per canviar només les hores (una revisió arrossega l'import vigent). Sense aquest permís, l'historial mostra hores, data i autor, però no l'import ni el motiu (el motiu és text lliure i pot contenir imports).
- INICIAL: els camps que no s'envien a una revisió es copien de la vigent; `null` vol dir desconegut. La data d'efecte per defecte és avui a la zona de la instal·lació.
- INICIAL (OR-2): un període de tarifa sense final tanca el període obert anterior del mateix àmbit (persona o general) el dia abans; un període amb final mai parteix un altre període (seria un forat): si se solapa → 409 `rate_overlap`. `valid_to` és inclusiu.
- INICIAL (OR-2): tota creació o correcció es compara amb les sessions tancades afectades. Si alguna canvia de valor (també de «sense valorar» a valorada), és una correcció retroactiva: 409 `retroactive_reason_required` amb l'impacte fins que s'envia un motiu; el motiu i l'impacte queden a l'auditoria. `POST /cost-rates/impact` en fa la previsualització.
- INICIAL (OR-2): l'activitat d'àrees personals no es valora mai ni compta a cap impacte (no se'n revela l'existència). Els agents no tenen tarifa.
- INICIAL (OR-2): els costos directes no s'esborren: es retiren (`deleted_at`, auditat) i deixen de sumar. Un projecte amb costos directes no pot canviar de moneda. Imports en cèntims enters (`shared/utils/money.ts`), arrodoniment a l'alça a partir de mig cèntim.
- INICIAL (OR-3): el cost operatiu és treball valorat + costos directes coneguts; amb sessions sense valorar el resum diu «incomplet», en dona el motiu i el nombre, i el marge es calcula amb la part coneguda, etiquetat com a límit superior. La tarifa efectiva divideix l'import vigent per totes les hores tancades (també les no valorades). El resum general només inclou projectes d'àrees d'empresa i suma per moneda, sense conversió. Tenir permís d'imports no obre cap projecte: la visibilitat continua aplicant (404).
- INICIAL (OR-4): gestionar l'accés de client (convidar, canviar l'abast, revocar, tornar a donar) demana el permís «Publicació» (l'administració el té per defecte) i una sessió de navegador: cap token ni agent pot exposar dades a un client. Llistar els accessos admet token.
- INICIAL (OR-4): cada contracte declara `audience` (`internal` per defecte, `portal`, `all`). Un usuari de client només arriba a rutes `portal` i `all` (`/me`); la resta → 403 `forbidden`, abans de validar res. Les persones internes no fan servir rutes `portal`. A més, `scope.ts` no dona cap àrea ni projecte a un usuari de client (defensa en profunditat).
- INICIAL (OR-4): revocar conserva el compte i l'historial, tanca les sessions i impedeix obrir-ne de noves (hook de sessió de Better Auth); la petició següent respon 401. Tornar a donar accés reutilitza el mateix compte. Els agents tampoc poden obrir sessions de navegador.
- INICIAL (OR-5): l'objectiu i l'estat per al client tenen esborrany (`client_objective`, `client_status`) i còpia publicada (`published_*` amb autor i data); el portal només llegeix la publicada. L'estat per al client és independent de l'estat intern: `planned`, `in_progress`, `on_hold`, `in_review`, `delivered`. Compartir una fita és un acte de publicació (permís «Publicació», auditat). El portal mostra el nom del projecte però no dates internes, responsable ni descripció.
- INICIAL (OR-5): activar el portal, publicar i compartir fites admeten token (un agent amb permís «Publicació» pot fer-ho); donar accés a persones del client continua sent només amb sessió. Si un projecte canvia de client o d'àrea, el portal ho aplica en llegir (cap estat a sincronitzar).
- INICIAL (OR-6): qualsevol persona interna que veu el projecte pot redactar actualitzacions; publicar i retirar demana «Publicació». El text publicat és immutable (per corregir-lo: retirar i publicar-ne una de nova); una retirada no es torna a publicar. Markdown amb `markdown-it` 15.0.3 (MIT, fixat): HTML cru escapat, imatges desactivades (cap rastrejador remot), només enllaços `http(s)`/`mailto` amb `rel="noopener noreferrer nofollow"`; es renderitza al servidor i el portal rep `bodyHtml`.
- INICIAL (OR-7): la pujada és `multipart/form-data` a `POST /deliverables/:id/versions` (part `file` opcional i `note` en Markdown); una versió necessita fitxer o nota. Tipus per contingut: PDF, PNG/JPEG/GIF/WebP, ZIP i ofimàtica (OOXML/ODF pel nom dins d'un ZIP), text UTF-8 sense bytes nuls; la resta → 400 `file_type_not_allowed`; > 50 MB → 413. Clau d'emmagatzematge aleatòria (32 hex) a `FILES_DIR/<2>/<clau>`; el nom original només és metadada. Descàrregues sempre `attachment`, `no-store` i CSP `sandbox`. El portal no exposa cap id de fitxer: es descarrega per id de versió publicada. La descripció del lliurable és interna; al portal només hi ha el títol i les versions publicades. Arxivar un lliurable el treu del portal.
- Pendent (OR-7): una pujada sense `Content-Length` es llegeix sencera a memòria abans de comprovar la mida; per a fitxers grans o molts usuaris caldrà streaming amb límit.
- INICIAL (OR-8): comentaris només sobre lliurables. Són només d'afegir: un disparador de BD refusa qualsevol `UPDATE`, així l'audiència (i el text) no canvien mai. Escriure al fil del client des de dins demana «Publicació»; el fil intern és obert a qui veu el projecte. El client comenta només lliurables no arxivats, amb alguna versió publicada, de projectes que veu; al portal veu els autors pel nom (mai per id) i si són de l'equip.
- INICIAL (OR-9): `GET /api/v1/exports/data.json` es construeix només amb els serveis amb àmbit de les vistes (mai consultes pròpies a la BD, excepte les metadades dels fitxers dels lliurables visibles); inclou un text `about` que documenta unitats i relacions; els fitxers hi surten com a `storagePath` dins del volum + SHA-256 (els bytes viatgen amb la còpia del volum). Sense tokens, contrasenyes, invitacions, sessions ni auditoria. Si una part falla, falla tota l'exportació (mai una exportació incompleta en silenci). Els usuaris de client no poden exportar.
- INICIAL (OR-9): una prova garanteix que tot `data.code` que el servidor pot retornar té missatge en català; la sessió caducada o l'accés revocat porten a l'inici de sessió; pàgina d'error pròpia en català sense detalls interns; el portal mostra avisos.
- Cada ruta nova té contracte a `server/contracts/routes.ts` (C17, v0.2.0); les ordres amb efectes accepten `Idempotency-Key`.

## User stories & flows

1. **Economia.** Projecte → pestanya Economia (permís financer): revisar pressupost (import, hores, motiu) → historial de revisions; Configuració → Tarifes: nou període per persona o general; correcció retroactiva mostra impacte abans de confirmar.
2. **Costos.** Projecte → costos directes (descripció, import, data).
3. **Convidar client.** Client → Accessos → convidar usuari (tot el compte o projectes concrets) → enllaç o correu → el client crea contrasenya i entra a `/portal`.
4. **Publicar.** Projecte → activar portal → escriure actualització (esborrany) → publicar. Lliurable → pujar versió (esborrany) → publicar versió.
5. **Client.** `/portal` → projectes → seguiment (objectiu, estat, fites compartides, actualitzacions) → lliurables → versió → descarregar → comentar.
6. **Retirar / revocar.** Retirar una versió o actualització, o revocar un accés → la següent petició del client ja no la veu.
7. **Operació.** Exportar JSON portable; fer còpia; restaurar en instal·lació neta; executar la llista A01–A20.

## Architecture touchpoints

- `server/services/finance` — revisions, tarifes, costos directes, càlcul del resum; precisió decimal sense float.
- `server/services/portal` — **únic** punt de lectura del portal: consultes amb àmbit de client i projeccions explícites (`toPortalProject`, `toPortalDeliverable`…). Els handlers de `/api/v1/portal/**` no importen altres serveis de lectura.
- `server/services/publishing` — publicar / retirar actualitzacions i versions, transaccional i auditat.
- `server/services/files` — emmagatzematge a `FILES_DIR` amb clau generada, checksum, validació de tipus per contingut, descàrrega per stream amb comprovació d'autorització.
- `server/services/access` — rol `client`, concessions, revocació; invitacions amb abast `client`.
- `app/pages/portal/**` — navegació de client: projectes, seguiment, lliurables, compte.

## API

INICIAL, mateixes convencions que v0.1.0.

| Família | Recursos |
|---|---|
| Finance | `/projects/:id/budget-revisions`, `/cost-rates`, `POST /cost-rates/retroactive-correction` (preview + confirm), `/projects/:id/direct-costs`, `GET /projects/:id/finance-summary` |
| Client access | `POST /invitations` (`scope: client`), `/clients/:id/access`, `DELETE /clients/:id/access/:userId`, `/clients/:id/access/:userId/projects` |
| Publishing | `/projects/:id/updates`, `POST /updates/:id/publish`, `/withdraw`; `/projects/:id/deliverables`, `/deliverables/:id/versions`, `POST /deliverable-versions/:id/publish`, `/withdraw` |
| Files | `POST /files` (multipart), `GET /files/:id` (intern) |
| Comments | `/deliverables/:id/comments?audience=internal|client` |
| Portal | `GET /portal/projects`, `GET /portal/projects/:id`, `GET /portal/projects/:id/updates`, `GET /portal/projects/:id/deliverables`, `GET /portal/deliverable-versions/:id/file`, `GET/POST /portal/deliverables/:id/comments` |
| Exports | `GET /exports/data.json` |

## Schema

Afegeix a l'esquema de v0.1.0:

| Taula | Camps clau | Invariants |
|---|---|---|
| `user.role` | + `client` | — |
| `invitations` | + `scope='client'`, `client_account_id`, `project_ids` | abast fixat a la invitació |
| `client_access` | `user_id`, `client_account_id`, `all_projects bool`, `granted_by`, `granted_at`, `revoked_at` | un actiu per usuari; revocar no esborra |
| `client_project_access` | `client_access_id`, `project_id` | projecte del mateix client |
| `milestones` | + `shared_with_client bool` | — |
| `projects` | + `client_objective`, `client_status` (publicats) | portal només si `client_id` i àrea `business` |
| `cost_rates` | `user_id?` (null = general), `hourly_amount numeric(12,2)`, `currency`, `valid_from date`, `valid_to date?` | sense solapament per `user_id` (exclusió sobre `daterange`) |
| `direct_costs` | `project_id`, `description`, `amount numeric(14,2)`, `currency`, `incurred_on date` | moneda = moneda del projecte |
| `project_updates` | `project_id`, `body`, `status` (`draft`/`published`/`withdrawn`), `author_id`, `published_at`, `published_by` | — |
| `deliverables` | `project_id`, `title`, `description`, `status` | — |
| `deliverable_versions` | `deliverable_id`, `number`, `file_id?`, `body?`, `author_id`, `status`, `published_at`, `published_by`, `withdrawn_at` | `(deliverable_id, number)` únic; publicada = immutable |
| `files` | `storage_key`, `original_name`, `mime_type`, `size_bytes`, `sha256`, `owner_type`, `owner_id` | mai servit estàticament |
| `comments` | `resource_type`, `resource_id`, `audience` (`internal`/`client`), `author_id`, `body` | `audience` immutable |

Càlcul del cost: per sessió tancada, tarifa personal vigent a la data local d'inici; si no n'hi ha, la general (comptada a «hores amb tarifa general»); si no n'hi ha cap o la moneda no coincideix → cost incomplet amb motiu.

## Behaviors

Ordre de risc. Cada línia és una prova.

**Portal i aïllament (A12–A15)**
- P1 Un usuari de client només veu projectes del seu compte amb portal activat i, si té restricció, només els concedits.
- P2 Un ID de projecte, actualització, versió, fitxer o comentari d'un altre client → mateixa resposta `404` que un ID inexistent, per a consultar, comentar i descarregar.
- P3 Les respostes del portal no contenen tasques, estimacions, hores, imports, costos, marges, notes internes, comentaris interns, IDs d'usuaris interns ni esborranys — comprovat sobre el JSON, no la pantalla.
- P4 Revocar un accés o retirar una versió/actualització → la següent consulta i descàrrega fallen; la retirada no deixa rastre en noms ni comptadors del portal.
- P5 Un lliurable nou, una versió nova i una actualització nova són privats fins a publicar-los; publicar una versió no publica cap altra; publicar desa autor i data.
- P6 Un comentari intern no es pot passar a audiència de client per cap edició; el client no veu comentaris interns ni pot comentar recursos que ja no veu.
- P7 Un fitxer d'un recurs privat no es pot descarregar des del portal amb el seu ID.
- P8 Un projecte d'àrea personal o sense client no pot activar portal.

**Economia (A10, A11, A20)**
- P9 Revisar pressupost crea una revisió nova; l'inicial es conserva i el resum mostra inicial, vigent i desviació respecte de tots dos.
- P10 Crear un període de tarifa nou des d'avui no canvia el cost de cap sessió anterior.
- P11 La correcció retroactiva mostra sessions i import afectats, exigeix motiu i permís financer i queda auditada.
- P12 Sense tarifa personal s'aplica la general i es comptabilitza «X h amb tarifa general»; sense cap tarifa o amb moneda diferent → cost i marge «incomplets» amb motiu, mai 0.
- P13 Sessions obertes no entren al cost.
- P14 Marge = import net − cost operatiu directe conegut; sense import → «desconegut». Tarifa efectiva = import / hores tancades només si totes dues hi són i les hores > 0.
- P15 Cap endpoint, exportació ni log mostra tarifes, costos o marges a qui no té `can_view_finance`.
- P16 Dues tarifes de la mateixa persona amb períodes solapats → rebutjat a la BD.
- P23 Un cost directe en moneda diferent de la del projecte → rebutjat; els costos directes sumen al cost operatiu directe.

**Accés de client**
- P17 Una invitació de client crea un usuari amb rol `client` i la concessió de la invitació, en una transacció; una invitació usada, caducada o revocada no fa res i no revela si l'email existeix.
- P18 Un usuari de client no pot accedir a cap ruta interna (`/api/v1/*` fora de `/portal`), encara que conegui l'URL.

**Fitxers**
- P19 Fitxers més grans del límit o de tipus no permesos (per contingut, no per extensió) → rebutjats; noms interns generats; cap path traversal.
- P20 Markdown d'actualitzacions i comentaris es renderitza sanititzat; HTML o scripts injectats no s'executen.

**Operació (A18)**
- P21 L'exportació JSON conté les dades visibles per a l'actor i referències als fitxers, i es pot llegir sense Whitespring.
- P22 Una còpia de BD + `app_files` restaurada en una instal·lació neta conserva relacions, permisos, versions publicades i fitxers descarregables.

## Build tickets

### OR-1 — Revisions de pressupost

- **Goal:** ampliar pressupostos sense perdre l'historial.
- **Scope:** UI i API de `budget_revisions` (la revisió 1 ja existeix des de v0.1.0); resum amb inicial vs vigent; auditoria.
- **Deps:** v0.1.0
- **Done means:** es pot revisar el pressupost d'un projecte i el resum mostra la desviació respecte de l'inicial i del vigent.
- **Checklist:**
  - [x] P9

### OR-2 — Tarifes i costos directes

- **Goal:** valorar el treball segons la política confirmada.
- **Scope:** `cost_rates` amb exclusió de períodes, `direct_costs`, correcció retroactiva amb previsualització, pantalles amb permís financer.
- **Deps:** OR-1
- **Done means:** canviar una tarifa actual no altera cap cost històric i la correcció retroactiva queda auditada amb el seu impacte.
- **Checklist:**
  - [x] P10, P11, P16, P23

### OR-3 — Resum econòmic

- **Goal:** respondre cost, marge i tarifa efectiva amb honestedat.
- **Scope:** `finance-summary`, pestanya Economia, pàgina «Resum econòmic» a la navegació (només amb permís).
- **Deps:** OR-2
- **Done means:** el resum distingeix complet / incomplet, tarifa general, tancat / obert, i cap usuari sense permís hi accedeix per cap via.
- **Checklist:**
  - [x] P12–P15

### OR-4 — Accés de client

- **Goal:** donar i treure accés de portal per invitació.
- **Scope:** rol `client`, invitacions amb abast de client, `client_access`, `client_project_access`, revocació, pantalla Accessos a la fitxa del client.
- **Deps:** v0.1.0
- **Done means:** un client convidat entra només al portal i perd l'accés a la següent petició després de revocar-lo.
- **Checklist:**
  - [x] P17, P18, P4 (revocació)

### OR-5 — Portal: projectes i seguiment

- **Goal:** vista de seguiment del client.
- **Scope:** `server/services/portal`, `/portal` (projectes, seguiment, compte), activació de portal per projecte, objectiu/estat publicats, fites compartides; proves de projecció sobre JSON.
- **Deps:** OR-4
- **Done means:** un usuari de client veu només els seus projectes publicats i cap resposta conté camps interns.
- **Checklist:**
  - [x] P1–P3, P8

### OR-6 — Actualitzacions publicades

- **Goal:** comunicar l'estat al client de manera explícita.
- **Scope:** `project_updates` amb esborrany / publicar / retirar, Markdown sanititzat, auditoria.
- **Deps:** OR-5
- **Done means:** una actualització és invisible al portal fins a publicar-la i desapareix en retirar-la.
- **Checklist:**
  - [x] P4 (retirada), P5 (actualitzacions), P20

### OR-7 — Lliurables, versions i fitxers

- **Goal:** lliurar documents versionats amb control de publicació.
- **Scope:** `deliverables`, `deliverable_versions`, `files` (pujada, validació, emmagatzematge privat, descàrrega per stream), publicar / retirar versió.
- **Deps:** OR-5
- **Done means:** el client descarrega només versions publicades del seu projecte, i un ID de fitxer privat o d'un altre client no dona res.
- **Checklist:**
  - [x] P2 (fitxers), P5, P7, P19

### OR-8 — Comentaris

- **Goal:** conversa contextual sobre lliurables amb audiències separades.
- **Scope:** `comments` interns i de client sobre lliurables, a la UI interna i al portal.
- **Deps:** OR-7
- **Done means:** el client comenta un lliurable publicat i cap comentari intern pot arribar al portal.
- **Checklist:**
  - [x] P6, P20

### OR-9 — Exportació portable i errors

- **Goal:** dades recuperables sense Whitespring i errors útils.
- **Scope:** `data.json` amb referències a fitxers; revisió de missatges d'error i estats buits a intern i portal.
- **Deps:** OR-3, OR-8
- **Done means:** l'exportació es llegeix sense l'app i cap error del portal revela existència de recursos aliens.
- **Checklist:**
  - [x] P21, P2

### OR-10 — Restauració en net i verificació del llançament

- **Goal:** considerar la instal·lació apta per a dades de client.
- **Scope:** procediment de còpia i restauració a `docs/deployment.md`, restauració en instal·lació neta, `docs/verification.md` amb A01–A20, correcció de friccions del pilot intern.
- **Deps:** OR-9 · **execució sobre infraestructura real amb acord del propietari**
- **Done means:** una còpia restaurada en una instal·lació neta passa P22, i tots els criteris A01–A20 tenen una prova executada documentada.
- **Checklist:**
  - [x] P22 (local; amb una còpia de Dokploy de la v0.3.0, quan es desplegui)
  - [ ] llicència decidida abans de publicar el repositori (pendent del propietari)
