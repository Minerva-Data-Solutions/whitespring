# El portal de client, refet — spec

## Version & scope

**v0.48.0** (INICIAL) · [brief](../features/client-portal.md) · [mapa](../plans/client-portal/map.md) ·
[maqueta r6](../design/portal-client/claude-r6.html)

**Dins:** R1–R17 del brief. **Fora:** el que diu l'«Out of scope» del brief.

## Decisions locked

Del propietari, CONFIRMAT (2026-12-24): [què hi ha](../plans/client-portal/decisions/01-que-hi-ha-al-portal.md),
[publicar i retirar](../plans/client-portal/decisions/02-publicar-i-retirar.md) (un sol correu per publicació) i
[aspecte](../plans/client-portal/decisions/03-aspecte-i-recorreguts.md).

D'aquesta spec, INICIAL:

- **Noms.** Una petició de l'equip al client és un `client_ask` («Petició»). `client_requests` continua sent el que demana el
  client. No es barregen a la mateixa taula: tenen estats i qui respon oposats.
- **«Com va» fa servir els camps que ja hi ha:** `clientObjective` és l'esborrany i `publishedObjective` el publicat. L'app en
  diu «Com va» i en recomana 280 caràcters; un text antic més llarg es veu sencer. `clientStatus` i `publishedStatus`
  continuen a l'API, però el portal ja no en pinta l'etiqueta.
- **Pausa = `portalEnabled: false` amb el portal ja obert alguna vegada** (`portal_opened_at`). La regla d'avui
  (`portalVisible`) ja talla lectures, escriptures i correus. Tres estats: `not_open`, `open`, `paused`.
- **De qui és el torn es calcula, no es desa.** Una sola funció per a cada costat, compartida per l'inici del client, la
  pestanya del projecte i la fitxa del client: els números no es poden contradir.
- **No llegit = avisos no llegits** d'aquella conversa. No hi ha cap taula nova de lectures.
- **Fitxers a la pantalla:** les imatges (PNG, JPEG, GIF, WebP) de fins a 10 MB es veuen a dins; un PDF s'obre amb el visor
  del navegador; la resta es baixa. Una web ensenya l'adreça sencera i «Obre el web»: el servidor no la visita mai.
- **«Baixa-ho tot»:** ZIP sense comprimir, escrit en streaming amb `node:zlib` (`crc32`). Cap dependència nova.
- **L'equip que no pot publicar pot preparar.** Avui escriure l'esborrany de «Com va» demana «Publicació»; passa a demanar
  només veure el projecte, com les actualitzacions.

### Confirmat pel propietari sobre aquesta spec

CONFIRMAT (xat, 2026-12-24):

1. **Correu en un projecte acabat:** el de la persona de contacte; si no n'hi ha cap de vàlida, el correu de suport de
   l'empresa. És una opció nova de Configuració (`supportEmail`), buida per defecte: cap adreça va al codi. El de Minerva
   (`suport@minerva-ds.com`) s'hi escriu en desplegar. Sense cap dels dos, el portal no ensenya cap adreça.
2. **PDF sense miniatura:** una targeta amb el nom i «Obre el PDF».
3. **Una sola versió:** tot surt junt a la v0.48.0.

## User stories & flows

**Publicar:** preparar esborranys → «Revisa i publica» → comprovar cada element i qui ho veurà → publicar → un correu.

**Aprovar:** correu → inici → «Revisa» → aprovar o demanar canvis → rebut amb el següent que li toca.

**Respondre una petició:** inici → triar fitxers → enviar els que han arribat → l'equip ho mira → «ja ho hem mirat».

**Obrir un portal:** pestanya Portal → frase, fites, enllaços, novetat, contacte → qui hi entrarà → «Obre el portal».

On va a parar el que hi ha avui (les adreces antigues `?tab=…` hi redirigeixen):

| Avui | A partir d'ara |
|---|---|
| Projecte › Client › Actualitzacions, Lliurables, Documents, Portal | Projecte › **Portal** |
| Projecte › Client › Sol·licituds | «Ens toca» i Converses al Portal; `/requests` es manté igual |
| Projecte › Fites, interruptor «Compartida» | Es manté, i també des de «Fita» al Portal |
| Descripció interna, notes internes, tasques enllaçades, arxivar | Panell de detall de cada fitxer, document o conversa |
| Client › Dades › accés al portal | Client › **Portal** |

## Architecture touchpoints

- `server/services/portal.ts` es parteix en `server/services/portal/`: `access.ts` (concessió i visibilitat),
  `projections.ts` (l'única forma del que veu el client), `reads.ts` i `writes.ts`. Les projeccions reben un projecte ja
  autoritzat i `view: 'live' | 'draft'`: el client sempre passa `live`; la previsualització de l'equip fa servir les mateixes.
- Nous serveis: `portal/publications.ts`, `portal/turns.ts` (de qui és el torn), `portal/readers.ts` (qui hi entra, qui té
  invitació pendent, pausa), `portal/deliveries.ts`, `client-asks.ts`, `project-links.ts`, `zip.ts`.
- `publishUpdate`, `publishVersion`, `publishProjectInfo` i `setMilestoneSharing` continuen existint amb el mateix contracte i
  passen a ser una publicació d'un sol element. Les dues últimes segueixen sense enviar correu, com avui.
- `server/utils/handler.ts`: `sendInlineFile`, només per a imatges i PDF, `no-store`, `nosniff`, `frame-ancestors 'none'`.
  `sendStoredFile` no canvia.
- UI: `app/layouts/portal.vue` i `app/pages/portal/**`; `app/components/portal/*` (vistes compartides pel client i la
  previsualització, amb `readOnly`); `ProjectPortal.vue`, `ClientPortal.vue`. Se'n van `ProjectPortalCard`,
  `ProjectUpdates`, `ProjectDeliverables`, `PortalRequests` i `PortalDocuments` quan el que fan ja és al lloc nou.

## Schema

Migració `0064_client_portal`: només afegeix. Cap dada s'esborra ni canvia de significat.

- **`projects`** + `portal_opened_at`, `portal_opened_by`, `client_contact_id` (esborrany), `published_contact_id`,
  `client_info_by` (autor de l'esborrany), `client_info_revision int default 1`.
  Dades existents: `portal_opened_at = coalesce(published_at, updated_at)` si el portal està activat o ja s'hi havia publicat.
- **Configuració de la instal·lació** + `support_email` (null = sense).
- **`milestones`** + `share_draft boolean null` (null = cap canvi preparat), `share_draft_by`.
- **`deliverable_versions`** + `url`, `approval_requested boolean not null default true` (avui totes es poden decidir),
  `due_date date`, `revision int default 1`, `last_reminded_at`, `last_reminded_by`. `CHECK`: data només si demana aprovació.
  Fitxer o URL, mai tots dos (ho comprova el servei; el fitxer és a `files`).
- **`client_asks`**: `project_id`, `kind` (`files | photos | text | answer`), `title`, `detail`, `due_date`, `status`
  (`draft | published | withdrawn`), autor, publicat/retirat per i quan, `version`, `last_reminded_at/by`.
- **`client_ask_answers`**: `ask_id`, `body`, `created_by`, `submitted_at`, `withdrawn_at`, `reviewed_at/by`. Índex únic
  parcial: una sola resposta enviada i no retirada per petició.
- **`client_documents`** + `ask_answer_id` (null = pujada solta): conserva revisió, quota, antivirus i enllaços a tasques.
- **`project_links`**: `project_id`, `title`, `url`, `position`, `status`, `replaces_id`, autor, publicat/retirat, `version`.
- **`portal_publications`**: `project_id`, `published_by`, `published_at`, `reader_ids text[]`, `notified_at` (null = ningú hi
  podia entrar). **`portal_publication_items`**: `publication_id`, `kind`, `resource_id`, `snapshot jsonb` (títol i text curt
  de què va sortir i de què substituïa). Tots dos només s'afegeixen: un trigger en refusa `DELETE` i tot `UPDATE` menys el
  de `notified_at`.
- **`comment_deliveries`**: `comment_id` PK, `reader_ids text[]`, `delivered_at` (null = desada i sense entregar).
- **`client_thread_handled`**: `resource_type`, `resource_id`, `handled_through`, `by`: l'equip dona per llegit un «gràcies».
- **`client_requests`** + `follows_id` («Torna'n a parlar»).
- Avisos nous: `portal_published`, `portal_reminder` (client) i `client_ask_answered` (equip, a `PUSH_DEFAULT_KINDS`).
  `update_published` i `version_published` es conserven per a l'historial i la preferència, però ja no se'n creen. Qui tingui
  apagats els dos correus tindrà apagat també `portal_published`.

## API

Tot JSON i amb contracte. **P** = `approval: 'publish'` (els agents ho proposen). La resta d'escriptures de l'equip només
demanen veure el projecte.

| Ruta | Què fa |
|---|---|
| `GET /projects/{id}/portal` | Estat, qui ho veu, «Ens toca», «Esperem el client», «Ja fet» i esborranys |
| `GET /projects/{id}/portal/preview?view=live\|draft` | El portal sencer amb les projeccions del client |
| `PATCH /projects/{id}/portal` | Esborrany de «Com va» i contacte; obrir o posar en pausa (**P** només si porta `enabled`) |
| `GET /projects/{id}/portal/publications` | Què s'ha publicat i quin estat té ara cada element |
| `POST /projects/{id}/portal/publications` **P** | Publica `items[]` (1–50; `kind`, `id`, revisió); `open: true` també obre el portal. `Idempotency-Key` |
| `DELETE /projects/{id}/portal/drafts/{kind}/{itemId}` | Descarta un esborrany mai publicat (`confirm: 'destructive'`, auditat) |
| `PUT /projects/{id}/milestones/{mid}/share-draft` | Prepara ensenyar o amagar una fita |
| `POST /projects/{id}/links`, `PATCH /links/{id}` | Esborrany d'enllaç; editar-ne un de publicat en crea la substitució |
| `POST /links/{id}/withdraw` **P** | El treu del portal |
| `GET·POST /projects/{id}/asks`, `PATCH /asks/{id}` | Peticions. Publicada: només se'n canvia la data (**P**) |
| `POST /asks/{id}/withdraw` **P**, `/asks/{id}/remind` **P** | Retirar i recordar |
| `POST /ask-answers/{id}/review` | «Marca-ho com a mirat» (text o tot el grup de fitxers) |
| `POST /deliverables/{id}/versions` | + `url`, `approvalRequested`, `dueDate`; accepta JSON quan no hi ha fitxer |
| `PATCH /deliverable-versions/{id}` | Esborrany: tot. Publicada: només la data (**P**) |
| `POST /deliverable-versions/{id}/remind` **P** | Recorda una aprovació pendent |
| `POST /deliverable-versions/{id}/copy` | Esborrany nou, amb número nou, a partir d'una versió anterior o retirada |
| `POST /projects/{id}/portal/threads/{type}/{rid}/handled` | L'última resposta del client no en demana cap |
| `GET /clients/{id}/portal` | Projectes amb estat, torns, data més propera i qui hi entra |
| `PATCH /settings` | + `supportEmail` (només admin): correu de suport que veu el client si no hi ha contacte |
| `GET /files/{id}?view=1` | Mostra una imatge o un PDF a la pantalla |

Client (`audience: 'portal'`), a part de les rutes d'avui:

| Ruta | Què fa |
|---|---|
| `GET /portal/home` | «Et toca a tu» de tots els projectes, per data, i la llista de projectes |
| `GET /portal/projects/{id}` | + `contact`, `links`, fita actual; `contactEmail` només si és acabat (contacte o, si no, `supportEmail`) |
| `GET /portal/projects/{id}/news` | Novetats i versions publicades, barrejades per data |
| `GET /portal/projects/{id}/conversations` | Sol·licituds i fils de fitxers, amb no llegits i estat |
| `POST /portal/conversations/{type}/{id}/read` | Marca com a llegits els avisos d'aquella conversa |
| `POST /portal/asks/{id}/answers` | Obre una resposta (text) o un grup de fitxers; `Idempotency-Key` |
| `POST /portal/ask-answers/{id}/files`, `/submit`, `/withdraw` | Pujar d'un en un, enviar els que han arribat, retirar |
| `GET /portal/projects/{id}/files.zip` | L'última versió de cada fitxer compartit |
| `GET /portal/deliverable-versions/{id}/file?view=1` | Mostra una imatge o un PDF a la pantalla |

`POST /portal/projects/{id}/requests` accepta no portar `title` (surt de la primera línia) i `followsId`.

Codis nous: `publication_stale` (amb els elements afectats), `newer_version_published`, `approval_not_requested`,
`nothing_to_publish`, `ask_closed`, `answer_reviewed`, `answer_empty`, `reminded_today`, `no_readers`, `portal_paused`,
`invalid_url`, `not_viewable`.

Automatitzacions i webhooks: esdeveniment `client_ask.answered`. L'MCP rep les rutes de l'equip soles, pels contractes.

## Behaviors

Cada punt té almenys una prova de servei; els marcats **e2e**, també una de navegador.

### De qui és el torn

- **B1** (R1, R8) Al client li toca: l'última versió publicada que demana aprovació i no té decisió, i cada petició publicada
  sense resposta enviada. Ordre: data més propera, després sense data. Vençut diu «Havia de ser dilluns».
- **B2** (R8, R15) A l'equip li toca: un missatge del client sense resposta ni marcat com a llegit; canvis demanats sense
  cap versió posterior; una resposta o un document per mirar; una resposta sense entregar. Una aprovació va a «Ja fet».
- **B3** Els recomptes de la fitxa del client són la suma dels del projecte, sempre. Un projecte que qui mira no pot veure no
  hi surt ni hi suma.
- **B4** (R4) Demanar canvis passa el torn a l'equip; publicar la versió següent el torna al client.

- **B36** (R2) L'inici del projecte només porta el que és publicat: frase, fites compartides, novetats, contacte i enllaços. El
  que falta no hi deixa cap forat ni cap text de farciment. «Ara mateix» és la primera fita compartida no feta.

### Revisar i decidir

- **B5** (R3, e2e) Aprovar, demanar canvis i canviar de resposta sobre l'última versió publicada, amb nom i hora. Demanar
  canvis vol text.
- **B6** Una versió només per consultar no es pot decidir (`409 approval_not_requested`), no surt a «Et toca a tu» i el
  portal diu «No cal que responguis res».
- **B7** Una versió antiga és de només lectura i es diu quina s'està mirant.
- **B8** El text a mig escriure sobreviu a ampliar, comparar i tornar, i és d'aquella versió.

### Publicar i retirar

- **B9** (R10, e2e) Una publicació amb diversos elements crea un avís i un correu per persona, no un per element. El correu
  porta el projecte, els títols (cinc com a màxim) i l'enllaç; mai el cos, la frase ni la nota.
- **B10** Tot o res: si un element ha canviat, `409 publication_stale` i no se'n publica cap. Repetir amb la mateixa
  `Idempotency-Key` no publica ni envia dues vegades. Dues persones alhora: només una publica cada element.
- **B11** Retirar una versió torna l'anterior publicada amb la seva pròpia decisió, o cap. La decisió retirada queda a
  l'historial, marcada. Si no n'hi ha cap d'anterior, el fitxer desapareix. Mai surt cap correu.
- **B12** Una versió retirada no s'edita: `copy` en fa una de nova, amb un número nou i sense cap decisió.
- **B13** La revisió ensenya de cada element de qui és, què substitueix, el fitxer o l'adreça sencera i si demana resposta.

### Peticions

- **B14** (R4, R11, e2e) El client puja fitxers a un grup que l'equip no veu fins que s'envia. Els que fallen es poden tornar
  a provar sols; s'envien els que han arribat. Un grup sense enviar en 24 h s'esborra amb els seus fitxers.
- **B15** `photos` només accepta imatges. Es mantenen els tipus permesos, els 50 MB, la quota i l'antivirus.
- **B16** Es pot retirar tot el grup o un sol fitxer mentre no s'hagi mirat; retirat tot, la petició torna a tocar al client.
  Mirat: `409 answer_reviewed`. La retira qui l'ha enviada; tothom del compte que veu el projecte la veu.
- **B17** (R12) Recordar envia un avís i un correu a qui hi entra, un cop al dia per element com a màxim, i mai sobre una cosa
  ja contestada. En pausa o sense ningú: `409 portal_paused` / `409 no_readers`.

### Accés, pausa i primera obertura

- **B18** (R13) En pausa, el client rep 404 a tot el projecte i cap correu; l'equip pot preparar, publicar i respondre, i tot
  queda «sense entregar». En reobrir surt un sol avís amb el que s'ha acumulat.
- **B19** (R14) «Qui ho veurà» surt de la mateixa regla que el portal i separa qui hi entra, invitacions pendents i ningú.
  Els correus de les persones només els veu qui té «Publicació».
- **B20** Convidar des d'un projecte marca només aquell; des del client, cal triar. Passar de «tots» a «alguns» parteix de
  tots els actuals marcats i avisa que els futurs no hi entraran.
- **B21** Treure tot l'accés diu el nom i l'abast i demana confirmació.
- **B22** (R13, e2e) Preparar un portal comença sense cap fita ni enllaç marcat. «Obre el portal» publica i obre a la vegada,
  o no fa res.
- **B23** Sense client o en una àrea personal, la pestanya explica per què no hi ha portal.

### Previsualització

- **B24** (R9) La previsualització i el portal retornen les mateixes dades per al mateix projecte: una prova compara `live`
  amb el que rep un client de debò.
- **B25** «Com ho veu ara» no conté mai cap esborrany. Si s'hi arriba des del detall d'un esborrany: «Encara no s'ha publicat».
- **B26** Mirar-la no marca res com a llegit, no decideix i no escriu. No diu si el client ha llegit res.

### Privacitat i permisos

- **B27** Cap resposta del portal conté tasques, hores, imports, descripcions internes, notes, esborranys, qui ho ha revisat
  ni identificadors d'usuari. La prova recorre totes les rutes `portal`.
- **B28** (R2) Una persona de contacte ha de ser de l'equip, activa i veure el projecte. Si deixa de complir-ho, el portal no la
  mostra i l'equip rep l'avís a la pestanya. Un agent no en pot ser.
- **B37** (R6) En un projecte acabat, el correu és el del contacte vàlid; si no, `supportEmail`; si no, cap, i no en queda
  el forat. En un projecte obert no se n'ensenya mai cap: s'escriu des de «Escriu-nos».
- **B29** (R11) Les adreces són `http` o `https`, sense usuari ni contrasenya, i s'obren amb `noopener noreferrer`.
- **B30** (R16) Un agent crea esborranys, però publicar, retirar, recordar, obrir i canviar una data publicada li tornen
  `403 approval_required`. La llista tancada de `tests/proposals.test.ts` els inclou.
- **B31** (R6) En un projecte acabat, tota escriptura del client és `409 project_closed`; consultar i baixar funcionen.
- **B32** (R5, R17) Una resposta de l'equip en el fil d'un fitxer també avisa el client (avui no ho fa).

### Del jutge

Les deu troballes de la [ronda 5](../design/portal-client/judge/05-ui-ux/astra.md) que la maqueta encara té:

- **J1** Publicar una versió quan n'hi ha una de més nova publicada: `409 newer_version_published`. A la revisió, aquest
  esborrany no surt entre els publicables i ofereix «Fes-ne la versió 4».
- **J2** Contestar a qui ja no hi entra: «La Carla ja no hi té accés. Només ho veurà en Jordi», amb el botó «Envia a en
  Jordi». La previsualització no porta el nom de ningú que no hi entri; sense ningú, diu que és una mostra.
- **J3** La versió següent hereta si demana aprovació, i l'editor ho ensenya i ho deixa canviar. Sense aprovació, cap data.
- **J4** Dues pujades amb el mateix nom són dues files amb hora, i retirar-ne una no toca l'altra.
- **J5** Al fil d'un fitxer, canviar la decisió hi afegeix l'esdeveniment nou i marca l'anterior com a substituïda.
- **J6** L'estat d'enviament d'una resposta és el del moment d'enviar-la. Els accessos d'ara es diuen a part. Si ja hi ha una
  invitació pendent, no se'n proposa una altra.
- **J7** Després de decidir, el botó torna al mateix lloc que la capçalera: al projecte o a «Els teus projectes».
- **J8** Al mòbil, canviar de pàgina dins de la previsualització la comença per dalt; en tornar, es recupera la posició. La
  meitat amb les eines es diu «Feina i eines».
- **J9** Una web ensenya l'adreça sencera de la versió que es mira, i «Obre la versió 1» en una d'antiga.
- **J10** Un esborrany d'un company no es marca mai sol, ni quan és l'únic que queda.

Les de les rondes 1 a 4 ja són a la maqueta i s'han de conservar: els recorreguts de la ronda 4 són el guió de l'e2e.

### De la revisió de la interfície construïda

- **U1** Les marques de «Revisa i publica» es conserven en editar, cancel·lar i rellegir; només una revisió nova en posa.
- **U3** A «Converses», una decisió sense comentari posterior a l'últim missatge és el que diu la fila del fitxer i la puja.
- **U5** Sense ningú que hi entri, la previsualització diu que és una mostra i la fitxa del client diu que el que s'espera
  està pendent d'accés, no endarrerit.
- **U8** El rebut d'una resposta deixa mirar què s'ha enviat, i la resposta es veu al costat del que es demanava.
- **U9** Dos fitxers amb el mateix nom i minut es distingeixen pels segons i, si cal, per un número.
- **U13** L'avís d'una sol·licitud sense títol diu el tipus i el projecte, mai paraules del missatge.

### Accessibilitat i pantalles

- **B33** (R7, e2e) Tot el recorregut del client i el de publicar, només amb teclat; axe sense cap violació en clar i fosc.
- **B34** Cap desbordament de 320 a 1440 px. Al mòbil, objectius de 44 px i la barra d'accions sense tapar el focus.
- **B35** L'estat mai va només per color; un esborrany porta sempre la paraula.

## Build tickets

Cada tiquet acaba amb un recorregut que es pot fer servir. Les pestanyes velles es mantenen fins a l'OR-6. L'e2e sencer es
passa un cop, a l'OR-8.

### OR-1 — Publicar junt, amb un sol correu

- **Goal:** l'equip revisa els esborranys de «Com va» i novetats, els publica d'un cop i el client rep un correu.
- **Scope:** migració `0064`; `publications.ts`, `readers.ts`; `POST/GET …/portal/publications`; avís `portal_published`;
  rutes d'avui com a publicació d'un element; descartar esborranys; pestanya «Portal» amb la barra, la revisió i l'historial.
- **Deps:** cap.
- **Done means:** B9, B10, B13, B19 i J10 en verd; les proves d'avui de `portal` i `proposals` també.
- **Checklist:** [x] contractes i esquemes de resposta · [x] llista tancada de propostes · [x] preferències migrades ·
  [x] `docs/data-model.md`

### OR-2 — Versions: fitxer o web, aprovar i retirar

- **Goal:** l'equip comparteix una versió amb data i el client l'aprova o demana canvis des d'una pàgina pensada per a això.
- **Scope:** URL, aprovació opcional, data, `copy`; veure imatges i PDF; pàgina de revisió del client amb comparar i ampliar;
  retirar dient què torna.
- **Deps:** OR-1.
- **Done means:** B5–B8, B11, B12, B29, J1, J3, J7 i J9 en verd.
- **Checklist:** [x] `sendInlineFile` només per tipus detectat pel contingut · [x] versions d'avui: aprovació demanada

### OR-3 — Peticions al client i recordatoris

- **Goal:** l'equip demana fotos o un text amb data, el client ho envia des del mòbil i l'equip ho mira.
- **Scope:** `client_asks`, respostes, grups de fitxers, retirar, mirar, recordar; diàlegs de tots dos costats; esdeveniment
  `client_ask.answered`; neteja diària de grups sense enviar.
- **Deps:** OR-1.
- **Done means:** B14–B17 i J4 en verd.
- **Checklist:** [x] grups sense enviar fora de totes les llistes de l'equip · [x] quota i antivirus

### OR-4 — L'inici del client

- **Goal:** la Carla entra i sap què li toca i com va cada projecte.
- **Scope:** `turns.ts` (costat client), `GET /portal/home`, novetats, camí, enllaços, contacte; «Els teus projectes», inici
  del projecte i projecte acabat; correu de suport a Configuració; navegació d'ordinador i de mòbil; esborrany de fites, enllaços i contacte a l'equip.
- **Deps:** OR-2, OR-3.
- **Done means:** B1, B4, B28, B31, B36 i B37 en verd; captures comparades amb la maqueta a 390, 768 i 1440.
- **Checklist:** [x] cap menció de l'etiqueta d'estat · [x] sense res pendent, també ho diu

### OR-5 — Fitxers i converses del client

- **Goal:** el client troba qualsevol fitxer i segueix qualsevol conversa del projecte.
- **Scope:** pàgines Fitxers i Converses, no llegits, «Escriu-nos» amb un sol camp, «Torna'n a parlar», ZIP, avisos en fils de
  fitxers.
- **Deps:** OR-4.
- **Done means:** B32, J4 i J5 en verd; el ZIP s'obre a macOS i a l'iPhone.
- **Checklist:** [x] ZIP en streaming i sense fitxers no publicats

### OR-6 — La pestanya Portal de l'equip

- **Goal:** l'equip ho porta tot des d'una pàgina, amb una previsualització fidel.
- **Scope:** «Ens toca», «Esperem», «Ja fet», resposta i nota interna separades, «Què hi vols posar?», «Escriu-me la novetat de
  la setmana» (`client-update-draft`), previsualització; redireccions i retirada de les pestanyes velles.
- **Deps:** OR-1 a OR-5.
- **Done means:** B2, B24–B26, J2 i J8 en verd; la taula «on va a parar» comprovada punt per punt (R17).
- **Checklist:** [x] enllaços d'avisos i correus antics · [x] cap component orfe

### OR-7 — Preparar, obrir, pausar i qui hi entra

- **Goal:** obrir un portal nou en un pas i saber sempre qui ho veu, també des de la fitxa del client.
- **Scope:** preparació i primera obertura; pausa i reobertura; `deliveries.ts`; invitacions i accessos nous; pestanya
  «Portal» del client i `GET /clients/{id}/portal`.
- **Deps:** OR-6.
- **Done means:** B3, B18, B20–B23 i J6 en verd.
- **Checklist:** [x] entregar en acceptar una invitació, en ampliar un accés i en reobrir · [x] mai dos correus pel mateix

### OR-8 — Tancament

- **Goal:** la versió es pot publicar.
- **Scope:** refactor de tota la versió; B27, B30, B33–B35; e2e sencer; volta final del jutge **sobre l'app de debò**, amb
  l'objectiu del 9; `docs/` (`permissions`, `data-model`, `product-spec`, `decisions`, `verification`); changelog.
- **Deps:** OR-1 a OR-7.
- **Done means:** `test`, `typecheck`, `check:docs` i `test:e2e` en verd; migració provada sobre una còpia amb dades de la
  v0.47.0, amb el que el client ja veia encara visible.
- **Checklist:** [x] AGENTS.md · [x] `client-portal` a `docs/roadmap.md`
