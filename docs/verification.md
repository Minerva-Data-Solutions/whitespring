# Verificació

Proves executades i estat dels criteris d'acceptació (§21 del macro prompt). Només es marca «Complert» amb una prova executada.

## v0.7.0 — agents actius (publicada 2026-11-10)

| Tiquet | Prova | Resultat |
|---|---|---|
| OR-6 docs i verificació | Criteris A04, A15, A17 i A20 revisats amb l'evidència de la v0.7.0; `docs/integrations.md` nou (com es connecten agents i assistents, què poden fer, connexions sortints), permisos, decisions d'implementació, desplegament (`MCP_OAUTH` i guia d'actualització a la v0.7.0), README i changelog al dia; Configuració → API explica com connectar-se amb OAuth quan està activat i Integracions en mostra l'estat | `bun run test` 257/257, `bun run test:e2e` 201/201, tipus nets |
| OR-5 accessibilitat de les vistes noves | `bun run test:e2e`: 201/201, dues execucions seguides en verd. La matriu A19 té 48 vistes (s'hi afegeixen: la safata de propostes, la fitxa d'una proposta amb els textos editables i el formulari de rebuig, la llista de converses i el formulari de conversa nova, una conversa amb la proposta adjunta tancada i oberta, la pantalla de consentiment OAuth vàlida i la d'una petició invàlida, i els assistents connectats a Configuració → API) × escriptori/375 px × clar/fosc, sense cap violació d'axe ni excepció. Nou recorregut amb teclat (`e2e/keyboard-agents.spec.ts`, a escriptori i a 375 px): de la safata a una proposta, retocar-ne el text, aprovar-la (s'executa de debò per HTTP), obrir la proposta adjunta d'una conversa i respondre-hi; focus visible a cada pas i sense desplaçament horitzontal. El seed e2e porta un agent, tres propostes, una conversa i una connexió OAuth; el servidor e2e té `MCP_OAUTH=on` sense fer cap petició sortint (la dada del consentiment vàlid la respon la prova) | En verd; vitest 257/257, tipus nets |
| OR-4 OAuth per a MCP | `tests/oauth.test.ts` (7 proves: metadades RFC 9728/8414 sense DCR; validació de la petició — document del client, redirecció declarada amb el port lliure per a loopback, PKCE S256, `resource`, abast — i quines respostes no es redirigeixen mai; tot 404 amb OAuth apagat; codi + PKCE → tokens com la persona amb l'abast triat (mai més del demanat), i un codi reutilitzat revoca la connexió; verificador, redirecció o client equivocats → `invalid_grant`, consentiment denegat → `access_denied`, cap consentiment amb token; refresh rotat i reutilització que ho revoca tot (auditat); desconnexió per la persona i pel client (RFC 7009), persona desactivada i OAuth apagat; amb escriptura, el que surt fora es converteix en proposta que la mateixa persona confirma, i l'assistent no la pot aprovar ni veu les eines d'aprovar) + guarda nova que impedeix executar les proves contra una BD que no sigui de proves + prova real en local amb `MCP_OAUTH=on` i el document de metadades públic de Claude Code: descoberta i 401 amb `resource_metadata`; sense sessió → login → consentiment; permís amb escriptura → codi a un receptor loopback → token; reutilitzar el codi revoca la connexió; amb una connexió nova, MCP, `approval_required` en publicar, proposta «via Claude Code» que l'assistent no pot aprovar i que la persona aprova a la web; refresh rotat; desconnexió a Configuració → API | En verd; suite completa 257/257, `bun run test:e2e` 163/163, tipus nets |
| OR-3 eines i prompts curats | `tests/assist.test.ts` (6 proves: setmanes ISO; resum setmanal d'un projecte amb fet, en curs, bloquejat, vençut, hores retallades a la setmana, pressupost en hores, sol·licituds i cap import, abast per persona i errors (`invalid_user`, 404, `invalid_week`); esborrany per al client només amb el que el client veu i les tasques fetes a part, sense imports ni noms interns al text; propera tasca amb l'ordre i els motius, bloquejades a part i res d'invisible; planificar la setmana determinista, sense escriure, dins de 9–17 de dilluns a divendres, sense solapaments, màxim 8 h al dia, el que no hi cap reportat i les hores registrades descomptades; eines al grup per defecte dels agents i un prompt en català per eina amb totes les variables omplertes) + harness de contractes amb respostes plenes + prova real per MCP: `prompts/list` i `prompts/get`, esborrany, propera tasca, pla de la setmana → `createBlock` amb el primer suggeriment → el pla següent només proposa el que falta | En verd; suite completa 250/250, tipus nets |
| OR-2 converses amb agents | `tests/threads.test.ts` (5 proves: una persona obre una conversa sobre una tasca, l'agent la llegeix a la safata amb cursor i Markdown segur, respon de manera idempotent, la seva marca de lectura avança i la persona rep un sol avís sense el text fins que llegeix; només els participants la veuen (404 a l'admin i a la resta, també a la safata), convida només qui l'ha oberta i mai un segon agent; qui pot obrir-ne amb qui i amb quin recurs (les dues bandes l'han de veure), i un agent que n'obre una amb una persona; proposta adjunta que la persona aprova des del fil, i un participant sense permís no en veu el contingut; arxivar, agent desactivat fora dels fils amb l'historial conservat, missatges només d'afegir i auditoria) + harness de contractes i MCP + prova real: l'admin local obre una conversa des del projecte, l'agent llegeix la safata per MCP, crea un esborrany, en proposa la publicació i respon amb la proposta; la UI la mostra sola (enviat → respost), l'admin l'aprova des del fil i l'avís queda llegit; 375 px sense desbordament | En verd; suite completa 244/244, `bun run test:e2e` 163/163, tipus nets |
| OR-1 propostes amb aprovació | `tests/proposals.test.ts` (11 proves: marca a les rutes i a certs cossos; guarda amb la llista tancada de rutes que surten fora i detecció de rutes noves sense marca; un agent proposa publicar i el responsable aprova, s'executa com l'aprovador amb `via`, l'auditoria de la publicació porta l'agent i el propietari de l'agent rep el resultat; validació en proposar (rutes desconegudes, lectures, rutes de sessió o d'administració, entrada invàlida, recursos que l'agent no veu); visibilitat i aprovació només per a qui té el permís i veu el projecte, i permís perdut abans d'aprovar → no s'executa res; edició només de textos amb historial i `version`; un pas que falla atura la resta; tres aprovacions concurrents executen una sola vegada; rebuig amb comentari i caducitat als 7 dies; propietari de l'agent; credencial d'execució i auditoria `via`) + harness de contractes i MCP + prova real per HTTP i navegador: un agent amb token rep `403 approval_required` en publicar (API i MCP), proposa editar i publicar una actualització, l'admin local en retoca el text a la UI i l'aprova; l'actualització queda publicada amb el text revisat i `update.publish` audita l'admin amb `proposedBy` de l'agent | En verd; suite completa 239/239, `bun run test:e2e` 163/163 (la matriu A19 amb les vistes noves és l'OR-5), tipus nets |

## v0.6.0 — portal de client (publicada 2026-11-10)

| Tiquet | Prova | Resultat |
|---|---|---|
| OR-7 docs i verificació | Criteris A12–A15 revisats amb l'evidència de la v0.6.0; `docs/` (permisos, decisions, desplegament amb el perfil `antivirus` i la guia d'actualització), changelog i README d'ordres al dia | `bun run test` 228/228, `bun run test:e2e` 163/163, tipus nets |
| OR-6 accessibilitat de les vistes noves | `bun run test:e2e`: 163/163 — matriu de 39 vistes × escriptori/375 px × clar/fosc amb axe sense cap violació (cap excepció), recorregut amb teclat de l'admin i del client a escriptori i 375 px; els recorreguts amb teclat, 3 de 3 execucions seguides en verd després d'esperar el layout | En verd; vitest 228/228 |
| OR-5 avisos del client | `tests/client-notices.test.ts` (4 proves: una publicació arriba a tots els usuaris client que veuen el projecte, a la safata i per correu, sense contingut; la resposta de l'equip avisa qui va obrir la sol·licitud i qui hi ha respost, no tot el compte, el fil intern no avisa ningú, resoldre amb missatge també avisa i una sol·licitud registrada per l'equip no té autor client; preferència per tipus que talla el correu però no la safata, lectura per persona, cada públic només els seus tipus i l'equip ja pot desactivar els tipus nous; accés revocat → cap avís i 401) + harness + navegador: l'admin publica i respon → el client de prova veu tots dos avisos a la campaneta del portal i les tres preferències | En verd; suite completa 228/228, tipus nets |
| OR-4 documents del client | `tests/client-documents.test.ts` (4 proves: pujada al projecte i a una sol·licitud, visible per a tot el compte amb projecció exacta, a dins pendents de revisió amb veredicte i sol·licitud, un sol avís per tanda, baixada interna; política del client i quota, sense restes en refusar; revisió, tasques del mateix projecte, retirada només pel qui l'ha pujat, arxivat fora del portal i conservat, desarxivar; altres clients, projectes acabats i sol·licituds tancades no admeten pujades) + harness de contractes + navegador: el client de prova puja un PDF pel formulari (multipart real) → pendent de revisió; un ZIP per HTTP → 400; l'admin el veu a la pestanya i el marca com a revisat | En verd; suite completa 224/224, tipus nets |
| OR-3 pujades segures i antivirus opcional | `tests/uploads.test.ts` (7 proves: política del client — OOXML/ODF reals, CSV, sense ZIP genèric, sense extensió d'Office sobre un ZIP qualsevol, sense HTML com a text — i l'equip conserva ZIP; macros refusades per a tothom, també amb el marcador partit entre dos trossos i sense restes a disc; sense `CLAMD_HOST` «no analitzat»; amb un `clamd` fals que parla INSTREAM: net → `clean`, EICAR → 400 auditat sense restes; fail-closed amb `clamd` caigut, sense resposta o refusant la mida → 503; quota d'1 GB, propi per client només per l'admin, càlcul d'ús i reserva dins la transacció; 30 pujades per hora) + prova manual amb ClamAV real (`clamav/clamav-debian:1.4.6_base`, signatures del dia): EICAR detectat, fitxer net i fitxer de 40 MB amb `StreamMaxLength=52M` acceptats | En verd; suite completa 220/220, tipus nets |
| OR-2 sol·licituds del client | `tests/requests.test.ts` (5 proves: el client obre i respon, l'equip parla en dos fils i el client no veu mai l'intern, projecció exacta del portal, avisos al responsable i a qui ha respost; estats només per l'equip amb `version` (409) i motiu obligatori per descartar, sol·licitud tancada sense respostes del client i reobertura per l'equip; tasques creades i enllaçades del mateix projecte sense canviar l'estat ni sortir al portal; visibilitat per compte i per concessió, 404 a altres clients i a qui no veu el projecte, sol·licitud registrada per l'equip; projectes acabats sense noves ni respostes) + harness de contractes + navegador: el client de prova obre una incidència → l'admin la veu a la safata, respon al client, crea una tasca enllaçada i la resol amb nota | En verd; suite completa 213/213, tipus nets |
| OR-1 aprovació de versions i projectes acabats | `tests/approvals.test.ts` (4 proves: un estat per versió on mana la darrera decisió, historial conservat i comentari al fil del client, disparador que impedeix modificar o esborrar; només la darrera versió publicada, una versió nova comença pendent i una de retirada ja no es pot decidir; altres clients i esborranys → 404 i avís a l'equip sense el comentari; projectes acabats en només lectura per a decisions i comentaris) + projeccions exactes del portal actualitzades + harness de contractes + navegador: el client de prova demana canvis amb comentari → el comentari surt al fil → aprova; a dins, l'estat «Aprovada», l'historial i els dos avisos | En verd; suite completa 208/208, tipus nets |

## v0.5.1 — contrast del color de marca (publicada 2026-11-10)

| Canvi | Prova | Resultat |
|---|---|---|
| Text llegible sobre el color de marca | `tests/contrast.test.ts` (tria clar o fosc segons el contrast; amb `#e16c50`, fosc a 5,39:1) + `bun run test:e2e` amb la marca taronja de producció a tota la matriu | En verd; suite completa 204/204, e2e 125/125, tipus nets |

## v0.5.0 — ús diari i pilot (publicada 2026-11-10)

| Tiquet | Prova | Resultat |
|---|---|---|
| OR-9 docs i verificació | Criteris A01–A20 revisats contra la v0.5.0 (A04, A11, A13, A17, A19 i A20 amb evidència nova; B24 automatitzat); docs al dia (`decisions`, `permissions`, `deployment`, README, AGENTS, changelog); sense referències a Minerva al codi fora del connector opcional Minervaly | `bun run test` 203/203, `bun run test:e2e` 125/125, tipus nets |
| OR-8 accessibilitat i pujades grans | Suite `e2e/` (Playwright 1.65 + axe 4.14, build de producció contra `whitespring_e2e` recreada amb dades fictícies, una sessió per rol): 125/125 en verd (matriu A19 i recorregut amb teclat). Correccions: menú lateral amb botó real i overlay ocult als lectors, noms accessibles que contenen el text visible (paleta, campaneta, blocs, temporitzador), contrast del text atenuat, etiquetes, capçaleres i pestanyes, capçaleres de taula sense text, ordre de títols, diàleg de temps amb nom, pestanyes amb ← → Inici Fi i tabulació itinerant, focus atrapat als diàlegs modals, estadístiques i Avui sense desbordar a 375 px, fragments de codi desplaçables amb teclat. Pujades: `tests/deliverables.test.ts` (2 proves més: el fitxer va a disc per trossos amb mida, SHA-256 i tipus, un text partit dins d'un caràcter multibyte continua sent text; per sobre del límit → 413 sense restes a disc, binari desconegut → 400); el handler comprova permisos abans de llegir el cos i fa servir `busboy` | En verd; suite completa 203/203, tipus nets |
| OR-7 portal a punt per al pilot | `tests/pilot.test.ts` (3 proves: publicar una actualització o una versió avisa exactament les persones client que veuen el projecte, sense cos, nota ni descripció interna, i els esborranys no avisen; accés revocat, portal desactivat o sense SMTP → cap correu; text d'ús i privacitat només per a l'admin, públic, renderitzat amb l'HTML escapat i sense enllaços `javascript:`, buit = sense enllaç) + harness de contractes + navegador amb Mailpit local: invitació de client per correu → acceptar → publicar «Primera setmana» → correu en català amb el nom del projecte i l'enllaç al portal; `/legal` mostra el text i la pàgina d'entrada l'enllaça | En verd; suite completa 201/201, tipus nets |
| OR-6 importador CSV | `tests/imports.test.ts` (4 proves: lectura de cometes, `;`, BOM i CRLF; la previsualització no escriu res, la importació ho crea tot de cop (client, projecte per hores, tasca assignada i avisada després de confirmar), reimportar salta totes les claus i un fitxer posterior pot penjar tasques d'un projecte ja importat; qualsevol error → res importat, amb fila i columna de cada problema; mateixes regles de visibilitat: ni àrees privades alienes ni tasques en projectes que no veu, clients refusats) + harness de contractes + navegador a Configuració → Importació: plantilla → previsualització (4 files) → importació → tornar-la a pujar dona 0 per crear i 4 ja importades; un fitxer amb errors els llista per fila | En verd; suite completa 198/198, tipus nets |
| OR-5 serveis per hores | `tests/hourly.test.ts` (4 proves: arrodoniment a l'alça per sessió i preu vigent el dia local d'inici, les no facturables no compten, un preu nou no toca el passat; sense preu → «sense preu» i resum incomplet, mai 0, marge = meritat − cost i totals per moneda; canviar el preu o l'arrodoniment amb sessions afectades demana motiu i queda auditat, `version` caducada → 409; només amb «Imports», només per a projectes per hores, sense solapaments i amb la moneda bloquejada) + harness de contractes + navegador: crear un projecte per hores (arrodoniment 15 min), dues sessions de 10 i 50 min, preu de 60 €/h retroactiu → la vista prèvia demana motiu (0 → 75 EUR), Economia mostra 75.00 EUR meritats | En verd; suite completa 194/194, tipus nets |
| OR-4 planificació més àgil | `tests/planning.test.ts` (3 proves més: còpies a la mateixa hora local encara que canviï l'horari d'estiu, totes o cap i una sola vegada per `Idempotency-Key`; qui no veu el bloc no el pot copiar; càrrega per persona i dia partida a mitjanit local que no compta els blocs de tasques que qui consulta no veu, ni tan sols de l'àrea personal) + harness de contractes + navegador: «Planifica» des de la llista de tasques → diàleg → bloc creat; a Planificació, fletxes, Maj+↓ i `d` mouen, allarguen i copien el bloc mantenint-hi el focus; ← → i `w` canvien de setmana; la càrrega de l'equip i del dia s'actualitza; `l` des d'Avui obre la paleta i després el diàleg | En verd; suite completa 190/190, tipus nets |
| OR-3 dreceres, paleta i cerca | `tests/search.test.ts` (3 proves: només el que la persona pot veure, àrea personal invisible per a altres i clients refusats, consulta escapada i acotada) + navegador: ⌘K troba una tasca; `g p` navega; `t` → tasca → inicia el temporitzador i `t` l'atura; `c` → projecte → títol → Enter crea la tasca; `?` obre l'ajuda; cap drecera actua mentre s'escriu en un camp | En verd; suite completa 187/187, tipus nets |
| OR-2 avisos | `tests/notifications.test.ts` (5 proves: tasca assignada sense autoassignació ni destinataris sense visibilitat, comentari del client al responsable i participants sense copiar el text, resum diari idempotent, sessió llarga una vegada, safata pròpia, llegits i correu segons preferència) + navegador: una altra persona assigna una tasca → campaneta amb comptador, missatge en català a l'hora local, clic obre el projecte i el marca com a llegit | En verd; suite completa 184/184, tipus nets |
| OR-1 correu i restabliment | `tests/mail.test.ts` (7 proves: SMTP opcional, invitacions per correu fora de la petició, reintents i abandonament després de 5 errors sense guardar el missatge d'error, invitació de client, autoservei amb la mateixa resposta per a qualsevol adreça, sense SMTP no s'envia res, enllaç de l'admin d'1 h i caducat, qui en pot generar) + navegador amb Mailpit local: «He oblidat la contrasenya» → correu en català amb l'enllaç → contrasenya nova → entra; l'enllaç ja no serveix; una adreça desconeguda no rep res | En verd; suite completa 179/179, tipus nets |

## v0.4.0 — agents i MCP (publicada 2026-11-10)

| Tiquet | Prova | Resultat |
|---|---|---|
| OR-4 connexió (M12) | Navegador: Configuració → API mostra els blocs de Codex i Claude Code amb l'URL real i els grups triats. Client MCP oficial (`@modelcontextprotocol/client` 2.4.0, fora del projecte) contra `nuxt dev`: connecta (2025-11-25), 33 eines, `today`, `dryRun`, `getTask` inexistent → error d'eina `not_found` | Correcte. Pendent: Codex i Claude Code reals, i l'era 2026-07-28 del protocol |
| OR-3 servidor MCP (M5–M11) | `tests/mcp.test.ts` (6 proves: grups, exclusions, abast i admin, entrada = contracte sense col·lisions, mapatge a la petició HTTP, validació sense transformar) + client JSON-RPC contra `nuxt dev`: 401 amb `WWW-Authenticate` (i `invalid_token`), `Origin` aliè 403, `/.well-known/oauth-protected-resource` 404, `initialize`, 33 eines per defecte / 77 amb `all`, grup desconegut 400; `dryRun` no crea res; `createTask` + `getTask` idèntic a l'HTTP; error de validació i `stale` com a errors d'eina; auditoria amb `token_id`; token `read` → 11 eines de lectura; cada crida compta al límit | En verd; suite completa 172/172, tipus nets. Desviació M8 a l'spec |
| OR-2 esquemes de resposta (M4) | `tests/contracts.test.ts` (3 proves: totes les rutes JSON cobertes, cap recurs com a objecte obert, cada resultat de servei encaixa sense camps no documentats) + inspecció de l'OpenAPI generada: 54 esquemes; només `openapi.json` i `exports/data.json` oberts a propòsit | En verd; suite completa 166/166, tipus nets |
| OR-1 límits per token (M1–M3) | `tests/rate-limit.test.ts` (5 proves: valors per defecte i configurables, 429 amb `retryAfter`, pressupostos separats de lectura i escriptura, finestra que es renova, concurrència de 25 peticions → exactament 10 acceptades, neteja de finestres velles) + `curl` contra `nuxt dev` amb límits 5/3: `RateLimit-Remaining` baixa 4→0, la sisena lectura i la quarta escriptura reben 429 amb `Retry-After`; una petició sense token no porta capçaleres de límit | En verd; suite completa 163/163, tipus nets |

## v0.3.0 — economia i portal (publicada 2026-11-09)

| Tiquet | Prova | Resultat |
|---|---|---|
| OR-1 revisions de pressupost (P9) | `tests/finance.test.ts` (5 proves) + navegador (revisar a Edita → historial; Hores → desviació respecte de l'inicial) | En verd; suite completa 113/113, tipus nets |
| OR-10 restauració en net (P22) i A01–A20 | Restauració Compose → instal·lació neta (secció OR-10) + taula de criteris actualitzada | P22 complert en local; A19 continua parcial |
| OR-9 exportació portable i errors (P21, P2) | `tests/export.test.ts` (5 proves: contingut visible i res més, només JSON pla, imports només amb permís, el client no exporta, cada codi d'error té missatge català) + `curl` i navegador: exportació com a admin (adjunt JSON, el SHA-256 del fitxer coincideix amb el volum), client → 403, ruta inexistent → pàgina 404 en català | En verd; suite completa 158/158, tipus nets |
| OR-8 comentaris (P6, P20) | `tests/deliverables.test.ts` (4 proves més: separació d'audiències, immutabilitat també per SQL, el client no comenta el que no veu, sanitització) + `curl` i navegador: el client comenta, l'equip escriu al fil intern i respon al del client; el client rep només el seu fil i cap text intern | En verd; suite completa 153/153, tipus nets |
| OR-7 lliurables, versions i fitxers (P2, P5, P7, P19) | `tests/deliverables.test.ts` (7 proves: tipus per contingut, privat fins a publicar, una versió no en publica cap altra, descàrrega només publicada i retirada, 404 per a client aliè, clau generada, SHA-256, límit i tipus refusats, immutabilitat, descàrrega interna per visibilitat) + `curl` i navegador: pujada multipart amb token, un `.exe` amb nom `.pdf` → 400, capçaleres d'adjunt/`no-store`/`sandbox`, publicar a la UI, el client descarrega els mateixos bytes i no veu la descripció interna | En verd; suite completa 149/149, tipus nets |
| OR-6 actualitzacions publicades (P4, P5, P20) | `tests/portal.test.ts` (4 proves més: privada fins a publicar, retirada sense rastre, 404 per a projecte aliè, sanitització) + navegador i `curl`: redactar i publicar des de la pestanya → el client rep HTML net (el `<script>` arriba escapat, l'enllaç amb `noopener`) → retirar → el client ja no la veu | En verd; suite completa 142/142, tipus nets |
| OR-5 portal: projectes i seguiment (P1–P3, P8) | `tests/portal.test.ts` (6 proves més, inclosa la de frontera de serveis) + navegador i `curl`: activar el portal, desar l'esborrany, publicar i compartir una fita des de la UI interna → el client veu objectiu, estat i fita a `/portal`; id desconegut → 404; la càrrega SSR del client no conté configuració interna | En verd; suite completa 138/138, tipus nets |
| OR-4 accés de client (P17, P18, P4) | `tests/portal.test.ts` (6 proves) + `curl` i navegador: invitar des de la fitxa del client → acceptar → el client només veu `/portal` i `/me` (rutes internes 403, pàgines internes → `/portal`); revocar → la sessió respon 401 i no pot tornar a entrar; tornar a donar accés → entra | En verd; suite completa 132/132, tipus nets |
| OR-3 resum econòmic (P12–P15) | `tests/finance.test.ts` (5 proves més: cas complet, cas incomplet amb motius i sessió oberta, import desconegut i sense hores, cap via sense permís, resum per moneda) + navegador (pàgina Resum econòmic i pestanya Economia: 105.00 de treball + 89.90 directes) | En verd; suite completa 126/126, tipus nets |
| OR-2 tarifes i costos directes (P10, P11, P16, P23) | `tests/finance.test.ts` (8 proves més: aritmètica en cèntims, períodes, correcció retroactiva, exclusió a la BD, tarifa general i moneda, agents, costos directes, àrea personal) + navegador (tarifa general retroactiva amb motiu; cost directe al projecte) | En verd; suite completa 121/121, tipus nets |

### Simulacre amb una còpia real de Dokploy (2026-11-09, v0.3.0)

Còpia manual de la base de dades de producció des de Dokploy (`2026-11-09T21-54-41-073Z.sql.gz`, format `pg_dump -Fc` comprimit) baixada i restaurada en una instal·lació Compose neta i local: `pg_restore` sortida 0, `migrate` «up to date» (10 migracions), 34 taules, `/ready` 200. L'exportació JSON llegida amb el mateix token a producció i a la còpia restaurada és **idèntica**. Producció encara no té fitxers pujats: la part de volum es repetirà quan n'hi hagi. Instal·lació i còpia esborrades després.

### OR-10 — restauració en una instal·lació neta (2026-11-09, local)

Imatge de producció (`docker compose build`), dues instal·lacions Compose d'usar i llençar amb el mateix `APP_URL` i secret:

1. **A**: `up --wait` → `/ready` 200 → `whitespring-bootstrap` → dades creades només per `/api/v1` (`scratchpad`, script `api.py seed`): admin, una membre sense accés a l'àrea, client amb contacte, projecte amb pressupost revisat, tarifa general, hores, cost directe, portal publicat, fita compartida, actualització publicada i una d'esborrany, lliurable amb v1 publicada (PDF) i v2 esborrany, usuària de client per invitació, comentari del client i un d'intern.
2. Còpia segons `docs/deployment.md`: `pg_dump -Fc` (94 KB) + `tar` del volum `app_files` (2 fitxers); A aturada.
3. **B** neta: `up --wait db` → `pg_restore --clean --if-exists` (sortida 0) → volum nou amb el `tar` i `chown 1000` → `up --wait`: `migrate` «up to date», `app` healthy, `/ready` 200.
4. Mateixes 18 lectures a A i B com a admin, membre i clienta (`api.py snapshot`): **cap diferència**. Inclou: la membre no veu el projecte (llista buida, per id 404), la clienta rep 403 a rutes internes, resum econòmic 170.00 / marge 2230.00, revisions 1 i 2, portal amb objectiu, fita i actualització publicats, només la v1, el SHA-256 del PDF descarregat pel portal idèntic, comentaris per audiència, i cap text intern ni esborrany al portal.

| Comprovació | Resultat |
|---|---|
| Inici de sessió amb les contrasenyes d'abans (Better Auth) | Correcte a B |
| Relacions, permisos i àmbits | Idèntics (P22) |
| Versions publicades i esborranys | v1 publicada / v2 esborrany a totes dues |
| Fitxer al volum restaurat | Es baixa pel portal amb el mateix SHA-256 |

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
| A01 | Complert | Compose net + bootstrap d'un sol ús (`tests/access.test.ts`) + persistència; desplegat a Dokploy (secció «Desplegament a Dokploy»). Repetit a l'OR-10 amb la imatge de la v0.3.0. |
| A02 | Complert | Marca i dades configurables sense codi (`tests/areas.test.ts › branding`); res de Minerva al codi. |
| A03 | Complert | `tests/work.test.ts` (client + projecte amb pressupost + fita + tasca; relacions creuades → 400). |
| A04 | Complert | Projectes personals i àrees privades invisibles en llistes, per ID, a la fitxa de client, a CSV, a blocs i a Avui (`work`, `planning`). v0.5.0: també a la cerca (`search`), a la càrrega de planificació, que no en suma ni les hores (`planning › OR-4`), a l'importador (`imports`) i als avisos (`notifications`). v0.7.0: les converses amb agents només les veuen els participants, i l'admin tampoc (404 a totes les rutes, safata inclosa); les propostes només les veu qui les ha fetes, la persona responsable de l'agent i qui les pot aprovar i veu el projecte; les eines d'assistència només calculen sobre el que veu l'actor (`threads`, `proposals`, `assist`). |
| A05 | Complert | `tests/planning.test.ts › a task has several blocks…`. |
| A06 | Complert | Estat recuperat del servidor (`time.test.ts`); la UI el refresca en carregar i en tornar a la pestanya. |
| A07 | Complert | Starts concurrents → 1 sessió; stop duplicat no suma; switch sense forat ni solapament (`time.test.ts`). |
| A08 | Complert | Intervals negatius rebutjats; solapaments rebutjats també en concurrència (restricció `EXCLUDE`). |
| A09 | Complert | Sessió que travessa mitjanit i canvi d'hora del 25/10/2026 a Europe/Andorra (`time.test.ts`). |
| A10 | Complert | Hores tancades vs provisionals (`planning`); pressupost inicial i revisat amb desviació respecte de tots dos (`finance › OR-1`); cost complet / incomplet amb motius, sessions obertes fora, sense import → desconegut, sense hores → sense tarifa efectiva (`finance › OR-3`). |
| A11 | Complert | Un període nou no canvia cap cost passat; tot canvi que toca hores treballades és una correcció retroactiva amb previsualització, motiu i auditoria; períodes sense solapar a la BD (`finance › OR-2`). v0.5.0: el mateix per al preu per hora i l'arrodoniment dels projectes per hores (`hourly`). |
| A12 | Complert | Només projectes del compte, amb portal activat i concedits; versions publicades; id d'un altre client → mateix 404 per consultar, comentar i descarregar (`portal › OR-5`, `deliverables › OR-7/OR-8`). v0.6.0: el mateix per decidir una versió, obrir, llegir i respondre sol·licituds, i pujar, baixar i retirar documents; un projecte no concedit al mateix compte també respon 404, i un d'acabat només es pot llegir (409 `project_closed`) (`approvals`, `requests`, `client-documents`). |
| A13 | Complert | Projeccions explícites comprovades sobre el JSON (claus exactes, cap text intern, cap id intern) (`portal › P3`, `deliverables › P5`, comentaris); una prova impedeix que les rutes del portal facin servir altres serveis de lectura. v0.5.0: els correus al client només porten el nom del projecte, el títol publicat i l'enllaç, mai el cos, la nota ni descripcions internes (`pilot`); el portal no mostra hores ni imports dels projectes per hores. v0.6.0: claus exactes de les respostes noves del portal (decisió de versió, sol·licitud i adjunts, documents); el fil intern de les sol·licituds, les tasques enllaçades, qui revisa un document i el veredicte de l'antivirus no surten mai al portal; els avisos i correus del client només porten noms i títols (`requests`, `client-documents`, `client-notices`). |
| A14 | Complert | Revocar accés → la sessió respon 401 i no pot tornar a entrar (`portal › P4` + `curl`); retirar una actualització o una versió → desapareix i el fitxer deixa de baixar-se, sense rastre en noms ni comptadors (`portal › OR-6`, `deliverables › P7`). v0.6.0: revocar l'accés també talla els avisos i correus nous i la safata respon 401; un document arxivat o retirat deixa de llistar-se i de baixar-se al portal i es conserva a dins (`client-notices`, `client-documents`). |
| A15 | Complert | Lliurables, versions i actualitzacions neixen privats; publicar una versió no en publica cap altra; comentaris només d'afegir amb disparador de BD (cap canvi d'audiència, ni per SQL) (`deliverables`). v0.6.0: les decisions sobre versions són també només d'afegir (disparador que impedeix modificar-les o esborrar-les) i no són una signatura; els fitxers del client neixen pendents de revisió; tot el que fa el client queda a `audit_events` (`approvals`, `requests`, `client-documents`). v0.7.0: cap agent ni assistent OAuth pot publicar ni escriure al client directament (`403 approval_required`, llista tancada de rutes amb una prova guarda); ho proposa i una persona amb el permís ho aprova, amb tots dos a l'auditoria (`proposals`, `oauth`). |
| A16 | Complert | ICS de blocs i de sessions separats, UID estable, plegat i escapat RFC 5545; la UI parla de «subscripció», no de «sincronització». |
| A17 | Complert | Funciona sense SMTP, Akaunting, Minervaly ni API de calendari; Configuració → Integracions ho diu. v0.5.0: sense SMTP no es posa res a la cua i els enllaços d'invitació i restabliment es comparteixen a mà (`mail`, `pilot`). v0.7.0: els agents funcionen sense cap IA pròpia ni connexió sortint (safata que consulten); OAuth és opcional (`MCP_OAUTH`) i, apagat, la descoberta respon 404 (`oauth`). Configuració → Integracions mostra l'estat d'OAuth. |
| A18 | Complert (local) | OR-10: instal·lació A amb dades de la v0.3.0 creades per API (economia, portal, lliurable amb fitxer, accés de client, comentaris) → `pg_dump -Fc` + `tar` del volum → instal·lació neta B seguint `docs/deployment.md` → 18 vistes idèntiques (vegeu la secció OR-10). Amb una còpia real de Dokploy de la v0.3.0: BD idèntica (simulacre de dalt); fitxers, quan n'hi hagi a producció. |
| A19 | Complert (v0.5.0, OR-8; ampliat a la v0.6.0, OR-6, i a la v0.7.0, OR-5) | `bun run test:e2e`: 30 vistes (39 des de la v0.6.0, amb les del portal de client i el recorregut amb teclat del client; 48 des de la v0.7.0, amb propostes, converses, consentiment OAuth i el recorregut amb teclat de propostes i converses) (entrada, oblit, invitació, `/legal`, Avui, clients, projectes i les 8 pestanyes, tasques, planificació i el seu diàleg, temps, economia, 5 pestanyes de configuració, paleta, ajuda de dreceres, portal i projecte del portal) × escriptori i 375 px × clar i fosc amb axe 4.14 (`wcag2a/aa`, `wcag21a/aa`, `wcag22aa`, best-practice): 0 violacions de qualsevol impacte i cap scroll horitzontal; llista d'excepcions buida. Recorregut només amb teclat (entrar, temporitzador amb `t`, pestanyes amb fletxes, crear i moure un bloc, entrada manual) a escriptori i 375 px, amb focus visible i diàlegs que atrapen el focus, tanquen amb Esc i el retornen. Contrast «incomplet» revisat a mà: fons de components DaisyUI amb imatge o degradat (botons, selects, insígnies) i el botó invisible del fons dels diàlegs (ara fora de l'ordre de Tab); els colors del tema donen 6,2–12,9:1. Des de la v0.5.1 el text sobre el color de marca es tria pel contrast, i la matriu es passa amb una marca taronja. Un color de marca de lluminositat mitjana pot quedar per sota de 4,5:1 amb qualsevol dels dos textos (cap color no hi arriba): es recomana triar-ne un de més fosc o més clar. |
| A20 | Complert | Imports, tarifes, costos i marges només amb permís (API, CSV, JSON, resum; `finance › P15`, `export`), també els preus per hora i el meritat (`hourly`); tokens només com a hash i mai a llistats ni auditoria (`api-access`); v0.7.0: els imports també passen per proposta per als agents i els assistents, i els tokens OAuth (d'accés i de renovació) i els codis es desen només com a hash (`proposals`, `oauth`); fitxers només per gestors autoritzats, com a adjunt i `sandbox`; secrets fora del bundle; logs sense descripcions. |

## Comportaments (spec `nucli-intern`) sense prova automàtica

- B24 (tot el drag-and-drop amb teclat): automatitzat a la v0.5.0 (`e2e/keyboard.spec.ts`: crear i moure un bloc només amb teclat, també a 375 px).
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
