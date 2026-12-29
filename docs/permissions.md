# Permisos i privacitat

Vigent des de la v0.2.0 (accés per API i agents). Fonts: [visibilitat de l'admin](../product/plans/primer-llancament/decisions/05-visibilitat-de-l-administrador-sobre-arees-privades.md), [macro prompt §5](../product/source/macro-prompt-v0.1.md), [mapa acces-api](../product/plans/acces-api/map.md).

## Principi

Tot es decideix al servidor. L'únic propietari de «què pot veure aquesta persona» és `server/services/access/scope.ts`. Llistes, cerques, Avui, resums, exportacions CSV/ICS i accessos per identificador hi passen tots. Un recurs no visible respon **404**, no 403: no se'n revela l'existència. El navegador no pot fixar `role`, l'usuari ni l'àmbit. La funció i els permisos es llegeixen de la BD a cada petició.

## Qui veu el contingut d'una àrea

| Àrea | Qui en veu projectes, tasques, blocs i hores |
|---|---|
| Personal (una per usuari) | Només la persona propietària. Ningú més, administració inclosa. No admet membres ni participants de projecte. |
| D'empresa, visibilitat «només membres» (per defecte) | Membres de l'àrea, i participants explícits d'un projecte concret (només aquell projecte). La participació no obre mai una àrea personal: si un projecte s'hi mou, en perd els participants. |
| D'empresa, visibilitat «tot l'equip intern» | Tots els usuaris interns. |

L'administració **no és especial** pel que fa al contingut.

## Matriu

| Acció | Administració | Membre intern |
|---|---|---|
| Configuració, marca, entitats de facturació | Sí | No |
| Crear i revocar tokens d'API propis | Sí | Sí |
| Crear i gestionar agents i els seus tokens; revocar tokens d'altri | Sí (auditat) | No |
| Convidar persones, canviar funció i permisos, desactivar | Sí (auditat; sempre ha de quedar una administració activa) | No |
| Veure nom i membres de totes les àrees d'empresa | Sí | Només les seves |
| Gestionar membres d'una àrea d'empresa, inclosa la pròpia incorporació | Sí (auditat i visible als membres) | No |
| Veure el contingut d'una àrea d'empresa | Només si n'és membre | Només si n'és membre |
| Veure l'àrea personal d'un altre | Mai | Mai |
| Clients i contactes | Sí (són de tota l'empresa; els projectes del client segueixen l'àmbit) | Sí |
| Crear projectes | A àrees on té contingut visible | Igual |
| Veure i introduir l'import acordat | Amb permís «Imports» | Amb permís «Imports» |
| Revisar el pressupost (nova revisió amb motiu; l'inicial es conserva) | Amb permís «Imports» (auditat) | Amb permís «Imports» (auditat) |
| Tarifes internes (veure, crear, corregir) i costos directes (veure, afegir, retirar) | Amb permís «Imports»; les correccions que canvien hores treballades demanen motiu i queden auditades | Igual |
| Projectes per hores: tipus de contracte, arrodoniment i preu per hora (veure, crear, corregir) | Amb permís «Imports»; els canvis que revaloren sessions treballades demanen motiu i queden auditats. El portal no en mostra res | Igual |
| Resum econòmic (cost, marge, tarifa efectiva) d'un projecte i resum general | Amb permís «Imports» i només de projectes que veu | Igual |
| Veure l'historial de revisions | Hores, data i autor; import i motiu només amb «Imports» | Igual |
| Registrar hores pròpies | Sí | Sí |
| Crear, editar o eliminar hores d'una altra persona | Amb permís «Edita hores alienes»: motiu obligatori, auditat, i només en projectes que veu | Igual |
| Planificar blocs per a una altra persona | En tasques que veu | Igual |
| Comptabilitat: factures, pressupostos, cobraments, catàleg (v0.26.0) | Amb la marca «Comptabilitat» (per defecte) | Amb la marca (comptable) |
| Configuració de comptabilitat: dades fiscals i plantilla de la societat, logotip, comptes bancaris, impostos, motius, sèries (v0.26.0) | Amb la marca, només persones | No (la veu en lectura amb la marca) |
| Despeses, proveïdors, categories, recurrents, justificants i exportacions de despeses (v0.27.0) | Amb la marca | Amb la marca (comptable) |
| Tipus de retenció i període tancat de les despeses (v0.27.0) | Amb la marca, només persones | No (els veu en lectura amb la marca) |
| Actius, categories d'actiu, revisions, baixes, fitxers d'actiu i exportacions d'actius (v0.28.0) | Amb la marca | Amb la marca (comptable) |
| Amortització de la societat: prorrata i llindar de suggeriment (v0.28.0) | Amb la marca, només persones | No (la veu en lectura amb la marca) |
| Inici de comptabilitat, saldos i moviments dels comptes, transferències i ajustos, registres de factures emeses i de cobraments (v0.29.0) | Amb la marca | Amb la marca (comptable) |
| Comptes de tresoreria: crear i editar (tipus, saldo i data inicial, IBAN, moneda) (v0.29.0) | Amb la marca, només persones | No (els veu en lectura amb la marca) |
| Empleats, socis, nòmines i dividends: registrar, editar, pagar, esborrar i arxivar (v0.41.0) | Amb la marca | Amb la marca (comptable) |
| Percentatges de CASS per defecte de la societat (v0.41.0) | Amb la marca, només persones | No (els veu en lectura amb la marca) |
| Veure la salut d'un projecte i la cartera (v0.30.0) | Dels projectes que veu; senyals d'economia amb «Imports» (des de la v0.38.0 no n'hi ha cap; la nota de «Ho sé…» només amb «Imports») | Igual |
| Reconèixer o retirar un senyal de salut (v0.30.0) | Sí, només persones (auditat) | Només dels projectes dels quals és responsable |
| Llindars de la salut dels projectes (v0.30.0) | Sí | No |
| Seguiment d'un projecte (v0.38.0): hores, setmanes, persones, pressupost i historial | Dels projectes que veu; imports, preus, fet fins ara i motius només amb «Imports» | Igual |
| Canviar el pressupost des del Seguiment (v0.38.0) | Amb «Imports» (auditat); els agents ho proposen | Igual |
| Preus per hora de l'empresa i dels clients (v0.38.0): veure i canviar | Amb «Imports» (canviar, auditat); els agents ho proposen | Igual |
| Línia de temps de Projectes i Tasques › Equip (v0.38.0) | Dels projectes que veu | Igual |
| Triar el propi tema (v0.34.0) | Sí, només persones | Sí, només persones |
| Tema per defecte de la instal·lació (v0.34.0) | Sí (un predeterminat o un tema compartit) | No |
| Crear temes propis, importar-los i exportar els que veu (v0.34.0) | Sí | Sí (també els agents) |
| Editar, compartir, arxivar i recuperar un tema propi (v0.34.0) | Els seus i els compartits d'altri | Només els seus |

Les noves administracions tenen per defecte els permisos «Imports», «Publicació» i «Edita hores alienes», i la marca «Comptabilitat» (v0.26.0). Els membres no en tenen cap.

## Accés perdut i conflictes

- Si algú perd l'accés a un projecte, les seves pròpies hores i blocs continuen comptant, però el nom de la tasca i del projecte se substitueix per «(sense accés)» a la UI, a l'API, al CSV i a l'ICS.
- La càrrega per persona i dia (`/api/v1/planning/load`) només suma els blocs que l'actor pot veure: un bloc d'una altra persona en una tasca que no veu (àrea privada, àrea personal) no hi compta, ni com a xifra. Copiar un bloc demana poder-lo veure, veure'n la tasca i que la persona en pugui tenir blocs.
- L'importador CSV aplica les mateixes regles que crear cada registre a mà: només àrees que l'actor veu i pot fer servir, tasques només en projectes que veu, responsables i assignats només persones internes actives; un client no hi té accés. Les claus d'importació són globals de la instal·lació: una clau ja usada se salta.
- Un error de solapament (409) només detalla les sessions o els blocs que l'actor pot veure. Si el conflicte és amb activitat que no veu (per exemple, l'àrea personal d'una altra persona), rep un error genèric sense horaris ni identificadors.

## Dades financeres

`agreedAmount` només surt a les respostes, els CSV i els resums si l'actor té `canViewFinance`. Canviar la moneda d'un projecte també demana aquest permís, i no es pot fer si ja té algun import. Els ICS i el feed de calendari mai contenen imports, costos ni notes.

## Sessions i accés

- Accés per invitació (enllaç d'un sol ús, caducitat de 7 dies, mostrat una vegada) o bootstrap del primer admin (1 hora, només sense cap admin).
- Sense registre públic (`/api/auth/sign-up/email` desactivat).
- Desactivar una persona tanca les seves sessions i impedeix obrir-ne de noves. El seu historial es conserva.
- Restabliment de contrasenya (v0.5.0): amb SMTP, des de «He oblidat la contrasenya» (mateixa resposta per a qualsevol adreça); sempre, l'administració pot generar un enllaç d'un sol ús d'1 h per a qualsevol persona amb contrasenya, i qui té «Publicació», per als usuaris de client. Restablir tanca totes les sessions; tot queda auditat. Els agents no en tenen.
- No s'utilitza el plugin `admin` de Better Auth perquè exposa la suplantació d'usuaris (`impersonate-user`), que trencaria la privacitat de l'àrea personal.
- CSRF: les mutacions de `/api/v1` rebutgen `Origin` aliè i `Sec-Fetch-Site: cross-site`. Better Auth protegeix `/api/auth`.
- Límit de peticions: inici de sessió (Better Auth, emmagatzemat a BD, només en producció), acceptació d'invitacions, feed ICS i, des de la v0.26.0, els enllaços públics `/d/<token>` (30 per minut i IP) i `/u/<token>` (20) (en memòria, vàlid per a una sola rèplica).

- **Memòria de la pàgina (v0.46.0):** l'app recorda a la finestra el que l'API ha respost per ensenyar-ho a l'instant en
  tornar a una pàgina. No s'escriu res al dispositiu, es buida en tancar la sessió i sempre es torna a demanar: si
  l'accés s'ha perdut, la pàgina ho diu.

## Tokens d'API

Decisions: [cicle de vida](../product/plans/acces-api/decisions/01-cicle-de-vida-dels-tokens.md), [abast](../product/plans/acces-api/decisions/02-abast-dels-tokens.md).

- Una petició amb `Authorization: Bearer ws_…` actua com el propietari del token, amb els permisos que aquest tingui **en aquell moment** (es llegeixen de la BD a cada petició). Un token mai pot més que el seu propietari.
- Abast `read`: només `GET`/`HEAD` (una mutació → 403 `insufficient_scope`). Abast `write`: tot el que pot el propietari.
- Rutes només amb sessió de navegador, per a qualsevol token (403 `token_not_allowed`): gestionar tokens (`/me/tokens`, `/users/:id/tokens`), agents (`/agents`), invitacions, i canviar persones, configuració, entitats de facturació i la URL del feed de calendari. Un token filtrat no pot crear-ne d'altres ni perpetuar-se.
- El secret es mostra un sol cop. A la BD només hi ha el hash SHA-256 i un prefix visible (`ws_xxxxxxxx`). Mai surt als llistats, als logs ni a l'auditoria.
- Caducitat: tokens personals d'1 a 365 dies (90 per defecte), sempre amb caducitat. Tokens d'agent: també poden no caducar.
- Cadascú llista i revoca els seus. L'administració pot llistar (sense el secret) i revocar els de qualsevol persona o agent; queda auditat.
- Desactivar una persona o un agent revoca tots els seus tokens. Reactivar-lo no els recupera.
- Una petició amb `Bearer` no fa servir mai la cookie (si el token és invàlid → 401 `invalid_token`) i no passa per la comprovació CSRF, perquè el navegador no l'envia sol.
- Cada acció feta amb token desa `audit_events.token_id`.
- Límit per token (v0.4.0): 600 lectures i 120 escriptures per minut (configurable per instal·lació). En passar-lo, 429 `rate_limited` amb `Retry-After`; cada resposta amb token porta `RateLimit-Limit`, `RateLimit-Remaining` i `RateLimit-Reset`. Les sessions de navegador no compten.

## MCP (`/mcp`)

- Només `Authorization: Bearer …` (cap cookie): un token `ws_…` o, amb `MCP_OAUTH=on`, un token OAuth (v0.7.0). Sense token → 401 amb `WWW-Authenticate: Bearer realm="whitespring"` (amb OAuth activat, també `resource_metadata` i `scope`); token invàlid → el mateix amb `error="invalid_token"`; `Origin` aliè → 403.
- Cada eina és una ruta de `/api/v1` i hi passa per sota: mateixos permisos, àmbits, límits i auditoria (`token_id`). No hi ha cap via pròpia a la BD.
- No s'ofereixen eines per a rutes només de sessió (tokens, persones, agents, invitacions, configuració, accés de client), del portal, públiques ni de fitxers. Un token `read` només rep eines de lectura; les rutes d'administració només surten a admins.
- `dryRun: true` valida i comprova l'abast sense executar res.

## Agents

Decisió: [comptes de servei](../product/plans/acces-api/decisions/03-comptes-de-servei-per-a-agents.md).

| | Agent |
|---|---|
| Qui el crea, reanomena, desactiva i en gestiona els tokens | Només l'administració (amb sessió) |
| Com entra | Només amb token; no té contrasenya ni sessió de navegador |
| Àrea personal | No en té |
| Pot ser administració | Mai (restricció de BD) |
| Accés al contingut | Igual que un membre: membre d'àrees d'empresa o participant de projectes |
| Responsable de tasques | Sí |
| Responsable de projecte, propietari de blocs, temporitzador i hores pròpies | No (`invalid_user` / `agent_not_allowed`) |
| Planificar blocs o editar hores d'una persona | Amb les mateixes regles i permisos que una persona |
| Imports, publicació, edita hores alienes, comptabilitat (v0.26.0) | Desactivats per defecte; l'administració els activa un per un (auditat) |
| Llistes de persones | No hi surt per defecte (`GET /users?kind=agent|all` sí); als selectors de responsable i participants surt amb l'etiqueta «agent» |

## Propostes d'agents (v0.7.0)

Decisió: [propostes amb aprovació](../product/plans/agents-actius/decisions/01-propostes-amb-aprovacio.md).

- **Accions que surten fora** (marca `approval` al contracte; l'OpenAPI ho diu a cada ruta):
  - **Publicació:** moure un projecte a una altra àrea (v0.16.0), publicar o retirar actualitzacions i versions, el portal del projecte (activar-lo i els seus textos), publicar l'objectiu i l'estat, compartir fites, comentar al fil «client» d'un lliurable o d'una sol·licitud, canviar l'estat d'una sol·licitud i registrar-ne una en nom del client.
  - **Imports:** pressupost (inicial i revisions), tarifes internes, preus per hora, tipus de contracte i arrodoniment, costos directes (i marcar-los repercutibles), crear un projecte amb import, i el tancament del mes (l'import del mes de preu tancat, tancar, marcar i desfer «enviat»; v0.17.0).
  - **Comptabilitat** (v0.26.0, classe `accounting`): emetre factures i rectificatives, enviar factures i pressupostos, acceptar i rebutjar pressupostos, registrar i esborrar cobraments, crear enllaços signats i facturar un tancament del mes. L'aprova qui té la marca de comptabilitat, no qui només té «Imports».
- **Fites compartides:** el portal n'ensenya sempre el nom, la data i l'estat actuals (compartir-les és això): les persones de l'equip que veuen el projecte les canvien i les marquen com a fetes sense tornar a publicar.
- Un **agent** que en crida una rep `403 approval_required`, amb `data.proposeWith` a punt per a `POST /proposals`. També a MCP, fins i tot amb `dryRun`. Les persones (sessió o token personal) les fan directament, com abans.
- **Qui veu una proposta:** qui l'ha feta, la persona responsable de l'agent (`agent_owner_id`), i qualsevol persona que té tots els permisos que demana i veu el projecte afectat. Per a la resta, 404.
- **Qui l'aprova, l'edita o la rebutja:** una persona (mai un agent ni qui l'ha proposada) que en aquell moment té tots els permisos necessaris i veu tots els projectes que toca. Es torna a comprovar en aprovar, i cada pas el torna a comprovar la seva ruta.
- **Editar:** només els textos (`title`, `body`, `reason`, `description`, `clientObjective`, `note`, `comment`) que la proposta ja porta. Ids, imports, dates i estats no es poden tocar. Cada canvi queda a `proposal_edits` (només s'hi afegeix).
- **Execució:** en ordre, per la ruta HTTP de cada operació, com l'aprovador en nom de l'agent. L'auditoria de cada acció porta `viaProposal` i `proposedBy`. El primer error atura la proposta («fallida»), sense desfer els passos anteriors.
- **Caducitat:** 7 dies sense resposta → «caducada», i no s'executa mai.
- **Avisos:** la proposta nova avisa el responsable del projecte si la pot aprovar, i si no, els admins que la poden aprovar (una de comptabilitat, totes les persones amb la marca, admins inclosos). El resultat avisa la persona responsable de l'agent. Només porten el títol.

## Converses amb agents (v0.7.0)

Decisió: [converses amb agents](../product/plans/agents-actius/decisions/02-converses-amb-agents.md).

- **Qui obre una conversa:** una persona interna, amb qualsevol agent actiu, o un agent, amb una persona activa. Cada conversa té un sol agent.
- **Recurs lligat** (projecte, tasca o sol·licitud), opcional: totes dues bandes l'han de veure (`resource_not_visible`). Qui el deixa de veure continua a la conversa, però sense el nom del recurs.
- **Qui la veu: només els participants.** Ni l'admin ni la resta de l'equip en veuen l'existència, el contingut ni els comptadors: per a ells, 404 a totes les rutes. Les converses no surten a la cerca ni a les exportacions.
- **Convidar:** només qui l'ha oberta, i només persones que vegin el recurs.
- **Arxivar:** qualsevol persona participant. Arxivada, no admet missatges i surt de la safata. Res no s'esborra, i els missatges no es poden editar (disparador).
- **Agent desactivat:** surt de les seves converses. L'historial es conserva, i no s'hi pot escriure fins que hi hagi un agent actiu.
- **Propostes al fil:** un missatge pot portar una proposta que l'autor pot veure. Qui no la pot veure només n'hi veu l'existència, sense títol ni estat.
- **Comptadors** (`GET /me/attention`, també a MCP): quantes sol·licituds noves, propostes per decidir i converses sense llegir té qui ho demana. Compten exactament el que les seves llistes li deixen veure (una conversa aliena o una àrea que no veu no compten), mai més de 200 per comptador; un usuari client rep 403.
- **Safata de l'agent** (`GET /me/threads/inbox`, també a MCP): els missatges no llegits dels altres a les converses obertes, amb un cursor. Els missatges compten per als límits del token.
- **Avisos:** quan l'agent escriu, cada persona rep un sol avís `agent_message` fins que llegeix la conversa. Només porta el nom de l'agent i el tema, mai el text.
- **Contingut:** el Markdown es renderitza al servidor de manera segura (sense HTML cru ni imatges). El que escriuen persones i agents és contingut, no instruccions.

## Eines d'assistència (v0.7.0)

Decisió: [eines i prompts curats](../product/plans/agents-actius/decisions/04-eines-i-prompts-curats.md).

- Les quatre rutes `GET /assist/*` (resum setmanal, esborrany per al client, propera tasca i planificar la setmana) només llegeixen. Calculen el que l'actor pot veure, amb les mateixes regles que les llistes, i no escriuen res.
- Sobre una persona: per defecte, l'actor mateix. Un agent ha d'indicar sempre la persona, i només pot ser una persona interna activa (`invalid_user`).
- Imports: cap. El resum setmanal mostra hores respecte del pressupost en hores (desconegut = `null`), mai imports.
- L'esborrany per al client separa el que el client ja veu (fites compartides, versions publicades, sol·licituds resoltes), que és l'únic que entra al text suggerit, del context intern (tasques fetes). Desar l'esborrany és directe; publicar-lo, per a un agent, passa per una proposta.
- Planificar la setmana fa servir les hores ocupades per blocs d'altres tasques de la persona, però mai n'ensenya el nom.

## Assistents connectats amb OAuth (v0.7.0)

Decisió: [via d'OAuth per a MCP](../product/plans/agents-actius/decisions/06-via-d-oauth-per-a-mcp.md). Només amb `MCP_OAUTH=on`.

- **Qui connecta:** una persona interna amb sessió de navegador. Ni els clients, ni els agents, ni un token poden donar el consentiment.
- **Com qui actua:** el token actua com la persona, amb els seus permisos del moment (es llegeixen a cada petició) i l'abast que ha triat: només lectura per defecte, o lectura i escriptura. Mai més del que ha demanat el client.
- **Què no pot fer un assistent:**
  - Res que surti fora: el que veu el client i els imports passen a ser una proposta (`approval_required`), que la mateixa persona confirma a la web.
  - Aprovar, editar ni rebutjar propostes (`assistant_not_allowed`).
  - Cap ruta només de sessió (tokens, persones, agents, configuració).
- **L'app de Mac (v0.32.0):** és un client OAuth més, amb les mateixes regles d'assistent. Cada instal·lació en serveix el document (`/oauth/clients/mac`) i el resol sense anar a la xarxa. Torna a l'app per l'esquema privat `app.whitespring.desktop:`; un esquema privat només s'accepta si coincideix exactament amb el declarat pel client i porta un punt (mai `javascript:`, `data:` ni `file:`). Demana `APP_URL/api/v1` com a recurs.
- **Auditoria:** el token porta el nom del client («Claude Code»), i l'auditoria guarda el `token_id`. La connexió (`oauth.grant`) i la desconnexió (`oauth.revoke`, amb el motiu) queden registrades.
- **Revocar:** a Configuració → API → Assistents connectats, amb el client (RFC 7009), si es reutilitza un codi o un refresh token, en desactivar la persona i en apagar `MCP_OAUTH`. A la petició següent, el token deixa de funcionar.

## Calendaris connectats (v0.8.0)

Decisions: [dades i privacitat](../product/plans/calendari-real/decisions/02-dades-i-privacitat-del-calendari.md), [connexió i credencials](../product/plans/calendari-real/decisions/04-connexio-credencials-i-publicacio.md).

- **Qui connecta:** només persones internes, per a elles mateixes, amb sessió de navegador (ni tokens, ni agents, ni clients). Una connexió per persona.
- **Credencials:** el refresh token de Google o la contrasenya d'aplicació de CalDAV es guarden xifrats (AES-256-GCM, `CALENDAR_ENCRYPTION_KEY`) i mai surten a l'API, a les exportacions, als logs ni a l'auditoria. Sense la clau, la integració està apagada.
- **Servidors CalDAV:** només `https` i mai adreces de la xarxa interna, comprovat a cada salt després de resoldre el DNS (`invalid_calendar_server`).
- **Administració:** veu qui té un calendari connectat, el proveïdor i l'estat, i el pot desconnectar (auditat). Mai credencials ni esdeveniments.
- **Desconnectar** (la persona, l'admin o en desactivar la persona) esborra les credencials. Els blocs es queden a Whitespring.
- **Canvis des del calendari:** només el calendari de la persona pot moure o esborrar els seus blocs, i queda a l'auditoria amb ella com a actor i `via: calendar`. Mai canvia venciments ni sessions reals. La ruta pública d'avisos de Google no fa res sense el token secret del canal i respon sempre igual.
- **Ocupació** (`GET /planned-blocks/busy`): només l'interval i si és provisional, mai títols ni cap altre detall (ni a la BD). La veu qualsevol actor intern que pot planificar aquella persona (persones i agents), com ja en veu la càrrega planificada; els clients mai. Els esdeveniments lliures i cancel·lats no compten, i els de tot el dia només si estan marcats com a ocupats.

## Llista ràpida (v0.11.0)

- **Privada:** cada element és només de qui el crea. Ningú més el veu ni el toca, tampoc l'administració: les rutes responen 404 a un id aliè, igual que a un d'inexistent, i res de la llista surt a la cerca, a l'exportació de dades, a l'auditoria ni als avisos.
- **Assistents sí, agents de l'empresa no:** la sessió de la persona, els seus tokens personals i els assistents que ha connectat amb OAuth hi arriben com ella; una identitat d'agent rep 403 `agent_not_allowed`. Els usuaris de client, 403.
- **Vincles:** a un client qualsevol o a un projecte que la persona veu; és només un enllaç (l'element no surt a la fitxa del client ni al projecte), i el nom del projecte deixa de sortir si la persona en perd l'accés.

## Objectius (v0.11.0)

- **D'empresa:** tot l'equip intern (persones i agents) els veu, hi suma al comptador, els marca com a fets i hi vincula tasques; editar-los, tancar-los, portar-los al període següent i arxivar-los és del responsable o d'un admin, i tancar i portar només ho fa una persona. Els agents en creen per a una persona responsable (mai un agent). Els canvis queden a l'auditoria.
- **Personals:** com la llista ràpida, només els veu el seu propietari (i els assistents que actuen com ell); per a qualsevol altre, admin inclòs, un id respon 404. No s'auditen.
- **Compartir per vincle:** un element de la llista vinculat a un objectiu d'empresa mostra el seu títol i si està fet dins de l'objectiu (a qualsevol usuari intern); la resta de la llista continua privada, i desvincular-lo el torna privat.
- **Tasques:** un objectiu d'empresa només pren tasques d'àrees d'empresa visibles per a tot l'equip; si el projecte es mou a una altra àrea o l'àrea passa a «només membres», les tasques es desvinculen (auditat). Un objectiu personal pren tasques que el seu propietari veu.
- **Avisos:** «per tancar» al responsable o propietari en acabar el període (un cop); tancar un objectiu d'empresa avisa la resta de l'equip intern (persones). La llista ràpida no avisa mai.
- **Exportació personal:** `GET /exports/quick-list.json|csv` dona només la llista, les sèries i els objectius personals de qui la demana (persones; els agents, 403). L'exportació de dades de l'admin no en porta res.
- Els usuaris de client no hi arriben (403) i res surt al portal.

## Plantilles de projecte (v0.23.0)

Decisions: [gestió i permisos](../product/plans/project-templates/decisions/04-gestio-i-permisos.md).

- **Qui les veu:** una plantilla és privada de qui la crea fins que la comparteix; compartida, la veu i la fa servir
  tot l'equip intern (persones i agents). Els clients mai. Una que no es veu és 404.
- **Qui les gestiona:** editar, compartir, deixar de compartir i arxivar, qui la va crear o una administració
  (auditat: `template.create`, `template.update`, `template.share`, `template.unshare`, `template.archive`).
  No hi ha esborrat.
- **Imports** (import acordat, preu per hora, quota de bossa): només amb el permís «Imports», per llegir-los i
  desar-los. Sense el permís no hi surten (la clau no hi és, mai 0) i editar la plantilla conserva els que hi ha.
- **Desar un projecte:** només el que la persona veu del projecte (un projecte que no veu és 404, també d'una àrea
  personal d'una altra persona) i, de les regles, només les que pot llegir.
- **Crear des d'una plantilla:** a una àrea on la persona pot crear projectes; cada persona triada per a un rol ha de
  ser una persona interna activa. Amb imports al cos sense permís, `403 finance_forbidden`; els de la plantilla
  simplement no es copien. Les automatitzacions les crea qui crea el projecte i ha de ser una persona: un agent crea
  el projecte sense regles (avís `automations_need_person`). Auditat com a `template.use`.
- **Agents i assistents:** desar un projecte amb el pressupost, crear des d'una plantilla amb imports, i guanyar un
  plantejat amb una plantilla que en té són propostes (`approval: 'finance'`). La vista prèvia no ho és mai.
  Arxivar i deixar de compartir són destructives per a l'assistent (`confirm`).

## App instal·lable i push (v0.25.0)

Decisions: [installable-app](../product/plans/installable-app/map.md), tiquets
[06](../product/plans/installable-app/decisions/06-notificacions-push.md),
[07](../product/plans/installable-app/decisions/07-identitat-de-l-app-instal-lada.md) i
[08](../product/plans/installable-app/decisions/08-el-portal-de-client-tambe-s-instal-la.md).

- **Manifest, icones i pàgina «Sense connexió»** (`/manifest.webmanifest`, `/app-icon/…`, `/icons/…`, `/offline`):
  públics i iguals per a tothom. No llegeixen la sessió i només porten el nom de marca, el nom curt i la icona. Les
  dreceres són les quatre del menú; cap nom intern.
- **Icona i nom curt de l'app:** només una administració amb sessió de navegador (`PUT|DELETE /settings/app-icon`,
  `appShortName` a `PATCH /settings`; `auth: 'session'`, `adminOnly`). Cap token, agent ni assistent. Auditat
  (`settings.app_icon.set`, `settings.app_icon.remove`, `settings.update`). `GET /settings` diu quan es va pujar la
  icona, mai el seu hash.
- **Els dispositius són personals:** cadascú veu, prova i treu només els seus (`/me/push-subscriptions`); el d'una
  altra persona és 404. L'administració no veu els dispositius de ningú més.
- **Registrar un dispositiu** demana una persona de l'equip amb sessió de navegador: un token rep
  `403 token_not_allowed`, un agent `agent_not_allowed`, un assistent `assistant_not_allowed` i un usuari de client
  `403`. Per això no és una eina MCP. Llistar, provar i treure sí que es poden fer amb el token de la mateixa
  persona; treure és destructiva per a l'assistent (`confirm`).
- **Fins a 10 dispositius per persona** (`409 too_many_push_devices`, també amb registres simultanis: es fan d'un en
  un per persona) i un per sessió: un `endpoint` nou des de la
  mateixa sessió substitueix l'anterior. Un `endpoint` que era d'una altra persona (ordinador compartit) torna a
  començar com a seu, sense el que hi havia a la cua.
- **El dispositiu de la llista és el consentiment:** només el clic de la persona («Activa…») en crea un. El que
  l'app envia sola en obrir-se (`refresh: true`) només actualitza un dispositiu que el servidor encara coneix —el
  d'aquest `endpoint`, o el d'aquesta sessió si el navegador ha renovat la subscripció— i mai pren el d'una altra
  persona; altrament respon `409 push_device_unknown` i no crea res. Un dispositiu tret des d'un altre navegador no
  torna sol. Un refresc només mou un dispositiu a la sessió nova mentre la sessió on es va activar encara és viva; si
  ja ha acabat, el dispositiu s'esborra en aquell moment, encara que ningú n'hagués netejat la fila.
- **Cicle de vida:** el dispositiu viu mentre viu la sessió que el va registrar. Tancar-la, revocar-la, restablir la
  contrasenya o desactivar el compte l'esborren (cascada), i l'enviament ignora les sessions caducades.
- **Navegador compartit:** una subscripció és del navegador, no de la persona. Si hi entra algú altre, l'app treu
  la subscripció que hi havia en lloc de registrar-la per a qui entra, i un usuari de client que hi entra també la
  treu. Tancar la sessió la treu sempre.
- **Qui rep push:** només persones de l'equip, per als tipus que tenen activats, i només d'avisos que ja reben a la
  campaneta (que només es creen per a qui veu el recurs). Els usuaris de client i els agents no en reben; les
  preferències del portal no tenen `push`.
- **`GET /push/config`** (si està activat i la clau pública, que no és cap secret): només l'equip intern.
- **Auditoria:** `push_device.register`, `push_device.remove` i `push_device.test`, amb l'etiqueta del dispositiu i
  mai l'`endpoint` ni les claus.

## Clients i pipeline (v0.10.0)

- **Qui:** tot l'equip intern (persones i agents) veu el kanban i la fitxa comercial de tots els clients i hi escriu: moure d'etapa, responsable, origen i web. Els usuaris de client no hi arriben (403) i cap projecció del portal porta camps comercials.
- **Projectes oberts a la targeta:** només els que qui mira pot veure; mai un recompte que reveli àrees privades.
- **Responsable comercial:** una persona activa de l'equip, mai un agent.
- **Auditoria:** cada canvi d'etapa (origen, destinació, motiu) i de dades comercials.
- **Propers passos:** tot l'equip intern (persones i agents) els crea, edita, tanca, cancel·la i converteix; el responsable és sempre una persona activa. Convertir en tasca demana veure el projecte. Els avisos només arriben a la persona responsable si és activa, i porten el títol del pas i el nom del client. Usuaris de client: 403.
- **Agents al pipeline:** directes en tot excepte els imports: posar, canviar o buidar l'import d'un projecte plantejat, o guanyar-ne un que en té, els respon `approval_required` i ho proposen (`finance`); guanyar-ne un sense import és directe. Les eines MCP són al grup `Pipeline`, fora dels grups per defecte.
- **Seguiment (activitat):** tot l'equip intern el llegeix i hi escriu; edita o arxiva només l'autor (persona o agent) o un admin persona. Res s'esborra. L'auditoria d'una edició diu quins camps han canviat, mai el text. Els usuaris de client no hi arriben (403).
- **Imports dels projectes plantejats:** només amb permís d'imports: sense, l'API no retorna `estimatedAmount` (ni les sumes del kanban ni les columnes del CSV) i no l'accepta en crear, editar, buidar ni canviar la moneda (`finance_forbidden`; els agents, `approval_required` → proposta `finance`). Guanyar-ne un sense permís crea el projecte amb l'import desconegut.
- **Projectes plantejats:** tot l'equip intern en crea, edita, envia, guanya, perd i arxiva; guanyar demana poder crear el projecte a l'àrea triada.

## Automatitzacions (v0.9.0)

Decisions: [mapa](../product/plans/automatitzacions/map.md), [catàleg](../product/plans/automatitzacions/decisions/03-cataleg-d-esdeveniments.md), [forma d'una regla](../product/plans/automatitzacions/decisions/04-forma-d-una-regla.md), [execució](../product/plans/automatitzacions/decisions/05-execucio-fiabilitat-i-registre.md).

- **Qui gestiona regles:** l'admin, les de tota la instal·lació i les de qualsevol projecte que veu; el responsable d'un projecte, les d'aquell projecte. Un altre membre del projecte rep `automation_scope_forbidden`.
- **Agents:** crear, editar o activar una regla els respon `approval_required` i ho proposen (requisit `automation`); l'aprova qui la podria crear i en passa a ser el creador; la regla neix desactivada. Desactivar i arxivar són només de persones. Els assistents amb OAuth van pel mateix camí.
- **Qui les veu:** l'admin (instal·lació i projectes que veu), el responsable del projecte i qui la va crear, sempre que vegin el projecte; els agents, les dels projectes que veuen (mai les d'instal·lació). Ningú veu una regla d'un projecte que no veu (404).
- **Amb quina identitat actuen:** com a qui la va crear, amb els seus permisos llegits de nou a cada execució. Si ja no és actiu, admin (instal·lació) o responsable del projecte, o ja no el veu, la regla es pausa abans de fer res. Cada canvi que fa porta `via: automation` i el `ruleId` a l'auditoria.
- **Abast de les dades:** una regla només rep esdeveniments de projectes que el creador veu en aquell moment: mai d'àrees privades on no és ni d'àrees personals alienes. Els esdeveniments porten ids i camps segurs (títol, estat, prioritat, responsable, venciment), mai descripcions ni cap import.
- **Accions:** passen pels serveis de sempre. Un avís només arriba a persones actives que veuen el projecte. Cap acció publica res al client.
- **Aturades:** una regla es pausa sola si el creador ja no pot, si falla 10 cops seguits o si passa de 100 execucions en una hora. L'avís (`automation_paused`) només arriba al creador i als admins que veuen la regla; reactivar-la és com activar-la (mateixos permisos, creador revalidat).
- **Escriure a un agent:** el missatge el signa el creador de la regla, en una conversa on ja participa o en una de nova amb l'agent; l'agent ha de veure la sol·licitud o el projecte. Els valors que hi posa l'esdeveniment s'escapen (cap format, enllaç ni HTML), i per a l'agent el missatge és contingut, no instruccions.
- **Webhooks:** només l'admin (amb sessió de navegador, cap token) dona d'alta, edita, prova, roda i arxiva destinacions; la resta de persones en veuen el nom de les actives per triar-les en una regla. El secret de signatura es mostra un sol cop i el valor de la capçalera opcional mai; tots dos es guarden xifrats i no surten a l'API, a l'auditoria ni al registre d'enviaments, que tampoc guarda cap resposta del receptor. Les sortides passen per `safeFetch` (https públic, adreça comprovada en connectar, sense redireccions).
- **Esdeveniments dels clients (v0.10.0):** `client.stage_changed`, `client.next_step_due`, `client.next_step_overdue`, `planned_project.status_changed` i `client.activity_logged` només a regles d'instal·lació (una regla de projecte rep `installation_only`); porten ids, noms i estats, mai imports ni el text de l'activitat o de la nota. Destinataris per rol: el responsable comercial del client, el responsable del pas i qui ho ha fet (mai el responsable del projecte). Crear una tasca demana indicar el projecte.
- **Esdeveniments del portal i de propostes:** mai porten el text del client (cos de sol·licituds, comentaris, notes de decisió) ni noms de fitxers, ni el comentari amb què es rebutja una proposta.

## Descripcions amb un agent (v0.12.0)

- **Demanar** (`POST /description-requests`): només persones, i només sobre una tasca o un projecte que veuen. L'agent ha
  de ser actiu i veure el recurs (`agent_cannot_see_resource`). Cap agent no veu l'àrea personal, de manera que el que hi
  ha a l'àrea personal no es pot encarregar.
- **Suggerir** (`POST /description-suggestions`): qualsevol actor intern que vegi el recurs (agents, persones, assistents).
  No canvia res.
- **Veure suggeriments:** qui veu la tasca o el projecte. Per a qualsevol altre, un id respon 404.
- **Acceptar o rebutjar:** només persones (`personOnly`). Acceptar desa amb `version` (409 `stale`) i ho audita amb
  l'autor. Rebutjar ho diu a la conversa si qui rebutja hi participa.
- **Avís** «suggeriment per a la descripció» a qui ho va demanar, si encara veu el recurs.
- Els usuaris de client no hi arriben (403) i res surt al portal.

## Canvis en bloc i cerca (v0.33.0)

- `PATCH /tasks` (canvis en bloc) aplica a cada tasca el mateix canvi que `PATCH /tasks/{id}`: mateixos permisos,
  `version`, auditoria, automatitzacions i avisos. Una tasca que l'actor no veu (també l'àrea personal d'una altra
  persona) respon `not_found` dins del resultat, mai `forbidden`, per no revelar-ne l'existència. Un token `read` no hi
  entra. Posar `cancelled` és `confirm: 'destructive'` per a l'assistent.
- `GET /search/suggestions` («Les meves obertes» i «Recents») fa servir la mateixa visibilitat que la cerca i les
  llistes: una tasca d'una àrea que l'actor no veu no hi surt mai, encara que l'hagi tocat abans.

## Temes (v0.34.0)

Spec: [themes](../product/specs/themes.md) (decisions 2, 4, 11 i 13).

- **Qui en veu:** els predeterminats, tothom de l'equip intern. Un tema propi, el seu creador i, si és compartit
  (`shared`), tot l'equip intern (persones i agents). El tema privat d'una altra persona no existeix per a ningú més,
  tampoc per a l'admin: 404 `theme_not_found` a `GET`, `PATCH`, arxivar i recuperar, i 400 `theme_not_found` com a
  preferència o com a per defecte. `GET /themes?archived=true` només llista els arxivats propis.
- **Qui en crea:** qualsevol persona interna o agent, també per importació; neixen privats si no es demana `shared`.
  Cap `approval`: un tema no toca imports ni res que vegi el client.
- **Qui l'edita, el comparteix, l'arxiva o el recupera:** el creador; si és compartit, també un admin. Els
  predeterminats són de només lectura (403 `forbidden`). Un membre que no n'és el creador rep 403 en un tema compartit.
  Edicions amb `version` (409 `stale`). Arxivar és `confirm: 'destructive'` (l'assistent ho deixa pendent al fil); mai
  s'esborra.
- **Efecte sobre les tries:** arxivar un tema posa a nul la tria de tothom que el tenia (també el creador) i, si era el
  per defecte de la instal·lació, la torna a `auto`. Deixar-lo de compartir fa el mateix amb les tries de les altres
  persones (el creador el conserva). Recuperar-lo no torna cap tria. A més, en llegir `/me` una tria que ja no es pot
  fer (arxivat o no compartit) simplement deixa d'aplicar-se: tria pròpia → per defecte de la instal·lació → `auto`.
- **Preferència:** `PATCH /me/preferences` amb `theme` és `personOnly`: un agent rep `agent_not_allowed` i un assistent
  OAuth o el xat, `assistant_not_allowed`; un token personal `write` sí que pot. Un usuari de client rep 403. Només es
  pot triar un predeterminat o un tema propi o compartit no arxivat.
- **Per defecte de la instal·lació:** `PATCH /settings` amb `defaultTheme` (només admin, amb sessió: cap token). Un
  predeterminat o un tema compartit; el tema privat de l'admin és 400 `theme_not_shared`. Auditat com a
  `settings.update` (camp `defaultTheme`).
- **Abans d'entrar:** `GET /settings/public` només diu el per defecte si és un predeterminat (`null` si és un tema
  compartit, que és de l'equip): la pàgina d'entrada el pinta o segueix el sistema.
- **CSS al navegador:** `/me` porta `activeTheme.css` només per a un tema visible i no arxivat, generat pel servidor a
  partir dels colors validats; el nom del tema mai hi arriba.
- **Auditoria:** `theme.create` (amb `importedFrom` si s'ha importat), `theme.update` (els camps canviats), `theme.share`
  i `theme.unshare` (amb quantes tries s'han posat a nul i si el per defecte ha tornat a `auto`), `theme.archive`
  (igual) i `theme.restore`. Canviar la pròpia preferència no s'audita.
- **Portal:** els usuaris de client no arriben a cap ruta de temes (403), el seu `/me` diu `theme: null` i `activeTheme`
  `auto`, i el portal sempre es pinta amb Whitespring automàtic i el color de marca.

## Tauler de tasques (v0.13.0)

- `GET /task-board` torna les mateixes tasques que la llista per a aquell actor: només de projectes que veu, mai de
  l'àrea personal d'una altra persona. Un `projectId` que no veu respon 404, com un d'inexistent.
- L'objectiu d'una targeta només hi surt si qui mira el veu: el personal d'una altra persona hi és com a `null`.
- Les hores de la targeta són el total de sessions tancades de la tasca, sense detall per persona.
- Moure una targeta és un `PATCH` de la tasca, amb els permisos, la `version`, l'auditoria i els esdeveniments
  d'automatització de sempre.
- Els usuaris de client no hi arriben (403) i res surt al portal.

## Temps afegit de cop (v0.14.0)

- `POST /time-entries/batch` segueix les regles de l'entrada manual: per a un mateix cal ser persona (un agent rep
  `agent_not_allowed`); per a una altra persona calen el permís d'editar temps d'altri i un motiu, i cada sessió queda
  a l'auditoria (`time.create`, amb `batch: true` i el motiu). Una tasca que no es veu respon 404, també a la vista
  prèvia. Els usuaris de client reben 403.
- Per col·locar les files compten totes les sessions de la persona, també les de tasques que qui afegeix no veu, però
  només se'n fan servir les hores: mai el nom ni la tasca.
- **Inici de jornada:** el de la instal·lació només el canvia l'admin (`PATCH /settings`, amb sessió); el propi, només
  la persona (`PATCH /me/preferences`, `personOnly`: ni agents ni assistents OAuth).

## Calendari de planificació (v0.15.0)

- No hi ha cap ruta nova. Els venciments surten de `GET /tasks` (amb `dueFrom`) i les sessions de `GET /time-entries`,
  amb els permisos d'aquestes llistes: d'una altra persona només les tasques que qui mira veu, i l'àrea personal només
  al seu propietari.
- Crear des del calendari és `POST /projects/{id}/tasks` i `POST /planned-blocks`, amb les regles de sempre: qui pot
  crear tasques en aquell projecte i planificar per a aquella persona.
- L'avís de solapament abans de desar es calcula amb el que la pàgina ja té (blocs i ocupació de la persona); el
  servidor torna a avisar en desar.

## Moure un projecte d'àrea (v0.16.0)

Decisions: [qui pot](../product/plans/project-area/decisions/02-qui-pot-canviar-l-area-i-cap-a-on.md), [què passa](../product/plans/project-area/decisions/03-que-passa-amb-el-que-deixa-de-ser-visible.md).

- **Qui:** qui veu el projecte i és membre de l'àrea de destí (o el destí és obert a tot l'equip intern). L'admin no és
  especial: si no n'és membre, rep `403 area_not_member`. Un membre que no veu l'àrea rep `400 invalid_area`, com per a
  una àrea que no existeix. Mai a una àrea arxivada.
- **Àrea personal:** només la pròpia, en tots dos sentits. La d'una altra persona respon `invalid_area`.
- **Agents i assistents OAuth:** poden demanar el resum (`preview: true`) lliurement. Moure'l, també amb
  `PATCH /projects/{id}` i `areaId`, demana una proposta (`approval: 'publish'`). Qui l'aprova necessita «Publicació», i
  el servei li torna a comprovar la regla de les persones.
- **Qui perd l'accés:** qui el veia i a l'àrea de destí no el veuria (no n'és membre, ni és oberta, ni hi és
  participant; en passar a una àrea personal, els participants desapareixen).
  - Les seves tasques obertes es desassignen, els seus blocs futurs s'esborren (també dels calendaris connectats) i les
    automatitzacions que va crear es pausen (`project_not_visible`).
  - Les seves hores i els blocs passats es queden, amb «(sense accés)».
  - Si tenia tasques, rep l'avís `project_moved`, que només diu el nom del projecte, mai on ha anat.
- **Bloquegen:** un temporitzador en marxa de qui perd l'accés; cap a l'àrea personal, el portal obert, hores d'altres
  persones o despeses imputades (una despesa no arxivada o una recurrent activa: `has_expenses`, v0.27.0).
- **Resum:** només parla de persones i àrees que qui mou pot veure.
- **Auditoria:** `project.move` amb l'àrea d'origen i de destí i quantes coses s'han netejat, sense títols.

## Tancament del mes (v0.17.0)

Decisions: [tancar i reobrir](../product/plans/month-close/decisions/03-tancar-i-reobrir-el-periode.md), [facturat i exportació](../product/plans/month-close/decisions/04-facturat-i-exportacio.md), [la pantalla](../product/plans/month-close/decisions/05-la-pantalla-del-tancament.md).

- **Qui:** tot el tancament (veure'l, l'import del mes, tancar, exportar, «enviat», reobrir) demana el permís financer
  (`403 finance_forbidden` sense). Reobrir només ho pot fer una persona (`personOnly`), amb un motiu.
- **Agents i assistents OAuth:** llegeixen i demanen la vista prèvia (`preview: true`) lliurement; posar l'import del
  mes, tancar i marcar o desfer «enviat» demanen una proposta (`approval: 'finance'`).
- **Què veu cadascú:** un tancament agrupa tots els projectes d'empresa del client, la societat i la moneda. Si qui
  mira no en veu algun, el tancament mostra «hi ha N projectes que no veus» (`hidden_projects`) i no el pot tancar; mai
  en diu el nom. D'un tancament ja tancat, les línies d'un projecte que no veu porten l'import però cap text (ni el nom, ni el motiu, ni la descripció del cost), tampoc al CSV.
- **Qui no té permís financer:** veu les seves sessions d'un mes tancat amb el candau i «Període tancat», sense cap
  import; no les pot editar ni esborrar (`409 period_locked`).
- **Bloqueig:** mentre un mes és tancat, ningú (admin, agents i propostes aprovades inclosos) pot crear, editar, moure
  ni esborrar les sessions d'aquell mes dels projectes del grup, ni els seus costos, ni els preus per hora que el
  cobreixen, ni l'increment o el tipus de contracte, ni canviar el client, la societat o la moneda del projecte, ni
  portar-lo d'una àrea personal a una d'empresa o al revés. Un mes tancat cobreix els instants que cobria en tancar-lo:
  canviar després el fus horari de la instal·lació no hi treu ni hi posa cap sessió. Aturar un temporitzador mai falla.
- **Avisos:** sense imports; el de tancaments pendents només a persones amb permís financer.
- **Portal:** el client no en veu res.
- **Auditoria:** `month_close.close`, `.reopen` (amb el motiu i els totals), `.sent`, `.unsent`, `.fixed_amount` i
  `direct_cost.rebillable`.
- **Factura des del tancament (v0.26.0):** només la marca de comptabilitat (no cal «Imports»: els imports ja els va
  congelar qui va tancar). Amb una factura emesa viva, reobrir, desfer «enviat» i marcar-lo a mà responen
  `409 has_invoice`.

## Comptabilitat (v0.26.0)

Decisions: [permisos de comptabilitat](../product/plans/accounting/decisions/14-permisos-de-comptabilitat.md), [agents i IA](../product/plans/accounting/decisions/10-agents-i-ia.md).

- **La marca `canManageAccounting`** (`internal_memberships.can_manage_accounting`, a `/me`): tot el mòdul la demana al
  servidor (`requireAccounting`); sense, totes les rutes responen `403 accounting_forbidden`, també amb «Imports»
  (`canViewFinance`) o per a un admin a qui l'han treta. Els admins la tenen per defecte (també en promoure algú a
  admin); un **comptable** és un membre amb la marca, que l'admin dona a Persones o a la invitació. Els agents la reben
  agent per agent (`PATCH /agents/{id}`). Cada canvi queda a l'auditoria (`user.accounting_flag`).
- **Què veu el comptable:** factures, pressupostos, cobraments, catàleg i les societats (`GET /legal-entities`). Dels
  clients, el nom i les dades fiscals (`GET /accounting/clients`, sense dependre de les àrees); del projecte i del
  plantejat, només l'id i el nom. Cap ruta de comptabilitat retorna contingut de projectes, i la marca no obre cap àrea.
  Les línies d'una factura feta des d'un tancament porten el nom del projecte: la factura és per al client.
- **Configuració** (dades fiscals i plantilla de la societat, logotip, comptes bancaris, impostos, motius i sèries): un
  admin, persona, amb la marca (`adminOnly` + `personOnly`). A `PUT /legal-entities/{id}` (sessió d'admin), el nom, la
  moneda i l'estat continuen sent d'admin, però les dades fiscals, la plantilla i els impostos per defecte també demanen
  la marca (`403 accounting_forbidden`). La resta amb la marca la llegeix. El catàleg el gestiona qualsevol amb la marca, agents inclosos.
- **Un pressupost enviat no canvia de client** (`400 client_fixed`), i una factura feta des d'un pressupost o d'un
  tancament tampoc (`400 linked_invoice_fixed`): un enllaç compartit mai obre les dades d'un altre client.
- **Dades fiscals del client:** van amb el client (`PUT /clients/{id}`, qui ja podia editar clients); són internes i mai
  surten al portal.
- **Agents i assistents OAuth** (amb la marca): directes crear, editar i esborrar esborranys de factura i de pressupost,
  rectificatives en esborrany, catàleg, pla de fites, la factura des d'un pressupost, revocar enllaços, enllaços de
  pujada, «Proposa línies», el càlcul, les vistes prèvies (`preview: true` d'emetre) i les lectures. Emetre, enviar,
  acceptar o rebutjar un pressupost, crear i esborrar cobraments, crear enllaços signats i facturar un tancament
  responen `403 approval_required` i es proposen (classe `accounting`). La proposta la veu i l'aprova una persona amb la
  marca; amb només «Imports», 404. Guanyar un plantejat en acceptar un pressupost demana a més el permís d'imports.
  Quan s'aprova un enllaç proposat, la URL és al resultat de la proposta. Les eines MCP `Accounting` no surten a qui no
  té la marca.
- **Confirmacions de l'assistent** (`confirm: 'destructive'`): esborrar un esborrany de factura o de pressupost,
  esborrar un cobrament, revocar un enllaç signat i arxivar un article del catàleg.
- **Immutabilitat:** una factura emesa no s'edita ni s'esborra per ningú (`409 invoice_locked`), ni admin ni proposta
  aprovada; es corregeix amb una rectificativa.
- **Rutes públiques**, fora de `/api/v1` i sense sessió (el token és la credencial, només se'n desa el hash i es
  mostra un sol cop):
  - `/d/<token>`: el PDF d'una factura emesa o anul·lada, o de la revisió enviada d'un pressupost; caduca (1–30 dies) i
    es pot revocar. Desconegut, caducat o revocat → el mateix 404. `private, no-store`, `noindex`, `no-referrer`,
    `frame-ancestors 'none'`. 30 peticions/minut per IP.
  - `/u/<token>`: una pàgina sense cap script ni cap dada del plantejat per pujar-hi un fitxer, un sol cop, en 30
    minuts, amb la política de tipus de les pujades de client, 50 MB i antivirus (si està configurat i no respon, es
    rebutja). 20 peticions/minut per IP. L'auditoria (`upload_link.use`) atribueix la pujada a qui va crear l'enllaç.
- **Auditoria:** `invoice.create`, `.delete`, `.issue`, `.credit_note`, `.cancel`, `.send` (nombre d'adreces, mai les
  adreces), `.payment`, `.payment_delete`; `quote.create`, `.delete`, `.revise`, `.send`, `.accept`, `.reject`,
  `.billing_plan`; `share_link.create`, `.revoke`; `upload_link.create`, `.use`; `series.update`; `tax_rate.*`,
  `tax_exemption.*`, `catalog_item.*`, `bank_account.*`, `legal_entity.logo`, `legal_entity.fiscal` (quins camps, no els valors). Sense
  imports ni dades de client als logs.
- **Avisos:** `invoice_overdue`, a cada persona activa amb la marca, sense import al títol.
- **Portal:** el client no en veu res.

## Factures recurrents (v0.39.0)

- Lectura, alta en esborrany i previsualització requereixen `canManageAccounting`. Agent, OAuth i assistent
  proposen qualsevol acció sobre un contracte existent (`approval: accounting`). Només una persona amb la marca
  l’aprova. L’assistent demana confirmació destructiva en saltar una quota o finalitzar un contracte.
- L’autorització d’enviament queda vinculada al contracte i a l’adreça confirmada. El planificador comprova
  permisos, client i impost abans d’emetre. La desactivació o revocació retira l’autorització, també en pausa.
  Els canvis d’accés i les execucions concurrents se serialitzen. L’auditoria enllaça l’autor i la proposta.
- La safata de cada persona o agent actiu amb comptabilitat rep un avís dins els tres dies anteriors i avisos
  de generació, incidència i final. El titular només inclou la data. Retirar la marca amaga també els avisos
  existents i el recompte. Els agents consulten la safata per API, sense push ni correu. Cap dada al portal.

## Despeses (v0.27.0)

Spec: [accounting-expenses](../product/specs/accounting-expenses.md). Mateixa marca i mateixes regles que la resta de
Comptabilitat (secció anterior).

- **La marca, i res més:** totes les rutes de despeses, proveïdors, categories, retencions, recurrents, justificants,
  exportacions, `GET /accounting/projects` i `POST /accounting/expense-preview` passen per `requireAccounting`; sense la
  marca, `403 accounting_forbidden`, també amb «Imports» o per a un agent sense la marca.
- **Configuració** (només admin persona amb la marca: `adminOnly` + `personOnly` + `requireAccountingAdmin`): crear i
  editar tipus de retenció (`/legal-entities/{id}/withholding-types`, `/withholding-types/{id}`) i tancar o obrir el
  període (`PUT /legal-entities/{id}/expenses-period`, amb motiu). Llegir-los, qualsevol amb la marca, agents inclosos.
  La moneda d'una societat queda fixada quan té alguna despesa, recurrent, factura, pressupost o actiu, arxivats inclosos
  (`PUT /legal-entities/{id}`: `409 currency_in_use`).
  Categories i proveïdors els gestiona qualsevol amb la marca.
- **Agents i assistents OAuth** (amb la marca): tot directe, cap ruta de despeses porta `approval` (registrar o marcar
  pagada una despesa no mou diners; `payExpense` és a la llista `NOT_OUTWARD` de `tests/proposals.test.ts`). El que
  crea o confirma un agent o un assistent OAuth neix **per revisar** (`needs_review`); l'assistent intern actua com la
  persona i no. **Revisar** (`POST /expenses/{id}/review`) és `personOnly`: un agent rep `403 agent_not_allowed` i un
  assistent `403 assistant_not_allowed`.
- **Confirmacions de l'assistent** (`confirm: 'destructive'`): arxivar una despesa, desfer-ne el pagament, retirar un
  justificant, i arxivar (`active: false`) una categoria, un proveïdor o una recurrent. Arxivar un tipus de retenció no
  en porta perquè cap agent ni assistent el pot tocar.
- **Projectes:** el selector (`GET /accounting/projects`) i la despesa només donen l'id, el nom, el client, la moneda i
  l'estat; cap contingut del projecte, i mai d'àrees personals. Imputar una despesa a un projecte (i crear-ne el cost
  directe) només demana la marca, no «Imports» ni ser-ne membre, **excepte** en les àrees d'empresa només per a
  membres: aquests projectes només s'ofereixen i s'accepten a qui els veu (membre de l'àrea o participant, `projectVisible`;
  l'admin no és especial); a la resta, `400 invalid_project` (com un d'inexistent) i, si la despesa ja el té,
  `project: { id, name: null }`. Un projecte amb despeses no pot anar a una àrea personal (bloqueig `has_expenses` de
  `moveProject`); si una despesa arxivada o una recurrent inactiva en té un que hi ha anat, la despesa respon
  `project: null`, sense l'id, per a tothom (també el propietari), i restaurar-la respon `400 invalid_project`. Mantenir
  el cost d'un projecte que la despesa ja tenia no ho torna a mirar. Des del
  projecte, el cost que ve d'una despesa no es pot editar ni retirar (`409 managed_by_expense`), ni amb «Imports».
- **Justificants:** només es baixen per `GET /expense-files/{id}` (amb la marca); la ruta genèrica `/files/{id}` respon
  404. L'enllaç de pujada d'una despesa (`/u/<token>`) té les mateixes regles que el del plantejat (un fitxer, 30
  minuts, el mateix 404, 20 peticions/minut per IP, política estricta de tipus) i la pàgina no mostra res de la despesa.
- **Avisos** a cada persona activa amb la marca (no als agents), sense imports al títol (proveïdor, si no el concepte,
  si no la categoria): `expense_payable_overdue`, `expense_recurring_due` i `expense_to_confirm` (push per defecte) i
  `expense_recurring_failed` (sense push per defecte).
- **Auditoria:** `expense.create`, `.update` (noms de camps, no valors), `.confirm`, `.review`, `.pay`, `.unpay`,
  `.archive`, `.restore`, `.file_add`, `.file_detach` (id i origen, mai el nom del fitxer), `.direct_cost`;
  `expenses_period.update` (de, a, motiu); `supplier.*` (noms de camps, mai dades fiscals), `expense_category.*`,
  `withholding_type.*`, `recurring_expense.*` (també `.renew` i `.renew_failed`, sense actor). Cap import ni proveïdor
  als logs.
- **Portal:** el client no en veu res.

## Actius (v0.28.0)

Spec: [accounting-assets](../product/specs/accounting-assets.md). Mateixa marca i mateixes regles que la resta de
Comptabilitat.

- **La marca, i res més:** totes les rutes d'actius, categories d'actiu, revisions, baixes, fitxers d'actiu,
  exportacions d'actius i `POST /accounting/asset-preview` passen per `requireAccounting`; sense la marca,
  `403 accounting_forbidden`, també amb «Imports» o per a un agent sense la marca.
- **Configuració** (només admin persona amb la marca: `adminOnly` + `personOnly` + `requireAccountingAdmin`):
  `PUT /legal-entities/{id}/asset-settings` (prorrata i llindar). Llegir-la, qualsevol amb la marca, agents inclosos.
  Les categories d'actiu les gestiona qualsevol amb la marca, com les de despesa.
- **Agents i assistents OAuth** (amb la marca): tot directe, cap ruta d'actius porta `approval` (registrar, convertir
  una despesa, revisar, donar de baixa o desfer-la no mou diners; una factura de venda s'emet a part, amb la seva
  proposta). Un actiu d'un agent no queda «per revisar». La persona d'un actiu (`assignedUserId`) ha de ser una persona
  interna activa: un agent, desactivat o desconegut → `400 invalid_user`.
- **Confirmacions de l'assistent** (`confirm: 'destructive'`): donar de baixa un actiu, desfer la baixa, arxivar un
  actiu, retirar-ne un fitxer i arxivar (`active: false`) una categoria d'actiu.
- **Període tancat:** el de les despeses (`expenses_closed_until`, que només tanca un admin persona) també guarda
  l'amortització: crear, convertir una despesa datada dins el període, canviar un camp fiscal, arxivar, restaurar,
  revisar, donar de baixa o desfer-la i canviar la prorrata responen `409 period_closed` quan toquen un mes tancat. Cap
  permís, tampoc l'admin, se'l salta; cal obrir el període (auditat).
- **Projectes:** cap ruta d'actius en dona ni n'accepta; una despesa amb projecte no es converteix
  (`409 expense_has_project`) i una amb actius no n'agafa (`409 expense_has_assets`).
- **Fitxers:** només es baixen per `GET /asset-files/{id}` (amb la marca); la ruta genèrica `/files/{id}` respon 404, i
  un justificant de despesa no es baixa com a fitxer d'actiu ni a l'inrevés. Pujar-los és multipart (l'app o un token
  HTTP), no MCP. Retirar-ne un el desvincula, mai l'esborra.
- **Auditoria:** `asset.create` (inventari, societat, origen `manual` \| `expense`), `.update` (inventari i noms de
  camps), `.revise` (inventari, mes, noms de camps), `.dispose` (inventari, data, tipus i si hi ha factura; mai
  l'import), `.undispose`, `.archive`, `.restore`, `.file_add` i `.file_detach` (només l'id del fitxer, mai el nom);
  `asset_category.create|update|archive|restore`; `asset_settings.update` (la prorrata de/a i noms de camps, mai el
  llindar). Cap import ni nom de persona als logs.
- **Avisos:** cap.
- **Portal:** el client no en veu res.

## Tresoreria i inici (v0.29.0)

Spec: [accounting-treasury](../product/specs/accounting-treasury.md). Mateixa marca i mateixes regles que la resta de
Comptabilitat.

- **La marca, i res més:** `GET /accounting/dashboard`, les rutes de comptes (`/legal-entities/{id}/bank-accounts`,
  `/bank-accounts/{id}`, els seus moviments i l'exportació), `POST /legal-entities/{id}/treasury-movements`,
  `DELETE /treasury-movements/{id}`, `GET /invoices/register` i `GET /invoice-payments/register` passen per
  `requireAccounting`; sense la marca, `403 accounting_forbidden`, també amb «Imports» o per a un agent sense la marca.
  Les pàgines (`/accounting`, `/accounting/accounts/{id}`…) responen 404 i el menú no té el grup Comptabilitat.
- **Comptes** (crear i editar: tipus, saldo i data inicial, IBAN, moneda): un admin, persona, amb la marca
  (`requireAccountingAdmin` + `adminOnly` + `personOnly`), com abans els comptes bancaris; un agent rep
  `403 agent_not_allowed`. Llegir-los amb el saldo, qualsevol amb la marca, agents inclosos.
- **Moviments manuals** (transferència i ajust): qualsevol amb la marca, **agents inclosos, directes**, sense
  `approval`: anoten, no mouen diners (són a `NOT_OUTWARD` de `tests/proposals.test.ts` perquè el cos porta `amount`).
  `Idempotency-Key`. Esborrar-ne un porta `confirm: 'destructive'`: l'assistent intern el deixa pendent al fil; per MCP
  un agent l'esborra directament, com qualsevol ruta destructiva.
- **Inici i registres:** només lectura, calculats al servidor (cap regla al navegador); un token `read` n'hi ha prou.
- **Projectes:** cap ruta d'aquesta fase en dona ni n'accepta.
- **Auditoria:** `treasury_movement.create|delete` (societat, tipus, compte, compte de destí i data; mai l'import ni el
  concepte); `bank_account.create` (societat, tipus i noms de camps) i `bank_account.update` (noms de camps, també els
  nous; mai l'import ni l'IBAN).
- **Avisos:** cap.
- **Portal:** el client no en veu res.

## Nòmines i dividends (v0.41.0)

Spec: [payroll-dividends](../product/specs/payroll-dividends.md). Mateixa marca i mateixes regles que la resta de
Comptabilitat.

- **La marca, i res més:** les rutes d'empleats, socis, nòmines, dividends i els seus càlculs passen per
  `requireAccounting`; sense la marca, `403 accounting_forbidden`, també amb «Imports», per a un admin sense la marca o
  per a un agent sense la marca. La pàgina `/accounting/people` respon 404 i el menú no en té l'entrada.
- **Directes, també per als agents:** registrar, editar i pagar una nòmina o un dividend, i crear o editar un empleat
  o un soci, sense `approval`: anoten el que ja ha passat, com els moviments de tresoreria. `Idempotency-Key` per
  crear. Esborrar una nòmina o un dividend i arxivar un empleat o
  un soci porten `confirm: 'destructive'`.
- **Percentatges de CASS per defecte:** un admin, persona, amb la marca (`requireAccountingAdmin` + `adminOnly` +
  `personOnly`); un agent rep `403 agent_not_allowed` i l'eina MCP no s'ofereix. Llegir-los, qualsevol amb la marca.
- **Persona de l'equip:** el vincle d'un empleat o un soci (`userId`) només accepta una persona interna activa
  (`400 invalid_user`) i no dona cap accés.
- **Auditoria:** `employee.*`, `partner.*`, `payroll.*`, `distribution.*` i `payroll_settings.update` diuen qui, què i
  quan (camps canviats, mes, data, compte); **mai imports ni dades personals** (NIA, document, CASS, IBAN, NRT).
- **Avisos:** cap.
- **Portal:** el client no en veu res.

## Xat amb l'assistent (v0.21.0)

Decisions: [identitat i permisos](../product/plans/agent-chat/decisions/05-identitat-i-permisos-de-l-agent.md), [dades, cost i límits](../product/plans/agent-chat/decisions/07-dades-cost-i-limits.md).

- **Qui:** les persones de l'equip intern, quan l'admin l'ha activat. Mai els clients (403), mai els agents ni els
  assistents OAuth (`personOnly`); cap ruta de l'assistent és eina MCP.
- **Com qui actua:** cada torn fa servir un token intern de curta durada de la persona (`api_tokens.assistant_thread_id`),
  que mor amb el torn o amb el fil. L'actor porta `assistant` i es comporta com un assistent OAuth: no arriba a rutes
  `personOnly` (aprovar propostes, preferències), les rutes amb `approval` responen `approval_required` i la proposta torna
  a la mateixa persona, i compta als límits per token. L'auditoria diu `client: assistant` (o `assistant-codex`) i el fil.
- **Confirmar:** les accions pendents (destructives o propostes) només les decideix la persona propietària del fil, amb
  la sessió del navegador (`auth: session`): un token, i encara menys el del torn, rep 403. Per a una proposta cal la
  versió que mostra la targeta (`409 stale` si algú l'ha editada); una proposta ja decidida en un altre lloc retorna 409.
- **Esperen la persona** també: canviar la visibilitat d'una àrea, afegir membres a una àrea o un projecte i aturar
  repeticions (llista ràpida i objectius).
- **Nous `publish` (també per als agents):** canviar el títol, la descripció o restaurar un lliurable amb una versió
  publicada, editar una fita compartida amb el client i canviar el nom d'un projecte obert al portal.
- **Fils:** privats de la persona. Qualsevol altra, l'admin inclòs, rep 404; no surten a llistes, recomptes ni
  exportacions. Esborrar és real; l'auditoria només en guarda que s'ha esborrat.
- **Configuració i ús:** només l'admin, amb sessió. L'ús mostra torns, tokens i cost per persona i mes, mai el text.
- **Transcripcions (v0.22.0):** la transcripció només és al fil privat; la llista de canvis també. Els candidats per
  triar un client o projecte només surten d'entre els que la persona veu. Aplicar és de la persona propietària amb la
  seva sessió (cap token, cap assistent) i cada canvi passa per la seva ruta com ella (imports amb el permís financer).
- **El ChatGPT de cada persona (Codex):** només ella el connecta i el desconnecta, amb sessió; la credencial es desa
  xifrada i mai es mostra ni es comparteix.

## De l'oferta al projecte (v0.37.0)

Spec: [offer-to-project](../product/specs/offer-to-project.md).

- **Servei d'una oferta:** només una plantilla que la persona veu i no arxivada (si no, 404 o `409 template_archived`);
  la resposta en dona el nom només a qui veu la plantilla. Guanyar i preparar més tard funcionen per a qui veu el
  projecte encara que no vegi la plantilla.
- **Línies de pressupost de la plantilla:** només es llegeixen i es desen amb la marca de comptabilitat (`403
  accounting_forbidden`). **Cobraments:** l'equip intern que veu el projecte en veu l'etiqueta, el %, el moment, la fase
  i si s'ha rebut; l'estat, l'import, el pressupost i la factura només amb la marca. L'avís `payment_ready` només va a
  persones amb la marca que veuen el projecte. Res d'això surt al portal.
- **Guanyar:** igual que abans (`approval: 'finance'` per a agents si hi ha imports, també els del contracte del servei);
  `acceptQuote` demana la marca de comptabilitat (`403 accounting_forbidden`) i fa que guanyar sigui una proposta per a un
  agent que ha d'aprovar algú amb permís financer **i** marca de comptabilitat (`required: ['accounting', 'finance']`,
  `approvalAlso` al contracte). Una oferta amb servei amb imports també és proposta `finance` per a un agent.
  **Preparar, cadena i reprogramar:** qui veu el projecte (persones i agents, directe: no toca imports ni el
  client); reprogramar i preparar accepten `Idempotency-Key` i queden a l'auditoria (`project.prepare`,
  `task.reschedule`). Treure l'espera d'una tasca queda a l'auditoria (`task.payment_wait_lifted`).
- **Origen:** qui veu el projecte; els pressupostos només amb la marca de comptabilitat.

## Salut dels projectes (v0.30.0)

Decisions: [on es veu, qui ho veu i com avisa](../product/plans/project-health/decisions/04-on-es-veu-qui-ho-veu-i-com-avisa.md).

- **Qui la veu:** qui veu el projecte (persones i agents, també amb un token `read`); un projecte que no es veu ni surt
  ni compta a la cartera, i la ruta d'un projecte que no es veu respon 404. L'àrea personal d'una altra persona no hi
  surt mai, tampoc per a l'admin.
- **Economia:** `cost_incomplete` i el pressupost en import (`basis: "amount"`) només surten a qui té «Imports»; sense
  el permís són absents (no «ocults») i el nivell és el de la lectura d'equip. Cap resposta porta imports: el valor és
  un percentatge. Des de la v0.38.0 aquests senyals ja no surten i cap senyal depèn de l'economia: tothom rep la
  lectura d'equip; només la nota d'un reconeixement depèn del permís (vegeu Redisseny visual).
- **Lectura d'equip:** el que es desa, l'historial (`/health/changes`), l'avís, l'esdeveniment `project.health_worsened`,
  la insígnia de la llista, Avui i el resum setmanal fan servir la lectura sense economia, de manera que cap d'ells
  revela imports ni cost a qui no té el permís.
- **Reconèixer i retirar:** el responsable del projecte o un admin, només persones (`personOnly`: un agent rep
  `agent_not_allowed` i un assistent OAuth o el xat, `assistant_not_allowed`; un token personal sí que pot). Un membre
  que no és el responsable rep 403. Es comprova contra la lectura de qui reconeix (amb «Imports» es pot reconèixer
  `cost_incomplete`). Auditat amb el senyal, la data i l'id, mai el text del motiu.
- **Avís `project_health`:** només al responsable i només si encara veu el projecte; el títol és el nom del projecte i el
  nivell, mai imports.
- **Llindars:** `PATCH /settings` (només admin, amb sessió); l'auditoria en desa els valors nous.
- **Portal:** res de la salut surt a cap ruta del portal; els usuaris de client reben 403 a totes aquestes rutes.

## Redisseny visual (v0.38.0)

Spec: [visual-redesign](../product/specs/visual-redesign.md).

- **Seguiment** (`GET /projects/{id}/tracking`): qui veu el projecte (persones i agents interns, també amb un token
  `read`); un projecte que no veu respon 404. Sense «Imports», la resposta no porta cap import, preu, quota ni motiu
  (`money` és `null`, l'historial no té `agreedAmount`, `hourlyAmount` ni `reason`, i les revisions seguides amb les
  mateixes hores es pleguen en la més nova). Les hores per persona (noms i minuts) surten a qui veu el projecte, com
  abans a «Hores».
- **Canviar el pressupost** (`PUT /projects/{id}/budget`): només amb «Imports» (`403 finance_forbidden`), i només d'un
  projecte que veu; `approval: 'finance'`: un agent o un assistent OAuth rep `403 approval_required` i ho proposa.
  Auditat (`budget.update` o `budget.revise`, amb la revisió, el mode i les hores; sense imports, només si l'import o el preu han canviat).
- **Preus per hora** (`GET /hourly-prices`, `PUT /hourly-prices/company`, `PUT /clients/{id}/hourly-price`): només amb
  «Imports»; els dos `PUT` són `approval: 'finance'` i queden auditats (`hourly_price.set`, abans i després). El
  recompte de projectes oberts per client només compta els que qui mira veu. Crear un projecte amb `hourlyAmount`
  també demana «Imports» i, per a un agent, és una proposta (`approval: 'finance'`); heretar el preu en crear-lo no.
- **«Ho sé…»:** qui pot reconèixer no canvia (el responsable o un admin, només persones). La nota és opcional i només
  la retorna l'API a qui té «Imports»; la resta rep qui, fins quan i `hasNote`. L'auditoria continua sense la nota.
- **Línia de temps** (`GET /projects/timeline`) i **Equip** (`GET /tasks/team`): només projectes i tasques de projectes
  que qui mira veu (`projectVisible`): una àrea d'empresa només per a membres no hi surt per a qui no n'és membre, i
  l'àrea personal d'una altra persona mai, tampoc per a l'admin. Una persona només hi té fila si té feina oberta
  visible. Cap import; la salut de la línia de temps és la lectura d'equip desada.
- **Revisor:** ha de ser una persona o un agent interns (`400 invalid_user`); el canvi segueix els permisos d'editar la
  tasca.
- **Avui:** `upcoming` i `stepDays` són de la persona que mira (les seves tasques visibles i els seus propers passos).
- **Clients** (`GET /pipeline` amb `q` i `attention`, `GET /clients/{id}/overview`, `GET /clients/{id}/feed`,
  `POST /clients/{id}/feed/{eventId}/undo`): persones i agents interns (un usuari de client, `403`). Els projectes de la
  fitxa, el seu recompte i «Projecte per preparar» només inclouen els que qui mira veu (`projectVisible`); l'àrea
  personal d'una altra persona mai, tampoc per a l'admin. Imports de les ofertes i del pla de cobrament només amb
  «Imports»; la facturació (`billing`, `counts.overdueInvoices`) només amb la marca de comptabilitat. El seguiment no
  porta cap import. «Desfés» és directe per a un agent (no mou diners ni publica) i queda auditat amb `undoOf`.
- **Avisos:** marcar com a llegit amb ✓ o lliscant és la mateixa crida de sempre (`POST /me/notifications/read`), només
  per als avisos propis.
- **Qui hi ha darrere (v0.45.0):** l'equip veu el nom i el tipus (persona, agent, client) de qui ha causat un avís seu; res
  més d'aquell compte. Una regla d'automatització no surt a nom de qui la va crear. Al portal, `actor` no es retorna mai.
- **Portal:** res d'això surt al portal; els usuaris de client reben 403 a totes aquestes rutes.

## Avui (v0.31.0)

- `GET /today` és de cada persona i només porta el que ja veu: tasques visibles, blocs propis, les seves sessions,
  l'ocupació del seu calendari (sense títols), propostes que pot decidir i sol·licituds que pot veure. Cap import.
- `GET /planned-blocks/conflicts` diu els blocs que se solaparien només si qui pregunta els veu; els altres compten a
  `hasOverlap` sense dir res més. L'ocupació del calendari, sense títols.
- `POST /planned-blocks/{id}/remaining`: els mateixos permisos que moure el bloc; mai toca `time_entries` ni el
  temporitzador. Treure el que queda (`drop`) és destructiu per a l'assistent (ho deixa pendent al fil).
- `GET /today/team`: només l'admin (403 a la resta); hores, no tasques; l'àrea personal hi compta com a la vista de
  capacitat però mai s'hi detalla.
- Des de la v0.30.0, els projectes en risc d'Avui són només els que la persona porta i veu, de la lectura d'equip (mai
  economia).
- Res d'Avui surt al portal.

## Previsió de capacitat (v0.19.0)

Decisions: [la disponibilitat](../product/plans/capacity/decisions/02-la-disponibilitat.md), [la vista i els avisos](../product/plans/capacity/decisions/04-la-vista-i-els-avisos.md).

- **Llegir** la capacitat, les jornades, els festius i les absències: qualsevol usuari intern (persones i agents); els
  clients reben 403.
- **Detall d'una setmana:** només anomena les tasques que qui mira veu; la resta surt com «feina d'altres projectes»,
  amb les hores. L'àrea personal d'una altra persona hi compta però mai s'hi detalla.
- **Jornada de l'empresa i festius:** només l'admin. **Jornada i absències d'una persona:** ella mateixa o l'admin.
- **Nota d'una absència:** només la veu (i la canvia) la persona; l'admin tampoc, ni l'auditoria la guarda.
- **Avisos:** cadascú rep només els de les seves setmanes.
- **No és control de presència:** res compara la jornada amb les hores registrades ni fa informes d'absències.

## Bosses d'hores (v0.18.0)

Decisions: [què és una bossa](../product/plans/hour-bank/decisions/02-que-es-una-bossa.md), [consum, avisos i client](../product/plans/hour-bank/decisions/05-consum-avisos-i-client.md).

- **Configurar** (tipus de contracte, condicions, darrer mes): permís financer; els agents ho proposen
  (`approval: 'finance'`); auditat. Només en àrees d'empresa.
- **Veure el consum** (hores incloses, arrossegades, gastades, caducades, de més, que queden): qualsevol persona que
  veu el projecte, també al temporitzador. La quota i l'import de les hores de més, només amb permís financer.
- **Avisos** al 80 % i al 100 %: només al responsable del projecte, sense imports.
- **Mesos tancats:** ni les condicions, ni el darrer mes, ni el saldo arrossegat no canvien; els mesos es tanquen i es
  reobren en ordre.
- **Portal:** el client no en veu res.

## Avisos (v0.5.0)

- Cada persona només veu els seus avisos (API i MCP inclosos).
- Un avís només es crea si el destinatari pot veure el recurs (una tasca assignada a algú sense accés al projecte no l'avisa) i només guarda el nom del recurs, mai contingut com el text d'un comentari ni imports.
- Correu per tipus d'avís desactivable per cada persona; sense SMTP, només a la campaneta.

- Usuaris client (v0.6.0): safata pròpia al portal i correu desactivable per tipus (publicacions i respostes de l'equip). Cada públic només veu i configura els seus tipus d'avís. Una resposta de l'equip avisa qui va obrir la sol·licitud i els usuaris client que hi han escrit, si encara veuen el projecte.

## Usuaris de client (v0.3.0)

- Entren per invitació d'un sol ús creada des de la fitxa del client (permís «Publicació», amb sessió). La invitació fixa l'abast: tot el compte o projectes concrets del client, d'àrees d'empresa i visibles per a qui convida. v0.48.0: a la mateixa adreça només hi ha una invitació pendent (tornar a convidar anul·la l'anterior), i canviar l'abast d'algú no li treu els projectes que qui ho canvia no veu (treure-li l'accés a tot el client, sí); en passar de «tots els projectes» a una llista conserva els projectes d'ara que no veu (no els que es creïn després) i no se li'n diu res. Substituir o revocar una invitació de client atura el seu correu si encara no havia sortit, i el d'una invitació usada, revocada o caducada no s'envia mai.
- Només arriben a rutes del portal (`/api/v1/portal/*`) i a `/api/v1/me`. Qualsevol altra ruta respon 403, encara que en coneguin l'URL; les pàgines internes els porten a `/portal`. No poden crear tokens.
- Revocar l'accés conserva el compte i l'historial, tanca les sessions i impedeix entrar fins que se'ls torni a donar accés (auditat).

### Què veu el portal

Només projectes del seu compte amb el portal activat, d'àrees d'empresa i, si l'accés és restringit, concedits. De cada projecte: nom, objectiu i estat **publicats** (amb data) i les fites compartides (títol, data, fet). Res més: ni tasques, hores, imports, costos, notes, responsables, identificadors interns ni esborranys. Un projecte no concedit, desactivat o d'un altre client respon igual que un d'inexistent (404). Les actualitzacions arriben al portal només publicades (renderitzades i sanititzades al servidor); retirar-ne una l'elimina a la lectura següent, sense rastre ni comptadors. Dels lliurables, només el títol i les versions publicades (nota renderitzada, nom, mida i tipus del fitxer); el fitxer es descarrega per l'id de la versió publicada, mai per l'id del fitxer. Dels comentaris, només el fil «client» dels lliurables que veu; els comentaris interns no existeixen per al portal, i cap comentari pot canviar d'audiència (restricció de BD). Tot passa per `server/services/portal.ts` (una prova comprova que les rutes del portal no en fan servir cap altre).

Inici del client (v0.48.0): a més, el portal veu el **que li toca** (versions per aprovar i peticions sense respondre), els enllaços publicats (títol i adreça), les fites compartides amb la seva data i quina és l'actual, i la persona de contacte publicada: només el nom, mai l'id, i ningú si ha deixat de ser activa o de veure el projecte. El correu del contacte (o el d'ajuda de la instal·lació) només surt en un projecte acabat. Preparar contacte, fites i enllaços només demana veure el projecte; publicar-los o retirar-los, el permís de publicació.

Converses i fitxers del client (v0.48.0): `GET /portal/projects/{id}/conversations` només llista les sol·licituds del projecte i els fils «client» dels fitxers que encara es comparteixen; marcar-ne una com a llegida (`POST /portal/conversations/{type}/{id}/read`) només toca els avisos propis d'aquella conversa. La línia «qui ho veu» porta els noms de les altres persones del mateix compte que veuen el projecte, mai correus ni ids. Una sol·licitud pot continuar-ne una altra (`followsId`) només si és del mateix projecte; si no, 404. Una resposta de l'equip al fil «client» d'un fitxer avisa les persones client que el veuen (mai el text); els comentaris interns no avisen ni hi surten. «Baixa-ho tot» (`GET /portal/projects/{id}/files.zip`) porta només l'última versió publicada de cada lliurable no arxivat amb fitxer, amb les mateixes comprovacions que la resta del portal abans d'enviar res; en un projecte acabat es pot llegir i baixar, però no escriure (409 `project_closed`). Màxim 2 GiB (413 `zip_too_large`).

La pestanya Portal de l'equip (v0.48.0): `GET /projects/{id}/portal` diu què li toca a l'equip, què s'espera del client i què està fet, i només demana veure el projecte, com escriure esborranys i notes internes i «No cal resposta» (`POST /projects/{id}/portal/threads/{type}/{rid}/handled`, auditat com `portal.thread_handled`; persones i agents). Respondre al client, publicar, retirar, recordar, obrir i pausar demanen el permís «Publicació» (els agents ho proposen).

Primera obertura i pausa (v0.48.0): `POST /projects/{id}/portal/publications` amb `open: true` publica el que s'ha triat i obre el portal en una sola transacció, o no fa res. En pausa el client rep el mateix 404 a tot el projecte i cap avís ni correu; l'equip pot preparar, publicar i respondre, i tot queda pendent d'entregar. Recuperar un fitxer arxivat entrega en el mateix moment la resposta que esperava al seu fil. `GET /clients/{id}/portal` (la pestanya «Portal» del client) només porta projectes d'àrees d'empresa que qui ho demana veu, amb l'estat, els torns i els noms (mai correus) de qui hi entra; els correus i la gestió d'accessos són de qui té «Publicació».

La previsualització (`GET /projects/{id}/portal/preview?view=live|draft`) fa servir les mateixes projeccions que les rutes del portal, amb els mateixos camps: `live` és el que veu ara una persona del client i no porta mai cap esborrany; `draft` hi aplica els canvis preparats sense escriure res. La llegeix qui veu el projecte, agents inclosos (400 `portal_not_allowed` sense client o fora d'una àrea d'empresa). No marca res com a llegit, no decideix res, no diu si el client ha llegit res i no anomena ningú que no pugui entrar. A la pantalla són les pàgines del client dins d'un marc del mateix origen (`?preview=live|draft`, només per a l'equip; `X-Frame-Options: SAMEORIGIN` només en aquestes adreces), on els clics que actuen queden bloquejats i els fitxers es llegeixen per la ruta de l'equip.

Quan les coses canvien sota el portal (v0.48.0):

- **El client d'un projecte queda fix** des que el portal s'ha obert o hi ha res del client (sol·licituds, fitxers, respostes, comentaris, decisions o publicacions), també en pausa: canviar-lo o treure'l és `409 portal_in_use`, sense excepcions. Per a un altre client es crea un projecte nou.
- **Cada escriptura del client es torna a comprovar en desar-se** (accés, portal, projecte acabat, compte, darrera versió, sol·licitud oberta), fent torn sobre la fila del projecte amb publicar. Això val també per a un fitxer que ha trigat a pujar.
- **Allò retirat pel client queda retirat:** l'equip no el pot tornar a ensenyar ni marcar com a revisat (`409 file_withdrawn`). Allò que l'equip ja ha mirat continua mirat encara que s'arxivi.
- **S'envia el que es veu:** enviar una resposta pot dir quins fitxers hi ha en pantalla (`fileIds`) o, d'un text, la `revision` que ha tornat en desar-lo; si no coincideixen, o la resposta ja s'havia enviat i retirat, `409 answer_changed`. Sense cap dels dos s'envia el que hi ha desat.
- **Avisos i correus** de client segueixen l'accés d'ara: qui ja no veu el projecte, o té el portal en pausa, no els veu ni els rep. Els avisos del portal no porten cap clau interna.
- **Un missatge sense títol** surt de la conversa com «Un dubte», «Un canvi» o «Una incidència» (avisos, correus, push, events i webhooks), mai amb les primeres paraules.
- Un fitxer rebutjat per la quota no diu quant ocupen els altres.

Decisions sobre versions (v0.6.0): qualsevol usuari client que veu el projecte pot aprovar o demanar canvis de la **darrera versió publicada** d'un lliurable; queda registrat qui i quan, i no és una signatura. Demanar canvis demana un comentari, que va al fil «client». L'equip i els agents veuen l'estat i l'historial, però no poden decidir en nom del client. Els projectes acabats (`completed` o `archived`) es poden consultar però no admeten cap escriptura del client (409 `project_closed`).

Sol·licituds del client (v0.6.0): cada sol·licitud pertany a un projecte; la veuen tots els usuaris client que veuen aquell projecte al portal, i a dins, qui veu el projecte. El client veu el seu fil «client», l'estat i el motiu de tancament; mai el fil intern ni les tasques enllaçades. Respondre al client, canviar l'estat i registrar una sol·licitud en nom del client demanen el permís «Publicació»; el fil intern i les tasques enllaçades, només veure el projecte. Una sol·licitud resolta o descartada no admet respostes del client (409 `request_closed`), i l'equip la pot reobrir.

Fitxers (v0.6.0): ningú pot pujar Office amb macros; els fitxers que pugen els clients segueixen una llista més estricta (sense ZIP genèric ni HTML com a text) i compten per a la quota del seu compte. Només l'admin canvia la quota general (Configuració) o la d'un client. Amb antivirus configurat, totes les pujades s'analitzen abans de desar-se.

Documents del client (v0.6.0): un usuari client puja fitxers a un projecte que veu (no acabat) o a una sol·licitud oberta; els veuen tots els usuaris del compte que veuen el projecte, i només el qui l'ha pujat el pot retirar (s'arxiva). A dins, qui veu el projecte els baixa, els revisa, els enllaça a tasques o els arxiva; arxivar-los els treu del portal però es conserven. El portal mai mostra qui els ha revisat ni les tasques enllaçades.

Correus al client (v0.5.0, només amb SMTP): quan es publica una actualització o una versió d'un lliurable, reben un avís les persones client amb accés actiu que veuen aquell projecte al portal (mateixa regla que el portal: compte, portal activat, àrea d'empresa, concessió). El correu només porta el nom del projecte, el títol publicat i l'enllaç al portal; mai el cos, la nota ni cap esborrany. El text de condicions d'ús i privacitat (`/legal`) és públic i el configura només l'admin.

## Feed de calendari

La URL del feed és una credencial de lectura que només veu els blocs propis entre −14 i +60 dies. Es pot regenerar (invalida l'anterior) i revocar. Un token desconegut, revocat o d'una persona desactivada respon igual (404).

## L'arbre de la feina (v0.42.0, v0.44.0)

Spec: [work-tree](../product/specs/work-tree.md).

- **Les hores, només la persona:** `GET /api/v1/me/tree` i `tree` a `GET /today` són sempre de qui pregunta. Ningú, ni
  l'admin, veu les hores totals d'una altra persona per aquí.
- **L'equip veu l'espècie i el nivell** (v0.44.0) de qui ho té activat (`shareWorkTree`, per defecte sí): `GET
  /api/v1/team/trees` i `tree` a `GET /tasks/team`. Mai les hores, el creixement exacte ni les d'avui; el bosc diu l'ordre
  per hores, no quantes. Amb la preferència apagada, la persona no surt al bosc i la seva fila no porta arbre, tampoc per
  a l'admin ni per a ella mateixa.
- Un assistent connectat per la persona (OAuth) el llegeix com ella; un agent d'empresa rep `403 agent_not_allowed` (i
  `tree: null` a `GET /today` i a `GET /tasks/team`); un usuari de client, `403 forbidden`.
- Les hores de l'àrea personal no hi compten: el total no en revela res.
- Amagar-lo a Avui (`showWorkTree`) o a l'equip (`shareWorkTree`) i l'espècie (`treeSpecies`) són preferències pròpies (`PATCH /me/preferences`, només persones).

## Coses ben fetes (v0.49.0)

Spec: [well-done](../product/specs/well-done.md).

| Qui | Què en llegeix |
|---|---|
| Qui l'escriu | Les que envia a algú, sempre; les de projecte sense destinatari, mentre vegi el projecte. Sap si ja l'han agafada (ja no la pot editar), i mai si després l'han descartada |
| Qui la rep | La seva, encara que deixi de veure el projecte (llavors, sense el nom del projecte) |
| La resta de l'equip, admin inclòs | Les de projecte, si ara mateix veu el projecte. Les enviades a algú, només penjades, si aquella persona comparteix l'arbre i, si porten projecte, si el veu. Amagar l'arbre també les treu de la fitxa del projecte |
| Agents d'empresa i clients | Cap (`403`) |

- Una carta que no es pot llegir respon `404`, també a l'admin. Pendents i guardades no surten en cap llista ni recompte, i una de
  descartada tampoc la troba qui la va descartar.
- L'avís només diu qui l'envia: ni el text ni el projecte, perquè l'avís es queda si es deixa de veure el projecte.
- Els assistents connectats per la persona llegeixen i escriuen cartes com ella. Les notes privades, mai.
- L'auditoria diu qui crea, penja, despenja o retira una carta, sense el text. No diu qui en guarda o en descarta cap.

**Notes privades.** El servidor en rep i en desa només el text xifrat i la clau tancada (`auth: 'session'`, `personOnly`).
No surten a exportacions, auditoria ni avisos. L'admin pot saber que un compte en té mirant la base de dades, però no què
diuen. Posar una contrasenya nova a algú tampoc no les obre: cal el codi de recuperació o la contrasenya antiga.

**Què no protegeixen:** la contrasenya passa pel servidor en entrar. Qui controlés del tot el servidor podria canviar
l'aplicació per capturar-la. I una contrasenya fluixa es pot provar d'endevinar sobre una còpia de la base de dades
(600.000 iteracions de PBKDF2-SHA-256 ho encareixen, no ho impedeixen).

## Límit honest

Qui opera el servidor (base de dades, còpies, variables) té accés tècnic a tot. La privacitat de l'àrea personal és una garantia de l'aplicació, no davant de l'operador. L'auditoria (`audit_events`) és traçabilitat de l'aplicació, no un registre legalment inalterable.
