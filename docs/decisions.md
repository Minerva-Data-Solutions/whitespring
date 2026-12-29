# Decisions

Índex de decisions vigents. El detall i el debat viuen a cada tiquet; aquí només gist + enllaç. Estats: CONFIRMAT · INICIAL · PENDENT · FUTUR · SUBSTITUÏT.

## Confirmades a l'especificació d'arrencada

C01–C16 del [macro prompt v0.1](../product/source/macro-prompt-v0.1.md#2-1-decisions-confirmades): nom i marca, codi obert, Minerva com a configuració, Nuxt + TS + Nitro + PostgreSQL, monòlit modular amb Compose, una instal·lació per empresa, àrees i clients amb portal, abast del primer llançament, comptabilitat i agents després, Akaunting es manté, Notion Calendar es manté, Dokploy, desplegador futur, Minervaly separat, intern i portal com a superfícies d'una app, activitat empresarial / docència / personal.

## Primer llançament (mapa [primer-llancament](../product/plans/primer-llancament/map.md))

| Decisió | Estat | Gist |
|---|---|---|
| [Talls de versió](../product/plans/primer-llancament/decisions/01-talls-de-versio-del-primer-llancament.md) | CONFIRMAT | v0.1.0 nucli intern en ús diari (+ Dokploy, còpies, ICS); economia + portal passen a v0.3.0 (v0.2.0 = accés per API) |
| [Versions i runtime](../product/plans/primer-llancament/decisions/02-versions-i-runtime-de-l-stack.md) | INICIAL | versions fixades; Bun per compilar, Node 26 LTS en producció |
| [Better Auth](../product/plans/primer-llancament/decisions/03-encaix-de-better-auth-amb-acces-per-invitacio.md) | INICIAL | sense plugins (`admin` exposa la suplantació d'usuaris); comptes, invitacions i bootstrap propis |
| [Estructura del repositori](../product/plans/primer-llancament/decisions/04-estructura-del-repositori.md) | CONFIRMAT | app única; api prima → serveis de domini → database |
| [Visibilitat de l'admin](../product/plans/primer-llancament/decisions/05-visibilitat-de-l-administrador-sobre-arees-privades.md) | CONFIRMAT | gestiona àrees d'empresa sense contingut; àrea personal invisible |
| [Tarifes i cost històric](../product/plans/primer-llancament/decisions/06-politica-de-tarifes-internes-i-cost-historic.md) | CONFIRMAT | períodes de vigència; correcció retroactiva explícita; import net |
| [Importació pilot](../product/plans/primer-llancament/decisions/07-importacio-de-dades-pilot.md) | CONFIRMAT | sense importador; entrada manual àgil |
| [Dokploy amb Compose](../product/plans/primer-llancament/decisions/08-desplegament-a-dokploy-amb-compose.md) | INICIAL | Compose portable, one-shot `migrate`, named volumes |
| [Feed ICS](../product/plans/primer-llancament/decisions/09-feed-ics-de-subscripcio-al-mvp.md) | CONFIRMAT | feed només de blocs (Google); sessions només descàrrega |
| [Idioma](../product/plans/primer-llancament/decisions/10-idioma-de-la-documentacio-i-del-codi.md) | CONFIRMAT | codi en anglès; UI i docs en català; README i deployment en anglès |

## Accés per API i agents (mapa [acces-api](../product/plans/acces-api/map.md), v0.2.0)

| Decisió | Estat | Gist |
|---|---|---|
| [Cicle de vida dels tokens](../product/plans/acces-api/decisions/01-cicle-de-vida-dels-tokens.md) | CONFIRMAT | 90 dies per defecte, 1–365; sense caducitat només per a agents; desactivar revoca; un token no gestiona tokens |
| [Abast dels tokens](../product/plans/acces-api/decisions/02-abast-dels-tokens.md) | CONFIRMAT | `read` / `write`, mai més que el propietari; administració només amb sessió |
| [Comptes de servei per a agents](../product/plans/acces-api/decisions/03-comptes-de-servei-per-a-agents.md) | CONFIRMAT | `user.kind = 'agent'`, només token, gestionat per l'admin; opera i pot ser responsable de tasques; no imputa hores |
| [Plugin apiKey de Better Auth](../product/plans/acces-api/decisions/04-encaix-del-plugin-apikey-de-better-auth.md) | INICIAL | taula pròpia `api_tokens`; el plugin exposa massa superfície |
| [Generació de l'OpenAPI](../product/plans/acces-api/decisions/05-generacio-de-l-openapi.md) | INICIAL | `zod-openapi` 6.0.2; un contracte per ruta a `server/contracts/routes.ts` que valida i documenta |
| [Publicació de la documentació](../product/plans/acces-api/decisions/06-publicacio-de-la-documentacio-de-l-api.md) | CONFIRMAT | `/api/v1/openapi.json` i `/api/docs` públics, només contracte |

## Agents i MCP (mapa [agents-mcp](../product/plans/agents-mcp/map.md), v0.4.0)

| Decisió | Estat | Gist |
|---|---|---|
| [SDK i transport](../product/plans/agents-mcp/decisions/01-sdk-i-transport-del-servidor-mcp.md) | INICIAL | `@modelcontextprotocol/server` 2.4.0, Streamable HTTP sense estat a `/mcp` dins de Nitro |
| [Autenticació dels clients MCP](../product/plans/agents-mcp/decisions/02-autenticacio-dels-clients-mcp.md) | INICIAL | Bearer `ws_…` ara; OAuth 2.1 FUTUR sobre `api_tokens` |
| [Eines](../product/plans/agents-mcp/decisions/03-quines-eines-exposa-l-mcp.md) | CONFIRMAT | una per ruta, generades des dels contractes, en grups triables |
| [Proposar i executar](../product/plans/agents-mcp/decisions/04-proposar-i-executar.md) | CONFIRMAT | execució directa amb permisos; `dryRun` opcional |
| [Límits per token](../product/plans/agents-mcp/decisions/05-limits-de-peticions-per-token.md) | CONFIRMAT | 600 lectures / 120 escriptures per minut i token |

## Ús diari i pilot (mapa [us-diari](../product/plans/us-diari/map.md), v0.5.0)

| Decisió | Estat | Gist |
|---|---|---|
| [Correu i accés recuperable](../product/plans/us-diari/decisions/01-correu-i-acces-recuperable.md) | CONFIRMAT | SMTP opcional; restabliment per correu o enllaç de l'admin |
| [Avisos](../product/plans/us-diari/decisions/02-avisos.md) | CONFIRMAT | 4 avisos; safata + correu |
| [Importació acotada](../product/plans/us-diari/decisions/03-importacio-acotada.md) | CONFIRMAT | CSV de clients, projectes i tasques |
| [Friccions](../product/plans/us-diari/decisions/04-friccions-del-dia-a-dia.md) | CONFIRMAT | dreceres, ⌘K, planificació |
| [Accessibilitat](../product/plans/us-diari/decisions/05-auditoria-d-accessibilitat.md) | CONFIRMAT (llicència) / INICIAL | Playwright + axe (MPL-2.0 només en proves) |
| [Client pilot](../product/plans/us-diari/decisions/06-preparacio-del-client-pilot.md) | CONFIRMAT | correus de client + text d'ús; el propietari obre el portal |
| [Serveis per hores](../product/plans/us-diari/decisions/07-projectes-de-serveis-per-hores.md) | CONFIRMAT | preu/hora per projecte amb vigència, arrodoniment configurable |

Decisions d'implementació de la v0.5.0 (INICIAL, preses en construir-la; ajustables):

| Decisió | Gist |
|---|---|
| Cerca global | `GET /api/v1/search`, mínim 2 caràcters, 8 resultats per tipus, mateixa visibilitat que les llistes; clients refusats |
| Còpies de blocs | Desplaçament en dies civils a la mateixa hora local (respecta l'horari d'estiu); totes o cap, idempotent |
| Càrrega per persona | Només compten els blocs que qui consulta veu; màxim 42 dies; sense capacitat diària (no se'n mostra cap llindar) |
| Canvis de facturació | Canviar l'arrodoniment o el tipus de contracte també demana motiu si revalora sessions treballades, com el preu |
| Importador | CSV com a text en JSON (no multipart) perquè l'MCP el pugui enviar; `preview` en lloc de `dryRun` (a l'MCP, `dryRun` no arriba al servidor); taula `import_keys` en lloc d'`external_refs`; claus globals de la instal·lació; reimportar salta, mai actualitza |
| Correus al client | Sense preferència d'enviament per al client en aquesta versió: només s'avisa de publicacions i el correu no porta contingut |
| Text d'ús i privacitat | Markdown que redacta l'empresa; Whitespring no en proporciona cap; buit = sense enllaç |
| Pujades | Streaming a disc amb `busboy` després de comprovar permisos; 50 MB; 413 sense restes |
| Accessibilitat | Matriu de 30 vistes sense cap violació (ni moderate/minor); focus atrapat als diàlegs modals amb un connector propi |

## Portal de client (mapa [portal-client](../product/plans/portal-client/map.md), v0.6.0)

| Decisió | Estat | Gist |
|---|---|---|
| [Aprovació de versions](../product/plans/portal-client/decisions/01-aprovacio-de-versions.md) | CONFIRMAT | qualsevol usuari client amb accés; un estat per versió, reversible mentre és publicada; avís intern |
| [Sol·licituds del client](../product/plans/portal-client/decisions/02-sollicituds-del-client.md) | CONFIRMAT | per projecte; tipus fixos; estats que canvia l'equip; tasques enllaçades |
| [Pujades del client](../product/plans/portal-client/decisions/03-pujades-del-client.md) | CONFIRMAT | projecte i sol·licituds; llista estricta; quota d'1 GB; ClamAV opcional fail-closed |
| [Seguretat dels fitxers del client](../product/plans/portal-client/decisions/04-seguretat-dels-fitxers-del-client.md) | Recerca | opcions A/B/C; B triada al tiquet de pujades |
| [Avisos del portal](../product/plans/portal-client/decisions/05-avisos-del-portal.md) | CONFIRMAT | avisos de l'equip i del client; campaneta al portal; correu desactivable per tipus |
| [Projectes acabats, retenció i pujades de l'equip](../product/plans/portal-client/decisions/06-projectes-acabats-retencio-i-pujades-de-l-equip.md) | CONFIRMAT | només lectura; fitxers conservats; antivirus per a tothom |

Decisions d'implementació de la v0.6.0 (INICIAL, preses en construir-la; ajustables):

| Decisió | Gist |
|---|---|
| Avisos de decisió | Dos tipus (`version_approved`, `version_changes_requested`) en lloc d'un, per al missatge i la preferència |
| Qui gestiona les sol·licituds | Respondre al client, canviar l'estat i registrar-ne una en nom del client demanen «Publicació»; fil intern i tasques, només veure el projecte; l'equip pot reobrir |
| Antivirus | `clamav/clamav-debian:1.4.6_base` (multiarquitectura; l'Alpine `_base` només és amd64), `StreamMaxLength=52M`, client INSTREAM sense mig tancament (Bun perdia dades amb `end(data)`) |
| Macros | Detecció pel contingut (marcadors `vbaProject.bin`, `Basic/`, `Scripts/` als noms del ZIP) i per extensió, per a tothom |
| Quota | Suma de `files.size_bytes` dels fitxers pujats pel compte; bloqueig per compte en desar-los; ritme comptat sobre els fitxers de l'última hora |
| Pujada del client | `requestId` com a paràmetre de consulta perquè tot es comprovi abans de llegir el cos |
| Avisos del client | Mateixa taula `notifications`, tipus separats per públic; la resposta de l'equip avisa l'autor i els clients que hi han escrit |

## Coses ben fetes (mapa [well-done](../product/plans/well-done/map.md), v0.49.0)

| Decisió | Estat | Gist |
|---|---|---|
| [Privacitat, propostes i reforç](../product/plans/well-done/decisions/01-privacitat-propostes-i-reforc.md) | CONFIRMAT | notes xifrades al navegador amb la contrasenya d'entrar, i la clau recordada fins a tancar la sessió; qui rep decideix; una carta al dia i repàs del divendres, sense correus ni ratxes |
| [Disseny de la carta](../product/plans/well-done/decisions/02-disseny-de-la-carta.md) | CONFIRMAT | Tira de desig; la privada, lligada amb un nus |
| [Qui veu els comentaris de projecte](../product/plans/well-done/decisions/03-qui-veu-els-comentaris-de-projecte.md) | CONFIRMAT | qui de l'equip veu el projecte; els clients, mai |
| Dues excepcions a les regles generals | CONFIRMAT (surten de la 01) | les notes privades no es poden fer servir per API ni per agents, i la seva clau es desa al navegador |

## Portal de client, refet (mapa [client-portal](../product/plans/client-portal/map.md), v0.48.0)

| Decisió | Estat | Gist |
|---|---|---|
| [Què hi ha al portal](../product/plans/client-portal/decisions/01-que-hi-ha-al-portal.md) | CONFIRMAT | peticions amb data, webs, enllaços fixos, persona de contacte i recordatoris manuals; ni factures, ni pressupostos, ni hores, ni última visita |
| [Publicar i retirar](../product/plans/client-portal/decisions/02-publicar-i-retirar.md) | CONFIRMAT / INICIAL | en bloc i amb un sol correu; retirar torna la versió anterior només amb la seva resposta |
| [Aspecte i recorreguts](../product/plans/client-portal/decisions/03-aspecte-i-recorreguts.md) | CONFIRMAT | maqueta r6; s'hi arriba per les pestanyes del client i del projecte |

## Agents actius (mapa [agents-actius](../product/plans/agents-actius/map.md), v0.7.0)

| Decisió | Estat | Gist |
|---|---|---|
| [Propostes amb aprovació](../product/plans/agents-actius/decisions/01-propostes-amb-aprovacio.md) | CONFIRMAT | el que surt fora (client i imports) un agent ho proposa; paquet ordenat; aprova qui ho podria fer; textos editables; 7 dies |
| [Converses amb agents](../product/plans/agents-actius/decisions/02-converses-amb-agents.md) | CONFIRMAT | fils amb context opcional; només els participants; safata que l'agent consulta; propostes al fil |
| [OAuth per a MCP](../product/plans/agents-actius/decisions/03-oauth-per-a-mcp.md) | Recerca | especificació MCP 2026-07-28 i suport de Claude i Codex |
| [Eines i prompts curats](../product/plans/agents-actius/decisions/04-eines-i-prompts-curats.md) | CONFIRMAT | resum setmanal, esborrany per al client, propera tasca, planificar la setmana; un prompt per eina |
| [Lliurament de missatges a agents externs](../product/plans/agents-actius/decisions/05-lliurament-de-missatges-a-agents-externs.md) | Recerca | cap mecanisme MCP fa començar un torn; opció A (safata) triada a converses |
| [Via d'OAuth per a MCP](../product/plans/agents-actius/decisions/06-via-d-oauth-per-a-mcp.md) | CONFIRMAT | AS mínim propi amb CIMD sobre `api_tokens`; el token actua com la persona; abast al consentiment |

Decisions d'implementació de la v0.7.0 (INICIAL, preses en construir-la; ajustables):

| Decisió | Gist |
|---|---|
| Marca de les rutes | `approval: 'publish' \| 'finance'` (el permís que cal) i `approvalIf` per a les rutes que només surten fora amb certs cossos (fil «client», projecte amb import); una prova manté la llista tancada |
| Operacions | S'identifiquen per l'`operationId` (el nom de l'eina MCP) amb `params`, `query` i `body`, com les tria l'agent; màxim 20 |
| Execució | Per la ruta HTTP de cada operació, en procés, amb una credencial aleatòria que només existeix en memòria mentre corre la proposta; `Idempotency-Key` `proposal:<id>:<pas>` |
| Estat «executant» | L'aprovació reclama la fila (`pending` → `executing` amb `version`): una sola execució; si el procés cau, als 10 minuts queda «fallida» al primer pas sense resultat |
| Rutes només per a persones | `personOnly` al contracte (aprovar, editar, rebutjar): 403 `agent_not_allowed` i fora de les eines MCP dels agents |
| Converses | Taules pròpies (`agent_threads`, `agent_thread_participants`, `agent_messages` amb `seq` global com a cursor); un sol agent per conversa; convida només qui l'ha oberta; arxiva qualsevol persona participant; un sol avís per persona fins que llegeix; la UI busca missatges nous cada 15 s mentre la conversa és oberta |
| Eines d'assistència | Quatre rutes `GET /assist/*` (etiqueta `Assist`, al grup MCP per defecte) i quatre prompts MCP en català (`mcpPrompts` a l'i18n); setmanes ISO (`2026-W46`) a la zona de la instal·lació; una tasca compta com a feta aquesta setmana si és feta i ha canviat per últim cop dins la setmana (no hi ha data de tancament) |
| Planificar la setmana | Graella de 30 min; blocs d'entre 30 min i 2 h; sense estimació, 1 h; el que queda d'estimació menys les hores registrades i els blocs futurs; cada tros va al primer forat on hi cap sencer, i si no, al forat més gran del dia; mai en el passat; ordre: venciment, prioritat, en curs, títol |
| Propera tasca | Bloc planificat ara, en curs, bloc més tard avui, vençuda, venciment, prioritat, títol; les bloquejades a part; sempre amb els motius |
| OAuth | Rutes `/oauth/authorize`, `/oauth/token`, `/oauth/revoke` i les metadades a `/.well-known`, fora de `/api/v1`; la pantalla de consentiment és una pàgina (`/oauth/consent`) amb sessió que torna a validar-ho tot; una connexió per persona i client (es reutilitza); el codi dura 60 s i fer-lo servir dos cops revoca la connexió; el refresh rotat, reutilitzat, també; revocar qualsevol token del client revoca la connexió |
| Redireccions OAuth | Només les que declara el document del client (CIMD), amb el port lliure per a les loopback; la de claude.ai, doncs, si el seu document la declara (més estricte que la proposta inicial) |
| Proposta d'un assistent | `proposals.via_grant_id`: la mateixa persona la confirma a la web (mai amb el token OAuth); l'avís li arriba a ella |
| Propietari de l'agent | `user.agent_owner_id`; en crear-lo, qui el crea; als existents, qui en va crear el primer token; l'admin el canvia a `PATCH /agents/{id}` |

Canvi respecte del macro prompt (CONFIRMAT, 2026-11-10): les converses amb agents externs entren al producte, sense IA pròpia; el xat general entre persones continua fora. **Canviat el 2026-11-24 (v0.21.0):** Whitespring pot cridar un model des del servidor per al xat amb l'assistent, sempre opcional (vegeu «Xat amb l'assistent»).

## Calendari real (mapa [calendari-real](../product/plans/calendari-real/map.md), v0.8.0)

| Decisió | Estat | Gist |
|---|---|---|
| [Capacitats de Google Calendar i CalDAV](../product/plans/calendari-real/decisions/01-capacitats-de-google-calendar-i-caldav.md) | Recerca | client OAuth propi per instal·lació; contrasenyes d'aplicació a iCloud; sense push a iCloud; `tsdav` sí, `ical.js`/`dav` no (MPL) |
| [Dades i privacitat del calendari](../product/plans/calendari-real/decisions/02-dades-i-privacitat-del-calendari.md) | CONFIRMAT | blocs publicats com «Tasca · Projecte» + enllaç; dels esdeveniments aliens només l'interval ocupat; l'ocupació la veu qui pot planificar la persona |
| [Model de sincronització](../product/plans/calendari-real/decisions/03-model-de-sincronitzacio.md) | CONFIRMAT | avisos de Google + consulta cada 5 min a iCloud; guanya el darrer canvi; esborrar l'esdeveniment esborra el bloc; provisionals = ocupats |
| [Connexió, credencials i publicació](../product/plans/calendari-real/decisions/04-connexio-credencials-i-publicacio.md) | CONFIRMAT | client de Google per variables d'entorn; es publiquen tots els blocs de la persona; l'admin només veu qui i l'estat |

Decisions d'implementació de la v0.8.0 (INICIAL, preses en construir-la; ajustables):

| Decisió | Gist |
|---|---|
| Tornada de Google | `APP_URL/calendar/google/callback`, fora de `/api/v1`; `state` xifrat amb la clau del calendari, lligat a la persona, de 10 min, amb el verificador PKCE a dins |
| Connexions | Reconnectar el mateix proveïdor la substitueix; un altre proveïdor demana desconnectar abans (`calendar_already_connected`); desactivar una persona la desconnecta sense cridar Google |
| Ocupació | Google: `freeBusy` del calendari principal; CalDAV: consulta per interval amb expansió de recurrències i un lector d'ICS mínim propi; finestra de −2 a +8 setmanes, substituïda sencera a cada lectura; consulta cada 15 min (Google, fins que hi hagi avisos) i cada 5 min (CalDAV) |
| Cua de sincronització | `calendar_jobs` reclamades amb `SKIP LOCKED` i una connexió cada cop (bloqueig consultiu); reintents amb espera creixent fins a 8 intents; un error d'autenticació passa a «cal reconnectar», avisa una vegada i no es reintenta; el treballador corre cada 30 s (`server/plugins/calendar.ts`) |
| Publicació | Cada creació, moviment, còpia o esborrat de bloc, i cada canvi de nom de la tasca o del projecte, posa a la cua la feina d'escriure l'esdeveniment; id de Google = UUID del bloc sense guions, CalDAV a `block-<uuid>.ics` amb UID `block-<uuid>@whitespring`, en UTC, sense recordatoris; publicació inicial dels blocs que acaben a partir d'avui; desconnectar esborra el calendari «Whitespring» de Google o la col·lecció CalDAV que vam crear (si en va triar una, només els nostres esdeveniments) |
| Canvis des del calendari | Google: canvis per `syncToken` (un 410 torna a llegir-ho tot); CalDAV: llistat sencer del calendari «Whitespring» comparat per etag (és petit), així un objecte desaparegut és un esborrat; només inici, final i esborrat; un etag igual al publicat és el nostre propi canvi; un esdeveniment de tot el dia, recurrent o de més de 24 h es torna a escriure com el bloc i s'avisa (`calendar_rejected_move`); el títol editat al calendari es torna a escriure |
| Conflictes | Si el bloc té canvis locals sense publicar (`version` > publicada) i l'esdeveniment també ha canviat, guanya el més recent (`updated` del proveïdor contra `updated_at` del bloc), auditat com `calendar.conflict` |
| Avisos de Google | Canal `events.watch` per connexió quan `APP_URL` és https públic, renovat quan li queda menys d'un dia; ruta pública `/calendar/google/notify` que compara el hash del token del canal i només posa a la cua una lectura; respon sempre 200; consulta de seguretat cada 15 min |
| Eines d'assistència | Planificar la setmana no posa blocs sobre l'ocupació (que no compta per al màxim de 8 h de feina); un bloc d'ara sobre una reunió no és «planificat ara» |
| CalDAV | `tsdav` amb el `fetch` protegit (`server/services/net.ts`, compartit amb OAuth); si el servidor no deixa crear el calendari «Whitespring», la persona en tria un; per defecte, compten com a ocupats tots els calendaris excepte el dels blocs |

Canvi respecte del macro prompt (CONFIRMAT, 2026-11-10): la sincronització bidireccional de calendaris entra per a Google Calendar i iCloud/CalDAV, connectats per cada persona.

## Clients i pipeline (mapa [clients-pipeline](../product/plans/clients-pipeline/map.md), v0.10.0, publicada)

| Decisió | Estat | Gist |
|---|---|---|
| Abast i principis ([mapa](../product/plans/clients-pipeline/map.md#notes)) | CONFIRMAT | CRM lleuger dins (canvi respecte del macro prompt); targeta = client; columnes fixes; tot l'equip intern; responsable comercial; imports amb permís; propers passos propis; guanyar = projecte real |
| [CRM lleuger en eines comparables](../product/plans/clients-pipeline/decisions/01-crm-lleuger-en-eines-comparables.md) | INICIAL (recerca) | etapes que descriuen la relació; kanban accessible amb menú «Mou…» |
| [Etapes i moviment](../product/plans/clients-pipeline/decisions/02-etapes-i-moviment-al-kanban.md) | CONFIRMAT | 6 etapes; només guanyar mou sol; Perdut amb motiu; clients actuals segons projectes |
| [Fitxa i activitat](../product/plans/clients-pipeline/decisions/03-fitxa-i-activitat-del-client.md) | CONFIRMAT | responsable, origen, web; reunió/trucada/nota/correu; autor i admin editen; arxivar |
| [Propers passos i avisos](../product/plans/clients-pipeline/decisions/04-propers-passos-i-avisos.md) | CONFIRMAT | data i hora opcional; avís el dia i l'endemà; Avui, targeta i llista; fet amb nota |
| [Projectes plantejats i valor](../product/plans/clients-pipeline/decisions/05-projectes-plantejats-i-valor.md) | CONFIRMAT | Idea/Enviada/Guanyada/Perduda; import (permís), hores, data; conversió; sumes per moneda |
| [API, agents i automatitzacions](../product/plans/clients-pipeline/decisions/06-api-agents-i-automatitzacions.md) | CONFIRMAT | grup `Pipeline`; agents directes excepte imports; cinc esdeveniments nous |
| Decisions de construcció ([spec, «Fet»](../product/specs/clients-pipeline.md#build-tickets)) | INICIAL | `approvalWhen` (aprovació que llegeix dades desades) per guanyar un plantejat amb import; rol `sales_owner`; avisos `next_step` i `next_step_overdue`; noms accessibles amb `aria-label` als botons repetits |

## Previsió de capacitat (mapa [capacity](../product/plans/capacity/map.md), v0.19.0)

| Decisió | Estat | Resum |
|---|---|---|
| Abast ([mapa](../product/plans/capacity/map.md#notes)) | CONFIRMAT | v0.19.0; fora: control de presència, assignar automàticament, equips o àrees, calendaris connectats |
| [La capacitat en eines comparables](../product/plans/capacity/decisions/01-la-capacitat-en-eines-comparables.md) | INICIAL (recerca) | disponible = jornada − festius − absències; estimació repartida fins al venciment; «+X h» |
| [La disponibilitat](../product/plans/capacity/decisions/02-la-disponibilitat.md) | CONFIRMAT | jornada per dia de la setmana amb data d'efecte; un calendari de festius; absències sense tipus, nota privada |
| [El compromís](../product/plans/capacity/decisions/03-el-compromis.md) | CONFIRMAT | blocs + estimació pendent repartida per disponibilitat; vençudes a la setmana en curs; sense dades, a part |
| [La vista i els avisos](../product/plans/capacity/decisions/04-la-vista-i-els-avisos.md) | CONFIRMAT | vista a Planificació; 6 setmanes (4–8); lliure/ple/sobrecarregat; tot l'equip; avís a la persona |
| Decisions de construcció ([spec, «Fet»](../product/specs/capacity.md#build-tickets)) | INICIAL | absències solapades: la més gran; sense jornada, l'estimació al venciment; rutes de jornada amb `userId`; avisos des del planificador amb la mirada d'un admin |

## Salut dels projectes (mapa [project-health](../product/plans/project-health/map.md), v0.30.0, publicada 2026-12-07)

| Decisió | Estat | Resum |
|---|---|---|
| [La salut de projectes en eines comparables](../product/plans/project-health/decisions/01-la-salut-de-projectes-en-eines-comparables.md) | INICIAL (recerca) | estat declarat o calculat, mai combinats; en ordre / en risc / fora de pla + gris; avanç per tasques fetes |
| [Quins senyals de risc i amb quins llindars](../product/plans/project-health/decisions/02-quins-senyals-de-risc-i-amb-quins-llindars.md) | CONFIRMAT | avanç = estimació feta ÷ total; vuit senyals; llindars per defecte editables per l'admin |
| [Com es resumeix l'estat d'un projecte](../product/plans/project-health/decisions/03-com-es-resumeix-l-estat-d-un-projecte.md) | CONFIRMAT | quatre estats amb motius; greus: pressupost > 100 %, venciment passat, bossa esgotada; reconeixement amb motiu i data; només canvis d'estat |
| [On es veu, qui ho veu i com avisa](../product/plans/project-health/decisions/04-on-es-veu-qui-ho-veu-i-com-avisa.md) | CONFIRMAT | Cartera, llista, Resum i Avui; visibilitat del projecte, imports amb economia; avís al responsable un cop al dia; activador; API, MCP i assistent |
| Decisions de construcció ([spec](../product/specs/project-health.md#decisions-locked)) | INICIAL | lectura d'equip sense senyals d'economia per desar i avisar; `tasks.status_changed_at`; avaluació horària al scheduler |
| Diferències en construir-ho ([spec](../product/specs/project-health.md#implementació-v0300--on-difereix-del-pla)) | INICIAL | a Avui, ítems `project_health` de «Necessita atenció» (no un bloc), de la lectura desada; la primera lectura és un canvi des de `null` sense avís; empitjorar inclou un senyal nou o més greu, avís només fins a en risc o fora de pla i si el responsable encara el veu; llegir avalua i desa; scheduler de 200 per tic; pressupost en import només `fixed_price`; insígnia de la llista desada i cartera en viu (esborrany, actiu, en pausa); `version` opcional a Configuració; «fora de pla»; `project_health` push per defecte |

## Avui (mapa [today-cockpit](../product/plans/today-cockpit/map.md), v0.31.0, publicada 2026-12-07)

| Decisió | Estat | Resum |
|---|---|---|
| [Avui en eines comparables](../product/plans/today-cockpit/decisions/01-avui-en-eines-comparables.md) | INICIAL (recerca) | endarrerit → avui → després; agenda a part de la llista; planificat vs disponible; persona i equip separats |
| [Judici de l'Avui actual](../product/plans/today-cockpit/decisions/02-judici-de-l-avui-actual.md) | INICIAL (recerca) | UI 5 · UX 4: pàgina de pendents; cal agenda proporcional, «Ara» al servidor, hores separades, primer cop d'ull mòbil |
| [Què hi ha a Avui i en quin ordre](../product/plans/today-cockpit/decisions/03-que-hi-ha-a-avui-i-en-quin-ordre.md) | CONFIRMAT (revisat després del prototip) | Ara \| Atenció → El dia → columnes; vençudes a Tasques, no a Atenció; admin + L'equip avui; alçades naturals |
| [Visualitzacions i gràfics](../product/plans/today-cockpit/decisions/04-visualitzacions-i-grafics.md) | CONFIRMAT | línia del temps HTML/CSS amb carrils dinàmics i conflictes; Unovis per a la setmana i l'equip (amplia accounting 19, que la limitava a l'Inici de comptabilitat); alternativa textual |
| [Accions i dades](../product/plans/today-cockpit/decisions/05-accions-i-dades.md) | CONFIRMAT (revisat) | replanificar des d'Avui (arrossegar, teclat, diàleg; avui i altres dies; el restant d'un bloc); `GET /today` ampliat i `/today/team`; el calendari extern no es mou |
| [Prototip](../product/plans/today-cockpit/decisions/06-prototip.md) | CONFIRMAT | set rondes del jutge (UI 8,8 · UX 8,5); composició i llenguatge visual congelats |
| Decisions de construcció ([spec](../product/specs/today-cockpit.md#decisions-locked)) | INICIAL | prioritat d'Ara (temporitzador → bloc → reunió → suggerència); tres semàntiques d'hores; durades exactes; una regla de franja; previsualitzar amb `GET /planned-blocks/conflicts` i `/remaining` atòmic; Per programar derivat; desfer per inverses |
| Diferències en construir-ho ([spec](../product/specs/today-cockpit.md#implementació-v0310--on-difereix-del-pla)) | INICIAL | l'API de blocs no canvia (sense `dryRun`); franja 8–19 eixamplada; «→ Demà» = pròxim dia laborable; Atenció sense `project_risk` fins a la v0.30.0; Unovis 1.8.1 també aquí (com al PR #6) |

## Comptabilitat (mapa [accounting](../product/plans/accounting/map.md), v0.26.0, v0.27.0, v0.28.0 i v0.29.0 publicades)

| Decisió | Estat | Resum |
|---|---|---|
| [Requisits legals a Andorra](../product/plans/accounting/decisions/01-requisits-legals-de-factures-i-pressupostos-a-andorra.md) | INICIAL (recerca) | factura completa amb identificador fiscal i domicili de tots dos; numeració consecutiva per sèrie; emesa = immutable, es rectifica; 12 punts per confirmar amb el gestor |
| [Generació de PDF](../product/plans/accounting/decisions/02-generacio-de-pdf-al-servidor.md) | INICIAL (recerca) | Typst CLI com a binari a la imatge; pdfmake de segona opció |
| [Biblioteca de gràfics](../product/plans/accounting/decisions/03-biblioteca-de-grafics.md) | INICIAL (recerca) | ApexCharts descartat per llicència; Unovis o Chart.js |
| [Eines comparables](../product/plans/accounting/decisions/04-la-comptabilitat-lleugera-en-eines-comparables.md) | INICIAL (recerca) | estat del document i de cobrament separats; número en emetre; despesa en una sola entitat |
| [Fitxers, foto i avisos per a agents](../product/plans/accounting/decisions/05-fitxers-foto-i-avisos-per-a-agents-i-mobil.md) | INICIAL (recerca) | l'MCP no porta fitxers: enllaç de pujada d'un sol ús; Web Push viable sense `web-push` |
| [Abast i fases](../product/plans/accounting/decisions/06-abast-i-fases.md) | CONFIRMAT | registre de gestió sí, comptabilitat formal no; Akaunting es deixa, la numeració continua a la 400; quatre fases; sense OCR |
| [Fiscalitat, numeració i llengua](../product/plans/accounting/decisions/07-fiscalitat-impostos-numeracio-i-llengua.md) | CONFIRMAT (format del número, INICIAL) | tot per societat emissora, res d'un país al codi; un impost per línia; `F-2026-0400`; català amb segona llengua opcional |
| [Pressupost, proposta i facturació parcial](../product/plans/accounting/decisions/08-pressupost-proposta-i-facturacio-parcial.md) | CONFIRMAT (pla de fites, INICIAL) | pressupost amb revisions vinculat al plantejat; fites de facturació; el tancament del mes genera l'esborrany; res al portal |
| [Factura, cobraments, PDF i enviament](../product/plans/accounting/decisions/09-factura-cobraments-pdf-i-enviament.md) | CONFIRMAT | esborrany → emesa → anul·lada; cobraments parcials; descomptes; Typst; correu amb adjunt i enllaç signat |
| [Agents i IA](../product/plans/accounting/decisions/10-agents-i-ia.md) | CONFIRMAT | esborranys i despeses, directes; emetre, enviar, cobrar i anul·lar, amb aprovació; les fotos les llegeix l'agent extern |
| [Despeses, subscripcions i avisos](../product/plans/accounting/decisions/11-despeses-proveidors-subscripcions-i-avisos.md) | CONFIRMAT | una entitat de despesa; només amb la marca; alimenta el cost directe; push real amb codi propi |
| [Actius i nòmines](../product/plans/accounting/decisions/12-actius-amortitzacions-i-nomines.md) | CONFIRMAT | amortització lineal informativa i configurable; nòmines només registrades |
| [Tresoreria, gràfics i exportacions](../product/plans/accounting/decisions/13-tresoreria-grafics-i-exportacions.md) | CONFIRMAT | comptes manuals; panell com el d'Akaunting; registres en CSV i JSON |
| [Permisos](../product/plans/accounting/decisions/14-permisos-de-comptabilitat.md) | CONFIRMAT | marques `canManageAccounting` i `canViewPayroll`; `canViewFinance` no hi dona accés |
| [Despeses rebudes a Espanya i Andorra](../product/plans/accounting/decisions/15-despeses-rebudes-a-espanya-i-andorra.md) | INICIAL (recerca) | impost deduïble només amb completa o simplificada qualificada; diverses línies d'impost i inversió del subjecte passiu; retencions rebudes (IRPF, IRNR); moneda original i base a la moneda de la societat; foto = còpia de treball; 8 punts per al gestor |
| [Detall de la fase de despeses](../product/plans/accounting/decisions/16-detall-de-la-fase-de-despeses.md) | CONFIRMAT | v0.27.0; justificant tipificat; % deduïble per categoria; retencions per societat; proveïdors propis; duplicats bloquejats; les dels agents per revisar; recurrents amb despesa per confirmar; llibre de rebudes; període tancat per societat |
| Decisions de construcció ([spec](../product/specs/accounting-invoicing.md#decisions-locked); «Fet» a cada [tiquet](../product/specs/accounting-invoicing.md#build-tickets)) | INICIAL | classe d'aprovació `accounting` (no `finance`); totals en cèntims, impost per tipus sobre la suma de bases, meitat lluny de zero i el sobrant a la línia més gran; sèrie bloquejada en emetre i PDF desat a la mateixa transacció (sense Typst no s'emet); emesa immutable i rectificativa amb signe; estat de cobrament derivat; Typst amb tot el text com a dades; enllaç signat de 7 dies i de pujada de 30 min, sense `Idempotency-Key`; logotip PNG/JPEG; catàleg comú; la factura del tancament només demana la marca; «Proposa línies» amb el model de l'assistent o el Codex de la persona; una sola migració 0047 |
| [Actius i amortitzacions a Andorra i Espanya](../product/plans/accounting/decisions/17-actius-i-amortitzacions-a-andorra-i-espanya.md) | INICIAL (recerca) | lineal des de la posada en funcionament; taules com a rangs i configuració; prorrata sense regla; al cost, l'impost no recuperable; regularització de l'IVA no calculada |
| [Detall de la fase d'actius](../product/plans/accounting/decisions/18-detall-de-la-fase-d-actius.md) | CONFIRMAT | v0.28.0; des d'una despesa (N actius, límit del cost) o a mà; categories amb rang i avís; quadre mensual per dies o mes sencer; revisions cap endavant; baixa amb resultat; actius anteriors; període tancat; registre exportable; agents directes |
| Decisions de construcció de la v0.27.0 ([spec](../product/specs/accounting-expenses.md#decisions-locked); «Fet» a cada [tiquet](../product/specs/accounting-expenses.md#build-tickets)) | INICIAL | una sola migració 0048 amb les 16 categories i la sèrie `expense` com a dades; totals per línia en cèntims convertits al canvi (el no deduïble, per diferència), retenció calculada a la moneda del document; quota del tiquet acceptada a ±0,02; número de registre amb l'any del dia que es registra; duplicats amb comprovació prèvia i índex únic dins un *savepoint*; NIF repetit comparat sense separadors, només avís; despeses directes per als agents (cap `approval`) i per revisar si són d'un agent o d'un assistent OAuth, revisar només persones; cost directe sincronitzat per la despesa (`managed_by_expense` des del projecte) i projectes d'àrees només per a membres només a qui els veu; justificant retirat = desvinculat, origen automàtic per tipus; recurrents amb `anchor_day`, totes les renovacions perdudes (fins a 24) i `FOR UPDATE SKIP LOCKED`; període tancat comparant valors calculats, amb la societat `FOR SHARE`/`FOR UPDATE`, i renovacions dins el període saltades amb l'avís nou `expense_recurring_failed` (sense push per defecte); exportacions per data del document; claus repetides de `ca.json` fusionades |
| Decisions de construcció de la v0.28.0 ([spec](../product/specs/accounting-assets.md#decisions-locked); «Fet» a cada [tiquet](../product/specs/accounting-assets.md#build-tickets)) | INICIAL | una sola migració 0049 amb les sis categories d'actiu i la sèrie `asset` (`A-{N:4}`, sense reinici) com a dades; quadre mai desat, calculat per funcions pures en cèntims `BigInt` i fraccions racionals (acumulat objectiu arrodonit; abans d'`opening_as_of`, desconegut); estat derivat i filtres de la llista sobre els quadres calculats; avís de rang que no bloqueja (`life_out_of_range`); conversió amb la despesa `FOR UPDATE` i la regla dels dos costats a `asset-links.ts` (també en pujar el cost d'un actiu o restaurar-lo; ordre de bloquejos actiu → despesa); resum amb el cost convertit a `investments` i l'amortització fins al mes en curs; revisions i baixa amb `invalid_revision` / `invalid_disposal_date`, factura de venda emesa de la mateixa societat; període tancat sobre l'inici de l'amortització a Whitespring, amb la societat `FOR SHARE`/`FOR UPDATE`, i convertir una despesa del període també refusat; servei de fitxers generalitzat a `owned-files.ts`; registre de l'any amb els actius comprats dins l'any i cel·les desconegudes buides (`unknown`); tot directe per als agents (cap `approval`) i `confirm: 'destructive'` a baixa, desfer-la, arxivar, retirar un fitxer i arxivar una categoria; els errors de les eines MCP porten els detalls escalars; toasts sense fos (contrast) |
| [Biblioteca de gràfics i inici d'Akaunting](../product/plans/accounting/decisions/19-biblioteca-de-grafics-i-inici-d-akaunting.md) | INICIAL (recerca) | Unovis 1.8.1 (Apache-2.0): ni `elkjs`, ni Leaflet, ni MapLibre al client; components només de client, llicències a `NOTICE`, colors del tema; Chart.js de recanvi. L'inici d'Akaunting: per cobrar i per pagar amb antiguitat, flux de caixa, pèrdues i guanys per mes, despeses per categoria i saldo dels comptes; aquí sense convertir monedes i amb cada xifra cap a la seva llista |
| [Detall de la fase de tresoreria i inici](../product/plans/accounting/decisions/20-detall-de-la-fase-de-tresoreria-i-inici.md) | INICIAL (per encàrrec del propietari) | v0.29.0; grup «Comptabilitat» al menú amb Inici, Vendes, Despeses i Configuració; inici com el d'Akaunting per meritació i per caixa, aquest any per defecte, sense convertir monedes; per cobrar i per pagar d'avui; comptes banc, caixa i targeta amb saldo inicial; moviments derivats més transferències i ajustos; sense conciliació; registres de factures emeses i de cobraments; agents directes per anotar |
| Decisions de construcció de la v0.29.0 ([spec](../product/specs/accounting-treasury.md#decisions-locked); «Fet» a cada [tiquet](../product/specs/accounting-treasury.md#build-tickets)) | INICIAL | migració 0050 additiva amb `opening_date` dels comptes existents a la zona de la instància; només un banc és el compte per defecte i les factures només accepten bancs; moviments llegits en una consulta i mai desats, saldo en `numeric` i cèntims `BigInt`; el que és d'abans de la data inicial o d'una altra moneda es compta apart; moneda del compte fixa quan té moviments (`409 currency_in_use`); moviments manuals amb cos pla, mai futurs, directes per als agents i `confirm: 'destructive'` en esborrar; a meritació una factura anul·lada compta (la seva rectificativa ja la resta); a caixa, cobraments de factures anul·lades i ajustos de qualsevol data; amb una altra moneda, despeses no aplicades (`expensesApply`); registre de factures amb una fila per tipus d'impost i el total només a la primera; un número negatiu ja no es neutralitza al CSV; Unovis importat per subcamins (mai barrils); «banc» és un compte bancari a l'assistent i la cerca ignora paraules buides |

## App instal·lable (mapa [installable-app](../product/plans/installable-app/map.md), v0.25.0)

| Decisió | Estat | Resum |
|---|---|---|
| [Què pot fer una PWA a cada plataforma](../product/plans/installable-app/decisions/01-que-pot-fer-una-pwa-a-cada-plataforma.md) | INICIAL (recerca) | s'instal·la sense service worker; a iOS i Safari, a mà; cap widget; dreceres a tot arreu menys a iOS; insígnia a iOS, macOS i Windows; l'app instal·lada a iOS té sessió pròpia |
| [Service worker i manifest amb Nuxt](../product/plans/installable-app/decisions/02-service-worker-i-manifest-amb-nuxt.md) | INICIAL (recerca) | worker escrit a mà, sense `@vite-pwa/nuxt`; no accelera res; manifest des d'una ruta Nitro; una sola app (`id` i `scope` `/`) |
| [Web Push sense serveis externs](../product/plans/installable-app/decisions/03-web-push-sense-serveis-externs.md) | INICIAL (recerca) | VAPID sense comptes de tercers; `web-push` descartat (MPL-2.0); codi propi amb `node:crypto`; llista tancada d'amfitrions |
| [Widgets i apps natives](../product/plans/installable-app/decisions/04-widgets-i-apps-natives.md) | INICIAL (recerca) | un widget vol codi natiu; res natiu en aquesta versió |
| [Què funciona sense connexió](../product/plans/installable-app/decisions/05-que-funciona-sense-connexio.md) | CONFIRMAT (2026-12-01) | l'app només diu que no hi ha connexió (pàgina pròpia i franja); cap dada al dispositiu; el worker a tot arreu només si costa menys de 100 ms en un mòbil real |
| [Notificacions push](../product/plans/installable-app/decisions/06-notificacions-push.md) | CONFIRMAT (2026-12-01) | push opcional per a l'equip, acceptat el pas xifrat per Apple, Google, Mozilla o Microsoft; mana sobre el llindar de rendiment; mateix titular que la campaneta; interruptor per tipus, amb nou d'activats d'entrada |
| [Identitat de l'app instal·lada](../product/plans/installable-app/decisions/07-identitat-de-l-app-instal-lada.md) | CONFIRMAT (2026-12-01) | la icona la puja l'administració, o la marca neutra de Whitespring; la finestra pren el to de la superfície; nom curt opcional (INICIAL) |
| [El portal de client també s'instal·la?](../product/plans/installable-app/decisions/08-el-portal-de-client-tambe-s-instal-la.md) | CONFIRMAT (2026-12-01) | una sola app per a tothom; el push per a clients, més endavant |
| [Apps natives i widgets després de la PWA](../product/plans/installable-app/decisions/09-apps-natives-i-widgets-despres-de-la-pwa.md) | CONFIRMAT (2026-12-01) | es decideix amb ús real, unes quatre setmanes després; l'equip fa servir iPhone i Mac |
| Decisions de spec ([spec](../product/specs/installable-app.md#decisions-locked)) | INICIAL | `start_url` `/today`; dreceres Avui, Tasques, Planificació i Temps; insígnia = avisos sense llegir; avís de versió nova que mai recarrega sol; icona com a quatre PNG en base64 (1 MB en total), validats per la capçalera; dispositiu lligat a la sessió; `push` nul·lable per tipus |
| `PWA_WORKER` per defecte `push` | INICIAL (acordat amb el propietari, 2026-12-01) | la mesura en un iPhone real encara no s'ha fet: fins llavors el worker només es registra als dispositius amb el push activat; `all` quan la mesura passi el llindar de 100 ms ([verification.md](verification.md)) |
| El mode del worker viatja a `settings/public` | INICIAL | `pwaWorker` surt de `PWA_WORKER` al servidor i l'app ja demana aquesta ruta en carregar: cap petició més. Un valor desconegut és `push`; mai es registra en desenvolupament; `off`, o `push` sense subscripció, esborra el worker i la seva memòria cau |
| Què compta com a «sense connexió» | INICIAL | l'esdeveniment `offline` compta de seguida; una petició que falla a la xarxa només si `/health` tampoc respon; es reintenta cada 5 s. Així una sola adreça bloquejada no fa ballar la franja |
| «Recarrega» pregunta sempre | CONFIRMAT (2026-12-02) | el botó de l'avís de versió nova demana confirmació abans de recarregar a qualsevol pàgina: el registre de canvis sense desar (`useUnsaved`) només cobreix les pàgines de projectes, i a la resta l'app no pot saber si es perdria res. On ho sap, ho diu amb la pregunta de descartar canvis |
| Recàrrega en tornar la xarxa | INICIAL | amb un diàleg obert o un formulari amb canvis no es rellegeix res: la franja ofereix «Actualitza les dades» |
| El worker respon totes les navegacions | INICIAL | també una baixada oberta com a pàgina sota `/api/`: saltar-ne algunes amb *navigation preload* enviaria la petició dos cops. Mai intercepta `fetch` ni desa cap resposta; la pàgina `/offline` es desa en instal·lar el worker (canviar el nom de marca demana pujar `CACHE` a `sw.js`) |
| Entrada «Instal·la l'app» com a botó d'icona | INICIAL | a la fila del compte, no com a fila del menú: una fila sencera amagava «Tanca la sessió» sota la barra del mòbil |
| Adreça d'icona antiga | INICIAL | redirigeix (302, sense memòria cau) a la icona vigent o a la de Whitespring, en lloc de 404: una app instal·lada abans del canvi no es queda sense icona |
| Hash i mides de la icona | INICIAL | 16 caràcters hexadecimals del sha256 dels quatre fitxers; la imatge ha de ser quadrada i de 512 px o més; el navegador en fa les quatre mides; `GET /settings` diu `appIconUpdatedAt`, mai el hash; treure-la no és `confirm: 'destructive'` (ruta només de sessió, la UI ho pregunta) |
| La targeta de la icona té el seu propi estat | INICIAL | desar o treure la icona no escriu a la configuració compartida de la pàgina: si ho fes, el formulari General del costat tornaria a copiar els valors desats sobre el que s'hi està escrivint. Troballa del jutge (ronda 2) |
| Registrar un dispositiu només amb sessió | INICIAL | `auth: 'session'` i `personOnly`: un token rep `403 token_not_allowed`; no és una eina MCP. Llistar, provar i treure, sí |
| Un dispositiu per sessió i fins a 10 per persona | INICIAL | un `endpoint` nou de la mateixa sessió substitueix l'anterior; un que era d'una altra persona torna a començar; `409 too_many_push_devices`. Els registres d'una persona es fan d'un en un (bloqueig de la seva fila, sempre en l'ordre persona → sessió → dispositius), perquè dos navegadors alhora no passin del límit. Troballa del jutge (ronda 2) |
| El push viu el que viu la sessió | INICIAL (conseqüència de lligar el dispositiu a la sessió; pendent de revisar amb el propietari) | la sessió de Better Auth dura 7 dies i es renova amb l'ús: un mòbil que no obre l'app en una setmana deixa de rebre push fins que la persona torna a entrar |
| Notificació de prova fora de la cua | INICIAL | s'envia a l'instant amb `TTL` de 60 s i sense avís a la campaneta; respon `sent`, `gone` o `failed` amb un codi |
| Codis d'estat del push | INICIAL | `push_not_configured` és 409; `push_endpoint_not_allowed` i `invalid_subscription_keys`, 400 |
| Un avís ja llegit, caducat o amb el push del seu tipus desactivat no s'envia | INICIAL | la fila es tanca com a `failed` amb `already_read`, `expired` o `push_off`: la preferència es torna a mirar just abans d'enviar (un reintent pot arribar força després), amb la mateixa regla que en encuar (`pushOn`). Troballa del jutge (ronda 2); l'estat `gone` no es desa mai (el `404`/`410` esborra el dispositiu i la fila) |
| `app_badge` dues vegades al missatge | INICIAL | dins de `notification` (exemple de WebKit) i al primer nivell (altres esborranys); un iPhone real dirà quin compta |
| Tocar una notificació navega dins l'app | INICIAL | el worker demana a la finestra oberta que hi vagi (`postMessage`) en lloc de carregar l'adreça: les preguntes de «canvis sense desar» continuen valent i res no es recarrega; sense cap finestra, n'obre una. Només adreces de la mateixa instal·lació |
| Navegador compartit | INICIAL | la subscripció és del navegador: el navegador recorda qui la va activar i, si hi entra algú altre o un usuari de client, l'app la treu en lloc de registrar-la per a qui entra |
| En obrir l'app el dispositiu només es refresca | INICIAL | el dispositiu de la llista és el consentiment: `POST /me/push-subscriptions` amb `refresh: true` actualitza un dispositiu que el servidor coneix (per `endpoint`, o el de la sessió si el navegador l'ha renovat) i no en crea cap (`409 push_device_unknown`). Un dispositiu tret des d'un altre navegador, o que va marxar amb la sessió (caducada, contrasenya restablerta, compte desactivat), no torna sol: el navegador treu la subscripció, ho diu un cop i la persona el torna a activar amb un clic. Si les claus de la instal·lació han canviat, un dispositiu conegut es torna a subscriure sol amb la nova. Un dispositiu d'una altra sessió **viva** de la mateixa persona la segueix (el mateix navegador, on ha tornat a entrar: el consentiment continua); el d'una sessió ja caducada s'esborra i respon `push_device_unknown`, encara que la seva fila no s'hagués netejat. Troballes del jutge (rondes 1 i 2) |
| El número de la campaneta i de la insígnia el dona el servidor | INICIAL | `GET /me/notifications/unread-count` (i `/portal/notifications/unread-count`): el total d'avisos sense llegir, no els de la pàgina de 30 que mostra la llista; és el mateix recompte que porta un push (`countUnread`). Si no es pot refrescar, es conserva l'últim número. Troballa del jutge (ronda 1) |
| Treure aquest dispositiu: primer el navegador, després el servidor | INICIAL | així el navegador no queda amb una subscripció sense dispositiu. Amb `PWA_WORKER=push`, el worker marxa en aquell moment |
| Push per tipus només on la instal·lació envia push | INICIAL | sense claus, la pantalla d'avisos és la de sempre més una frase que diu que no estan configurades |
| Notificació sense icona pròpia | INICIAL | el missatge no en porta i el worker no pot saber de manera barata la icona pujada: el sistema hi posa la de l'app instal·lada o la del navegador. Un push que no es pot llegir es mostra igualment, amb l'adreça de la instal·lació com a títol (un push silenciós fa revocar la subscripció) |
| Proves e2e del push | INICIAL | un tercer servidor de proves amb claus VAPID generades a cada execució (mai al repositori) i el `PWA_WORKER` per defecte: la resta de projectes continuen sense push. Fan servir el Chromium sencer (`channel: 'chromium'`): el *headless shell* sempre diu que les notificacions estan denegades. Res no arriba a cap servei de push: la cua està aturada i la prova respon «Envia una prova» ella mateixa |
| `VAPID_SUBJECT` per defecte `APP_URL` | INICIAL | unes claus a mitges o que no casen compten com a apagat i Integracions ho diu (`invalid_push_keys`) |
| `WHITESPRING_SCHEDULER=off` també atura la cua de push | INICIAL | el servidor de les proves e2e no contacta mai cap servei de push |
| Compressió de l'HTML i de l'API | INICIAL | no es fa a l'app; es pot activar al proxy ([deployment.md](deployment.md)) i és decisió de qui opera la instal·lació |

## Assistent en modal i revisió de Projectes i Avui (v0.24.0, fast path)

| Decisió | Estat | Resum |
|---|---|---|
| Barra ràpida amb ⌘J ([spec](../product/specs/assistant-modal.md#decisions-locked)) | CONFIRMAT (2026-12-01) | ⌘J obre una barra al centre amb una conversa nova cada cop, recuperable («Continua «…»» i l'historial); «Obre la conversa» la passa al modal gran |
| Modal gran de l'assistent | CONFIRMAT (2026-12-01) | centrat, uns 64rem × 85 % d'alçada, llista de converses a l'esquerra i «Nova conversa»; al mòbil, pantalla sencera; substitueix el panell lateral |
| Un sol diàleg per a les dues formes | INICIAL | la conversa no es desmunta en passar de barra a modal ni en tancar: una resposta en curs no es talla |
| Revisió amb el nasty judge ([revisions](../product/plans/ui-review-projects-today/assets/)) | CONFIRMAT (petició del propietari) | Avui i Projectes revisats per rondes fins al 9/10 o el que falti dit explícitament |
| Avui ordenat per al matí | INICIAL | resum del que necessita atenció (xifres del servidor: `summary` a `GET /today`), ara, feina amb venciment per horitzó, agenda amb solapaments, passos amb clients; decisions i bloquejades al costat; objectius i llista ràpida al final |
| Fitxa de projecte en seccions | INICIAL | Tasques (Llista/Tauler) · Fites · Client (Actualitzacions/Lliurables/Sol·licituds/Documents/Portal) · Seguiment (Hores/Economia/Pressupost i contracte) · Automatitzacions · Configuració; les claus antigues de `?tab=` continuen funcionant |
| Accions secundàries en un menú per fila | INICIAL | llista ràpida i propers passos: una acció principal visible i la resta a «Accions» (36 px) |
| Estat de valoració de les sessions | INICIAL | `GET /projects/{id}/time-entries` diu si el cost d'una sessió és conegut i per què no, només a qui té permís d'economia i sense imports |
| Enllaços que porten el seu conjunt (v0.25.1) | INICIAL | els «N més» d'Avui obren Tasques, Propostes, Clients o Planificació amb el conjunt a l'adreça (`dueFrom`/`dueBefore`, `involved=me`, `filter`, `who`/`to`, `blocks`); un filtre de l'adreça guanya al recordat i es mostra com a filtre que es pot treure |

## Plantilles de projecte (mapa [project-templates](../product/plans/project-templates/map.md), v0.23.0)

| Decisió | Estat | Resum |
|---|---|---|
| [Les plantilles en eines comparables](../product/plans/project-templates/decisions/01-les-plantilles-en-eines-comparables.md) | INICIAL (recerca) | taula pròpia, no un projecte marcat; dies des de l'inici; rols en lloc de persones |
| [Què desa una plantilla](../product/plans/project-templates/decisions/02-que-desa-una-plantilla.md) | CONFIRMAT | fites, tasques i subtasques, pressupost i contracte (imports amb permís financer), automatitzacions en pausa; mai hores, comentaris, fitxers, portal ni client |
| [Crear des d'una plantilla](../product/plans/project-templates/decisions/03-crear-des-d-una-plantilla.md) | CONFIRMAT | formulari de nou projecte amb data d'inici, persona per rol i vista prèvia; només en crear; també en guanyar un plantejat, amb el pressupost del plantejat |
| [Gestió i permisos](../product/plans/project-templates/decisions/04-gestio-i-permisos.md) | CONFIRMAT | privada fins que es comparteix amb l'equip; la gestionen qui la crea o un admin; s'arxiva, mai s'esborra |
| Decisions de construcció ([spec](../product/specs/project-templates.md#decisions-locked)) | INICIAL | persones a les regles com a `role:<rol>`; vista prèvia amb `preview` (no `dryRun`, que és de l'MCP); dies laborables segons la jornada d'empresa i els festius (com a molt 60 dies endavant); una altra moneda no copia preus; un agent crea el projecte sense regles; reordenar amb botons, no arrossegant |

## L'assistent ho fa tot, també des d'una transcripció (mapa [assistant-transcripts](../product/plans/assistant-transcripts/map.md), v0.22.0)

| Decisió | Estat | Resum |
|---|---|---|
| [Abast](../product/plans/assistant-transcripts/decisions/01-abast.md) | CONFIRMAT | el xat ho cobreix tot + enganxar una transcripció; sense veu ni àudio |
| [Què li falta al xat](../product/plans/assistant-transcripts/decisions/02-que-li-falta-al-xat-per-cobrir-ho-tot.md) | INICIAL (recerca) | cap ruta nova; el CRM era fora del nucli; <20–30 eines per torn |
| [De la transcripció als canvis](../product/plans/assistant-transcripts/decisions/03-de-la-transcripcio-als-canvis.md) | INICIAL (recerca) | proposar i aprovar; actual vs proposat amb la cita; registre triat, no endevinat |
| [Revisió](../product/plans/assistant-transcripts/decisions/04-com-es-revisen-els-canvis-duna-transcripcio.md) | CONFIRMAT | llista amb caselles per registre; imports, client, «perdut» i dubtes desmarcats; grups tots o cap |
| [Què es desa](../product/plans/assistant-transcripts/decisions/05-que-es-desa-de-la-transcripcio.md) | CONFIRMAT | resum a l'entrada «reunió»; transcripció només al fil privat |
| [Eines](../product/plans/assistant-transcripts/decisions/06-com-sofereixen-totes-les-eines.md) | CONFIRMAT | nucli de 32 amb el CRM + `searchTools` (màxim 10 al fil); Codex cerca abans del torn |
| Decisions de construcció ([spec](../product/specs/assistant-transcripts.md#decisions-locked)) | INICIAL | cerca local per paraules (amb sinònims en català); 60.000 caràcters; 7 tipus de canvi; la cita ha de ser al text; noms exactes o «comença per»; grups validats sencers abans d'executar |

## Xat amb l'assistent (mapa [agent-chat](../product/plans/agent-chat/map.md), v0.21.0)

| Decisió | Estat | Resum |
|---|---|---|
| Abast ([mapa](../product/plans/agent-chat/map.md#notes)) | CONFIRMAT | v0.21.0; fora: xat entre persones, model propi, agent compartit que llegeix Converses, millorar OAuth, veu i adjunts |
| [On viu el model](../product/plans/agent-chat/decisions/01-on-viu-el-model.md) | CONFIRMAT | **Whitespring crida un proveïdor des del servidor, opcional**; el bucle d'eines corre al servidor i cada eina és la seva ruta `/api/v1`. **Substitueix** «Whitespring no crida cap model» (2026-11-10) |
| [Identitat i permisos](../product/plans/agent-chat/decisions/05-identitat-i-permisos-de-l-agent.md) | CONFIRMAT | actua com la persona (com un assistent OAuth); el que va per proposta es confirma al fil, per ella; la resta directa i auditada «via l'assistent» |
| [La pantalla](../product/plans/agent-chat/decisions/06-la-pantalla.md) | CONFIRMAT | panell lateral des de qualsevol pàgina amb el context de la pàgina + pàgina «Assistent»; fils privats desats; resposta en directe |
| [Dades, cost i límits](../product/plans/agent-chat/decisions/07-dades-cost-i-limits.md) | CONFIRMAT | el model rep el que la persona veu; avís a l'admin i a cada persona; només equip intern; límit mensual i ús sense contingut; fils fins que la persona els esborra |
| [El proveïdor](../product/plans/agent-chat/decisions/08-el-proveidor.md) | CONFIRMAT | client compatible amb OpenAI per variables (`gpt-6.2-sol` per defecte) + Codex amb el ChatGPT de cada persona (opcional, amb avís de termes); models privats amb variable explícita |
| [Les eines del model](../product/plans/agent-chat/decisions/09-les-eines-del-model.md) | CONFIRMAT | nucli curat (26 eines) + `loadToolset`; arxivar, cancel·lar i esborrar es confirmen al fil |
| Decisions de construcció ([spec](../product/specs/agent-chat.md#decisions-locked)) | INICIAL | client HTTP propi (sense el paquet `openai`: cap reintent automàtic); Codex cridat directament (`codex exec --json`, sense SDK) amb l'historial del fil al prompt i cap sessió al disc; marca `confirm: 'destructive'` (+ `confirmIf`) als contractes; token de torn de 15 min a `api_tokens`; límit de 12 crides d'eines i 180 s per missatge (`assistant_tool_limit`, `assistant_timeout`); `listAreas` i `reviseBudget` al nucli per poder crear projectes amb pressupost |

## Bosses d'hores (mapa [hour-bank](../product/plans/hour-bank/map.md), v0.18.0)

| Decisió | Estat | Resum |
|---|---|---|
| Abast ([mapa](../product/plans/hour-bank/map.md#notes)) | CONFIRMAT | v0.18.0; fora: facturació, unitats que no són hores, bossa compartida entre projectes, portal |
| [Bosses d'hores en eines comparables](../product/plans/hour-bank/decisions/01-bosses-d-hores-en-eines-comparables.md) | INICIAL (recerca) | al projecte; mes natural sense prorrateig; sobrants arrossegats o perduts; excés descomptat o facturat |
| [Què és una bossa](../product/plans/hour-bank/decisions/02-que-es-una-bossa.md) | CONFIRMAT | tipus de contracte del projecte; hores, quota, vigència, arrodoniment; condicions per mesos |
| [Sobrants i excés](../product/plans/hour-bank/decisions/03-sobrants-i-exces.md) | CONFIRMAT | sobrants un mes i primer; excés al preu per hora del projecte; consumeixen les facturables arrodonides |
| [La bossa al tancament del mes](../product/plans/hour-bank/decisions/04-la-bossa-al-tancament-del-mes.md) | CONFIRMAT | quota automàtica amb resum; excés com a hores; tancar i reobrir en ordre; sense prorrateig |
| [Consum, avisos i client](../product/plans/hour-bank/decisions/05-consum-avisos-i-client.md) | CONFIRMAT | fitxa, Economia i temporitzador; avisos al responsable; el client no en veu res |
| Decisions de construcció ([spec, «Fet»](../product/specs/hour-bank.md#build-tickets)) | INICIAL | `CONTRACT_TYPES` únic; bossa per `PATCH billing`; arrodoniment i preus del projecte; saldo pur i congelat al tancament; excés per sessió; fora de la vigència, com per hores; avisos des del planificador |

## Tancament del mes (mapa [month-close](../product/plans/month-close/map.md), v0.17.0)

| Decisió | Estat | Resum |
|---|---|---|
| Abast ([mapa](../product/plans/month-close/map.md#notes)) | CONFIRMAT | v0.17.0; preparar i exportar el que s'ha de facturar, sense emetre factures (des de la v0.26.0 el tancament genera l'esborrany de factura: [abast i fases](../product/plans/accounting/decisions/06-abast-i-fases.md)); fora: numeració, impostos, API d'Akaunting, XLSX, portal, bosses d'hores |
| [El tancament del mes en eines comparables](../product/plans/month-close/decisions/01-el-tancament-del-mes-en-eines-comparables.md) | INICIAL (recerca) | tothom agrupa per client; preu tancat = acordat − facturat; bloqueig per data i per entrada facturada; l'XLSX d'Akaunting obliga a numerar |
| [Què entra al tancament](../product/plans/month-close/decisions/02-que-entra-al-tancament.md) | CONFIRMAT | sessions facturables arrodonides al preu del dia; preu tancat a mà amb motiu; costos «repercutibles» sense recàrrec; client × societat × moneda × mes |
| [Tancar i reobrir el període](../product/plans/month-close/decisions/03-tancar-i-reobrir-el-periode.md) | CONFIRMAT | bloqueja el que hi ha dins; permís financer; reobrir amb motiu; bloquegen sessions per revisar, temporitzador i falta de preu; agents proposen |
| [Facturat i exportació](../product/plans/month-close/decisions/04-facturat-i-exportacio.md) | CONFIRMAT | esborrany → tancat → enviat amb referència opcional; CSV i JSON; per projecte més detall; res al client |
| [La pantalla del tancament](../product/plans/month-close/decisions/05-la-pantalla-del-tancament.md) | CONFIRMAT | pestanya a Economia; candau sense imports; avisos de final de mes, de sessions per revisar i de propostes |
| Decisions de construcció ([spec, «Fet»](../product/specs/month-close.md#build-tickets)) | INICIAL | esborrany calculat i tancat congelat; bloqueig consultiu per grup i mes; `hidden_projects`; `canClose` del servidor; tots els costos del mes bloquejats; reobrir un enviat demana desfer-lo; avisos des de les 08:00 del primer dia laborable |

## Canviar l'àrea d'un projecte (mapa [project-area](../product/plans/project-area/map.md), v0.16.0)

| Decisió | Estat | Resum |
|---|---|---|
| Abast ([mapa](../product/plans/project-area/map.md#notes)) | CONFIRMAT | v0.16.0; moure des de la fitxa amb un resum abans; fora: moure tasques soltes, fusionar àrees, desfer |
| [Moure projectes entre espais en eines comparables](../product/plans/project-area/decisions/01-moure-projectes-entre-espais-en-eines-comparables.md) | INICIAL (recerca) | permisos als dos costats; només Jira previsualitza; qui perd l'accés perd les tasques; les hores es conserven |
| [Qui pot canviar l'àrea i cap a on](../product/plans/project-area/decisions/02-qui-pot-canviar-l-area-i-cap-a-on.md) | CONFIRMAT | qui veu el projecte i és membre del destí (admin inclosa); els agents ho proposen; la pròpia àrea personal, anada i tornada |
| [Què passa amb el que deixa de ser visible](../product/plans/project-area/decisions/03-que-passa-amb-el-que-deixa-de-ser-visible.md) | CONFIRMAT | bloquegen el temporitzador i, cap a personal, el portal o hores d'altres; es desassignen tasques, s'esborren blocs futurs, es pausen regles; hores intactes; avís i auditoria |
| [El diàleg i l'avís](../product/plans/project-area/decisions/04-el-dialeg-i-l-avis.md) | CONFIRMAT | «Mou a una altra àrea…» a «Edita»; resum del servidor; botó desactivat amb el motiu |
| Decisions de construcció ([spec, «Fet»](../product/specs/project-area.md#build-tickets)) | INICIAL | `preview` (no `dryRun`) al cos; `PATCH` amb `areaId` passa pel mateix servei; `area_not_member` només per a qui en veu el nom; aprovació `publish`; avís `project_moved` sense destí |

## Calendari de planificació (mapa [planning-calendar](../product/plans/planning-calendar/map.md), v0.15.0)

| Decisió | Estat | Resum |
|---|---|---|
| Abast ([mapa](../product/plans/planning-calendar/map.md#notes)) | CONFIRMAT | v0.15.0; un calendari més fàcil i bonic; fora: columnes per persona, setmana laboral, mes i final de jornada |
| [Calendaris lliures i patrons de planificació](../product/plans/planning-calendar/decisions/01-calendaris-lliures-i-patrons-de-planificacio.md) | INICIAL (recerca) | cap biblioteca lliure mou, redimensiona ni crea amb el teclat; Google crea amb una finestreta; WCAG 2.5.7; pla B: EventCalendar |
| [Biblioteca o graella pròpia](../product/plans/planning-calendar/decisions/02-biblioteca-o-graella-propia.md) | CONFIRMAT | graella pròpia millorada; es mantenen el teclat, el mòbil, l'ocupació i la càrrega |
| [Vistes i què mostra](../product/plans/planning-calendar/decisions/03-vistes-i-que-mostra.md) | CONFIRMAT | setmana i dia; sessions, venciments i línia d'ara; s'obre a l'inici de jornada |
| [Crear arrossegant](../product/plans/planning-calendar/decisions/04-crear-arrossegant.md) | CONFIRMAT | finestreta amb cercador; sempre bloc de tasca; avís de solapament; clic, cursor de franja i mantenir premut |
| [Aspecte i facilitat](../product/plans/planning-calendar/decisions/05-aspecte-i-facilitat.md) | CONFIRMAT | colors per projecte; títol, hora i durada, projecte; 60 px per hora; prototip aprovat |
| Decisions de construcció ([spec, «Fet»](../product/specs/planning-calendar.md#build-tickets)) | INICIAL | `dueFrom` inclòs; vista a l'adreça; inici de jornada d'una altra persona = el de l'empresa; esborrany de 15 min i clic d'1 h; finestreta no modal; cursor com a `listbox` d'una opció; Retorn sense allargar = 1 h; `planning.vue` encara no es parteix |

## Afegir temps fet repartit per dies (mapa [task-hours-by-day](../product/plans/task-hours-by-day/map.md), v0.14.0)

| Decisió | Estat | Resum |
|---|---|---|
| Abast ([mapa](../product/plans/task-hours-by-day/map.md#notes)) | CONFIRMAT | v0.14.0; registrar temps oblidat repartit per dies (aclarit el 2026-11-19); planificar hores per dia queda fora |
| [Registre de temps oblidat en eines comparables](../product/plans/task-hours-by-day/decisions/05-registre-de-temps-oblidat-en-eines-comparables.md) | INICIAL (recerca) | cap eina reparteix un total entre dies; hora per forat o per inici de jornada; cap té vista prèvia ni tot o res |
| [Flux d'afegir temps repartit](../product/plans/task-hours-by-day/decisions/06-flux-d-afegir-temps-repartit.md) | CONFIRMAT | fitxa de tasca i Temps; total opcional i files; manen les files i s'avisa si no quadren; s'obre amb avui |
| [Hora d'inici per defecte i forats](../product/plans/task-hours-by-day/decisions/07-hora-d-inici-per-defecte-i-forats.md) | CONFIRMAT | final de l'última sessió o primer forat; dia buit a l'inici de jornada (persona o empresa); error si no hi cap; avui fins a ara; mai travessant mitjanit |
| [Regles de desament](../product/plans/task-hours-by-day/decisions/08-regles-de-desament.md) | CONFIRMAT | vista prèvia i tot o res; per a altri com ara; sense límit enrere; sessions `manual` |
| Decisions de construcció ([spec, «Fet»](../product/specs/task-hours-by-day.md#build-tickets)) | INICIAL | `placeRows` pura; últim recurs just abans de l'inici de jornada; desar torna a col·locar i, si alguna cosa ha canviat, respon `batch_rejected` amb les hores noves; secció de Configuració «Temps» |

## Tauler de tasques per estat (mapa [task-board](../product/plans/task-board/map.md), v0.13.0)

| Decisió | Estat | Resum |
|---|---|---|
| Abast ([mapa](../product/plans/task-board/map.md#notes)) | CONFIRMAT | v0.13.0; arrossegar entre estats, obrir la fitxa i un minimapa; sense límits WIP ni carrils |
| [Taulers en eines comparables](../product/plans/task-board/decisions/01-taulers-per-estat-en-eines-comparables.md) | INICIAL (recerca) | el «minimapa de Jira» no existeix; model: el minimapa de VS Code; alternativa d'un clic (WCAG 2.5.7); cap biblioteca |
| [On viu i què mostra](../product/plans/task-board/decisions/02-on-viu-el-tauler-i-que-mostra.md) | CONFIRMAT | projecte i Tasques; cinc columnes obertes i Feta i Cancel·lada plegades (14 dies); persona, venciment, prioritat, hores, projecte, subtasques i objectiu |
| [Moure i ordenar](../product/plans/task-board/decisions/03-moure-i-ordenar-targetes.md) | CONFIRMAT | arrossegament HTML5 i «Mou…»; ordre fix per prioritat, venciment i actualització; estats especials com ara |
| [Minimapa](../product/plans/task-board/decisions/04-minimapa.md) | CONFIRMAT | columnes en miniatura i rectangle; botons «Ves a…» en un `nav`; només si no hi cap; al mòbil, pestanyes |
| Decisions de construcció ([spec, «Fet»](../product/specs/task-board.md#build-tickets)) | INICIAL | servei `task-board` amb una consulta per columna; `mine` mana sobre `assigneeId`; «Mou…» substitueix el selector d'estat; `scroll-padding-bottom` mentre surt el minimapa |

## Editor de blocs (mapa [block-editor](../product/plans/block-editor/map.md), v0.12.0)

| Decisió | Estat | Resum |
|---|---|---|
| Abast ([mapa](../product/plans/block-editor/map.md#notes)) | CONFIRMAT | v0.12.0; descripcions tipus Notion amb `/`; Whitespring no crida cap model (vigent per a l'editor; el xat amb l'assistent de la v0.21.0 sí que en crida, opcionalment) |
| [Biblioteca d'editor de blocs](../product/plans/block-editor/decisions/01-biblioteca-d-editor-de-blocs.md) | INICIAL (recerca) | Milkdown 7.23.0 (`@milkdown/kit`, MIT) sense la seva interfície, amb la nostra; pla B Tiptap 3 |
| [On viu l'editor i format](../product/plans/block-editor/decisions/02-on-viu-l-editor-i-format-de-desament.md) | CONFIRMAT | descripció de tasques i projectes; Markdown a la BD i a l'API; les descripcions antigues es converteixen en obrir-les |
| [Blocs del menú /](../product/plans/block-editor/decisions/03-blocs-del-menu-barra.md) | CONFIRMAT | blocs bàsics i taula; les caselles només són text; només enllaços web; Alt+Maj+↑/↓ i menú de bloc |
| [Crida a un agent](../product/plans/block-editor/decisions/04-crida-a-un-agent-des-del-menu-barra.md) | CONFIRMAT | agent d'empresa; conversa de la tasca; suggeriment revisable canvi per canvi; avís si el text ha canviat |
| [Fitxa de tasca](../product/plans/block-editor/decisions/05-fitxa-de-tasca.md) | CONFIRMAT | panell amb `?task=`; camps, descripció i context; s'obre des de tot arreu; el tauler per estat va a part |
| Decisions de construcció ([spec, «Fet»](../product/specs/block-editor.md#build-tickets)) | INICIAL | `description_format` (`plain` es veu com abans); menú `/` i moviments amb un plugin propi; decisions de la revisió fora del connector de diferències; els diàlegs van a `<body>` |

## Llista ràpida i objectius (mapa [quick-list-goals](../product/plans/quick-list-goals/map.md), v0.11.0)

| Decisió | Estat | Resum |
|---|---|---|
| Abast ([mapa](../product/plans/quick-list-goals/map.md#notes)) | CONFIRMAT | v0.11.0; llista ràpida i tasques de projecte són entitats separades; convertir en tasca, recurrència i resum entren |
| [Llistes i objectius en eines comparables](../product/plans/quick-list-goals/decisions/01-llistes-i-objectius-en-eines-comparables.md) | INICIAL (recerca) | arrossegament marcat; l'acumulació és la trampa; reordenar amb Alt+fletxes |
| [Element de la llista ràpida](../product/plans/quick-list-goals/decisions/02-element-de-la-llista-rapida.md) | CONFIRMAT | privat (ni l'admin); títol, dia opcional, nota; vincles a objectiu, client, projecte; s'esborra de debò |
| [Dies, arrossegament i ordre](../product/plans/quick-list-goals/decisions/03-dies-arrossegament-i-ordre.md) | CONFIRMAT | passa sol a avui amb «arrossegat N dies»; «Cal decidir» als 5 dies; avui + 7 dies; teclat i «Mou…» |
| [Objectius](../product/plans/quick-list-goals/decisions/04-objectius-periode-propietari-i-progres.md) | CONFIRMAT | empresa o personal; setmana o mes; tres mesures; vincular = compartir; tancament a mà i «Porta'l» |
| [Avui i objectius](../product/plans/quick-list-goals/decisions/05-avui-i-on-es-veuen-els-objectius.md) | CONFIRMAT | franja d'objectius i llista sota el temporitzador; pàgina «Objectius» |
| [API, agents, avisos i automatitzacions](../product/plans/quick-list-goals/decisions/06-api-agents-avisos-i-automatitzacions.md) | CONFIRMAT | privat = persona i els seus assistents; agents: objectius d'empresa sense tancar; dos avisos i dos esdeveniments |
| [Recurrència](../product/plans/quick-list-goals/decisions/07-recurrencia.md) | CONFIRMAT | sis patrons; una repetició oberta alhora; objectius recurrents |
| [Resum de període](../product/plans/quick-list-goals/decisions/08-resum-de-periode.md) | CONFIRMAT | empresa i personal separats; Objectius i Avui el primer dia; sense correu |
| Decisions de construcció ([spec, «Fet»](../product/specs/quick-list-goals.md#build-tickets)) | INICIAL | arrossegament i repeticions calculats en llegir; reordenar amb `beforeId`/`afterId`; res de la llista s'audita; objectius d'empresa auditats; tasques desvinculades si deixen de ser visibles per a tothom; rol `goal_owner`; exportació personal pròpia |

## Automatitzacions (mapa [automatitzacions](../product/plans/automatitzacions/map.md), v0.9.0, publicada 2026-11-16)

| Decisió | Estat | Gist |
|---|---|---|
| Disparadors, accions, qui i identitat ([mapa](../product/plans/automatitzacions/map.md#notes)) | CONFIRMAT | portal, tasques, venciments i hores, programades; tasques, avisos, missatge a agent, webhook; admin i responsables; la regla actua com el seu creador; els agents llegeixen i proposen |
| [Webhooks signats sortints](../product/plans/automatitzacions/decisions/01-webhooks-signats-sortints.md) | INICIAL (recerca) | Standard Webhooks amb codi propi sobre `node:crypto` |
| [Models de regles](../product/plans/automatitzacions/decisions/02-models-de-regles-en-eines-comparables.md) | INICIAL (recerca) | disparador → filtres I → accions; sense cascades |
| [Catàleg d'esdeveniments](../product/plans/automatitzacions/decisions/03-cataleg-d-esdeveniments.md) | CONFIRMAT | 14 tipus; ids + camps segurs; la regla veu el que veu el creador; llindar només d'hores |
| [Forma d'una regla](../product/plans/automatitzacions/decisions/04-forma-d-una-regla.md) | CONFIRMAT | filtres `in`/`not_in`, 1–5 accions en ordre, una fallada atura les següents, marcadors, mai encadenament, neix desactivada |
| [Execució i registre](../product/plans/automatitzacions/decisions/05-execucio-fiabilitat-i-registre.md) | CONFIRMAT | cua transaccional; només webhooks es reintenten; pausa per permisos, 10 fallades o 100/h; registre 90 dies |
| [Webhooks: destinacions i secrets](../product/plans/automatitzacions/decisions/06-webhooks-destinacions-secrets-i-contingut.md) | CONFIRMAT | només l'admin; https públic; `whsec_` un cop, rotació 7 dies, capçalera opcional, xifrats amb `ENCRYPTION_KEY` |
| [Programades i llindars](../product/plans/automatitzacions/decisions/07-regles-programades-i-llindars.md) | CONFIRMAT | dia/setmana/mes en el fus de la instal·lació; recuperació 24 h; venciments N dies a les 08:00; llindar un cop per revisió |
| Decisions de construcció (OR-1–OR-8) | INICIAL | cada tiquet de l'[spec](../product/specs/automatitzacions.md#build-tickets) en llista les seves («Fet»): execució reclamada que mai es repeteix, `overdue` només l'endemà, llindar revisat cada minut, `webhook-id` per enviament, clau única `ENCRYPTION_KEY`, aprovació `automation` per a les regles proposades |

## Disseny neobrutalista (v0.8.1)

| Decisió | Estat | Gist |
|---|---|---|
| [Neobrutalisme calmat amb la paleta de Minerva](../product/design/neobrutalisme/index.html) | CONFIRMAT (propietari, 2026-11-11: «Aplica-ho a l'app») | vores de 2 px en tinta `#342F2B`, ombres dures (2/4/6 px) sense difuminat, radi 4 px; pedra `#F2ECE0`, paper `#FBF8F2`, pissarra `#4D5575`, corall `#E56343`; tons pastel (`--tone-*`) per a estats i blocs; focus corall fosc `#C24A2C` de 3 px; mode fosc amb vores clares |
| Navegació | INICIAL | menú lateral en tres grups amb icones; al mòbil, barra inferior amb Avui, Tasques, Planificació, Temps i «Més» |
| Pàgina Avui | INICIAL | bloc «Ara» (temporitzador en marxa → bloc planificat ara → tasca suggerida), «Planificat per avui», «Després» (`/api/v1/assist/next-task`) i «Necessita una decisió» (propostes i sol·licituds); cap càlcul nou al navegador |
| Color primari per defecte | INICIAL | migració 0024: el valor per defecte de `instance_settings.primary_color` passa a `#4d5575` (la 0000 deia `#2563eb`, en desacord amb l'esquema); només canvia instal·lacions que mantenien el blau antic |

## Revisió d'UI/UX: brutalisme suau (sense publicar)

| Decisió | Estat | Gist |
|---|---|---|
| [Estil visual: brutalisme suau](../product/plans/ui-ux/decisions/01-estil-visual.md) | CONFIRMAT (propietari, 2026-11-16: «perfecte, revisat») | evolució del neobrutalisme calmat: mateixa paleta, tipografia i tinta; vores d'1,5 px, radi 8/14 px, targetes planes i ombra dura només al que s'acciona; controls de 36 px amb text de 14 px; res per sota de 12 px. Auditoria a [l'asset](../product/plans/ui-ux/assets/01-auditoria-ui-ux.md) |
| Dates i imports a la UI | INICIAL | la UI mostra dates en llenguatge natural («avui», «dv., 20 nov.») i imports en notació local («4.800,00 €») amb `Intl` sobre la cadena decimal de l'API (cap float); l'API no canvia de format |
| Confirmacions | INICIAL | un diàleg propi (`useConfirm` + `ConfirmDialog`) substitueix `confirm()`/`prompt()` del navegador; demana el motiu en el mateix pas quan cal |
| Resum del projecte | INICIAL | `GET /api/v1/projects/{id}/summary` afegeix `tasks.open` i `tasks.blocked` (compatible); la pàgina del projecte només els mostra |
| Errors de càrrega | INICIAL | una llista que no s'ha pogut carregar ho diu i ofereix tornar-ho a provar; mai es mostra com a «no hi ha res» |
| [Paleta de colors](../product/plans/ui-ux/decisions/02-paleta-de-colors.md) | CONFIRMAT (propietari, 2026-11-16: «Minerva afinada») | la paleta de marca amb tres tons de categoria moguts perquè es distingeixin (sàlvia `#C6D9BA`, lila `#E1C4E5`, turquesa `#A7D7D3`), tons foscos amb color i focus de teclat en indi `#4D5575`; el corall queda per a les incidències. Alternatives documentades a `product/design/paletes/` (Plànol, Taller, Pirineu) |
| Formularis | INICIAL | `v-submit` (`app/plugins/forms.ts`): un enviament cada cop a tots els formularis; el text queda de només lectura mentre viatja i s'anuncia «S'està enviant…»; el formulari no surt de l'arbre d'accessibilitat |
| Controls en línia | INICIAL | estat, responsable, venciment i permisos mostren el valor demanat mentre es desa i després el del servidor; un canvi rebutjat no té conseqüències |
| [Menú i Configuració](../product/plans/ui-ux/decisions/03-menu-i-configuracio.md) | CONFIRMAT (propietari, 2026-11-16: «revisat») | el menú mostra el que espera resposta (comptadors de `GET /api/v1/me/attention`), ensenya les dreceres, es pot reduir a un rail i al mòbil es fa servir amb teclat; Configuració s'ordena en «El meu compte» i «Empresa», cada secció amb adreça pròpia (`/settings?tab=…`) |
| Comptadors del menú | INICIAL | `GET /api/v1/me/attention`: sol·licituds noves, propostes per decidir i converses sense llegir, amb els permisos de les llistes i un màxim de 200 per comptador; si no es poden refrescar, el menú no en mostra cap |
| Canvis immediats | INICIAL | `useAsked`: un canvi cada cop per control, es veu el valor demanat i «S'està desant…», i després el del servidor amb «Desat»; desactivar una persona demana confirmació |
| Marca «Biaix» | SUBSTITUÏDA per [«Molla»](#logo-molla-v0470) (v0.47.0). CONFIRMAT (disseny del propietari, 2026-12-07); colors del mode fosc INICIAL | la W plegada en biaix substitueix la W de traç: silueta i dos plecs («retorn» i «revers») en una graella de 128, geometria intacta. Una sola definició (`shared/utils/brand-mark.ts`) per a `BrandMark` (sense fons, colors per tema a `--mark-*`) i per als fitxers de `public/icons/` i `public/favicon.ico` (`bun scripts/default-icons.ts`). Clar: paper `#FBF8F2`, silueta pissarra `#4D5575`, retorn tinta `#342F2B`, revers indi clar `#8F98BD`. Fosc: superfície `#24211E`, silueta `#8F98BD`, retorn `#4D5575` (la tinta s'enfonsaria al fons), revers `#EDE6D9` |

## Adreça pròpia i landing del producte (v0.28.1)

| Decisió | Estat | Gist |
|---|---|---|
| La instal·lació de Minerva, a un subdomini de Minerva | CONFIRMAT (propietari, 2026-12-04) | `whitespring.minerva-ds.com`; whitespring.app queda per al producte |
| Què fa l'adreça vella | CONFIRMAT (propietari, 2026-12-04) | `/` ensenya la landing; la resta de camins redirigeix a la nova adreça amb el mateix camí (301; 308 per a les escriptures) |
| `/` a la instal·lació | CONFIRMAT (propietari, 2026-12-04) | obre l'app; és una variable genèrica (`LANDING=off`), sense res de Minerva al codi |
| Com es configura | INICIAL | `LANDING` (`on` per defecte, com abans) i `LANDING_HOSTS` (llista de noms); la regla és `shared/utils/site.ts` i la decideix el primer middleware. Qualsevol altre nom (una IP, localhost) és la instal·lació |
| Què serveix el web del producte | INICIAL | `/`, els fitxers del build, les traduccions (`/_i18n/`), les imatges de `/landing/` i `/icons/`, i les dues lectures públiques que fa la landing (`settings/public`, `public/github`); ni el manifest ni el service worker: no és l'app |
| La landing és del producte | INICIAL | al web del producte diu «Whitespring» amb el color per defecte, sense «Entra»; a una instal·lació que la mantingui, ofereix «Entra» |
| Landing revisada pel jutge | CONFIRMAT (propietari, 2026-12-04: «tres rondes… 9 de 10») | tres rondes i una comprovació final de Codex: UI 7 → 8 → 8,5 → 9 i UX 6 → 8 → 8 → 9 |
| Captures de la landing | INICIAL | reals, amb les dades de mostra de `scripts/demo-seed.ts` i un portal fictici; només WebP (a les amplades que es mostren; «Amplia» obre la més gran), triades pel navegador segons l'amplada i el tema |

## App d'escriptori per al Mac (mapa [desktop-app](../product/plans/desktop-app/map.md), v0.32.0)

Totes CONFIRMADES pel propietari el 2026-12-04. Avancen la decisió de [installable-app 09](../product/plans/installable-app/decisions/09-apps-natives-i-widgets-despres-de-la-pwa.md) (esperar ús real).

| Decisió | Estat | Gist |
|---|---|---|
| [Què fa l'app](../product/plans/desktop-app/decisions/01-que-fa-l-app.md) | CONFIRMAT | barra de menús amb el temporitzador, «Què toca ara», drecera per a la llista ràpida i «Obre Whitespring»; widget després; sense finestra web |
| [Tecnologia i rendiment](../product/plans/desktop-app/decisions/02-tecnologia-i-rendiment.md) | CONFIRMAT | Swift 6 + SwiftUI, macOS 15, universal; només KeyboardShortcuts |
| [Inici de sessió](../product/plans/desktop-app/decisions/03-inici-de-sessio.md) | CONFIRMAT | OAuth PKCE amb esquema privat; client oficial servit per cada instal·lació; `/api/v1` com a recurs |
| [Dades al moment](../product/plans/desktop-app/decisions/04-dades-al-moment.md) | CONFIRMAT | `GET /timer` cada 30 s, en despertar i després de cada acció |
| [Distribució i actualitzacions](../product/plans/desktop-app/decisions/05-distribucio-i-actualitzacions.md) | CONFIRMAT | DMG signat i notaritzat (99 USD l'any), Sparkle 2 |
| [On viu el codi](../product/plans/desktop-app/decisions/06-on-viu-el-codi.md) | CONFIRMAT | repositori públic `whitespring-mac`; compilació al Mac del propietari |
| [Finestra amb l'app web](../product/plans/desktop-app/decisions/07-finestra-amb-l-app-web.md) | CONFIRMAT | (2026-12-08) finestra amb la web de la instal·lació, icona al Dock i barra de menús; un sol inici de sessió (consentiment OAuth a la mateixa finestra); substitueix el «sense finestra web» de la 01 |
| Drecera sense KeyboardShortcuts | INICIAL | una drecera global pròpia (Carbon `RegisterEventHotKey`) amb quatre opcions a triar; sense cap dependència, i sense permís d'Accessibilitat |
| Clauer clàssic | INICIAL | el Clauer de dades protegides demana un perfil de provisió (Developer ID); fins llavors, l'ítem del Clauer d'inici de sessió, només en aquest Mac i sense sincronitzar |
| Sparkle i notarització després del compte d'Apple | INICIAL | la primera versió és un DMG signat ad hoc per provar-la; `scripts/build-app.sh` ja signa i notaritza amb Developer ID quan hi sigui; Sparkle entra amb la primera versió signada |
| «Canvia de tasca» des d'«Ara toca» | INICIAL | el submenú surt de `GET /assist/next-task` (la suggerida i les alternatives, màxim 8), no d'`/today`: una sola lectura curta |
| Enllaç de baixada buit per defecte | INICIAL | `NUXT_PUBLIC_DESKTOP_APP_URL` no té valor per defecte (res de Minerva al codi); cada instal·lació hi posa la seva pàgina de baixada |

## Tot amb el teclat (mapa [keyboard-first](../product/plans/keyboard-first/map.md), v0.33.0, publicada 2026-12-07)

Totes CONFIRMADES pel propietari el 2026-12-07 («Tot per defecte»).

| Decisió | Estat | Gist |
|---|---|---|
| [El model de teclat](../product/plans/keyboard-first/decisions/03-el-model-de-teclat.md) | CONFIRMAT | tasca actual = full obert o fila activa; ⌘K hi actua; lletres S A I D P E T L + Enter, cadascuna amb un selector; sense números |
| [Llistes, selecció i bloc](../product/plans/keyboard-first/decisions/04-llistes-seleccio-i-accions-en-bloc.md) | CONFIRMAT | fila activa amb J/K i una parada de Tab; X, Maj+↑↓, ⌘A; tauler amb fletxes i `S`; Tasques primer |
| [Cerca, obrir i crear](../product/plans/keyboard-first/decisions/05-cerca-obrir-i-crear.md) | CONFIRMAT | cerca sense accents amb estat, persona i venciment; «Les meves obertes» i «Recents»; obrir al lloc; `c` obre el full |
| [Desfer, confirmar i errors](../product/plans/keyboard-first/decisions/06-desfer-confirmar-i-errors.md) | CONFIRMAT | avís amb «Desfés» i ⌘Z, cap diàleg; `409` rellegeix sense reintentar; el bloc diu quines han xocat |
| [Accessibilitat, teclats i ajuda](../product/plans/keyboard-first/decisions/07-accessibilitat-teclats-i-ajuda.md) | CONFIRMAT | preferència «Dreceres d'una tecla» (WCAG 2.1.4); Bloq Maj, `/` amb Maj, ⌘/Ctrl, res amb ⌥; `?` amb cerca |
| [API, abast i versió](../product/plans/keyboard-first/decisions/08-api-abast-i-versio.md) | CONFIRMAT | v0.33.0; `PATCH /tasks` en bloc amb `version` per tasca; moure de projecte, comentaris, subtasques i sintaxi en línia, FUTUR |

INICIALS de la spec i de la construcció ([spec](../product/specs/keyboard-first.md)):

- `PATCH /tasks` en bloc: 1–100 tasques, un sol `set`; una transacció per crida amb un *savepoint* per tasca (per desar
  la resposta de l'`Idempotency-Key`), aplicades per ordre d'id per evitar bloquejos, resultats en l'ordre enviat.
- Crear i canviar tasques queda a l'auditoria amb els noms dels camps (abans no hi quedava), per a «Recents».
- «Recents»: temps acabat o en marxa, blocs que toquen els últims 14 dies fins ara i canvis auditats, per l'últim
  contacte; «Les meves obertes» sense fetes ni cancel·lades, per venciment (sense, al final) i prioritat.
- Cerca sense accents amb `unaccent` i `immutable_unaccent`, sense índex.
- Un dia de la setmana escrit és el pròxim, mai avui; `d/m` és la pròxima vegada que arriba.
- Una tecla que un component ja ha atès (`defaultPrevented`) no dispara cap drecera global (per això ⌘K a l'editor és
  l'enllaç).
- Les lletres no actuen amb el focus al cos de la pàgina (només J/K i fletxes hi entren), per no canviar una fila oblidada.
- Al tauler no hi ha selecció; ←→ salten les columnes plegades i buides; J/K del full recorren el tauler en ordre de
  lectura.


## Revisió d'UI i UX de Tasques i Projectes (v0.36.0, fast path)

Petició del propietari (2026-12-07): dos jutges externs (GPT-6.2 Astra i Grok 4.7) valoren amb captures la llista i el
tauler de Tasques, les tasques d'un projecte, la fitxa de tasca i Projectes (llista i cartera), proposen el que falta
per arribar al 9/10 en UI i en UX i s'itera fins que hi arriben ([revisions](../product/plans/ui-review-tasks-projects/assets/),
[brief](../product/features/ui-review-tasks-projects.md)).

| Decisió | Estat | Resum |
|---|---|---|
| Versió v0.36.0 | CONFIRMAT (2026-12-07) | la v0.35.0 queda per a l'Inici de comptabilitat (planificada) |
| Les dades derivades de la fila les calcula el servidor | INICIAL | `loggedMinutes`, `subtasks` i `overEstimate` a `GET /tasks`, `GET /tasks/{id}` i el tauler; `overEstimate` només amb estimació (`null` no compta, `0` sí) |
| Una sola lectura de salut a la pantalla | INICIAL | la llista de Projectes (`GET /projects?health=mine`), la capçalera del projecte (`GET /projects/{id}?health=true`: `healthLevel`, `healthSignal`) i la cartera fan servir la lectura de qui mira, només a petició perquè avalua; sense el paràmetre, `GET /projects` torna la lectura d'equip desada, com abans (contracte v1) |
| Paginació de la llista global | INICIAL | ruta nova `GET /tasks/page` (`{ items, total, nextCursor }`, cursor opac); `GET /tasks` no canvia (contracte estable); la pestanya del projecte llegeix totes les pàgines i filtra al client |
| Cerca del títol per paraules | INICIAL | `q` troba les paraules en qualsevol ordre, sense accents ni majúscules (`containsWords`), igual a la llista, el tauler, el CSV i la llista del projecte; abans era una frase contínua: només n'amplia els resultats |
| CSV des del tauler | INICIAL | `set=board` exporta el conjunt del tauler (obertes i tancades dels últims 14 dies), no el de la llista |
| Els filtres del tauler segueixen els de la llista | INICIAL | prioritat, persona, «implicat», venciment i cerca arriben al servidor també al tauler; els enllaços d'Avui obren el conjunt exacte (una prioritat recordada no el retalla) |
| Esborrany de descripció protegit | INICIAL | amb un conflicte (`stale`) no es desa res sol fins que la persona tria la seva versió, la de l'altre o descartar |

## Temes (camí ràpid, v0.34.0, publicada 2026-12-07)

Totes INICIALS, acceptades pel propietari el 2026-12-07 («tot per defecte»). Sense mapa: les decisions són a la
[spec](../product/specs/themes.md#decisions-locked); brief a [features/themes](../product/features/themes.md).

| Decisió | Estat | Gist |
|---|---|---|
| Versió (1) | INICIAL | v0.34.0, una funció (la v0.32.0 és l'app de Mac); l'inici de comptabilitat passa a la v0.35.0 |
| Qui tria (2) | INICIAL | cada persona a El meu compte, desat al servidor (`user.theme`); l'admin, el per defecte (`instance_settings.default_theme`, `auto`) |
| Predeterminats (3) | INICIAL | `auto`, `whitespring-light`, `whitespring-dark`, `dracula`, `nord`, `solarized-light`; ids estables; un color oficial que no arriba al contrast es canvia i es documenta |
| Temes propis (4) | INICIAL | qualsevol persona interna o agent; privats per defecte, `shared` per a tot l'equip; els gestiona el creador (i un admin si són compartits) |
| Colors definibles (5) | INICIAL | llista tancada de 17 colors i una base clara o fosca; el que falta, de la base; res de tipus de lletra ni radis |
| JSON (6) | INICIAL | format propi `whitespring-theme/1` (el mateix que s'exporta) i importació de DaisyUI 5 (CSS o JSON); el que no es reconeix es diu |
| Editor (7) | INICIAL | selectors amb hex, vista prèvia en viu i informe de contrast calculat pel servidor |
| Contrast (8) | INICIAL | refusa text sobre fons i targetes i text de botó per sota de 4,5:1; línies i focus < 3:1 i text sobre els tons < 4,5:1, avís |
| Seguretat (9) | INICIAL | només `#rgb`/`#rrggbb`, normalitzats; el CSS el genera el servidor, mai text de l'usuari a un `<style>`; nom d'1–60 caràcters |
| Color de marca (10) | INICIAL | només als temes Whitespring |
| Portal (11) | INICIAL | no canvia: Whitespring automàtic amb el color de marca |
| Sense parpelleig (12) | INICIAL | la pàgina surt del servidor amb `data-theme` (i el `<style>` d'un tema propi) |
| API i agents (13) | INICIAL | `/api/v1/themes` i eines MCP; la preferència és `personOnly`; arxivar és `confirm: 'destructive'`; cap `approval` |
| Diferències en construir-ho ([spec](../product/specs/themes.md#implementació-v0340--on-difereix-del-pla)) | INICIAL | `preview` en lloc de `dryRun` (reservat per l'MCP); predeterminats de només lectura (403); colors canviats de Solarized i Nord pel contrast i tons propis a les tres paletes; el CSS d'un tema propi viatja a `/me` (`activeTheme.css`) i el pinta `app.vue`, sense plugin de servidor; el nom mai arriba al CSS; arxivar o deixar de compartir torna les tries al per defecte i la instal·lació a `auto`; la importació de DaisyUI mapa deu claus i converteix `oklch`; el color de marca només al Whitespring clar; desar a l'editor espera la comprovació pendent |

## Inici de comptabilitat d'un cop d'ull (camí curt, v0.35.0, publicada 2026-12-08)

CONFIRMADES pel propietari el 2026-12-07 («Tot per defecte»), a partir d'una captura de l'inici d'Akaunting. Detall a la
[spec](../product/specs/accounting-home-glance.md).

| Decisió | Estat | Gist |
|---|---|---|
| Ordre | CONFIRMAT | per cobrar i per pagar a dalt, flux de caixa a sota; la resta igual |
| Per cobrar / per pagar | CONFIRMAT | total, barra obert/vençut amb text, «Vençut ▾» amb els dies de retard |
| Flux de caixa | CONFIRMAT | entrades amunt, sortides avall, resultat al mateix eix; «Entrades − Sortides = Resultat» a la dreta; substitueix el gràfic de la v0.29.0 |
| Ingressos i despeses | CONFIRMAT | el mateix estil al detall del període |
| Versió i prototip | CONFIRMAT | v0.35.0 (era la v0.34.0, que han pres els temes), després de la v0.33.1; sense prototip |
| Línia del flux de caixa | INICIAL | «Variació de caixa» (no «Resultat», que és un altre número a la mateixa pantalla), en pissarra pròpia del tema (no el primari de la marca) |
| Totals del període | INICIAL | `cashTotals` additiu a l'API: el navegador no suma |
| Escala | INICIAL | del valor més baix al més alt amb el 0 marcat, la de tot el període (no simètrica) |
| Criteri de càlcul | INICIAL | al costat de «Resultat del període»; «Avui · data — Sigui quin sigui el període» sobre les targetes |
| Ingressos i despeses | INICIAL | sempre en parelles des del zero, despeses discontínues: un mes amb més rectificatives que factures no canvia com es llegeix |
| Text gran | INICIAL | consultes de contenidor en rem; el gràfic mostra 12, 6 o 3 mesos segons l'amplada útil, amb el rang visible |
| Sense moviment de caixa | INICIAL | «Flux de caixa» sempre a dalt; un període sense cap moviment ho diu en una línia, sense dibuixar zeros |

## De l'oferta al projecte (v0.37.0, publicada)

Mapa [offer-to-project](../product/plans/offer-to-project/map.md), brief [offer-to-project](../product/features/offer-to-project.md),
spec [offer-to-project](../product/specs/offer-to-project.md); resultats a [verification](verification.md). Les
INICIALS les va prendre el lead la nit del 2026-12-11 amb l'autonomia que el propietari va donar per a la versió.

| Decisió | Estat | Gist |
|---|---|---|
| Servei = plantilla, triat a l'oferta | CONFIRMAT (propietari, 2026-12-11) | [01](../product/plans/offer-to-project/decisions/01-ofertes-plantilles-i-projectes-en-eines-comparables.md), [02](../product/plans/offer-to-project/decisions/02-que-es-una-oferta-i-com-es-diu.md): «Oferta» a la UI, `planned-projects` a l'API |
| Fases, «després de», pla en %, línies | CONFIRMAT (propietari, 2026-12-11) | [03](../product/plans/offer-to-project/decisions/03-que-afegeix-una-plantilla-de-servei.md) |
| Dependències reals i reprogramar amb vista prèvia | CONFIRMAT (propietari, 2026-12-11) | [04](../product/plans/offer-to-project/decisions/04-dependencies-entre-tasques-al-projecte.md) |
| «Prepara el projecte», tot o res, actiu amb data | CONFIRMAT (propietari, 2026-12-11) | [05](../product/plans/offer-to-project/decisions/05-prepara-el-projecte-en-guanyar.md) |
| Cobraments a punt per facturar, l'espera no bloqueja | CONFIRMAT (propietari, 2026-12-11) | [06](../product/plans/offer-to-project/decisions/06-cobraments-i-execucio.md) |
| Tot per API, MCP i assistent amb `preview` | CONFIRMAT (propietari, 2026-12-11) | [07](../product/plans/offer-to-project/decisions/07-api-agents-i-abast.md) |
| Cadena vertical, casella del pressupost desmarcada | CONFIRMAT (propietari, 2026-12-11) | [08](../product/plans/offer-to-project/decisions/08-prototip-del-flux.md) |
| Una predecessora per tasca | INICIAL | final → inici, només tasques de primer nivell del mateix projecte; un cicle és `400 dependency_cycle` |
| Càlcul de dates | INICIAL | una funció pura (`templates/schedule.ts`): venciment de l'anterior + mínim en dies laborables (0 = el mateix dia); marge obert o anterior sense data = «per programar»; una data a mà es conserva i avisa (`lag_too_short`, `lag_exceeded`, `non_working_day`) |
| Data d'una fase | INICIAL | el seu dia propi (com a la v0.23.0) i, si no en té, la de la seva última tasca amb data |
| Reprogramar | INICIAL | fix = exacte; rang = conserva la distància si encara hi cap, si no el límit més proper; tancades i marges oberts no es mouen; aplicar refà el càlcul dins la transacció i, amb `expectedChanges` (la UI sempre els envia), `409 stale` si no dona el mateix que la vista prèvia |
| Cobraments del projecte | INICIAL | es copien en crear el projecte; `on_win` a punt en néixer; `phase_end`/`project_end` a punt quan no queden tasques obertes (≥ 1 feta; les subtasques compten i tancar-ne l'última també ho comprova); `date` queda pendent; mai tornen enrere sols; s'enllacen per posició amb les fites del pressupost acceptat si en té les mateixes |
| Una cadena, un canvi alhora | INICIAL (jutge, 2026-12-12) | bloqueig consultiu per projecte (`project-lock.ts`) abans d'escriure la tasca quan canvien dependència, mare, fase o estat: dues dependències alhora no fan un cicle i dues tasques tancades alhora no deixen un cobrament pendent |
| Subtasca dins la cadena | INICIAL (jutge, 2026-12-12) | una tasca amb predecessora o amb seguidores no pot passar a subtasca (`400 invalid_relation`); cal treure-li abans la dependència |
| Preparar més tard amb el servei canviat | INICIAL (jutge, 2026-12-12) | els cobraments es troben per etiqueta i moment, no per posició; l'espera d'un cobrament que el projecte no té es deixa fora amb l'avís `payment_wait_omitted` |
| Marge fix | INICIAL (jutge, ronda 2) | sense màxim = fix: reprogramar posa exactament el mínim i una data a mà més tardana avisa `lag_exceeded` (com ja ho llegia la UI) |
| Guanyar i acceptar, per a agents | INICIAL (jutge, ronda 2) | la proposta demana `finance` i `accounting` (`approvalAlso`); una oferta amb servei amb imports és proposta `finance` (abans una promesa sense `await` ho deixava passar) |
| Resposta de preparar | INICIAL (jutge, ronda 2) | esquema propi `ProjectPrepared` (la vista prèvia no porta contracte ni imports: el projecte ja els té) |
| Vista prèvia abans de guanyar | INICIAL (jutge, ronda 3) | `POST /planned-projects/{id}/plan`: la mateixa comprovació que guanyar (el servei de l'oferta, encara que la persona no el vegi o s'hagi arxivat); abans la pantalla cridava `instantiate`, que ho refusava |
| Preus del servei en una altra moneda | INICIAL (jutge, ronda 3) | un pressupost «des del servei» en una moneda diferent de la de la plantilla refusa (`400 currency_mismatch`) en lloc de reinterpretar els preus; sense conversió |
| Festius i dates a mà | INICIAL (jutge, ronda 3) | el calendari es carrega des de la data a mà més antiga si és anterior a l'inici; crear una tasca amb predecessora o mare també pren el bloqueig de la cadena |
| Acceptar el pressupost i guanyar | INICIAL (jutge, 2026-12-12) | el diàleg d'acceptar demana la data d'arrencada si l'oferta té servei (`plannedProject.withService` a la resposta del pressupost) |
| Avís `payment_ready` | INICIAL | a les persones amb la marca de comptabilitat que veuen el projecte; no va per push per defecte |
| Guanyar sense preparar | INICIAL | esborrany amb fases i cobraments i `needs_preparation`; `POST /projects/{id}/prepare` una sola vegada (`409 already_prepared`); atenció `prepare_project` a Avui des de 14 dies abans de l'inici |
| Servei que qui guanya no veu | INICIAL | guanyar i preparar més tard funcionen igual (el servei es va comprovar en triar-lo); la vista prèvia amb edicions demana veure la plantilla |
| Línies de pressupost de la plantilla | INICIAL | només amb la marca de comptabilitat (omeses = es conserven); són un esborrany, cap aprovació |
| L'exemple «Formació» | INICIAL | `POST /project-templates/example` crea una plantilla privada; mai a la base de dades de producció ni a l'arrencada (substitueix crear-la a producció) |
| Tipus de Nitro | INICIAL | `GET /projects/{id}/origin` i `/chain` queden fora dels tipus de `$fetch` (com `/projects/health`): un camí tipat més superava la profunditat de TypeScript |
| On es prepara | INICIAL | `/planned-projects/{id}/prepare` (oferta guanyada ara, amb client, àrea, responsable i data a la URL) i `/projects/{id}/prepare` (projecte guanyat sense preparar); la mateixa pantalla (`PrepareChain`) amb dues maneres de crear |
| Editar la cadena abans de crear | INICIAL | treure una tasca fa que la següent segueixi l'anterior amb el seu marge (i se'n van les subtasques); afegir-ne una la posa just després, el mateix dia (marge 0, fix); passar un marge a «rang» proposa mínim + 2 dies; «Desfés» en lloc de confirmacions (50 passos) |
| Avisos del pla a la preparació | INICIAL | es mostren els del servidor que hi apliquen (rol sense persona, sense jornada, dates mogudes a laborable, automatitzacions omeses); els d'imports de la plantilla no, perquè mana el pressupost de l'oferta |
| Noms dels tons de fase | INICIAL | Cel, Sàlvia, Sorra, Rosa, Lila i Turquesa: cal que el propietari els vegi |

## Colors i moviment (camí ràpid, v0.36.1, publicada)

Encàrrec del propietari (2026-12-08): millorar Dracula i el flux de color de tota l'app amb un panell de tres expertes en
UI i color (GPT-6.2 Astra, Grok 4.7 i Claude Opus 5.5) fins a 9/10 en harmonia, tranquil·litat i facilitat visual, i
afegir moviment subtil amb el mateix llindar. 8 rondes (6 per a Dracula, 2 per a la coherència de la resta de temes).
Sense desplegar fins a l'OK del propietari. Captures a [docs/screenshots/colors-v2](screenshots/colors-v2/); canvis al
[changelog](../product/v0.36.1/changelog.md); resultats a [verification](verification.md).

| Decisió | Estat | Gist |
|---|---|---|
| Rols de color | INICIAL | tokens a `main.css` (`--edge`, `--edge-ink`, `--btn-edge`, `--raise`, `--sel-*`, `--bar`, `--surface-raised`, `--chrome`, `--now`, `--veil`, `--tab-mark`, `--att-*`, `--pill-*`); els temes foscos els deriven del primari i la base, els clars mantenen l'aspecte d'abans |
| Seleccionat | INICIAL | als foscos, tint del primari + text normal + marca de 3 px (classe `pick-on`, subratllat de pestanyes), mai un bloc blanc invertit; als clars continua invertit en tinta; Solarized: tint blau al 34 % i marca `#1d77b0` |
| «Ara» | INICIAL | `--now` propi del tema (taronja o groc als foscos, pissarra als clars), mai el color de «tard»; a Planificació, l'hora al marge i la línia sota els blocs |
| Tons de Dracula | INICIAL | barreges dels colors oficials sobre el fons (detall a `shared/utils/theme-presets.ts`); «tard» `#fe7674`; línia `#7886b0` (el Comment `#6272a4` no arriba a 3:1 com a línia); focus `#72b9cb` |
| Nord | INICIAL | focus nord4 `#d8dee9` (abans nord13, el mateix groc que l'«ara») |
| Temes propis foscos | INICIAL | el servidor deriva els mateixos rols en hex i baixa el tint del seleccionat fins que el text arriba a 4,5:1; el que necessita transparència o percentatges (vel, vora de píndoles, rentat de conflictes) es queda amb el valor de `:root` |
| Moviment | INICIAL | només `transform`, `opacity` i colors; dues corbes (`--ease-out` per a menús i files, `--ease-drawer` per al que cobreix la pàgina) i tres durades (140, 180 i 220 ms); res en accions de teclat freqüents (moure's pels temes amb les fletxes no fa fos); amb `prefers-reduced-motion: reduce` no es mou res |
| Canvi de tema | INICIAL | *view transition* de 200 ms (dues instantànies); una transició de color sobre `*` bloquejava ~360 ms |
| Color de marca de la instal·lació | resolt a la v0.36.2 (a sota) | a les captures de Whitespring clar el primari és el corall de prova del seed e2e, proper al corall d'incidència; és un paràmetre de l'administrador i no s'ha tocat |

## Seguiment de colors v2 (camí ràpid, v0.36.2, publicada)

Encàrrec del propietari (2026-12-08), després de publicar la v0.36.1. Brief i spec:
[colors-v2-follow-ups](../product/specs/colors-v2-follow-ups.md); resultats a [verification](verification.md).

| Decisió | Estat | Gist |
|---|---|---|
| Color de marca de la instal·lació | INICIAL | resol el PENDENT de la v0.36.1: la marca no es toca (és de la instal·lació); són les incidències de Whitespring clar, fosc i Automàtic les que passen del corall (to ~35°) a un carmí i un rosa (~12–14°), amb una prova que les manté a ≥ 20° del corall de marca i de l'accent |
| Selector de persona al mòbil | INICIAL | fila pròpia per sota de 640 px a Planificació i Temps |
| Vora de desplaçament amb un diàleg | INICIAL | pren el color de la pàgina sota el vel (`--veil-ink` + `--veil-alpha`); el menú del mòbil fa servir el mateix vel |
| «Enganxa una llista» | INICIAL | 500 línies (`MAX_TASK_LINES`), com el contracte; cap retall silenciós; el formulari avisa i no envia per sobre |
| Guarda de documents | INICIAL | `scripts/docs-guard.ts`: falla si un document desapareix o perd ≥ 40 % i ≥ 30 línies respecte a `main`; dins `bun run test` i a les skills de revisió i publicació (no hi ha CI) |

## Avisos al mòbil i no llegits primer (camí ràpid, v0.36.3, publicada)

Encàrrec del propietari (2026-12-09), amb la v0.36.2 aprovada i encara sense fusionar. Brief i spec:
[notifications-mobile-order](../product/specs/notifications-mobile-order.md); resultats a [verification](verification.md).

| Decisió | Estat | Gist |
|---|---|---|
| Causa | — | el desplegable de DaisyUI només mostra el contingut amb `:focus-within`; Safari (iOS i macOS) no dona el focus a un botó tocat o clicat, i el panell quedava `display: none` amb `aria-expanded="true"` |
| Panell propi | INICIAL | la campana deixa el desplegable de DaisyUI: el panell es mostra perquè està obert, i es tanca tocant fora, amb Esc (focus a la campana) o si el focus en surt amb el teclat |
| Full ample al mòbil | INICIAL | per sota de 640 px, `fixed` a 16 px dels costats, sota la capçalera i per sobre de la barra de pestanyes |
| Selector d'ordre | CONFIRMAT (propietari, 2026-12-09) | «Recents / No llegits primer» a la campana de l'equip i del portal; amb «No llegits primer», separador «Ja llegits» |
| On es recorda la tria | INICIAL | per persona en aquell navegador (`usePersistedRef`, clau amb l'id de l'usuari), com els altres filtres i vistes de l'app; sense preferència al servidor ni migració |
| Ordre a l'API | CONFIRMAT (propietari, 2026-12-09) | `order=recent|unread_first` opcional; per defecte `recent` (el d'abans); la campana demana el del selector |
| «Avisos» al menú «Més» | CONFIRMAT (propietari, 2026-12-09) | entrada amb el nombre de no llegits; tanca el menú i obre el panell amb el focus a dins |
| Safari real a les proves | CONFIRMAT (propietari, 2026-12-09) | no: la prova imita el toc de l'iPhone dins de Chrome (un `click` sense focus) |

## Cerca ràpida (hotfix, v0.36.6)

Encàrrec del propietari (2026-12-11): la cerca de ⌘K ha d'anar volant, tolerar errors i ordenar primer el que és viu.
Fast path: [brief](../product/features/fast-search.md), [spec](../product/specs/fast-search.md),
[recerca](../product/v0.36.6/research-cerca-rapida.md); resultats a [verification](verification.md).

| Decisió | Estat | Gist |
|---|---|---|
| Motor de cerca | INICIAL | `pg_trgm` a PostgreSQL amb índexs GIN sobre `immutable_unaccent(...)`; cap servei extern |
| Tolerància a errors | INICIAL | per paraula: cada paraula de 5 lletres o més pot ser a prop d'un tram del nom (`word_similarity` ≥ 0,45); dues passades, la tolerant només si la literal no omple el límit, i les seves files després; paraules en qualsevol ordre. Les transposicions en paraules curtes («fatcura») encara no: caldria un lèxic de termes (recerca, punt 7) |
| Ordre de tasques | CONFIRMAT (propietari, 2026-12-11) | en curs → pendents i preparades → bloquejades → en revisió → fetes → cancel·lades; dins de cada estat, millor títol i activitat més recent |
| Ordre de clients | CONFIRMAT (propietari, 2026-12-11) | actius primer, després el pipeline obert (proposta enviada, en conversa, potencial), en pausa, perduts; inactius al final (l'ordre fi, INICIAL) |
| Ordre de projectes | INICIAL | actius → esborrany → en espera → completats → arxivats |
| Filtre per tipus | CONFIRMAT (propietari, 2026-12-11) | cap xip: sempre tasques, projectes i clients, amb les tasques primer (fins a 10) |
| Paleta | INICIAL | 60 ms d'espera, cancel·la la petició anterior, recorda respostes mentre és oberta i no es buida a cada tecla |

## Menú lateral «Fitxa de pàgina» (v0.36.5, publicada)

Encàrrec del propietari (2026-12-11): els botons del menú lateral no li agradaven. Propostes en HTML de Grok 4.7, GPT 6.2
i Claude ([design/sidebar-botons](../product/design/sidebar-botons/index.html)); tiquet
[offer-to-project 09](../product/plans/offer-to-project/decisions/09-botons-del-menu-lateral.md).

| Decisió | Estat | Gist |
|---|---|---|
| Direcció «Fitxa» | CONFIRMAT (propietari, 2026-12-11) | la pàgina actual és una fitxa amb vora de tinta i ombra dura curta |
| Variant claude-2 «Fitxa de pàgina» | CONFIRMAT (propietari, 2026-12-11) | fitxa del color de la pàgina, ombra recta de 2 px, sense reacció al ratolí; la resta sense caixa i el hover subratlla; la mateixa fitxa a la barra del mòbil |
| Ombra en fosc | INICIAL | un pas sòlid de la línia del tema (`base-300` al 55 % sobre `base-200`), també als temes propis foscos |
| Submenú de Configuració | INICIAL | conserva l'anella (`.nav-sub`), sense la fitxa |

## Factures amb qualsevol data (hotfix, v0.36.4, publicada)

Encàrrec del propietari (2026-12-10): un agent no podia emetre una factura amb data del 12 perquè la sèrie ja tenia una
factura del 17. Spec: [accounting-invoicing](../product/specs/accounting-invoicing.md) (Emetre); resultats a
[verification](verification.md).

| Decisió | Estat | Gist |
|---|---|---|
| Data d'emissió lliure | CONFIRMAT (propietari, 2026-12-10) | una factura o rectificativa es pot emetre amb qualsevol data, també anterior a l'última emesa de la sèrie; el número és el següent, consecutiu i sense forats, en l'ordre d'emissió |
| Sèrie amb reinici anual | INICIAL | continua refusant un any anterior a l'últim numerat (`409 date_before_last`): tornar enrere reiniciaria el comptador i en reutilitzaria els números |
| Pressupostos | — | ja no tenien la regla de la data; només la del reinici anual, que es manté |

## Redisseny visual (v0.38.0, publicada)

Encàrrec del propietari (2026-12-11): Projectes, Tasques, Avui, l'economia del projecte i Clients, amb maquetes de Claude
criticades per Grok 4.7 i GPT 6.2 fins al 9/10 ([mapa](../product/plans/visual-redesign/map.md) ·
[brief](../product/features/visual-redesign.md) · [spec](../product/specs/visual-redesign.md)); resultats a
[verification](verification.md). Clients (OR-11, OR-12) es va construir després de fusionar la v0.37.0.

| Decisió | Estat | Gist |
|---|---|---|
| Vista visual ([01](../product/plans/visual-redesign/decisions/01-vista-visual-de-projectes-i-tasques.md)) | CONFIRMAT (propietari, 2026-12-11) | Projectes › «Línia de temps» i Tasques › «Equip»; avenç dins la barra (fetes / total sense cancel·lades, mai hores); revisor opcional; en revisió, la tasca és a la fila del revisor |
| Avui en dues columnes ([02](../product/plans/visual-redesign/decisions/02-avui-en-dues-columnes.md)) | CONFIRMAT (propietari, 2026-12-11) | Tasques · Propers passos de la mateixa alçada, vençudes → avui → 14 dies per dia; objectius a tota l'amplada; setmana \| equip a baix |
| Economia i risc ([03](../product/plans/visual-redesign/decisions/03-economia-i-risc-del-projecte.md)) | CONFIRMAT (propietari, 2026-12-11) | pressupost = hores × preu/h; preu heretat empresa → client → projecte; quatre senyals; una pestanya «Seguiment» |
| Clients ([04](../product/plans/visual-redesign/decisions/04-clients-kanban-i-fitxa.md)) | CONFIRMAT (propietari, 2026-12-11) | Kanban amb proper pas, llista, propers passos i fitxa amb pestanyes; construït (OR-11, OR-12) |
| Mode del pressupost = tipus de contracte | INICIAL | «Per hores» (`hourly`, hores × preu del projecte), «Preu tancat» (`fixed_price`, import + límit intern d'hores), «Bossa d'hores» (`hour_bank`); passar d'hores a preu tancat canvia el tipus de contracte amb les regles de sempre |
| Preus per hora amb historial | INICIAL | `hourly_prices`: un de l'empresa i un opcional per client, cadascun amb `valid_from`; un canvi val des d'avui, el mateix dia substitueix; moneda de la instal·lació |
| Herència d'un sol cop | INICIAL | un projecte per hores o una bossa nous sense preu propi hereten client → empresa (`inherited_from`) des del seu inici; mai es recalcula; el Seguiment avisa del preu nou i ofereix «Aplica»; en una altra moneda no hereta res |
| Pressupost lliure fins a la primera sessió | INICIAL | sense sessions, «Canvia el pressupost» corregeix la revisió vigent (`budget.update`); amb sessions, revisió nova amb motiu obligatori (`budget.revise`, `400 reason_required`); la fila del projecte es bloqueja i la versió es torna a comprovar en desar, de manera que una edició o revisió concurrent dona `409 stale` |
| Idèntic = sense canvis | INICIAL | el mateix pressupost (o el mateix preu) respon `unchanged: true` i no desa res |
| Quatre senyals | INICIAL | hores (`hours_budget`, Avís ≥ 80 %, En risc ≥ 100 %, només amb pressupost d'hores, sessions obertes incloses), terminis (`project_due` només passat amb feina oberta, `milestone_overdue`), bloquejos i client (`tasks_blocked`, `requests_unanswered`), inactivitat; `budget_ahead`, `cost_incomplete` i `hour_bank_exhausted` deixen de sortir (codis a l'enum per l'historial) |
| Noms dels nivells a la UI | INICIAL | `at_risk` «Avís», `off_track` «En risc», `on_track` «Va bé»; els codis de l'API no canvien |
| «Ho sé…» amb nota opcional | INICIAL | la nota només la retorna l'API a qui té economia; la resta rep qui, fins quan i `hasNote` |
| Bossa d'hores amb el seu endpoint | INICIAL | el Seguiment llegeix `GET /projects/{id}/hour-bank`; la bossa no canvia de mode des de «Canvia el pressupost» (`409 not_hourly`) |
| Import per hores | INICIAL | sempre hores × preu del projecte avui, encara que una revisió antiga no el porti desat |
| Gràfic del Seguiment | INICIAL | SVG propi (sense Unovis) amb l'alternativa en taula («Mostra les dades»); setmanes ISO, 26 com a molt |
| Pestanyes del projecte | INICIAL | «Hores», «Economia» i «Pressupost i contracte» → «Seguiment»; les adreces velles (`?tab=summary\|finance\|budget\|hours\|economics\|contract`) hi porten |
| Contracte i economia a Configuració | INICIAL | arrodoniment, preus per període, condicions de la bossa, costos directes i resum econòmic (cost intern i marge) a Configuració › «Contracte i economia», només amb economia |
| Fora de la UI | INICIAL | la targeta de pressupost d'abans i el camp i la previsió del que queda per estimar; `estimatedRemainingMinutes` es manté a l'API |
| Llindars de salut sense ús | INICIAL | el marge del pressupost i els de «a prop del venciment» s'amaguen a Configuració › Salut; l'API els accepta i els desa |
| Revisor no intern | INICIAL | reutilitza `400 invalid_user` |
| Línia de temps per defecte | INICIAL | la vista per defecte de Projectes (recordada al navegador); finestra de 5 mesos; els esborranys comencen plegats |
| Ordre de l'Equip | INICIAL | jo primer, després per nom, «Sense responsable» al final; a cada cel·la vençudes → per data → sense data, projectes en espera o esborrany després; 3 per cel·la |
| Regla simple d'Avui | INICIAL | vençudes i avui fixes; els dies que vénen fan scroll a la seva zona; títol de dia enganxós dins el seu grup i mai sol; peu opac d'alçada fixa; cap fila tallada clicable (ni sota el peu ni sota el títol) |
| ✓ i lliscar als avisos | INICIAL | només a la campana de l'equip (44 px, lliscar > 80 px al tàctil); el portal no canvia |
| «Sense activitat» = sense hores | INICIAL | `inactive` compta 14 dies des de l'última sessió del projecte (una en marxa és avui; sense cap, des de la creació); editar tasques, comentar o publicar ja no el reinicia ([03](../product/plans/visual-redesign/decisions/03-economia-i-risc-del-projecte.md)) |
| Preu nou des d'avui | INICIAL | «Canvia el pressupost» canvia el preu des d'avui, sessions d'avui incloses (els preus són per dia civil); els dies anteriors conserven el seu; mai toca un mes tancat (`409 period_locked`); cada revisió desa el preu amb què es va fer (`budget_revisions.hourly_amount`); aquí mai es treu un preu |
| Imports iguals en cèntims | INICIAL | «48», «48.0» i «48.00» són el mateix preu o import: cap revisió nova ni `reason_required` |
| Heretar no demana aprovació | INICIAL | crear un projecte per hores o una bossa que hereta el preu del client o de l'empresa no és `approval: finance` per a un agent ni demana economia: no tria cap import, el preu ja el va posar (o aprovar) qui té economia; un import explícit sí que ho demana, com sempre |
| Sense motiu abans de la primera sessió | INICIAL | sense sessions, «Canvia el pressupost» no ofereix motiu i l'API l'ignora: es corregeix la revisió vigent i no hi ha cap revisió nova a explicar |
| «Mantén» no envia preu | INICIAL | l'editor només envia `hourlyAmount` si el preu canvia; omès = el vigent, de manera que un preu canviat mentrestant a «Preus per període» no es torna enrere |
| Plantilla sense preu | INICIAL | `amounts.hourlyAmount: null` explícit en instanciar una plantilla vol dir cap preu: tampoc s'hereta |
| Mostres d'Avui | INICIAL | `stepDays` porta fins a 50 passos vençuts, els d'avui i fins a 50 dels dies que vénen, per separat (els vençuts mai empenyen fora els d'avui); `summary.upcomingTotal`, `stepDaysTotal` i `stepDaysAheadTotal` diuen quants n'hi ha en total i el peu compta també els que no han vingut |
| Preus amb versió | INICIAL | `PUT /hourly-prices/company` i `PUT /clients/{id}/hourly-price` demanen la `version` de l'àmbit (`GET /hourly-prices`); una de vella → `409 stale` |
| Preus i canvi de moneda | INICIAL | un preu d'empresa o de client desat en una altra moneda (abans de canviar la de la instal·lació) compta com a cap preu: no s'hereta (tampoc per a un projecte en la moneda antiga), no es mostra i tornar-lo a posar és un preu nou |
| Conflicte a «Canvia el pressupost» | INICIAL | un `409 stale` rellegeix el Seguiment i manté el que s'havia escrit |
| «Desfés» des del seguiment del client | INICIAL | es desfà al servidor a partir de `audit_events` (`undoOf`): un canvi d'etapa torna a l'anterior, un pas fet o cancel·lat es reobre (la nota s'arxiva i el pas creat amb ell es cancel·la), una oferta enviada torna a idea i una de perduda al que era; només l'entrada viva més nova de cada recurs; si després hi ha hagut un altre canvi (també a la nota o al pas creat amb ell, o alhora: cada escriptura comprova la versió llegida), `409 undo_stale`; un pas fet amb la nota d'una altra persona, només l'autor de la nota o un admin; el toast fixa l'esdeveniment propi en fer el canvi; és `confirm: 'destructive'` per a l'assistent (jutge, ronda 1); «l'entrada més nova» també compta els canvis que el seguiment no mostra, com corregir el motiu de «Perdut» sense canviar d'etapa (jutge, ronda 2) |
| Què no es desfà | INICIAL | guanyar una oferta (ja ha creat un projecte), convertir un pas en tasca i sortir de «Perdut» (en tornar-hi es perdria el motiu); es corregeixen a mà |
| Passos amb hora primer | INICIAL | dins un mateix dia, els passos amb hora van primer (per hora) i després els que no en tenen; val per a la targeta, la fitxa i Propers passos |
| Comptador «Propers passos» | INICIAL | el ⚠ de la pestanya compta els passos vençuts de tot l'equip (`counts.overdueSteps`), no només els meus |
| Comptadors del Kanban | INICIAL | «Endarrerits» i «Sense proper pas» es calculen després de la cerca, el responsable i el servei, i abans del filtre d'atenció; el valor d'una columna són les ofertes obertes (idea i enviada), només amb «Imports» |
| Facturació a la fitxa | INICIAL | només amb la marca de comptabilitat (`canManageAccounting`), no amb «Imports» (regla confirmada d'AGENTS.md); per vèncer i vençut per moneda, de les factures emeses menys cobraments i rectificatives, amb l'estat de les llistes de factures |
| Pla de cobrament de l'oferta | INICIAL | el del servei (plantilla) que qui mira pot veure, en %; amb «Imports» i un import estimat, l'import de cada part en cèntims exactes (l'última s'emporta l'arrodoniment) |
| Avanç dels projectes a la fitxa | INICIAL | fetes / no cancel·lades, mai hores; només els projectes que qui mira veu i no arxivats |
| Dia del pas | INICIAL | el camp de data és el nadiu del navegador amb el dia en català al costat; l'hora, un desplegable de 07:00 a 21:45 en quarts (i l'hora desada si no hi encaixa); sense dia no es pot planificar |
| «Perdut» plegat | INICIAL | a l'escriptori la columna «Perdut» és un carril estret amb el nombre; obrir-la es recorda al navegador (`clients.lostOpen`) |
| Etapa des de la capçalera | INICIAL | la fitxa canvia d'etapa amb «Canvia l'etapa» (el mateix diàleg de motiu que el Kanban); «Seguiment comercial» a Dades només porta responsable, origen i web. Posar «En pausa» ja no proposa una data per reprendre: es planifica un pas |
| Accés al portal a Dades | INICIAL | es mostra a qui pot publicar (`canPublish`, els admins per defecte), que és el que demana el servidor |
| Seguiment: la darrera entrada | INICIAL | la fitxa mostra l'entrada més nova del seguiment i «Mostra'n N més»; una reunió desada amb l'hora al minut pot quedar sota un canvi d'etapa del mateix minut |

## Factures recurrents (v0.39.0)

| Decisió | Estat | Gist |
|---|---|---|
| [Abast](../product/plans/recurring-invoices/map.md#decisions-so-far) | CONFIRMAT (propietari, 2026-12-13) | Serveis amb termini o indefinits, quota fixa i extres puntuals revisables. Les bosses d’hores segueixen al tancament. |
| [Automatització](../product/plans/recurring-invoices/map.md#decisions-so-far) | CONFIRMAT (propietari, 2026-12-13) | Emissió automàtica i avisos a persones i agents. Enviament automàtic del PDF al client només amb autorització humana per contracte. |
| [Calendari](../product/plans/recurring-invoices/decisions/02-service-periods.md) i [cicle de vida](../product/plans/recurring-invoices/decisions/05-contract-lifecycle.md) | INICIAL | Mensual a l’avançada per aniversari, sense fi. La represa omet les quotes passades. |
| [Recuperació](../product/plans/recurring-invoices/decisions/07-recovery.md) i [avisos](../product/plans/recurring-invoices/decisions/08-notifications.md) | INICIAL | Esborrany per defecte i per a extres i retards. Avís fins a tres dies abans i quan hi ha incidències. |

## Arrossegar venciments al calendari (v0.40.0)

Encàrrec del propietari (2026-12-15): arrossegar els venciments de la fila «Vencen» de Planificació al calendari.
Fast path: [brief](../product/features/plan-due-tasks.md), [spec](../product/specs/plan-due-tasks.md).

| Decisió | Estat | Gist |
|---|---|---|
| Què s'arrossega | CONFIRMAT (propietari, 2026-12-15) | tots els venciments de la fila «Vencen», de qualsevol dia visible, endarrerits inclosos |
| En deixar anar | CONFIRMAT (propietari, 2026-12-15) | bloc d'1 h creat directament, sense finestreta; la durada es canvia després |
| Venciment i triangle | CONFIRMAT (propietari, 2026-12-15) | el venciment no canvia mai; el triangle es queda amb l'hora del primer bloc de la setmana |
| Sense arrossegar i mòbil | CONFIRMAT (propietari, 2026-12-15) | botó «Planifica» que obre «Nou bloc» amb la primera hora lliure; al tàctil, mantenir premut |
| Persona i abast | CONFIRMAT (propietari, 2026-12-15) | el bloc és de la persona que es mira; Avui i Tasques queden fora |
| Construcció ([spec](../product/specs/plan-due-tasks.md#decisions-locked)) | INICIAL | esdeveniments de punter (no drag-and-drop HTML5); 4 px o 350 ms per començar; autodesplaçament; `freeHour` (sobre `firstFree`) per a l'hora lliure; cap canvi a l'API |
| Després del [judici 01](../product/v0.40.0/judge/01-code-ui-ux/verdict.md) | INICIAL | només es deixa anar sobre les hores que es veuen; un gest alhora; res mentre carreguen les dades de la persona; un sol avís per alta; la còpia porta l'interval; «Planifica» llegeix el dia d'una altra setmana i mai proposa una hora passada; el bloc nou rep el focus també amb teclat |
| Després del [judici 02](../product/v0.40.0/judge/02-code-ui-ux/verdict.md) | INICIAL | la marca es parteix dins la pastilla i, a 1024 px, «Planifica» baixa a sota; al mòbil els avisos de tota l'app van sobre la barra de pestanyes; el focus només va al bloc nou si és a la vista; «Planifica» compta només l'última pulsació i el diàleg conserva la persona |
| Noms a la setmana | CONFIRMAT (propietari, 2026-12-15) | a 1280 px els noms llargs de les pastilles poden acabar en punts; no es fa més alta la fila «Vencen» |
| Després del [judici 03](../product/v0.40.0/judge/03-code-ui-ux/verdict.md) | INICIAL | sense P1; la graella passa a una columna a `48rem` (abans 767 px, que no coincidia amb el dibuix amb una lletra del navegador diferent de 16 px); al mòbil el bloc enfocat queda per sobre de l'avís |

## Nòmines i dividends (v0.41.0)

Encàrrec del propietari (2026-12-15): nòmines i dividends a comptabilitat; totes les decisions les pren l'agent, amb
criteri comptable andorrà, sense validar el pla. Fast path: [brief](../product/features/payroll-dividends.md),
[spec](../product/specs/payroll-dividends.md#decisions-locked) (decisions 1–17). Els dos moviments reals que ara són
una despesa i un ajust no es migren: ho farà una persona a mà a producció.

| Decisió | Estat | Gist |
|---|---|---|
| Model ([2](../product/specs/payroll-dividends.md#decisions-locked)) | INICIAL | quatre taules per societat (`employees`, `partners`, `payrolls`, `distributions`); una nòmina o un dividend no és una despesa i no fa servir `expenses` (IGI, proveïdor, llibre) |
| Permisos ([3](../product/specs/payroll-dividends.md#decisions-locked)) | INICIAL | `requireAccounting`; registrar, editar i pagar és directe també per als agents (anota el que ja ha passat, com la tresoreria); esborrar i arxivar porten `confirm: 'destructive'`; els percentatges per defecte només els canvia una persona administradora |
| CASS ([4–5](../product/specs/payroll-dividends.md#decisions-locked)) | INICIAL (cal confirmar amb la gestoria) | 6,5 % treballador i 15,5 % empresa (règim general, Llei 17/2008), editables per societat; base = brut si no es diu; un import de la nòmina mana sobre base × percentatge |
| IRPF i deduccions ([6–7](../product/specs/payroll-dividends.md#decisions-locked)) | INICIAL | l'IRPF és l'import retingut que diu la nòmina, mai calculat; altres deduccions amb concepte; net = brut − CASS treballador − IRPF − altres, comprovat al servidor i a la BD |
| Meritació i pagament ([8–9](../product/specs/payroll-dividends.md#decisions-locked)) | INICIAL | una nòmina ordinària per empleat i mes; pagada = data + compte de la societat en la seva moneda; treu el net del compte; la CASS i l'IRPF retinguts surten quan es liquiden (ajust) |
| Despesa de personal ([10](../product/specs/payroll-dividends.md#decisions-locked)) | INICIAL | cost = brut + CASS empresa: a l'Inici suma a despeses pel mes (en caixa, el net pagat) amb una línia «Personal»; al resum de despeses, un bloc a part; mai als llibres d'IGI ni de retencions |
| Dividends ([11–12](../product/specs/payroll-dividends.md#decisions-locked)) | INICIAL | sempre pagats (compte o targeta), retenció opcional (0 per defecte); mai despesa ni resultat ni IGI, en cap base; l'Inici en diu l'import a part |
| Període tancat i auditoria ([13–14](../product/specs/payroll-dividends.md#decisions-locked)) | INICIAL | el període tancat guarda els imports d'una nòmina pel seu mes (el pagament es pot anotar) i els dividends per la data; l'auditoria mai copia imports ni dades personals |
| Socis i equip ([15–16](../product/specs/payroll-dividends.md#decisions-locked)) | INICIAL | participació opcional, els socis actius sumen com a molt el 100 %; arxivats sense registres nous; vincle opcional a una persona interna que no dona accés |
| UI ([17](../product/specs/payroll-dividends.md#decisions-locked)) | INICIAL | «Personal i socis» al menú de comptabilitat amb Nòmines · Dividends · Empleats · Socis; el servidor calcula CASS, net i cost mentre s'escriu; els percentatges, a Configuració › Nòmines |

## L'arbre de la feina (v0.42.0)

Encàrrec del propietari (2026-12-16): un arbre que creix conforme es treballa, en 3D i que es pugui girar. Camí ràpid:
[mapa i prototips](../product/plans/work-tree/map.md), [decisió 01](../product/plans/work-tree/decisions/01-concepte-nivells-i-aspecte.md),
[spec](../product/specs/work-tree.md#decisions-locked).

| Decisió | Estat | Gist |
|---|---|---|
| Concepte | CONFIRMAT | un arbre per persona que creix amb el total d'hores registrades a l'empresa |
| Nivells | CONFIRMAT | 10, a 0 · 5 · 25 · 75 · 200 · 500 · 1.000 · 2.000 · 4.000 · 8.000 h; cada un, un tram igual de creixement |
| Aspecte | CONFIRMAT | 3D, es pot girar, model simplificat i arrodonit (prototip v3) |
| Fulles d'avui | INICIAL | una per cada 15 minuts d'avui; la més nova creix amb el temporitzador |
| Què compta | INICIAL | les sessions de la persona fins ara, menys les de l'àrea personal |
| Qui el veu | INICIAL | les hores, només la persona (o un assistent que actua per ella); es pot amagar; per defecte es veu. Des de la v0.44.0 l'equip en veu el nivell |
| Tecnologia | INICIAL | WebGL propi, sense dependències, carregat a part; dibuixa només quan canvia alguna cosa |

## Landing d'un dia i l'arbre amb detall (v0.43.0)

Encàrrecs del propietari (2026-12-16): una landing nova que ensenyi tot el que hi ha i «sigui xula» (disseny delegat), i
a Avui, l'arbre sense el text i les barres que l'envolten, amb tot això en clicar-lo. Camí ràpid:
[mapa](../product/plans/landing-dia/map.md).

| Decisió | Estat | Gist |
|---|---|---|
| Història | INICIAL | un dimecres de la Laia en set capítols, amb captures reals (dades fictícies) i l'arbre a la portada |
| Idiomes | INICIAL | `/` en català i `/en` en anglès; l'anglès només té els textos de la landing; cap detecció d'idioma del navegador |
| Tancament | CONFIRMAT | es publica la maqueta v2 amb les correccions de la ronda 2 (Grok 6,4 · GPT 7,4), sense ronda 3 |
| «Ara» | CONFIRMAT | només l'arbre, més gran; un clic obre el detall i arrossegar el gira |
| Detall de l'arbre | INICIAL | diàleg (full al mòbil) amb les hores d'avui, el nivell i els deu nivells; botó «Detall» sempre visible; avisos de la jornada a la targeta |

## Espècies i el bosc de l'equip (v0.44.0)

Encàrrec del propietari (2026-12-23): arbres més realistes, minimalistes i coherents, uns quants models per triar i que a
la llista de l'equip es vegi el de cadascú. Camí ràpid: [mapa](../product/plans/work-tree/map.md),
[decisió 02](../product/plans/work-tree/decisions/02-especies-i-arbres-de-l-equip.md).

| Decisió | Estat | Gist |
|---|---|---|
| Espècies | CONFIRMAT | alzina (per defecte), bonsai, avet, pi pinyoner i cirerer; només canvien el dibuix |
| Equip | CONFIRMAT | a Tasques › Equip, l'arbre i el nivell de cada persona |
| Avatar | CONFIRMAT | inicials del nom i del cognom; la foto, en una altra versió |
| Què veu l'equip | INICIAL | espècie i nivell, mai les hores; els clients i els agents, res |
| Amagar-lo | INICIAL | cadascú decideix si l'equip el veu; per defecte sí |
| Bosc | INICIAL | un botó a Equip; mateixa escala, de més a menys hores |

## ADR

### ADR-1 — Persistència: Drizzle ORM (INICIAL)

Una sola eina TypeScript amb migracions versionades i transaccions PostgreSQL reals. Drizzle: esquema en TS com a font de veritat, SQL explícit (restriccions d'exclusió, índexs parcials, `numeric`, `timestamptz`), migracions generades i revisables, adaptador oficial de Better Auth, Apache-2.0. Prisma descartat per menys control sobre restriccions avançades i un motor extern. Restriccions crítiques (exclusió `tstzrange`, índexs parcials) s'escriuen en SQL a la migració si Drizzle no les expressa.

### ADR-2 — Límit del futur desplegador (FUTUR)

El MVP no té accés al socket de Docker, claus SSH, execució de comandes ni credencials d'altres sistemes, ni taules o pantalles de desplegament. Punt d'extensió quan es especifiqui: un adaptador a `server/services/deploy` sobre l'API de Dokploy (verificada llavors), amb permisos i auditoria propis, separat del portal i de qualsevol agent. Requereix especificació pròpia.

### ADR-3 — Errors d'API (INICIAL)

Format de Nitro per defecte (`statusCode`, `statusMessage`, `data.code`) en lloc de `{ error: { code, message } }` de la spec: menys codi propi i el mateix contracte estable (`data.code`). La UI tradueix `errors.<code>`. Un recurs no visible respon 404, mai 403.

### ADR-4 — Aspecte per defecte (CONFIRMAT pel propietari, 2026-11-09)

Whitespring segueix el llenguatge visual de minerva-ds.com/brand: neutres de pedra (#F2ECE0), text grafit (#342F2B), accions en indi pissarra (#4D5575), accent coral (#E56343) usat amb mesura, DM Sans autoallotjada (OFL, sense peticions externes) i sense tracking afegit. Des de la v0.8.1 l'estil és neobrutalista calmat (vores de tinta i ombres dures; vegeu «Disseny neobrutalista»), que substitueix les «vores suaus sense ombres» inicials. La revisió d'UI/UX del 2026-11-16 el suavitza («brutalisme suau», vegeu la secció corresponent) sense canviar paleta ni tipografia. És el tema per defecte del producte (`app/assets/css/main.css`, temes DaisyUI `whitespring` i `whitespring-dark`). Cada instal·lació en canvia el nom, el logotip i el color d'acció des de Configuració: no hi ha cap nom ni logotip de Minerva al codi (C03).

### C18 — Llicència Apache-2.0 (CONFIRMAT pel propietari, 2026-11-09)

Whitespring es distribueix sota Apache-2.0 (`LICENSE`, `NOTICE`): permissiva, amb concessió explícita de patents. Concreta C02 (codi obert). Les dependències noves han de tenir llicències compatibles (MIT, BSD, ISC, Apache-2.0; OFL per a tipus de lletra).

### C19 — Ús real intern des de la v0.3.0 (CONFIRMAT pel propietari, 2026-11-09)

L'equip de Minerva fa servir la instal·lació de producció amb dades reals internes des d'ara. El portal de client s'obrirà quan hi hagi un client pilot concret (decisió pròpia en aquell moment). Implica: còpies diàries actives, prova de restauració amb una còpia real i cap dada de prova a producció.

### C20 — v0.4.0: agents i MCP (CONFIRMAT pel propietari, 2026-11-09)

La versió següent fa que Codex i altres models puguin operar Whitespring de manera autònoma: servidor MCP sobre la mateixa API i tokens, límits de peticions per token i esquemes de resposta complets a l'OpenAPI. Mapa: [agents-mcp](../product/plans/agents-mcp/map.md).

### C17 — Integrabilitat obligatòria (CONFIRMAT pel propietari, 2026-11-09)

Tota capacitat de Whitespring ha de ser operable per API i per agents, amb el mateix contracte, permisos i auditoria que la UI. La UI és un client de `/api/v1`. Normes de treball a [AGENTS.md](../AGENTS.md#integrabilitat-api-i-agents-must). Tokens, agents i OpenAPI: v0.2.0 (taula anterior).

## Pendents

- Repositori, domini, servidor i credencials de Dokploy.
- Proveïdor d'identitat compartit i API de Minervaly; capacitats reals d'Akaunting.

## Avisos amb autor i agents (v0.45.0)

| Decisió | Estat | Gist |
|---|---|---|
| Qui surt a cada avís | CONFIRMAT (2026-12-23) | La persona, l'agent o el client que ho ha fet; el logotip de l'empresa si és automàtic. Ara amb inicials; amb foto quan es puguin pujar |
| Avisos del portal | INICIAL | El client hi veu l'empresa, mai qui de l'equip ho ha publicat o respost |
| Nom i pantalla dels agents | CONFIRMAT (2026-12-23) | L'admin els canvia el nom; una targeta per agent, amb els permisos explicats; desactivar demana confirmació |
| Compilar amb Node, no amb Bun | INICIAL | Bun continua instal·lant; Nuxt es compila amb Node LTS i sense mapes de codi del servidor, per memòria ([Dockerfile](../Dockerfile)). Revisa la [decisió 02](../product/plans/primer-llancament/decisions/02-versions-i-runtime-de-l-stack.md) |

## Tot immediat (v0.46.0)

Encàrrec del propietari (2026-12-23): un avís llegit desapareix amb una animació sense endur-se el cursor, animacions a
tota l'app i que tot sigui molt més ràpid.

| Decisió | Estat | Gist |
|---|---|---|
| Avís llegit | CONFIRMAT (2026-12-23) | Amb «No llegits primer», la fila marxa on és i el focus passa a la següent, mai a «Ja llegits» |
| Tornar a una pàgina | INICIAL | Ensenya a l'instant el que hi havia i ho torna a demanar al darrere. Només a la memòria de la finestra: res al dispositiu, i es buida en tancar la sessió |
| Accions a l'instant | INICIAL | Avisos, llista ràpida, completar tasques i targetes canvien abans que respongui el servidor; si falla, tornen enrere i, menys als avisos, es diu. El temporitzador espera el servidor, que és qui diu les hores |
| Compressió | INICIAL | La fa l'app, també per a pàgines i API; a peticions d'un altre web, no |
| Llista ràpida | INICIAL | Marcar una cosa ja no obre «Fet avui» ni hi porta el cursor: la fila marxa i el focus passa a la següent |
| Animacions descartades | INICIAL | Canvi de pàgina, cercador, dreceres, moure's entre files i xifres: es fan servir contínuament i una animació les alentiria |

## Logo «Molla» (v0.47.0)

Encàrrec del propietari (2026-12-24): un logo memorable. Deu idees i una segona ronda amb tres molles i tres margarides
([design/logos](../product/design/logos/index.html)); triada la molla en vertical amb el fons lila.

| Decisió | Estat | Gist |
|---|---|---|
| El logo | CONFIRMAT (propietari, 2026-12-24: «literalment així, tenim logo») | Molla blanca `#F8F8F2` amb el revers `#282A36` sobre un quadrat lila `#BD93F9`. Una sola definició, `shared/utils/brand-mark.ts`, per a `BrandMark` i per als fitxers de `public/icons/` i `/favicon.ico` (`bun scripts/default-icons.ts`) |
| Igual en tots els temes | INICIAL | El logo porta el seu quadrat; ni segueix el color de marca de la instal·lació ni el tema. Sense variables `--mark-*` |
| El mateix dibuix a totes les mides | INICIAL | També a 16 px, on les cinc tires s'ajunten una mica; una versió petita de tres tires queda com a opció |
| La landing en lila (v0.47.1) | CONFIRMAT (propietari, 2026-12-24) | El lila `#BD93F9` és el color d'acció de la landing, en lloc de l'indi i del verd llima; text petit i focus, barrejat amb el color del text |
| Colors base amb el lila (v0.47.1) | INICIAL | Pedra, paper i tinta càlida es queden: el lila hi contrasta bé. El fosc del logo (`#282A36`, blavós) només és dins del logo: al costat dels marrons del tema desentona, i la franja final continua en grafit `#2A2521` (lila a sobre, 6,3:1) |
| Tema fosc en lila (v0.47.2) | CONFIRMAT (propietari, 2026-12-24) | El principal de Whitespring fosc passa de l'indi clar `#8F98BD` al lila `#BD93F9`, i el focus de teclat, de `#A9B1D3` a `#D3BCFB`. L'indi s'assemblava al logo sense ser-ho |
| Paleta de l'app en clar | INICIAL | No canvia: hi mana el color de marca de la instal·lació |
