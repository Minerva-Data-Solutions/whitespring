# Especificació del producte

Què fa Whitespring avui (v0.9.0). Descriu comportament vigent i provat; el detall de cada àrea és a l'spec enllaçada, les decisions a [decisions.md](decisions.md), els permisos a [permissions.md](permissions.md), l'esquema a [data-model.md](data-model.md) i les proves a [verification.md](verification.md). El que encara no existeix és a [roadmap.md](roadmap.md).

## Què és

Aplicació d'operacions oberta (Apache-2.0) per a empreses de serveis: clients, projectes, tasques, planificació setmanal, temporitzador, hores vs pressupost, economia operativa i portal de client. **Una instal·lació per empresa** (no és SaaS multiempresa), autoallotjada amb Docker Compose (primer desplegament: Dokploy). Nom, marca, logotip i colors es configuren sense tocar codi.

Tot el que fa la interfície es pot fer per API (`/api/v1`, OpenAPI a `/api/docs`) i per agents (MCP a `/mcp`). La UI és un client més.

## Qui l'usa

| Qui | Com entra | Què veu |
|---|---|---|
| **Administrador** | invitació; el primer, amb un enllaç d'un sol ús (`whitespring-bootstrap`) | configuració, persones, agents, àrees d'empresa (noms i membres, no el contingut si no n'és membre), auditoria |
| **Membre de l'equip** | invitació (correu o enllaç copiat) | els projectes de les seves àrees; economia, publicar i editar temps aliè només amb permís explícit |
| **Usuari de client** | invitació lligada a un compte de client | només el portal: els projectes concedits i el que s'hi ha publicat |
| **Agent** | token `ws_…` (o OAuth per a l'MCP) | el mateix que una persona membre amb els seus permisos; el que surt cap al client o toca imports ho proposa |

L'àrea personal de cada persona és invisible per a tothom més ella, admin inclòs.

Comptabilitat (v0.26.0) demana una marca pròpia, «Comptabilitat»: els admins la tenen per defecte; un **comptable** és un
membre de l'equip amb aquesta marca (veu factures, pressupostos, despeses i proveïdors (v0.27.0), actius (v0.28.0), l'inici i els comptes (v0.29.0) i clients amb les seves
dades fiscals, no el contingut dels projectes). El permís d'imports no hi dona accés.

## Àrees funcionals

### Instal·lació i accés
- Instal·lació amb `docker compose up -d --wait`, servei `migrate` one-shot, `/health` i `/ready`. Cap credencial predefinida ni registre públic.
- Invitacions d'un sol ús amb caducitat; restabliment de contrasenya per correu (si hi ha SMTP) o per enllaç que genera l'admin.
- Configuració, en dos grups de seccions amb adreça pròpia (`/settings?tab=…`): «El meu compte» (Avisos, Calendari, Accés per API) i «Empresa» (General, Àrees, Persones, Entitats de facturació, Preus per hora —v0.38.0, amb economia—, Tarifes, Agents, Importació, Integracions; segons el rol). General: empresa, marca, logotip, color primari (el text sobre el color es tria per contrast), moneda, zona horària, límits i text legal (`/legal`).
  Al peu, la versió que corre la instal·lació («Whitespring v0.31.1», v0.31.1; també `appVersion` a `GET /api/v1/settings`).
- Menú: mostra què espera resposta (sol·licituds noves, propostes per decidir, converses sense llegir; `GET /api/v1/me/attention`), es pot reduir a un rail d'icones i, al mòbil, és una barra de pestanyes amb un calaix.
- **Adreça de la instal·lació i web del producte (v0.28.1):** `LANDING=off` fa que `/` obri l'app («Avui», o l'inici de sessió). Les adreces de `LANDING_HOSTS` són el web del producte: a `/` hi ha la landing de Whitespring (sense entrar ni instal·lar res; el codi i la guia d'instal·lació) i qualsevol altre camí es redirigeix a `APP_URL` amb el mateix camí, perquè els enllaços ja enviats (portal, PDF, pujades, calendaris, `/mcp`) continuïn funcionant. La landing (v0.43.0) explica un dia de feina d'un estudi, de les 08:40 a les 19:00, amb captures reals de l'app amb dades de mostra (clar i fosc, retalls per al mòbil, un vídeo curt sense so que no es reprodueix amb «moviment reduït»), l'arbre de la feina a la portada (es gira i creix amb una barra d'hores), totes les funcions, les últimes versions i la instal·lació; en català a `/` i en anglès a `/en` (amb `LANDING=off`, totes dues obren l'app). Mapa: [landing-dia](../product/plans/landing-dia/map.md).
- Spec: [nucli-intern](../product/specs/nucli-intern.md).

### Clients, projectes i tasques
- Clients amb contactes; projectes en una àrea, amb client i societat opcionals, estat, responsable, dates i moneda; fites; enllaços externs (Notion, Akaunting…).
- Projectes de **preu tancat** (import acordat i hores pressupostades, opcionals), **per hores** (preu per hora per períodes, increment de facturació 1/6/15/30 min) o **bossa d'hores** (v0.18.0: hores incloses cada mes per una quota fixa; vegeu Economia).
- Tasques amb llista i tauler, estats (`pending`…`cancelled`), prioritat, responsable, estimació, venciment, subtasques; «enganxa una llista»; importador CSV idempotent.
- **Revisor de la tasca (v0.38.0):** camp opcional `reviewerId` (una persona o un agent interns) a crear, editar i a les
  respostes; a la fitxa, «Revisor» dins de «Més». Un revisor que no és intern respon `400 invalid_user`. Mentre la tasca
  és «En revisió», surt a la fila del revisor a Tasques › Equip.
- **Fitxa de projecte en seccions (v0.24.0):** Tasques (Llista i Tauler, amb cerca i filtre de persona compartits; la
  Llista té també filtre d'estat), Fites, Portal (des de la v0.48.0 una sola pestanya;
  abans Client: Actualitzacions, Lliurables, Sol·licituds, Documents del client i Portal), Seguiment (des de la v0.38.0 una sola pestanya; abans Hores, Economia, Pressupost i contracte),
  Automatitzacions i Configuració. Al mòbil, un selector
  «Secció». La vista va a l'adreça (`?tab=`) i enrere la restaura. Un formulari amb canvis sense desar avisa abans de
  canviar de vista o de sortir. La llista de Projectes mostra el responsable i el seguiment (hores sobre pressupost,
  tasques obertes i bloquejades), calculats pel servidor. Al resum econòmic (des de la v0.38.0 a Configuració ›
  «Contracte i economia»), amb cost incomplet, els titulars diuen «Cost incomplet» i «Marge no determinat», i «Revisa
  les sessions» obre les sessions sense valorar a Seguiment.
  Revisió d'UI de desembre del 2026: els filtres de les tasques del projecte van a l'adreça (`status` = `open` per
  defecte, `all` o un estat; `person`; `q`), i «N bloquejades» del resum obre `?tab=tasks&status=blocked` amb el focus a
  la primera fila. Llista/Tauler, l'entrada ràpida i la cerca comparteixen una fila (al mòbil, l'entrada ràpida darrere
  «Nova tasca»). A cada fila: prioritat alta/urgent amb paraula, hores registrades / estimació i subtasques fetes (del
  servidor: `loggedMinutes` i `subtasks` a `GET /tasks`), cada subtasca sota la seva mare (o «↳ mare» si la mare no hi
  és), i el venciment dit en paraules («Demà», «dv., 4 de des.») que esdevé un camp de data en activar-lo (clic, Intro,
  F2; Esc cancel·la).
  Ronda 3: la capçalera del projecte porta, al costat de l'estat, la insígnia de salut de qui mira (la mateixa que la
  llista de Projectes: `healthLevel` i el motiu principal `healthSignal`, el primer senyal que compta amb el greu primer,
  a `GET /projects/{id}` amb `health=true`), enllaçada al Resum (des de la v0.38.0 la capçalera només hi porta «Va bé»
  o «No avaluable»; «Avís» i «En risc» van a la franja de risc de sota, vegeu Salut dels projectes). La llista té «Selecciona / Acaba» al costat de «Filtres» (una casella per
  fila, en l'ordre de la llista, mares i filles); les hores per sobre de l'estimació es marquen com al tauler (icona i
  «per sobre», `overEstimate`); una data vençuda avisa un sol cop (icona i data; «Vençuda» al nom accessible i al títol).
  Al mòbil, el resum és «64 h de 120 h · 53 %» amb la barra, i una segona línia amb obertes, bloquejades i el detall; cada
  fila de la llista ocupa tres línies (títol amb iniciar i planificar; prioritat, hores i subtasques; estat, persona i
  venciment).
- **Seguiment del projecte (v0.38.0):** una sola pestanya «Seguiment» substitueix «Hores», «Economia» i «Pressupost i
  contracte»; les adreces velles (`?tab=summary|finance|budget|hours|economics|contract`) hi porten. Tot surt de
  `GET /projects/{id}/tracking` (la bossa d'hores i les sessions, dels seus endpoints de sempre):
  - **Comptador:** hores fetes (sessions tancades + les que corren ara, «+ N en marxa») de les pressupostades, amb el
    percentatge i una barra ratllada amb la marca de l'avís (80 %) i el límit; sense pressupost d'hores, «Sense
    pressupost d'hores». Les hores no són avanç.
  - **Acumulat setmanal:** gràfic SVG propi (setmanes ISO, les 26 darreres com a molt) amb l'avís, el pressupost,
    «Avui» i l'entrega, i «Mostra les dades» com a taula. Després, qui hi ha posat hores (i qui en té en marxa).
  - **Pressupost i historial:** hores (o límit intern d'hores), i amb economia el preu, l'import (per hores, sempre hores × preu del
    projecte avui) i el fet fins ara (les sessions facturables valorades amb el preu del seu dia; les hores sense preu
    es diuen a part). Si el preu de l'empresa o del client ha canviat des que
    el projecte el va heretar, una línia ho diu («L'empresa ara és 50 €/h; aquest projecte segueix a 48 €/h»). Les
    revisions amb data i autor; imports i motius només amb economia (sense, les revisions seguides amb les mateixes hores
    es pleguen en la més nova).
  - **«Canvia el pressupost» / «Posa pressupost»** (només amb economia; no per a bosses d'hores, que es configuren a
    Configuració): Per hores | Preu tancat (canviar-ho canvia el tipus de contracte); hores amb coma o punt («2.400» es
    rebutja); preu («Mantén X», «Aplica Y de l'empresa / del client», «Un altre») i l'import calculat (hores × preu);
    o import tancat i límit intern. Sense cap sessió es corregeix el pressupost vigent; amb sessions es desa com a
    «Revisió N» amb motiu obligatori. El mateix pressupost no desa res. El que s'ha escrit queda protegit per la
    pregunta de descartar de la pàgina, i si algú ha canviat el projecte mentrestant (`409 stale`), el Seguiment es
    torna a llegir i es manté el que s'havia escrit.
  - **Bossa d'hores:** el consum del mes (`GET /projects/{id}/hour-bank`) i les sessions, també en aquesta pestanya.
  - **Configuració › «Contracte i economia»** (només amb economia): arrodoniment i preus per període, condicions de la
    bossa d'hores, costos directes i el resum econòmic del projecte (cost intern i marge). La targeta de pressupost
    d'abans i el camp i la previsió del que queda per estimar ja no són a la UI (`estimatedRemainingMinutes` continua a
    l'API).
  - Spec: [visual-redesign](../product/specs/visual-redesign.md).
- **Projectes › Línia de temps (v0.38.0):** «Línia de temps | Llista» a Projectes (la línia de temps per defecte, la
  tria es recorda al navegador), de `GET /projects/timeline`. Grups «En marxa» → «En espera» → «Esborranys» (aquest,
  plegat per defecte; què hi ha plegat es recorda). Finestra de 5 mesos amb ‹ Avui ›; cada projecte és una barra de
  l'inici a l'entrega amb l'avenç a dins (tasques fetes / no cancel·lades, mai hores; sense tasques, sense percentatge),
  el retard («Vençut fa N dies», només amb feina oberta), les bloquejades i la salut d'equip desada; els en espera i els
  endarrerits tenen un estil propi i tot es diu també en paraules. Cada fila es desplega amb les seves tasques obertes;
  cada nom és un enllaç.
- **Moure un projecte d'àrea (v0.16.0):** a «Configuració», la targeta «Àrea» té «Mou a una altra àrea…».
  - Abans de confirmar, un resum del servidor diu qui el deixarà de veure (i què se li netejarà), qui el veurà de nou i,
    si no es pot moure, per què.
  - En moure'l: les tasques obertes de qui perd l'accés es desassignen, els seus blocs futurs s'esborren, les seves
    regles es pausen i rep un avís; les hores no es toquen.
  - Ho impedeixen un temporitzador en marxa de qui perd l'accés i, cap a l'àrea personal pròpia, el portal obert o
    hores d'altres persones.
  - Spec: [project-area](../product/specs/project-area.md).
- Specs: [nucli-intern](../product/specs/nucli-intern.md), [us-diari](../product/specs/us-diari.md).

### Plantilles de projecte (v0.23.0)
- Projectes → **Plantilles**: estructures per començar projectes semblants. Una plantilla guarda fites i tasques (amb
  subtasques), amb els dies comptats des de l'inici, **rols** en lloc de persones («Disseny»), el contracte i el
  pressupost (imports només amb permís financer) i les automatitzacions del projecte, que es creen en pausa.
- **Desa com a plantilla** (pestanya «Edita» d'un projecte): tries què s'hi inclou i el rol de cada persona. Mai s'hi
  copien hores, comentaris, fitxers, portal, membres ni el client. Les accions de regla cap a algú sense rol s'ometen
  i es diu.
- **Crear des d'una plantilla** (formulari de nou projecte): data d'inici, persona per rol i **vista prèvia** amb les
  dates calculades. Una data que cau en festiu o en un dia sense jornada d'empresa passa al dia laborable següent.
  Sense data d'inici, el projecte no té dates. Es crea tot d'un cop; el projecte recorda de quina plantilla ve, però
  editar la plantilla després no el canvia.
- **Guanyar un plantejat** amb plantilla: el nom, el client, la moneda i el pressupost surten del plantejat;
  l'estructura, el contracte i les automatitzacions, de la plantilla. Una plantilla en una altra moneda no hi porta
  preus (cap conversió).
- Privades fins que es comparteixen amb tot l'equip intern; les gestiona qui les crea o l'administració. S'arxiven,
  mai s'esborren. Spec: [project-templates](../product/specs/project-templates.md).

### De l'oferta al projecte: plantilles de servei (v0.37.0)
- **Servei = plantilla.** Una plantilla de servei afegeix a la de la v0.23.0: **fases** (les fites de la plantilla) amb
  un to de color (`sky`, `sage`, `sand`, `rose`, `lilac`, `teal`; sempre amb el nom), tasques **«després de»** una altra
  amb un marge en dies laborables des del venciment de l'anterior (fix, rang mínim–màxim o **obert** = «per programar»),
  tasques **en paral·lel** (els seus blocs no fan conflicte a Avui), un **pla de cobrament** en % que suma 100 (en
  guanyar, en acabar una fase, en acabar el projecte o en una data) amb l'espera opcional d'una tasca, i **línies de
  pressupost** (només amb la marca de comptabilitat). «Afegeix l'exemple: Formació» crea una plantilla privada d'exemple.
- **Oferta** (abans «Projecte plantejat»; l'API es diu igual): tria el servei amb targetes que en mostren les fases i el
  pla. El pipeline filtra per servei. «Crea un pressupost» d'una oferta amb servei omple les línies i el pla de
  facturació.
- **Guanyar** una oferta amb servei demana la **data d'arrencada**. «Prepara el projecte» obre la cadena vertical
  (fases, marges, per programar, cobraments) per retocar-la abans de crear-lo: es crea tot d'un cop i, amb data, actiu.
  «Guanya i prepara més tard» crea el projecte en esborrany amb les fases i els cobraments; «Prepara el projecte» queda
  pendent al projecte i, 14 dies abans de l'inici, a «Necessita atenció» del responsable. Si hi ha un pressupost enviat
  i tens la marca, «Marca el pressupost … com a acceptat» és una casella desmarcada. La vista prèvia passa per l'oferta,
  així que la pot fer qui guanya encara que no vegi la plantilla del servei. Acceptar un pressupost des de
  Comptabilitat marcant «guanya l'oferta» també demana la data d'arrencada si l'oferta té servei.
- **Al projecte:** bloc «Origen» (oferta, client, servei i, amb la marca, pressupostos) al Resum; vista «Cadena» (Fites
  → Cadena) amb «Ara toca», per programar, avisos de les dates fetes a mà, «Canvia la data» i «Reprograma les N
  següents» sempre amb vista prèvia abans → després (si algú canvia la cadena entremig, no s'aplica i es mostra el
  canvi nou); «Cobraments». Les tasques poden tenir predecessora, marge,
  paral·lel i espera d'un cobrament (avisa, mai bloqueja; treure l'espera queda a l'auditoria).
- **Cobraments:** «en guanyar» neix a punt per facturar; quan una fase queda sense tasques ni subtasques obertes (amb almenys una feta)
  els seus «en acabar la fase» passen a punt, i el mateix amb «en acabar el projecte». Passar a punt avisa qui té la
  marca de comptabilitat (`payment_ready`, sense push per defecte). L'equip veu etiqueta, %, moment i si s'ha rebut;
  comptabilitat, l'estat, l'import de la fita del pressupost i la factura.
- Spec: [offer-to-project](../product/specs/offer-to-project.md).

### Clients i pipeline (v0.10.0)
- **Kanban:** Clients mostra tots els clients en sis etapes que descriuen la relació (Potencial, En conversa, Proposta enviada, Client actiu, En pausa, Perdut), o en llista. Es mouen arrossegant, amb el menú «Mou…» de cada targeta (teclat), des de la llista o des de la fitxa; Perdut demana motiu; cada moviment queda a l'auditoria. Només guanyar un projecte plantejat mou un client sol (a Client actiu). Filtres «només els meus» i «mostra els inactius»; CSV.
- **Fitxa comercial:** responsable comercial (una persona), origen, web i «Seguiment»: reunions, trucades, notes i correus enganxats (Markdown), amb assistents de l'equip i del client, barrejats amb els canvis d'etapa. Només l'autor o l'admin edita o arxiva; res s'esborra.
- **Propers passos:** què, qui (per defecte el responsable comercial) i quan, amb hora opcional; avís el dia (08:00 o a l'hora) i «endarrerit» l'endemà, a l'app i per correu. A Avui, a la targeta del kanban («Endarrerit», «Sense proper pas») i a la vista «Propers passos» de l'equip. Fet amb nota (que va al seguiment) i el següent pas; cancel·lar amb motiu; convertir en tasca.
- **Projectes plantejats:** Idea, Enviada, Guanyada, Perduda (amb motiu), amb hores, data prevista i, amb permís d'imports, import estimat. Guanyar-ne un crea el projecte en esborrany amb l'import i les hores com a pressupost inicial. Amb permís d'imports, el kanban suma el valor obert per moneda, amb «N sense import» a part.
- **Agents i automatitzacions:** els agents hi treballen directament excepte en imports (proposta `finance`); grup MCP `Pipeline` (no per defecte); cinc esdeveniments nous per a regles d'instal·lació i el destinatari «Responsable comercial del client».
- Res de la zona comercial surt al portal ni a cap usuari de client.
- Spec: [clients-pipeline](../product/specs/clients-pipeline.md).

### Clients redissenyats (v0.38.0)
- **Tres vistes** a Clients (`?view=kanban|list|steps`, es recorda): **Kanban**, **Llista** i **Propers passos**, amb
  cerca, «Tots / Els meus», «Endarrerits N», «Sense proper pas N» (comptadors del servidor, després de la cerca, el
  responsable i el servei), filtre de servei i «Més» (inactius, CSV).
- **Kanban:** cada targeta diu el proper pas: si és vençut o d'avui és un botó que el completa allà mateix; si no n'hi ha
  i l'etapa n'espera un, «Planifica'n un»; un client perdut diu el motiu. «Projecte per preparar» quan una oferta
  guanyada té el projecte per preparar. Peu amb el responsable, els dies a l'etapa i les ofertes obertes. Capçalera de
  columna amb el nombre de clients i d'ofertes obertes i, amb «Imports», el valor obert per moneda. «Perdut» plegat a
  l'escriptori. A menys de 768 px, una etapa cada cop amb el paginador «‹ Potencial 3 · 1 de 6 ›». Arrossegar només amb
  ratolí; «Mou a» (menú) és l'alternativa de teclat i tàctil.
- **Llista:** taula (blocs al telèfon) amb l'etapa com a menú «Mou a», el proper pas, el responsable i els dies.
- **Propers passos:** els de l'equip o els meus, agrupats pel servidor (`group`: endarrerits, avui, aquesta setmana, la
  setmana vinent, més endavant), els que tenen hora primer dins el dia; «Completa…» i «···» (edita, converteix en tasca,
  cancel·la).
- **Fitxa del client:** capçalera amb el responsable, el primer contacte, el camí d'etapes amb els dies a l'actual,
  «Canvia l'etapa» i el proper pas («Completa…», «Més», «N passos més») o «Planifica'n un». Pestanyes (`?tab=`):
  **Comercial** (ofertes en tres piles —«Per preparar», «Obertes», «Tancades»— amb el pla de cobrament del servei en %
  i, amb «Imports», en euros; «Passos següents»; «Seguiment» amb Reunió / Trucada / Nota / Correu, la darrera entrada i
  «Mostra'n N més»), **Projectes** (avanç fetes / no cancel·lades, entrega, oferta d'origen, servei, documents del
  client per revisar), **Facturació** (només amb la marca de comptabilitat: per vèncer i vençut per moneda, i els
  pressupostos i factures) i **Dades** (contactes, dades i facturació, seguiment comercial, enllaços)
  i, des de la v0.48.0, **Portal** (qui hi entra, invitacions pendents i cada projecte amb de qui és el torn, de
  `GET /clients/{id}/portal`). La resta surt de `GET /clients/{id}/overview`.
- **Desfés:** moure d'etapa, completar o cancel·lar un pas, i enviar o perdre una oferta tenen «Desfés» al toast i a
  l'entrada del seguiment (`GET /clients/{id}/feed`, `POST /clients/{id}/feed/{eventId}/undo`) mentre res no ho hagi
  canviat després, ni tan sols la nota o el pas creat amb ell, i encara que passi alhora (`409 undo_stale`). El toast
  desfà exactament el canvi que s'acaba de fer, mai el d'una altra persona. Un pas fet amb la nota d'una altra persona
  només el desfà l'autor de la nota o un admin (`403`), com arxivar-la. Al xat de l'assistent, «Desfés» queda pendent
  de confirmar. Desfer un canvi d'etapa torna l'etapa amb la seva data d'inici (els dies no tornen a zero). Guanyar una
  oferta, convertir un pas en tasca i sortir de «Perdut» no es desfan.
- **Seguiment i fitxa:** la nota d'un pas fet surt dins la seva entrada i qui la pot editar (l'autor o un admin) la
  corregeix o l'arxiva allà mateix sense reobrir el pas. Un client perdut mostra el motiu a la capçalera i tots els passos
  oberts a «Passos següents». Les ofertes tancades conserven el «Document de la proposta» desplegable.
- Spec: [visual-redesign](../product/specs/visual-redesign.md) (OR-11, OR-12).

### Llista ràpida i objectius (v0.11.0)
- **Llista ràpida** a Avui: coses petites per dia que no han de penjar d'un projecte, **privades** (ningú més les veu, tampoc l'administració; sí els assistents que la persona connecta). S'afegeixen amb una línia i Retorn (o amb «Detalls…», un diàleg amb el dia, la nota, els enllaços i la repetició; v0.33.1); tenen dia opcional, nota (Markdown) i enllaç opcional a un client, un projecte o un objectiu. El que no s'ha fet passa sol a avui amb «arrossegat N dies»; als 5 dies va a «Arrossegats per revisar» («Reprograma»: un dia, sense dia o esborrar). Avui desplegat, els 7 dies següents, «més endavant» i «sense dia» plegats; es reordena arrossegant o amb Alt+↑↓ i es mou de dia, s'edita o s'esborra des del menú «Accions» de cada fila. A Avui hi són tots els oberts del dia (v0.33.1: la llista es desplaça dins la seva targeta, amb «Més a sota» quan n'hi ha més, i el que s'acaba d'afegir es mostra ressaltat) i els fets del dia plegats. Els fets queden ratllats i es consulten a «Fets» (amb exportació pròpia en CSV i JSON). S'esborren de debò.
- **Repeticions:** cada dia, dies laborables, cada setmana (dies triats), cada mes, trimestre o any, «cada N». Una sola oberta alhora: la següent substitueix la no feta, que queda com a «no feta». Editar pot aplicar-se a les següents; es poden aturar.
- **Convertir en tasca:** un element passa a ser una tasca d'un projecte que la persona veu i queda fet.
- **Objectius** (menú «Objectius»): setmanals (de dilluns a diumenge) o mensuals, d'empresa (tot l'equip els veu, amb un responsable) o personals (privats). Es mesuren amb un comptador amb meta, amb els elements i les tasques vinculats, o com a fet / no fet; sense res per mesurar no mostren 0 %. Vincular un element a un objectiu d'empresa en comparteix el títol i l'estat; un objectiu d'empresa només pren tasques d'àrees que veu tot l'equip. En acabar el període queden «per tancar» i es tanquen a mà (assolit, parcial, no assolit, descartat) o es porten al període següent; es poden repetir.
- **Resum** de cada setmana i mes: d'empresa i personal, separats, a Objectius i, el primer dia, a Avui.
- Avisos «per tancar» i «objectiu tancat»; dos esdeveniments d'objectius d'empresa per a les automatitzacions; grups MCP `QuickList` i `Goals`.
- Spec: [quick-list-goals](../product/specs/quick-list-goals.md).

### Editor de blocs i fitxa de tasca (v0.12.0)
- **Fitxa de tasca:** el títol d'una tasca, a qualsevol llista (Tasques, el projecte i el seu tauler, Avui, Planificació, la paleta, els avisos), obre un panell al costat, que al mòbil ocupa tota la pantalla, amb l'adreça `?task=<id>`.
  - S'hi editen els camps i la descripció.
  - En lectura hi ha les subtasques, les hores registrades contra l'estimació (sense estimació no hi ha percentatge) i els propers blocs.
  - Esc i el botó enrere la tanquen, i el focus torna on era.
  - Revisió d'UI de desembre del 2026: sense descripció, una línia «Afegeix una descripció» obre l'editor amb el
    focus. Si algú ha canviat la descripció mentre s'editava (409 `stale`, o es detecta en rellegir la tasca), el
    conflicte queda pendent: no es desa res sol (ni en sortir de l'editor, ni en tancar, ni amb J/K o enrere, que
    pregunten) fins que la persona tria «Mostra la seva versió», «Desa la meva igualment» (sobre la versió llegida) o
    «Descarta la meva». Un `stale` que només ha mogut altres camps es torna a desar sol. «Temps» distingeix sense
    estimació d'una estimació de 0, ofereix «Edita l'estimació» i marca «per sobre» (icona i paraula) amb el mateix
    criteri del servidor que el tauler (`overEstimate` a `GET /tasks/{id}`).
- **Editor de blocs** a la descripció de les tasques i dels projectes:
  - El menú `/` insereix text, títols 1–3, llistes (amb pics, numerada o de comprovació), una cita, codi, un separador o una taula.
  - Funcionen les dreceres de Markdown i Ctrl/⌘+B, I i K.
  - Els blocs es mouen amb Alt+Maj+↑/↓, des del menú del bloc o arrossegant-los, i Esc surt de l'editor.
  - Es desa en Markdown (CommonMark + GFM).
  - Les caselles només són text: no són subtasques.
  - Una descripció anterior a la v0.12.0 (`plain`) es veu igual i només canvia de format si algú l'edita.
- **Demana a un agent** (des de `/` o des del menú d'un bloc):
  - L'encàrrec va a la conversa amb un agent de l'empresa que vegi la tasca o el projecte.
  - L'agent hi torna una descripció suggerida.
  - La persona en revisa els canvis un per un (o tots alhora), i es desa el resultat amb `version`, amb «suggerit per X» a l'auditoria.
  - No es desa res sense acceptar-ho, i Whitespring no crida cap model.
- Spec: [block-editor](../product/specs/block-editor.md).

### Tauler de tasques per estat (v0.13.0)
- **On:** a la pestanya «Tauler» del projecte i com a vista «Llista · Tauler» a Tasques (`?view=board`, es recorda). A Tasques es filtra per projecte, persona, «les meves», prioritat i cerca; el filtre d'estat només és a la llista.
  Revisió d'UI de desembre del 2026: filtre de **prioritat** (`priority=high,urgent`, o una sola) a `GET /tasks`, `GET /task-board` i a l'exportació CSV; al mòbil, projecte, persona, estat i prioritat van darrere «Filtres» (amb el recompte d'actius i xips per treure'ls). «Exporta a CSV» des del tauler exporta el conjunt del tauler (`set=board`: obertes i fetes o cancel·lades dels últims 14 dies, sense el filtre d'estat de la llista). La llista global mostra hores / estimació («per sobre» amb icona quan se supera) i subtasques fetes, i quan hi ha més coincidències que les d'una pàgina (500, de `GET /tasks/page`) diu «N de M tasques» (el total el calcula el servidor) i «Carrega'n N més» hi afegeix la pàgina següent als seus grups, conservant la selecció i amb la primera tasca nova com a fila activa. La llista de tasques d'un projecte llegeix totes les pàgines, de manera que la cerca, l'estat i la persona hi troben qualsevol tasca. Al tauler, el botó «Ves a la columna» de la columna a la vista queda marcat (`aria-current`). La cerca del títol (`q` a `GET /tasks`, `GET /tasks/page`, `GET /task-board` i el CSV) troba les paraules en qualsevol ordre, sense distingir accents ni majúscules, com la llista del projecte: «formulari validacio» troba «Formulari de contacte amb validació» a la llista i al tauler. Un canvi d'estat, persona, venciment, prioritat o estimació fet a la fitxa fa rellegir la llista de sota (global o del projecte) sense esperar a tancar-la, i «per sobre» segueix l'estimació nova. «Al tauler» d'Avui obre el tauler (`view=board`) amb les tasques pròpies. Un canvi fet des de la fitxa o ⌘K a una tasca que no és a la llista global (o al tauler) també els fa rellegir: una tasca que torna a complir el filtre hi torna sense tancar la fitxa. Al tauler del mòbil, si la columna a la vista és buida, «N'hi ha a:» ofereix un botó per a cada columna amb tasques.
- **Columnes:** una per estat. Pendent, Preparada, En curs, Bloquejada i En revisió estan obertes; Feta i Cancel·lada porten les tasques dels últims 14 dies, surten plegades amb el comptador («Feta 12 en 2 setmanes») i es despleguen amb un clic.
- **Ordre fix:** prioritat, venciment (sense venciment al final) i última actualització. No hi ha ordre manual. Cada columna mostra 200 targetes com a màxim i ho diu si en falten.
- **Targeta:** títol (obre la fitxa), persona, venciment (vençuda, amb text), prioritat si és alta o urgent, hores registrades contra l'estimació, projecte (a Tasques), subtasques fetes del total i objectiu (si qui mira el veu).
- **Moure:** amb el ratolí, arrossegant la targeta a una altra columna, que s'il·lumina; amb el teclat i al mòbil, amb el menú «Mou…» de la targeta. El canvi va amb `version`: si algú l'havia canviada, avís i la targeta torna on és de debò. Cada moviment s'anuncia i el focus segueix la targeta. Cancel·lar ofereix «Desfés», i fer o cancel·lar amb el temporitzador en marxa ofereix aturar-lo.
- **Minimapa:** quan el tauler no hi cap, a sota hi ha les columnes en miniatura (nom, comptador, una ratlleta per tasca i les vençudes marcades amb una forma diferent) i un rectangle de la part visible. El rectangle s'arrossega, i clicar una columna hi salta. Amb el teclat, cada columna és un botó «Ves a…» que hi porta el focus. El minimapa no tapa mai el focus.
- **Mòbil (menys de 768 px):** una columna alhora, amb pestanyes d'estat que també funcionen amb les fletxes, Inici i Fi.
- Spec: [task-board](../product/specs/task-board.md).
- **Tasques › Equip (v0.38.0):** tercera vista, «Llista | Tauler | Equip» (`?view=team`, es recorda), de
  `GET /tasks/team`: què li toca a cadascú. Una fila per persona (o agent) interna amb feina oberta en projectes actius,
  en espera o esborranys que qui mira veu —primer jo, després per nom— i «Sense responsable» al final. Dues columnes:
  «Per fer» (pendent, preparada) i «En marxa» (en curs, bloquejada, en revisió); una tasca en revisió amb revisor va a
  la fila del revisor («Per revisar»), sense revisor a la del responsable. Dins de cada cel·la, vençudes → per data →
  sense data, amb les de projectes en espera o esborrany després; 3 per cel·la i «Mostra'n N més». Cada fila diu «N
  fetes aquesta setmana» (fetes des de dilluns, per `status_changed_at`). «Només incidències» (`issues=true`) deixa les
  vençudes i les bloquejades. Spec: [visual-redesign](../product/specs/visual-redesign.md).
  Des de la v0.44.0 cada fila porta l'avatar (inicials de nom i cognom; un agent, en un quadrat), «Nivell 7 · Arbre gran»
  i l'arbre de la persona, si el mostra. **«El bosc de l'equip»** obre un diàleg amb tots els arbres a la mateixa escala,
  de més a menys hores, sense dir-ne quantes (`GET /team/trees`). «Mostra el meu arbre a l'equip» (Configuració › Temps,
  per defecte sí) el treu dels dos llocs. Spec: [work-tree](../product/specs/work-tree.md).

### Temes (v0.34.0, publicada 2026-12-07)
- **Triar:** Configuració › El meu compte › **Aparença** és un grup de botons d'opció, un per tema: «El de la
  instal·lació» (diu quin és), els sis predeterminats —Automàtic (segueix clar/fosc del sistema, com abans), Whitespring
  clar, Whitespring fosc, Dracula, Nord i Solarized clar— i després els temes propis i els compartits. Cada opció diu el
  nom, «Clar»/«Fosc» (Automàtic: «Clar o fosc, segons el sistema») i quatre colors decoratius. Triar pinta l'app a l'instant i ho desa al
  compte (`user.theme`), de manera que la tria segueix la persona a tots els dispositius; amb les fletxes es recorre la
  llista i es desa quan s'atura (un sol «Tema desat.»), amb Enter de seguida. Els desaments van en ordre i mana l'últim.
- **Per defecte de la instal·lació:** Configuració › General (admin), «Tema per defecte»: un predeterminat o un tema
  compartit (`auto` d'entrada). El veu qui no n'ha triat cap; la pàgina d'entrada el fa servir si és un predeterminat
  (si és un tema compartit, segueix el sistema).
- **Sense parpelleig:** el servidor diu el tema a `/me` (`activeTheme`) i la pàgina ja surt amb `data-theme` a `<html>`
  i, per a un tema propi, un `<style>` amb les variables generades pel servidor; la finestra de l'app instal·lada i la
  barra del navegador prenen la superfície del tema (`theme-color`).
- **Temes propis:** «Nou tema» (des de la base clara o fosca del tema actual) o «Importar JSON» obren l'editor: nom,
  base, «Compartir amb l'equip» i els 17 colors (fons, targetes, text, línies, primari i el seu text, accent, èxit,
  avís, error, focus i els sis tons de categoria), cadascun amb el selector del navegador, un camp hex i «Per defecte»
  (torna al de la base). Al costat, una **vista prèvia** en viu (botons, camp, targeta, insígnies d'estat, avís i un tros
  de la línia del temps d'Avui) només dins la mostra, i l'**informe de contrast** en text amb cada ràtio, ✓/avís/error.
  L'informe el calcula el servidor mentre s'edita (cada canvi, amb una espera curta); «Desa» queda desactivat, i diu per
  què, mentre el text o el text del botó no arriben a 4,5:1, i espera la comprovació pendent abans de desar.
- **Importar:** s'enganxa el JSON propi (`whitespring-theme/1`) o un tema de DaisyUI 5 (el bloc
  `@plugin "daisyui/theme"` o JSON, amb colors hex o `oklch`); l'editor diu què s'ha llegit i què s'ha ignorat, i el tema
  es pot retocar abans de desar.
- **Gestionar:** la llista «Temes propis» té, per tema, «Edita» i «Arxiva» (amb confirmació) per a qui el gestiona i
  «Exporta JSON» (descàrrega). Els arxivats propis tenen «Recupera». Els privats només els veu el creador; els
  compartits, tot l'equip, i els gestiona el creador o un admin. Arxivar un tema torna qui el tenia triat al de la
  instal·lació (i la instal·lació a Automàtic si era el seu); deixar-lo de compartir fa el mateix amb els altres.
- **Color de marca:** només mou el primari del Whitespring clar (i d'Automàtic amb el sistema clar); Whitespring fosc en
  porta un to més clar per contrast i Dracula, Nord i Solarized, el seu. Alguns colors de les paletes oficials s'han
  canviat perquè arribin al contrast (vegeu la [spec](../product/specs/themes.md#implementació-v0340--on-difereix-del-pla)).
- **Portal de client:** no canvia; sempre Whitespring automàtic amb el color de marca.
- **Accessibilitat:** focus visible i estats que no depenen del color amb tots els temes; axe a Avui, Tasques, un
  projecte i Aparença amb cada predeterminat, i a l'editor.
- **API i agents:** `/api/v1/themes` (llistar, llegir, exportar, crear, importar, editar, arxivar, recuperar; `preview`
  per comprovar sense desar), eines MCP del grup `Themes`; la preferència és de cada persona (`PATCH /me/preferences`) i
  el per defecte, de l'admin (`PATCH /settings`). Vegeu [permissions](permissions.md#temes-v0340) i
  [integrations](integrations.md#temes-v0340).
- Spec: [themes](../product/specs/themes.md).

### Tot amb el teclat (v0.33.0, publicada 2026-12-07)
- **Tasca actual:** la del full obert; si no n'hi ha, la fila activa de la llista o la targeta activa del tauler. Les
  lletres hi actuen i cadascuna obre un selector on s'escriu per filtrar i Enter aplica (Esc no canvia res): `S` estat,
  `A` persona, `I` assignar-me-la, `D` venciment («avui», «demà», «dv», `d/m`, «cap»…), `P` prioritat, `E` estimació
  («1,5», «1:30», «45 min»), `T` temporitzador, `L` planificar, Enter obrir. Sense tasca actual, `t`, `l` i `c` fan el
  de sempre.
- **Llistes:** Tasques, la llista del projecte i les tasques d'Avui tenen fila activa (↑↓ o J/K, Inici/Fi) i són una
  sola parada de Tab. `X` selecciona, Maj+↑↓ estén, ⌘A/Ctrl+A ho selecciona tot i Esc ho buida; amb selecció, `S`, `A`,
  `I`, `D` i `P` actuen sobre totes (una barra en diu el recompte i té els mateixos botons).
- **Tauler:** les fletxes mouen entre targetes i columnes (saltant les plegades i les buides) i `S` canvia l'estat; la
  targeta segueix a la columna nova amb el focus. «Mou…» i arrossegar continuen per al ratolí i el mòbil.
- **Full de tasca:** les lletres funcionen fora dels camps; J/K (o ↓↑) passen a la tasca següent o anterior de la llista
  d'on s'ha obert, i en tancar, la fila activa és l'última vista. `c` crea la tasca i n'obre el full.
- **⌘K:** amb una tasca actual, les seves accions surten primer, amb la tecla. La cerca no distingeix accents i ensenya
  l'estat, la persona i el venciment de cada tasca; amb el camp buit, «Les meves obertes» i «Recents». Des de la
  v0.36.6 troba les paraules en qualsevol ordre i, tolera errors de teclejar a les paraules de 5 lletres o més, cada paraula per separat (les aproximades
  després de les exactes). Tasques primer (fins a 10): en curs, pendents i preparades, bloquejades, i després en revisió,
  fetes i cancel·lades; dins de cada estat, el títol que millor coincideix i la més tocada recentment. Projectes actius
  primer (amb l'estat si no ho són) i clients actius primer, després el pipeline obert, en pausa, perduts i inactius
  (amb l'etapa al costat). Mentre s'escriu, la llista s'estreny sense buidar-se. → o Tab sobre una
  tasca en mostra les accions sense obrir-la; Enter l'obre al lloc, sense canviar de pàgina.
- **Desfer i errors:** cada canvi fet amb el teclat mostra un avís amb «Desfés» (⌘Z/Ctrl+Z mentre és visible); no hi
  ha diàlegs, tampoc per cancel·lar. Si algú ha canviat la tasca, es rellegeix i es diu, sense reintentar; en bloc, el
  que es pot s'aplica i l'avís diu quines han xocat. Desfer mai trepitja un canvi posterior d'una altra persona.
- **Ajuda i preferència:** `?` mostra totes les dreceres agrupades i amb un camp per buscar; les etiquetes diuen ⌘ al
  Mac i Ctrl a la resta. A Configuració › El meu compte › Teclat, «Dreceres d'una tecla» les apaga (WCAG 2.1.4): ⌘K,
  ⌘J, les fletxes, Enter i Esc continuen. Bloq Maj no canvia res i `/` també funciona amb Maj.
- **Pàgina de dreceres** (`/shortcuts`, «Dreceres de teclat»): les mateixes files que l'ajuda de `?` (un sol registre),
  amb un teclat dibuixat on cada tecla amb drecera té el color del seu grup i, en prémer-la, deixa només les files que
  la fan servir; cerca, grups en targetes i tres notes (apagar-les, teclat català, desfer). S'hi arriba des de l'ajuda
  de `?` («Veure totes les dreceres»), des de ⌘K i des de Configuració › Teclat; no és al menú. L'ajuda i la pàgina
  també diuen les tecles dels selectors (S, A, P, E, D: escriure per filtrar, ↑↓, Enter, Esc, «avui», «demà», «1:30»…),
  de la línia del temps d'Avui (← → 15 min, Maj+← → durada, Enter obre «Mou»), Tab per entrar i sortir d'una llista i
  ⌘B, ⌘I i ⌘K (enllaç) a l'editor.
- **API:** `PATCH /tasks` canvia moltes tasques d'un cop (també eina MCP) i `GET /search/suggestions` dona els
  suggeriments; vegeu [permissions](permissions.md) i [integrations](integrations.md).
- Spec: [keyboard-first](../product/specs/keyboard-first.md).

### Salut dels projectes (v0.30.0, publicada 2026-12-07)
Cada projecte obert diu si **va bé**, està **en risc**, està **fora de pla** o és **no avaluable**, i per què. Regles explícites al servidor (`server/services/health/`), cap model; desconegut no és «va bé» i l'avanç mai surt de les hores.
**Des de la v0.38.0**, a la UI els nivells es diuen «Va bé» (`on_track`), «Avís» (`at_risk`), «En risc» (`off_track`) i
«No avaluable»; els codis de l'API no canvien. En aquesta secció, «en risc» és `at_risk` i «fora de pla» és `off_track`.
- **On:** Projectes → **Cartera** (`?tab=portfolio`, filtres d'estat i responsable a l'adreça): els projectes en esborrany, actius i en pausa que la persona veu, primer fora de pla, després en risc, no avaluables i va bé; dins de cada grup, el més antic primer. A dalt, el recompte de cada nivell (de totes les pàgines, amb els altres filtres) com a botons que fixen el filtre d'estat, i el total. Cada fila: projecte, client, responsable, insígnia (text + icona), un motiu per línia (nom curt del senyal i valor breu, enllaçat on es resol; el detall llarg al `title`), el més greu primer segons l'ordre que dona el servidor (al mòbil, el primer i «N motius més» desplegable); una fila no avaluable diu què falta (si el projecte no és actiu, només això), igual a l'escriptori i al mòbil; i l'avanç com a «N % de les hores estimades» (i quantes tasques no tenen estimació). A la **llista de Projectes** (revisió d'UI de desembre del 2026), la insígnia va a la línia del nom i l'estat de flux (Actiu, Esborrany…) és una dada secundària; és **la mateixa lectura que la cartera** (la de la persona, avaluada en llegir-la al servidor; abans era la lectura d'equip desada i podia dir «Va bé» on la cartera deia «En risc» per «Cost incomplet»). La llista s'ordena al servidor (`sort`): per salut (per defecte a la UI: pitjor primer, després venciment i nom), per nom o per venciment, recordat com els altres filtres. «N bloquejades» enllaça a les tasques del projecte filtrades per «Bloquejada» (`?tab=tasks&status=blocked`); al mòbil, la mateixa barra de consum que a l'escriptori. Sota la capçalera del projecte, la **franja de risc** (v0.38.0; abans, la targeta «Salut» del Resum): una línia per senyal que compta, amb el seu nivell («Avís» o «En risc»), el valor, l'enllaç on es resol (Seguiment, les tasques bloquejades, la tasca, la fita o la sol·licitud) i «Ho sé…»; els reconeguts, plegats a part (qui i fins quan; la nota només amb economia). A **Avui**, els projectes propis en risc o fora de pla dins de «Necessita atenció» (vegeu Avui).
- **Avanç:** minuts estimats de les tasques fetes ÷ minuts estimats de les no cancel·lades (subtasques incloses); sense cap estimació, desconegut. Des de la v0.38.0 cap senyal en depèn: només es mostra a la cartera.
- **Senyals** (v0.38.0: quatre famílies —hores, terminis, bloquejos i client, inactivitat— en sis codis; llindars per defecte entre parèntesis):
  - `hours_budget` (v0.38.0) — hores fetes (sessions tancades + les que corren ara) ÷ hores pressupostades de la revisió vigent: «Avís» a partir del 80 %, «En risc» (**greu**) a partir del 100 %. Només amb un pressupost d'hores > 0 (si no, no avaluable, `no_budget`); mai es compara amb l'avanç i no és cap import.
  - `milestone_overdue` — fita oberta vençuda que encara té tasques obertes.
  - `project_due` — venciment del projecte passat amb feina oberta (**greu**). Des de la v0.38.0 ja no hi ha «a prop del venciment» amb l'estimació pendent.
  - `inactive` — 14 dies sense hores al projecte (des de la v0.38.0, [visual-redesign 03](../product/plans/visual-redesign/decisions/03-economia-i-risc-del-projecte.md), INICIAL: només compten les sessions —una en marxa compta com a avui—; editar tasques, comentar o publicar actualitzacions ja no el reinicia); sense cap sessió, compta des de la creació. Només projectes actius.
  - `requests_unanswered` — sol·licitud del client oberta més de 3 dies laborables sense resposta. L'última paraula del client és la sol·licitud o un comentari seu; només respon un comentari de l'equip al fil del client.
  - `tasks_blocked` — tasca bloquejada més de 5 dies laborables (des de `tasks.status_changed_at`). Dies laborables: jornada de l'empresa menys festius.
  - Ja no surten en cap lectura nova (v0.38.0; els codis queden a l'enum per l'historial): `budget_ahead` (hores per davant de l'avanç, substituït per `hours_budget`), `hour_bank_exhausted` (la bossa avisa al 80 i al 100 % al Seguiment i amb el seu avís, sense risc) i `cost_incomplete`.
- **Nivell:** esborrany i en pausa → no avaluable; completats i arxivats no en tenen. Un senyal greu que compta → fora de pla; qualsevol altre → en risc; cap avaluable → no avaluable; si no, va bé (amb quants no avaluables).
- **Dues lectures:** la de la persona (amb els seus permisos: els senyals d'economia només amb economia, absents sense) i la **d'equip** (sense economia), que és la que es desa, té historial, avisa i activa regles. Llegir el detall, la cartera, la llista de projectes amb `health=mine` (els actius) o un projecte amb `health=true` avalua i desa la lectura d'equip (també amb un token de lectura). Totes les pantalles que la persona veu (llista de Projectes, capçalera del projecte, cartera, Resum —des de la v0.38.0, la franja de risc—) demanen i mostren la seva lectura; Avui, els avisos i `GET /projects` sense `health` (selectors, agents) fan servir la d'equip desada, que no costa cap avaluació. L'exportació completa de dades porta la desada (no avalua). Des de la v0.38.0 cap senyal depèn de l'economia: la lectura de cada persona és la d'equip, i només la nota d'un reconeixement depèn del permís.
- **Reconèixer un senyal** («Ho sé…» des de la v0.38.0): el responsable o un admin, només persones, amb data (de demà a avui + 30 dies, 14 per defecte, zona de la instal·lació) i una nota (abans obligatòria; **opcional** des de la v0.38.0), contra la seva pròpia lectura. La nota només la retorna l'API a qui té economia; la resta rep qui, fins quan i `hasNote`. Mentre dura, el senyal no compta; torna sol en arribar la data o si empitjora (nivell més alt o un element nou). «Retira» el torna a fer comptar. Auditat (senyal, data i id; mai el motiu).
- **Canvis i avisos:** es desen només els canvis de nivell de la lectura d'equip. La primera lectura d'un projecte queda com a canvi des de `null` sense avís ni esdeveniment (desplegar no avisa els projectes que ja estaven en risc). Empitjorar és que el nivell puja, un senyal nou compta, un senyal es fa més greu o té un element nou; si el nivell nou és en risc o fora de pla, avís `project_health` al responsable (si encara veu el projecte; com a molt un per projecte i dia; títol «Projecte: en risc» —des de la v0.38.0 «Projecte: amb avís» o «Projecte: en risc», i l'avís obre el Seguiment—, mai imports; push per defecte, a «La teva feina» de les preferències) i esdeveniment `project.health_worsened` per a les automatitzacions. Millorar no avisa.
- **Avaluació:** el scheduler avalua cada projecte com a molt un cop per hora, fins a 200 per tic, els més antics primer.
- **Llindars:** Configuració → **Salut dels projectes** (admin): sis valors, «Restaura els valors per defecte»; s'apliquen a la propera avaluació. Des de la v0.38.0 només se'n mostren tres (dies d'inactivitat, de sol·licitud sense resposta i de bloqueig); el marge del pressupost i els dos de «a prop del venciment» ja no fan res, però l'API els continua acceptant i desant.
- **API i agents:** `GET /projects/health` (cartera), `GET /projects/{id}/health`, `GET /projects/{id}/health/changes`, `POST /projects/{id}/health/acknowledgements` i `DELETE …/acknowledgements/{signal}` (persones); `PATCH /settings` amb `healthThresholds`. Les lectures són eines MCP; el resum setmanal porta `healthChanges` i l'assistent troba «com van els projectes?». Res al portal.
- Specs: [project-health](../product/specs/project-health.md), [visual-redesign](../product/specs/visual-redesign.md) (v0.38.0).

### Avui, planificació i temps
- **Avui** (v0.31.0, publicada 2026-12-07, el dia d'un cop d'ull; tot calculat al servidor a `GET /api/v1/today`): la data i el rellotge (des de l'hora del servidor); **Necessita atenció** com a botó amb comptador a la capçalera (v0.33.1); **Ara**, al costat de **la llista ràpida** (v0.33.1: a l'escriptori la fila fa l'alçada d'«Ara», com a mínim 26 rem, i al mòbil la llista es desplaça a partir de 28 rem; el títol i el camp per afegir sempre a la vista); **El dia** a tota l'amplada; i a sota tres columnes que creixen amb el seu contingut (Tasques d'avui i objectius · els propers passos amb clients · la setmana i, per a l'admin, l'equip avui). Al mòbil, el mateix ordre amb salts a dalt (llista ràpida, el dia, tasques).
  - **En dues columnes (v0.38.0):** sota El dia, **Tasques | Propers passos** en dues columnes de la mateixa alçada
    (600 px com a màxim per als dies que vénen; les vençudes i les d'avui es veuen sempre senceres, encara que la
    columna passi de 600 px: INICIAL), després els objectius a tota l'amplada i, a sota, la meva setmana | l'equip avui. Cada
    columna té les vençudes i les d'avui a dalt (mai es desplacen) i els dies que vénen, fins a 14 (`upcoming`: les
    meves tasques obertes que vencen de demà a 14 dies; `stepDays`: els meus propers passos oberts fins a 14 dies), en
    una zona que es desplaça a dins, un grup per dia. Regla simple (INICIAL): el títol de cada dia queda enganxat dins
    el seu grup i s'amaga quan la seva primera fila queda tallada (mai sol); a baix, un peu opac d'alçada fixa diu «↓ N
    … més avall · dies» amb l'enllaç a veure-les totes; una fila que no es veu sencera (sota el peu o sota el títol
    enganxat) no es pinta, de manera que mai hi ha un tros de fila clicable, excepte la que s'està fent servir (amb el
    focus, amb el formulari «Completa» o «Edita» obert, o més alta que la zona), que es desplaça com qualsevol contingut. Cada nom (tasca, projecte, pas) enllaça el
    seu detall. «L'equip avui» enllaça «Capacitat de l'equip · Avui».
  - **Ara**, per ordre: el temporitzador en marxa (Atura, Canvia de tasca…, Completa i atura) → el bloc en curs d'una tasca no feta (Comença) → ocupat al calendari connectat (diu quan acaba i què fer després) → la suggerència (la primera tasca d'avui sense bloc pendent, amb el motiu; Comença, Programa…) → res. A sota, el pròxim compromís («Després · en 25 min») i les hores amb la seva semàntica: planificades de la jornada (o «sense jornada no es pot dir quant et queda», mai 0), registrat (amb el temporitzador fins ara) i blocs pendents com a franja (els solapaments un sol cop).
  - **L'arbre de la feina (v0.42.0):** a «Ara», entre les accions i les hores, un arbre en 3D que creix amb les hores
    que la persona ha registrat a l'empresa (totes, fins ara; no les de la seva àrea personal), en deu nivells: Llavor
    (0 h), Brot (5), Plançó (25), Arbret (75), Arbre jove (200), Arbre (500, flors), Arbre gran (1.000, fruits), Arbre
    madur (2.000, arrels), Arbre vell (4.000, pedres i molsa) i Arbre centenari (8.000, fulles daurades). Cada 15 minuts
    d'avui hi surt una fulla nova; mentre corre el temporitzador, la més nova creix i l'arbre es redibuixa cada
    minut. A la targeta només hi ha l'arbre (v0.43.0); en pujar de nivell, «Nou nivell: …». Un toc o clic a l'arbre, o
    el botó «Detall» de la cantonada, obren el detall (un diàleg; al mòbil, un full des de baix): les hores d'avui (la
    mateixa caixa que, amb l'arbre amagat, és a la targeta), el nivell, les hores a l'empresa, les fulles d'avui, quant
    falta per al nivell següent i els deu nivells (plegats); Esc o «Tanca» tornen el focus on era. Els avisos de la
    jornada (sense jornada, o planificat per sobre) es queden a la targeta. Es gira arrossegant-lo (a partir de 6 px amb
    ratolí i 10 px amb el dit; menys és un toc; al mòbil, en vertical la pàgina es desplaça) i amb les fletxes; Inici el
    torna a posar com era. Cada persona té sempre el mateix arbre i el pot amagar a
    Configuració › Temps, on també en tria l'espècie (v0.44.0): Alzina, Bonsai, Avet, Pi pinyoner o Cirerer. Les hores
    només les veu ella; l'equip, l'espècie i el nivell (vegeu Tasques › Equip). El calcula el servidor (`GET /api/v1/me/tree`, i `tree` a `GET /today`); el
    dibuix és un WebGL propi que es carrega a part i només dibuixa quan canvia alguna cosa. Spec:
    [work-tree](../product/specs/work-tree.md).
  - **Coses ben fetes a Avui (v0.49.0):** cada dia, una de les que la persona té des de fa més d'una setmana; i el
    divendres, les que li han enviat des de dilluns. Vegeu [Coses ben fetes](#coses-ben-fetes-v0490).
  - **Necessita atenció** (v0.33.1, un botó a la capçalera; al mòbil, una fila sencera): el comptador diu quantes coses esperen (to de sorra si n'hi ha una per respondre; el nom del botó ho diu en paraules: «6 coses esperen la teva resposta: 1 sol·licitud, 4 propostes, 1 bloquejada»). Obre un panell sota el botó amb els meus projectes fora de pla (primer) o en risc (v0.30.0: segons la lectura d'equip desada, com a molt d'una hora, amb el motiu més greu; fins a 5 i «Veure'ls tots a la cartera», `/projects?tab=portfolio&owner=me`; el comptador pren el to rosa si n'hi ha un fora de pla), les propostes per aprovar, les sol·licituds noves i les tasques bloquejades, cadascuna amb la seva acció; el focus va a la primera acció, ↑↓ Inici Fi es mouen entre accions, Esc o «Tanca» el tanquen i tornen el focus al botó, i un clic fora o sortir-ne amb Tab també el tanquen. El panell queda dins la columna del contingut i sobre la barra del mòbil; amb poc espai (un mòbil de costat) ocupa tot l'espai entre les barres. Les vençudes són a Tasques, no aquí.
  - **El dia:** una línia del temps (8:00–19:00, eixamplada si cal) amb els blocs en carrils, el que s'ha fet, l'ocupació del calendari, «ara» i els conflictes (bloc amb ocupat i bloc amb bloc) en bandes i en un desplegable que els diu amb les hores; o la mateixa jornada com a **Llista** (la que llegeixen els lectors de pantalla i la que surt al mòbil, amb el que ha passat plegat). Els blocs **es replanifiquen** des d'aquí: arrossegant (amb l'interval i «✓» o «⚠ N» en viu), la vora dreta per a la durada, el teclat (← → 15 min, Maj+← → durada, Retorn) o el diàleg **Mou** (dia —avui i els sis laborables següents—, inici i durada, amb els conflictes dits abans de desar). Un bloc començat només mou o treu **el que queda** (el passat es queda); un de passat es **reprograma**; un de tasca feta no es mou. **Per programar** (tasques d'avui sense bloc) s'arrossega a la línia o es programa al primer forat d'1 h amb un clic; **→ Demà** passa un bloc al pròxim dia laborable a la mateixa hora o al primer forat. Cada canvi es pot **desfer** (botó o ⌘Z/Ctrl+Z) mentre dura la visita; si algú l'ha canviat mentrestant, es diu i no es desfà. Replanificar mai toca el temps registrat ni el temporitzador.
  - **Tasques d'avui:** les meves obertes que vencen avui o abans o tenen bloc avui, per urgència (vençuda → venç avui → hora del bloc → sense bloc; després prioritat), amb estat (canviable a la fila), prioritat, el seu bloc i «Programa» o «Reprograma».
  - **La teva setmana** (Unovis): hores planificades de dilluns a divendres dins del marc de la jornada, l'avís de cada dia per sobre en paraules i la setmana passada en una línia. **L'equip avui** (admin, plegable; plegat al mòbil): cada persona planificat vs jornada amb la mateixa escala, qui va per sobre, qui té hores sense planificar i qui no hi és.
  - El resum de la setmana o del mes passat (el dilluns i el dia 1) continua sortint sota El dia. La pàgina es torna a llegir en entrar, en tornar a la pestanya i després de cada acció (mai amb un diàleg o un desplegable obert).
- **Planificació:** setmana per persona amb blocs (crear, moure, redimensionar, duplicar, repetir), alternativa amb formulari i teclat, avís de solapament i d'ocupació del calendari, càrrega per persona; un venciment no és un bloc i un bloc no és una sessió.
  - **Calendari (v0.15.0):**
    - vista de setmana o de dia, a l'adreça (`?view=day&date=…`) i recordada; al mòbil, un dia alhora;
    - 60 px per hora; s'obre mitja hora abans de l'inici de jornada (el de la persona, o el de l'empresa si es mira el
      d'una altra), amb les hores d'abans apagades, i avui té una línia amb l'hora actual;
    - cada bloc porta el títol, «09:00–11:00 · 2 h» i el projecte segons l'espai, el color del projecte i una «!» si
      se solapa.
  - **Al costat dels blocs (v0.15.0):** les sessions reals, en una franja ratllada que no s'arrossega ni compta a la
    càrrega. A dalt, la fila «Vencen» amb les tasques obertes que vencen cada dia (vençudes en vermell i amb text, tres
    com a màxim i «+N més»); cada una obre la fitxa de tasca.
  - **Venciments al calendari (v0.40.0):** un venciment de «Vencen» s'arrossega a una franja (al tàctil, mantenint-lo
    premut) i en deixar-lo anar es crea al moment un bloc d'1 h de la tasca per a la persona que es mira, amb el focus.
    El venciment no canvia: el triangle es queda i diu l'hora del primer bloc de la tasca a la setmana («10:00», o
    «dc. 10:00» si és un altre dia). Esc o deixar-lo anar fora de les hores no creen res; un clic obre la fitxa. Al
    costat, «Planifica» obre el diàleg amb la tasca, el dia (avui si està vençuda) i la primera hora lliure d'1 h.
  - **Crear (v0.15.0):** arrossegar sobre una franja buida (trams de 15 min) o un clic (1 h); al tàctil, mantenir premut
    i arrossegar, o un toc; amb el teclat, un cursor de franja (fletxes, Maj+↑↓ per allargar, Retorn).
    - S'obre «Nou bloc» al costat: quan i per a qui, un avís si se solapa amb un bloc o amb una franja ocupada, un
      cercador de tasques obertes (les de la persona primer), «+ Crea la tasca» amb projecte i «Més opcions».
    - Esc o un clic fora no creen res. Si la tasca es crea però el bloc falla, la tasca queda triada i «Desa» ho torna
      a provar. Després de desar, el focus va al bloc nou.
- **Temporitzador:** iniciar, pausar, reprendre, aturar i canviar de tasca, transaccional i idempotent; una sola sessió oberta per persona; el comptador del navegador només pinta marques del servidor; avís de sessió llarga.
- **Temps:** entrades manuals i correccions sense solapaments ni intervals negatius; editar hores d'altri demana permís i queda auditat.
- **Afegeix temps fet** (v0.14.0), a la fitxa de tasca i a Temps: per al temps que no es va cronometrar, una fila per dia (dia, durada escrita lliure com `2h`, `2:30` o `1.5`, i inici opcional) i un total opcional que «Reparteix» per igual entre les files.
  - L'hora la proposa el servidor: al final de l'última sessió del dia; si no hi cap, avui acabant ara, o el primer forat a partir de l'inici de jornada; en un dia buit, a l'inici de jornada. Res es parteix ni es mou a un altre dia, i mai passa de mitjanit ni de l'hora actual.
  - Abans de desar, cada fila diu on anirà o per què no hi cap, i si les files no quadren amb el total, ho diu en text. Es desa tot o res, com a sessions «manual».
  - **Inici de jornada:** el de l'empresa (Configuració → General, 09:00 per defecte) o un de propi (Configuració → Temps). Només proposa hores: no és cap horari.
  - Per a una altra persona, amb el permís d'editar temps d'altri i un motiu. Spec: [task-hours-by-day](../product/specs/task-hours-by-day.md).
- **Previsió de capacitat (v0.19.0):** Planificació → «Capacitat»: per persona i setmana (4, 6 o 8 des d'aquesta), les
  hores compromeses (blocs i el que queda de l'estimació de les tasques obertes assignades, repartit fins al venciment
  segons la disponibilitat de cada dia; les vençudes, a la setmana en curs) contra les disponibles (jornada menys
  festius i absències). Estat en text: lliure, ple (85 %), sobrecarregat (+X h), no disponible o desconeguda (sense
  jornada); les tasques sense venciment o sense estimació es compten a part. Obrir una setmana en mostra els dies.
  - **Disponibilitat:** a Configuració → Temps, la jornada per dia de la setmana de l'empresa (admin) i la pròpia de
    cadascú, amb data d'efecte; els festius de l'empresa (admin, també enganxant una llista); «Quan no hi soc», per dies
    o hores, sense tipus ni aprovació, amb una nota que només veu la persona. L'admin pot portar les de qualsevol.
  - Tot l'equip veu la capacitat de tothom, només en hores; la feina que no veu no s'hi anomena. Avís a la persona
    quan una setmana seva es sobrecarrega. No és control de presència. Spec: [capacity](../product/specs/capacity.md).
- Exportacions CSV (projectes, tasques, sessions), descàrrega ICS de blocs i de sessions, feed ICS de blocs amb token revocable.
- Specs: [nucli-intern](../product/specs/nucli-intern.md), [us-diari](../product/specs/us-diari.md).

### Coses ben fetes (v0.49.0)

Un apartat propi (`/well-done`, `g b`) amb el que ha anat bé, en tires de paper que pengen de l'arbre. Sense punts,
ratxes, recomptes ni correus.

- **Tres menes**, que es distingeixen per la icona i la forma, no només pel color:
  - **Rebuda:** la que una persona de l'equip escriu a una altra, amb un projecte o sense. Qui la rep la penja a l'arbre,
    se la guarda o la descarta; qui l'ha escrita només sap si és «Lliurada» o «Penjada al seu arbre», mai si s'ha
    descartat. Es pot editar o retirar fins que l'agafen.
  - **De projecte:** surt a la pestanya «Coses ben fetes» del projecte. La llegeix qui de l'equip veu el projecte, i
    qualsevol se la pot penjar al seu arbre. Si l'autor deixa de veure el projecte, també la perd. El client, mai.
  - **Privada:** una nota per a un mateix, xifrada al navegador. Es veu lligada amb un nus fins que es toca.
- **Notes privades:** es xifren amb una clau que només existeix al navegador, tancada amb la contrasenya d'entrar i amb
  un codi de recuperació que s'ensenya un sol cop. El navegador recorda la clau fins que es tanca la sessió, i entrar amb
  la contrasenya les obre sense preguntar res més. Amb una contrasenya nova, cal el codi o la contrasenya antiga; sense
  cap de les dues, «Comença de nou» les esborra, amb la contrasenya d'ara. La clau no es crea fins que es confirma que
  s'ha desat el codi. Tancar la sessió, entrar o restablir la contrasenya torna a carregar les altres
  pestanyes: no hi queda res de qui hi havia (val per a tota l'app). Si el servidor no pot tancar la sessió, l'app ho diu i
  no fa veure que s'ha sortit. Si la sessió s'ha acabat des d'un altre lloc, les notes es tanquen a la primera lectura. Sense `https` no se'n poden escriure. Què protegeix i què no:
  [permisos](permissions.md#coses-ben-fetes-v0490).
- **A l'arbre:** fins a sis tires (quatre si el dibuix és baix), que giren amb ell i s'obren amb un toc o amb el teclat.
  Mentre l'arbre no té prou copa, van en bastonets clavats a l'herba; en un navegador que no el pot dibuixar, en una llista. L'arbre d'un company s'obre des de Tasques › Equip
  o des del bosc, amb les que hi té penjades i es poden veure.
- **A Avui:** la mateixa carta tot el dia, i abans de repetir-ne una passen totes. D'una nota privada, el servidor només
  diu quina toca. El repàs del divendres es tanca fins al següent. Un interruptor a Configuració › Temps amaga totes
  dues coses.
- **Avís:** «{nom} t'ha enviat una cosa ben feta», a l'app i sense el text. Per correu i per push, només si es demana.
- **API:** `/well-done`, `/well-done/{id}`, `/projects/{id}/well-done`, `/users/{id}/well-done` i `wellDone` a `GET /today`. Les notes
  privades (`/me/private-notes`, `/me/private-vault`) només amb sessió de navegador. Spec:
  [well-done](../product/specs/well-done.md).

### Calendari real (opcional)
- Cada persona connecta Google Calendar o iCloud/CalDAV a Configuració → Calendari. Whitespring en llegeix només l'**ocupació** (intervals, sense text), hi publica els seus blocs a un calendari propi «Whitespring» i segueix els moviments i esborrats fets allà (guanya el canvi més recent).
- Apagat si no hi ha `CALENDAR_ENCRYPTION_KEY` (i, per a Google, `GOOGLE_CLIENT_ID`/`SECRET`). Encara no provat amb comptes reals.
- Spec: [calendari-real](../product/specs/calendari-real.md).

### Economia operativa (amb permís financer)
- Pressupost inicial i revisions conservades; tarifes de cost per persona i general per períodes (un canvi no recalcula l'històric; la correcció retroactiva és explícita, amb motiu i auditada); costos directes.
- Resum per projecte (des de la v0.38.0 a Configuració › «Contracte i economia»; les hores, al Seguiment): hores vs pressupost, cost de treball, cost directe, marge estimat, tarifa efectiva i, si falten tarifes, **cost incomplet** amb el motiu. Desconegut ≠ zero.
- Resum econòmic global. No és comptabilitat: les factures són a Comptabilitat (v0.26.0, més avall).
- Spec: [economia-i-portal](../product/specs/economia-i-portal.md).
- **Preus per hora (v0.38.0):** Configuració › «Preus per hora»: el preu de l'empresa (amb l'anterior, «abans 48 €/h»)
  i, per a cada client actiu, un preu propi opcional (Canvia · Posa'n un · «Torna al de l'empresa») amb els
  seus projectes oberts. Cadascun té historial: un canvi val des d'avui, i el mateix dia substitueix el del dia; el
  mateix preu no desa res. Moneda: la de la instal·lació. Un projecte per hores o una bossa d'hores que es crea sense
  preu propi (també des d'una plantilla sense preu) rep un preu des del seu inici (o avui): el del client o, si no n'hi
  ha, el de l'empresa, i en desa l'origen; sense cap dels dos, no en té (import absent, mai 0). L'hereta **un sol cop**:
  canviar després el preu de l'empresa o del client no toca cap projecte existent (el Seguiment ho diu i ofereix
  «Aplica»). Un projecte en una altra moneda no hereta res. API: `GET /hourly-prices`, `PUT /hourly-prices/company`,
  `PUT /clients/{id}/hourly-price` (`null` = torna al de l'empresa), i `hourlyAmount` opcional a `POST /projects`.
- **Canviar el pressupost (v0.38.0):** des del Seguiment o `PUT /projects/{id}/budget` (amb economia; `version`,
  `Idempotency-Key`; auditat `budget.update` o `budget.revise`). Per hores, l'import és hores × preu (el calcula el
  servidor; un preu nou val des d'avui i les sessions passades conserven el seu); preu tancat, import i límit intern
  d'hores; `mode` passa d'un a l'altre i canvia el tipus de contracte. Sense cap sessió es corregeix la revisió vigent;
  amb sessions es crea la revisió N+1 i cal motiu (`400 reason_required`); el mateix pressupost respon
  `unchanged: true` sense desar res; una `version` vella, `409 stale`. Les bosses d'hores mantenen el seu endpoint
  (`/projects/{id}/hour-bank`) i no poden canviar de mode (`409 not_hourly`, com un projecte per hores en una àrea
  personal).
- **Tancament del mes (v0.17.0):** Economia → «Tancament». Per a cada mes (per defecte, l'anterior), una fila per
  client × societat emissora × moneda amb el que s'hauria de facturar:
  - hores facturables dels projectes per hores, arrodonides per sessió i valorades amb el preu del seu dia (sense
    preu, incomplet);
  - l'import del mes dels projectes de preu tancat, que posa una persona amb un motiu, veient l'acordat, el ja enviat
    i el pendent;
  - els costos directes marcats «repercutibles al client», al seu import.

  Impedeixen tancar les sessions per revisar, un temporitzador en marxa dins del mes, les sessions sense preu i els
  projectes del client que qui tanca no veu. Tancar congela les línies i bloqueja les sessions, els costos i els preus
  d'aquell mes per a aquell client (a Temps surten amb un candau). Després es marca «enviat», amb la referència de la
  factura externa si es vol; es pot desfer i reobrir (amb motiu). S'exporta en CSV (per concepte i per sessió), sense
  impostos ni número de factura. Avisos el primer dia laborable del mes. Spec:
  [month-close](../product/specs/month-close.md).
  - **Des de la v0.26.0**, qui té la marca de comptabilitat hi veu «Crea l'esborrany de factura»: un esborrany de factura amb una
    línia per línia congelada (vegeu Comptabilitat). Emetre-la marca el tancament «enviat» amb el número; mentre la
    factura emesa és viva, el tancament no es pot reobrir ni desfer «enviat».
- **Bosses d'hores (v0.18.0):** un tipus de contracte del projecte amb hores incloses cada mes per una quota, amb
  condicions per mesos (un canvi val des d'un mes; els anteriors no canvien) i un darrer mes opcional. Gasten la bossa
  les sessions facturables arrodonides a l'increment del projecte: primer les que sobren del mes anterior (només valen
  un mes, després caduquen), després les del mes; les de més es facturen al preu per hora del projecte. La pestanya
  «Hores» (des de la v0.38.0, «Seguiment») mostra el consum a qui veu el projecte (la quota, només amb permís financer), el temporitzador diu quantes en
  queden, i el responsable rep un avís al 80 % i al 100 %. Al tancament del mes hi entren sola la quota (amb el resum
  d'hores) i les hores de més; els mesos d'un client amb bossa es tanquen i es reobren en ordre. El client no en veu
  res. Spec: [hour-bank](../product/specs/hour-bank.md).

### Comptabilitat: pressupostos i factures (v0.26.0)
Un registre de gestió: Whitespring emet pressupostos i factures amb número i impostos i en registra els cobraments. No
és comptabilitat formal (ni partida doble, ni llibres oficials, ni presentació d'impostos, ni factura electrònica).
- **Qui:** només amb la marca de comptabilitat, al servidor (sense, `403`), també per API, MCP i l'assistent. Entrada
  «Comptabilitat» al menú i a la paleta; des de la v0.29.0 és un grup propi amb quatre entrades (vegeu «Comptabilitat:
  inici, tresoreria i navegació»): Inici (`/accounting`), Vendes (`/accounting/sales`, pestanyes Factures, Pressupostos,
  Factures recurrents i Catàleg), Despeses (`/accounting/expenses`, pestanyes Despeses, Proveïdors, Recurrents —v0.27.0— i Actius
  —v0.28.0—) i Configuració (`/accounting/settings`). `?tab=…&clientId=…` obre una pestanya amb la llista filtrada per aquell client. Les llistes de factures
  i pressupostos posen els documents primer: «Nova factura» / «Nou pressupost» despleguen el formulari de creació; la
  cerca sempre és visible i la resta de filtres (client, societat, estat, cobrament, «Data del document» des de – fins
  a) són a «Filtres», que diu quants n'hi ha d'actius; cada fila té el document, els estats, les dates i l'import sempre
  al mateix lloc. El client es tria amb un sol camp cercable (el servidor cerca per nom, raó social i NRT). Al client,
  la targeta «Pressupostos i factures», amb «Tots els pressupostos del client» i «Totes les factures del client»; a cada
  projecte plantejat, «Crea un pressupost». Res surt al portal.
- **Configuració** (admin amb la marca; el comptable la veu en lectura), tot per societat emissora i sense cap valor
  sembrat: dades fiscals (raó social, NRT, domicili, línia registral), plantilla del PDF (logotip PNG o JPEG, color
  d'accent, peu, notes per defecte, dies de venciment), comptes bancaris (IBAN comprovat, un per defecte), impostos
  (percentatge exacte amb vigència; 0 % és un tipus real), motius de «sense impost» amb el text legal, i les sèries de
  numeració (factura, rectificativa, pressupost) amb patró (`F-{YYYY}-{N:4}`), proper número i reinici anual opcional.
  Un cop una sèrie ha emès, el proper número només puja, amb motiu i auditat. Un índex a dalt porta a cada secció i els
  formularis d'alta (compte, impost, motiu) s'obren amb «Afegeix…». Al client: domicili, país, NRT, empresa o
  particular, correu de facturació i dies de venciment propis.
- **Catàleg:** articles comuns a la instal·lació (nom, descripció, unitat —hora, dia, mes, unitat— i preu opcional:
  sense preu no és 0) i moneda (per defecte, la de la instal·lació, que el formulari ja mostra). S'arxiven.
- **Línies i totals:** article del catàleg o text lliure, quantitat (3 decimals), unitat, preu, descompte de línia i un
  impost (o «sense impost» amb motiu), més un descompte global (percentatge o import) repartit entre les línies. Tot ho
  calcula el servidor en cèntims exactes, també mentre s'escriu; l'impost es calcula per tipus sobre la suma de bases.
  En una línia nova es proposa l'impost: mateix país que la societat → el tipus per defecte; un altre → el motiu per a
  clients de fora; país desconegut → res. Una línia sense impost ni motiu deixa el document «incomplet» (impostos i total
  desconeguts, mai 0) i no es pot emetre.
- **Factures:** esborrany (s'edita i s'esborra) → **Emet** → emesa (immutable) → anul·lada. Emetre demana les dades
  fiscals de la societat i del client (si en falta alguna, ho diu amb la llista), assigna el número consecutiu de la
  sèrie (sense forats, també amb dues emissions alhora), la data (avui si és buida) i el venciment,
  congela una còpia de l’emissor i del client i genera i desa el PDF. Des de la [v0.36.4](../product/v0.36.4/changelog.md),
  la data pot ser anterior a la de l’última factura. Una sèrie amb reinici anual impedeix tornar a un any anterior
  al darrer numerat. Abans d’emetre, el diàleg resumeix el que es
  consolida, calculat pel servidor: destinatari, número que tindrà, data, venciment, base, impostos i total (en una
  rectificativa, també la factura original, el que en queda ara i el que en quedarà, i si l'anul·la). Una emesa es corregeix amb **Rectifica** (motiu, pel total o parcial): una rectificativa de la seva
  sèrie, amb imports negatius; quan les rectificatives sumen tot el total, l'original queda anul·lada. La parcial parteix
  de les línies de la factura: es trien les que es corregeixen i, per a cada una, quant se'n redueix la base (import
  positiu, sense impostos, fins a la base de la línia); el servidor fa les línies de la rectificativa (mateix text i
  impost) i en mostra abans l'efecte («Es redueix en…», «Total resultant…»). L'esborrany que en surt es pot ajustar.
- **Cobraments:** «Registra un cobrament» (data, import, mètode, compte); n'hi pot haver diversos, mai més del pendent.
  L'estat de cobrament es calcula en llegir: pendent, parcial, cobrada i, amb pendent passat el venciment, vençuda (avís
  a qui té la marca, un cop per factura, sense import). Un cobrament equivocat s'esborra (auditat). La llista filtra per
  client, societat, estat, cobrament, dates i text.
- **PDF:** A4 amb Typst, la plantilla de la societat (logotip, color, peu, línia registral), les dades congelades,
  impostos per tipus amb «0 %» i «sense impost» separats (i el text legal de cada motiu), el compte bancari triat i, si
  es vol, una segona llengua (castellà o anglès) al costat del català. Un esborrany surt amb marca d'aigua i no es desa;
  el d'una emesa es genera un cop i sempre es baixa el mateix fitxer (amb el seu hash). Sense Typst al servidor no es
  pot emetre ni baixar cap PDF (`503 pdf_unavailable`) i la factura i Integracions ho expliquen.
- **Enviar:** «Envia» proposa destinataris (el correu de facturació del client), assumpte i text editables, i el correu
  surt amb el PDF adjunt per la bústia de sortida. Sense SMTP el diàleg ho diu i guia l'enviament a mà: «Baixa el PDF», envia'l pel teu
  compte i «Marca com a enviada» (un pressupost, al revés: primer es marca, que li dona el número, i després es baixa el
  PDF). La factura diu quan i a qui s'ha enviat.
- **Enllaços signats:** una URL `/d/<token>` que obre el PDF sense sessió fins que caduca (1–30 dies, 7 per defecte) o
  es revoca. Dos passos: crear-lo i compartir-lo («Copia l'enllaç», «Obre l'enllaç»; si el navegador no deixa copiar,
  queda seleccionat per copiar-lo a mà). Es mostra un sol cop; la llista en diu l'estat, els usos i el darrer ús.
- **Pressupostos:** des del client o del plantejat, amb les mateixes línies, descomptes i impostos. Esborrany →
  enviat (número de la sèrie en el primer enviament i PDF desat) → acceptat o rebutjat; «caducat» si passa la data de
  validesa. Editar-ne un d'enviat és «Crea una revisió»: la versió enviada es conserva de només lectura i el pressupost torna a
  esborrany amb el mateix número (`P-2026-0001 · v2`). «Marca com a acceptat» pot guanyar alhora el projecte plantejat,
  amb el net com a import acordat (tot o res; cal el permís d'imports).
- **Pla de facturació:** fites amb nom, percentatge o import (han de sumar el total) i data prevista. Mentre s'edita, el
  servidor diu el que hi ha assignat i el que falta («Assignat 90 % · Falta 10 %») i el que facturarà cada fita; treure el
  pla demana confirmació. Un pressupost
  acceptat es factura sencer, per fites o «el que queda»; les factures de totes les fites sumen exactament el pressupost,
  que mostra el facturat i el pendent.
- **Des del tancament del mes:** vegeu Economia.
- **Agents i assistent:** amb la marca (agent per agent), un agent crea i edita esborranys, catàleg, pla de fites i la
  factura des d'un pressupost directament; emetre, enviar, cobrar, acceptar o rebutjar, crear enllaços i facturar un
  tancament els proposa i ho aprova qui té la marca. Les eines MCP són al grup `Accounting` (fora dels per defecte).
  L'assistent porta factures, pressupostos i catàleg al nucli. **Proposa línies** (a l'esborrany d'un pressupost amb
  plantejat): un model llegeix la descripció del plantejat i el catàleg i proposa línies (sense preu conegut, buit) que
  la persona tria; no desa res. Només si hi ha model (el de l'assistent o el ChatGPT propi de la persona).
- **Document de la proposta:** a cada plantejat, els seus fitxers i «Genera un enllaç de pujada»: una URL `/u/<token>`
  de 30 minuts i un sol fitxer per pujar el document original des del telèfon, sense sessió (mateixos tipus, mides i
  antivirus que les pujades de client). Un agent el pot demanar per a la persona: l'MCP no porta fitxers.
- Spec: [accounting-invoicing](../product/specs/accounting-invoicing.md).

### Comptabilitat · factures recurrents (v0.39.0)

A **Vendes → Factures recurrents**, «Nou contracte» programa un concepte i una quota neta a la moneda de la
societat. Des de la fitxa del client s’arriba a la llista filtrada. Cada contracte genera les seves factures,
independentment dels pressupostos i del tancament mensual. Les bosses d’hores es continuen facturant al tancament.

- **Calendari.** Primer dia de servei pendent, cada 1–24 setmanes o mesos. Un trimestre són 3 mesos, un any en són
  12. L’aniversari recupera el 31 després del febrer. Amb mesos naturals, la primera quota parcial es prorrateja
  pels dies coberts dins del període. També es prorrateja l’última si s’acaba abans d’hora. Fi pel darrer dia
  inclòs, per nombre de períodes o sense data final. La previsió mostra fins a tres quotes sense reservar número.
- **Dates.** A l’avançada, el primer dia de servei. A període vençut, l’endemà del darrer dia, encara que caigui
  en festiu. La data d’operació és el primer o darrer dia cobert respectivament. El venciment segueix les condicions
  de pagament ordinàries. La línia de la factura identifica el període.
- **Automatització.** Cada contracte comença en mode esborrany. Una persona amb comptabilitat pot autoritzar
  l’emissió amb número i PDF o, amb SMTP i destinatari confirmat, també l’enviament. Canviar condicions, perdre
  el permís o desactivar el compte que ho ha autoritzat desactiva l’automatisme. Si canvia l’adreça autoritzada
  o el percentatge d’impost, es deixa l’esborrany per revisar. Una retirada no recupera correus que ja són a la cua.
- **Extres i canvis.** Un extra puntual només afecta la quota següent i obliga a revisar-ne l’esborrany. Les
  condicions noves afecten les quotes pendents. Pausar i reprendre omet les quotes de dates anteriors a la represa.
  Saltar consumeix un període. Finalitzar atura la sèrie. Si l’última quota s’ha preparat a l’avançada i cobreix el
  període sencer, es pot ampliar el termini mentre el servei sigui vigent. Després d’una última quota retallada
  cal un contracte nou amb inici l’endemà, per evitar buits.
- **Seguiment.** El planificador actua a partir de les 8 del matí, hora de la instal·lació. També es pot processar
  una quota vençuda des de la fitxa. Les quotes endarrerides es recuperen com a esborranys. Si falla la preparació,
  queda pendent. Si falla l’emissió, es conserva l’esborrany. Si falla la posada a la cua, es conserva l’emesa.
  L’historial de les últimes 50 quotes porta al document. Esborrar un esborrany o rectificar una factura no
  genera una altra quota. La data d’enviament indica l’encàrrec a la cua o el registre manual, sense acreditar recepció.
- [Especificació i contracte de l’API](../product/specs/recurring-invoices.md).

### Comptabilitat: despeses, proveïdors i recurrents (v0.27.0)
El que es gasta, amb el mateix registre de gestió i la mateixa marca: factures de proveïdor, tiquets, subscripcions,
desplaçaments i atencions, en una sola entitat. Whitespring no llegeix fotos (sense OCR ni visió), no consulta tipus de
canvi i no presenta models d'impostos; tipus, retencions i categories són configuració, res d'un país al codi.
- **Qui:** només amb la marca, al servidor (sense, `403`), també per API, MCP i l'assistent. Pestanyes Despeses,
  Proveïdors i Recurrents (a l'entrada Despeses des de la v0.29.0); a Configuració, Categories, Retencions i Període tancat. «Nova despesa» a la paleta d'ordres.
  Res surt al portal ni als avisos amb imports.
- **Categories** (comunes a la instal·lació): nom, tipus (general o atencions a clients), ordre i el percentatge de
  l'impost que és deduïble per defecte. La migració en crea 16 d'editables («Atencions a clients» al 0 %, la resta al
  100 %). S'arxiven; les despeses conserven la seva.
- **Proveïdors:** nom, raó social, NIF, país, adreça, correu, telèfon, notes i la categoria i la retenció que es
  proposen per a les seves despeses. Un NIF que ja té un altre proveïdor actiu (sense espais, punts ni guions) es desa
  igual amb un avís. Cerca per nom, raó social i NIF. S'arxiven.
- **Retencions** (per societat, cap de sembrada; les configura un admin amb la marca): nom, tipus (professional,
  lloguer, no resident, altres) i percentatge exacte.
- **Despesa:** societat, proveïdor (opcional), categoria (per defecte la del proveïdor), concepte, **tipus de
  justificant** (completa, simplificada qualificada, simplificada, tiquet, sense justificant), número del document, data
  del document i de l'operació, notes, venciment, projecte i «repercutible».
  - **Línies d'impost** (una o més, a la moneda del document): base, un impost de la societat o un percentatge lliure,
    quota i règim (normal, inversió del subjecte passiu, exempta, no subjecta). La quota es calcula; si el tiquet en
    diu una altra, mana la del tiquet si no s'allunya més de 0,02 del càlcul (si no, `400 tax_mismatch`). Exempta i no
    subjecta no porten impost. La inversió calcula la quota (amb el percentatge de la línia o el tipus per defecte de la
    societat), no es paga al proveïdor i es dedueix.
  - **Deduïble:** l'impost × el percentatge deduïble de la línia (per defecte el de la categoria), només amb una
    completa, una simplificada qualificada o en inversió; d'un tiquet o una simplificada, tot l'impost és cost i la
    resposta ho diu (`deductibleReason`).
  - **Retenció** (una per despesa, per defecte la del proveïdor si és de la mateixa societat): base (la suma de bases),
    percentatge i import. Resta de l'import a pagar, no del cost.
  - **Totals** calculats pel servidor en cèntims, a la moneda de la societat: base, impost pagat, impost autoliquidat,
    deduïble i no deduïble, retenció, total, a pagar i cost (base + impost no deduïble). També mentre s'escriu
    (vista prèvia), sense desar res.
  - **Moneda original** amb el canvi, la font (BCE, banc central, duana, banc, manual) i el dia. En una altra moneda
    sense canvi, la despesa és **incompleta**: es desa, però no té imports de la societat ni compta als totals, que
    diuen quantes n'hi ha.
  - **Número de registre** correlatiu per societat (sèrie `expense`, `D-{YYYY}-{N:4}`, reinici anual; l'any és el del
    dia que es registra), assignat en registrar-la amb la sèrie bloquejada: dues alhora reben números consecutius.
    Arxivar no l'allibera; una «per confirmar» no en té.
  - **Duplicats:** el mateix proveïdor i número de document que una altra activa es rebutja (`409 duplicate_expense`
    amb la despesa); sense número, la mateixa data, proveïdor, moneda i total es desa amb l'avís `possible_duplicate`.
- **Pagament i venciment:** «Marca com a pagada» amb el dia (mai futur), el mètode, el compte de la mateixa societat i,
  si es vol, el que ha carregat el banc (informatiu). Sense pagaments parcials. «Desfés el pagament» amb confirmació.
  L'estat (pendent, pagada, vençuda) es calcula en llegir; una pendent vençuda avisa un cop a cada persona amb la marca
  des de les 08:00 del dia següent.
- **Justificants:** diversos per despesa, amb l'origen (foto, escaneig, original electrònic); el fitxer es desa tal
  com arriba, amb el seu SHA-256. Retirar-ne un el desvincula (es conserva al disc i a l'auditoria). La llista i la fitxa
  diuen «Sense justificant» i es pot filtrar. Tres camins, un sol servei: des de la fitxa o el formulari curt (al mòbil
  ofereix la càmera), per API amb un token (el bot) i per un **enllaç de pujada d'un sol ús** (`/u/<token>`, 30 minuts,
  un fitxer) que un agent dona a la persona. Una foto és una còpia de treball: la pàgina recomana conservar l'original.
- **Projecte i cost directe:** una despesa registrada, completa i no arxivada amb projecte n'és el cost directe
  (import = cost, data del document, «repercutible»), creat, canviat i retirat en la mateixa transacció. Amb el mes del
  projecte tancat, `409 period_locked`; en una altra moneda que la del projecte, `409 currency_mismatch`. Des del
  projecte, aquest cost no es pot tocar (`409 managed_by_expense`) i diu «Ve d'una despesa». El selector només dona id,
  nom, client i moneda.
- **Projectes d'àrees privades:** un projecte d'una àrea d'empresa només per a membres només s'ofereix i s'accepta a qui
  el veu (membre o participant); a la resta, la despesa en mostra «(d'una àrea privada)» sense el nom. Mai projectes
  d'àrees personals.
- **Arxivar** (amb motiu i confirmació), mai esborrar: surt dels totals, de la llista i de les exportacions (que la
  poden incloure marcada) i treu el cost directe. Es pot restaurar.
- **Recurrents** (subscripcions, lloguer, assegurances): plantilla (proveïdor, categoria, línies estimades, retenció,
  projecte), cada N mesos, trimestres o anys des d'una data (el 31 cau a l'últim dia del mes i hi torna), i dies d'avís
  (3 per defecte). El planificador avisa abans i, el dia, crea una despesa **per confirmar** (sense número, cost directe
  ni totals), una sola per renovació encara que corri dues vegades; si ha estat aturat, fa les renovacions perdudes.
  «Confirma» amb l'import real li dona el número. Arxivar-la atura els avisos i les despeses noves.
- **Període tancat** per societat (un admin amb la marca, amb motiu, auditat): amb la data del document fins al dia
  tancat no es pot crear, confirmar, arxivar ni restaurar una despesa registrada ni canviar-ne els camps fiscals
  (`409 period_closed`); el pagament, les notes, el venciment, la revisió i els justificants, sí. Una renovació que hi
  cau no es crea: avança la data i avisa.
- **Exportacions i resum:** llibre de factures rebudes (una fila per línia d'impost, només registrades) i retencions per
  perceptor i trimestre, en CSV (fórmules neutralitzades) i JSON; resum per categoria (base, impost deduïble i no
  deduïble, cost), el total anual de les atencions a clients (el límit l'aplica el gestor) i quantes n'hi ha
  d'incompletes i per confirmar. A Despeses, «Exporta» i «Per categoria».
- **Agents i assistent:** amb la marca, un agent fa directament tot el que no és configuració (registrar, editar,
  pagar, confirmar, justificants, enllaços de pujada, proveïdors, categories, recurrents): registrar no mou diners. El
  que registra o confirma un agent (o un assistent OAuth) neix **per revisar**; una persona ho marca revisat (filtre «Només
  per revisar»). Des d'una foto: l'agent llegeix el tiquet, crea la despesa i dona l'enllaç per pujar la foto.
  L'assistent intern actua com la persona (no queda per revisar) i porta `createExpense` i `listExpenses` al nucli; arxivar,
  desfer un pagament i retirar un justificant els deixa pendents de confirmar.
- **Avisos** (push per defecte): despesa vençuda, recurrent a punt de renovar-se i despesa per confirmar; i, sense push
  per defecte, renovació que no s'ha pogut crear. Al títol, el proveïdor o el concepte, mai imports.
- Spec: [accounting-expenses](../product/specs/accounting-expenses.md).

### Comptabilitat: actius i amortitzacions (v0.28.0, publicada 2026-12-03)
El que té l'empresa i quant val, amb el mateix registre de gestió i la mateixa marca: equips, programari, mobiliari.
L'amortització és **lineal i informativa**: cap taula legal al codi (vides i rangs són configuració), cap altre mètode,
cap assentament, i la regularització de l'impost d'un bé d'inversió només s'anota, no es calcula.
- **Qui:** només amb la marca, al servidor (sense, `403`, també amb «Imports» o per a un agent sense la marca), també per
  API, MCP i l'assistent. Pestanya «Actius» (a Despeses, després de Recurrents); a Configuració, «Categories d'actiu» i, a cada
  societat, «Amortització». «Nou actiu» a la paleta d'ordres. Cap ruta toca projectes; res surt al portal ni als avisos.
- **Categories d'actiu** (comunes a la instal·lació, qualsevol amb la marca, agents inclosos): nom, material o
  intangible, vida proposada en mesos (1–1200) i, si es vol, un rang en anys (1–100, mínim ≤ màxim). La migració en crea
  sis d'editables, sense rangs: Equips informàtics (48 mesos), Programari (60), Mobiliari (72), Instal·lacions (96),
  Vehicles (72) i Altres (60). S'arxiven; els actius conserven la seva.
- **Amortització de la societat** (només un admin amb la marca): el primer mes i el de la baixa **per dies** (per
  defecte) o **sencers**, i un llindar opcional a partir del qual es suggereix convertir una despesa en actiu.
- **Actiu:** societat (i la seva moneda), número d'inventari (`A-{N:4}`, sèrie `asset` de cada societat, sense reinici
  anual; dues altes alhora reben números consecutius; arxivar no l'allibera), nom, categoria, dates d'adquisició i d'inici
  d'ús (per defecte, la d'adquisició), cost, residual (per defecte 0, < cost) i vida en mesos (per defecte, la de la
  categoria); a la fitxa, la persona que el té, número de sèrie, ubicació, notes, bé d'inversió i fi de la regularització.
  Una vida fora del rang de la categoria es desa igual amb un avís. Estat derivat: en amortització, amortitzat, donat de
  baixa o arxivat.
- **Actius d'abans:** «Ja estava en ús» amb l'acumulat fins al final d'un mes; el quadre de Whitespring comença el mes
  següent. Fins a aquella data, el valor és desconegut (mai 0): la llista el compta apart.
- **Quadre:** calculat pel servidor cada cop que es llegeix (mai es desa), en cèntims exactes: per a cada mes, la quota,
  l'acumulat i el valor net; la suma de quotes és cost − residual al cèntim (acumulat objectiu arrodonit, meitat lluny de
  zero; amb un inici a mig mes per dies, el mes següent a l'últim sencer s'emporta el que queda). Vista prèvia mentre
  s'escriu, sense desar. La fitxa el mostra per anys plegables.
- **Des d'una despesa:** a la fitxa d'una despesa registrada, activa, completa i sense projecte, «Converteix en actiu»
  obre un diàleg amb una fila per actiu (nom, categoria, cost, inici d'ús, persona), el disponible repartit a parts
  iguals; els actius hereten la societat, la data del document com a adquisició i l'enllaç amb la despesa (els
  justificants de compra continuen a la despesa i la fitxa d'actiu hi enllaça). La suma dels actius mai passa del cost
  de la despesa, ni amb dues conversions alhora. Després, la despesa no pot agafar projecte, arxivar-se ni baixar de
  cost. Amb el llindar de la societat posat, una despesa que hi arriba ho suggereix.
- **Revisions:** «Revisa la vida útil» canvia la vida total i/o el residual des d'un mes, amb motiu: el que ja s'ha
  amortitzat es manté i la resta es reparteix en la vida nova. No s'editen ni s'esborren; un error es corregeix amb una
  altra. Corregir els valors inicials és una edició mentre cap mes afectat no és tancat.
- **Baixa:** «Dona de baixa» amb la data, el tipus (venda, rebuig, pèrdua o robatori, donació) i, si es vol, l'import
  obtingut i la factura de venda (una factura emesa de la mateixa societat). L'amortització s'atura aquell dia i la
  fitxa en diu el resultat en paraules (benefici o pèrdua = import − valor net el dia). «Desfés la baixa» amb
  confirmació. Un actiu donat de baixa no accepta canvis fiscals ni revisions.
- **Arxivar** un actiu entrat per error (amb motiu i confirmació), mai esborrar: surt de les llistes, del resum i de les
  exportacions, i no compta al límit de la despesa. Es pot restaurar si encara hi cap.
- **Període tancat:** el de les despeses de la societat també protegeix l'amortització: res que canviï una quota d'un mes
  tancat (crear, convertir una despesa del període, canviar un camp fiscal, arxivar, restaurar, revisar, donar de baixa,
  desfer-la, canviar la prorrata) passa (`409 period_closed`); nom, categoria, persona, sèrie, ubicació, notes, bé
  d'inversió i fitxers, sempre. La fitxa ho diu i no ofereix el que fallaria.
- **Fitxers** (la garantia, una foto del número de sèrie): mateixa política de tipus, mida i antivirus que els
  justificants; retirar-ne un el desvincula i es conserva al disc.
- **Llista i resum:** cerca (nom, inventari, número de sèrie), filtres de categoria, estat, persona i societat, i el peu
  amb el cost, l'acumulat, el valor net i la quota del mes dels actius en ús, per moneda. El resum de despeses («Per
  categoria») treu del cost la part convertida en actius, la posa a «Inversions» i hi afegeix l'«Amortització del
  període» per categoria d'actiu.
- **Exportacions** («Exporta» a la llista): el registre d'actius de l'any (acumulat a l'inici, amortització de l'any,
  acumulat i valor net a final d'any o a la baixa, baixa i resultat, bé d'inversió, despesa i proveïdor; quadra amb el
  quadre i amb el resum) i el quadre per mesos d'un rang (com a molt 120 mesos), en CSV (fórmules neutralitzades) i
  JSON.
- **Agents i assistent:** amb la marca, un agent fa directament tot el que no és la configuració de la societat
  (categories, registrar, convertir una despesa, revisar, donar de baixa, arxivar, exportar): no mou diners. Els fitxers
  es pugen a l'app (l'MCP no porta fitxers). L'assistent troba les eines d'actius per frases («registra un actiu»,
  «converteix la despesa en actiu», «dona de baixa el portàtil», «quadre d'amortització») i deixa pendents de confirmar
  la baixa, desfer-la, arxivar un actiu o una categoria i retirar un fitxer.
- Spec: [accounting-assets](../product/specs/accounting-assets.md).

### Comptabilitat: inici, tresoreria i navegació (v0.29.0, publicada 2026-12-04)
Un resum de tota la comptabilitat a l'entrada del mòdul, com l'inici d'Akaunting, i els comptes de cada societat amb el
seu saldo. Res no es connecta al banc (ni conciliació, ni importació d'extractes) i res no es converteix de moneda.
- **Qui:** només amb la marca, al servidor (sense, `403`, també amb «Imports» o per a un agent sense la marca; les
  pàgines responen 404 i el menú no té el grup), també per API, MCP i l'assistent. Cap ruta toca projectes; res surt al
  portal ni als avisos.
- **Navegació:** «Comptabilitat» és un grup propi del menú, entre «Projectes i clients» i «Empresa», amb quatre
  entrades: **Inici** (`/accounting`), **Vendes** (`/accounting/sales`: Factures, Pressupostos i Catàleg), **Despeses**
  (`/accounting/expenses`: Despeses, Proveïdors, Recurrents i Actius) i **Configuració** (`/accounting/settings`, la
  d'abans, sense pestanyes); des de la v0.41.0, també **Personal i socis** (`/accounting/people`), després de Despeses. Cada entrada queda marcada també a les fitxes que en depenen (factura i pressupost →
  Vendes; despesa i actiu → Despeses; compte → Inici); al carril reduït el rètol diu «Comptabilitat · …». Cada pàgina
  recorda la seva pestanya al navegador, i `?tab=` i `?clientId=` funcionen com abans. Els enllaços antics
  `/accounting?tab=…` redirigeixen (també des del servidor) a la pàgina que té la pestanya, amb el client; `tab=config`
  porta a Configuració. La paleta d'ordres té les quatre entrades, i la targeta del client, les tornades de les fitxes i
  els avisos de despeses recurrents apunten a les adreces noves.
- **Inici** (ordre de la v0.35.0, a partir de l'inici d'Akaunting): capçalera amb la societat, el període (Aquest any
  per defecte · Aquest mes · Aquest trimestre · Trimestre passat · Últims 12 mesos · Any passat · Interval; com a molt 36
  mesos) i la moneda (l'adreça diu sempre la societat, el període i el criteri: un enllaç obre la mateixa vista, i el que
  no diu és el valor per defecte). A sota, en aquest ordre:
  1. **«Avui · 7 de desembre — Sigui quin sigui el període»:** **Per cobrar** i **Per pagar**, dues targetes costat a
     costat (una sota l'altra si no tenen uns 22rem cadascuna: amb text gran, sempre). Cada una: el total pendent
     d'avui amb quants documents, una barra única amb la part no vençuda (sorra) i la vençuda (coral ratllat; una part de
     menys de l'1 % es marca amb una osca), i a sota «No vençut» i «Vençut ▾» amb imports i documents. «Vençut ▾»
     desplega el desglossament per dies de retard (1–30, 31–60, 61–90 i més de 90, amb import i documents); l'import
     vençut obre la llista vençuda i «Mostra-ho tot», la pendent. Sense res pendent, una línia que ho diu.
  2. **Flux de caixa** del període, sempre de caixa: entrades en barres cap amunt (sàlvia), sortides cap avall (coral) i
     la «Variació de caixa» (entrades − sortides) com a línia al mateix eix; a la dreta (a sota en una pantalla
     estreta), «Totals del període»: Entrades − Sortides = Variació, del servidor (`cashTotals`).
  3. **Resultat del període**, amb el commutador **Facturat | Cobrat i pagat** al costat (meritació i caixa; es recorda;
     és el «Criteri de càlcul»): Resultat, Ingressos i Despeses («Ingressos menys despeses del període, amb
     amortització. No és el saldo dels comptes.»; a caixa, «Variació de caixa», entrades menys sortides; amb signe; si
     deixa fora amortització o despeses sense canvi, «Resultat provisional» i, sota l'import, «… el resultat pot
     disminuir.» amb l'enllaç per revisar-ho; si n'hi ha, una línia amb el vençut d'avui: «Vençut: … per cobrar · … per
     pagar», cada part un enllaç; en una targeta estreta, ingressos i despeses en una fila i el que compten darrere «Com
     es calcula?»).
  4. **Comptes:** el saldo d'avui de cada compte actiu, a la seva moneda, en files que obren els seus moviments: primer
     el compte per defecte, després els que estan en negatiu i els de saldo més gran; tres, els negatius i «Mostra'n N
     més».
  5. **Detall del període:** a Facturat, **Ingressos i despeses** per mes en parelles des del zero (els ingressos amb el
     seu signe: poden ser negatius si un mes té més rectificatives que factures, i llavors una nota ho diu; les
     despeses cap avall amb vora discontínua) i el resultat com a línia; a Cobrat i pagat ja ho diu el flux de caixa.
     Després, «Despeses per categoria» (sense amortització, amb la conciliació amb el total) i «Ingressos per client»
     (els cinc primers i «altres»; a caixa, «Pagaments per categoria» i «Cobraments per client»), cada fila un enllaç a
     la seva llista, que llavors té per títol el que mostra («Factures vençudes», «Despeses de Lloguer») amb la
     societat, les dates i quantes sota.
  6. **Activitat recent:** les cinc últimes factures —amb el total i, si en queda, el pendent—, despeses i cobraments,
     sigui quin sigui el període.

  A cada gràfic de mesos hi ha un mes triat (l'últim amb moviment): «‹ ›», el desplegable (el nom sencer sempre es veu)
  o un clic a la columna del mes; els seus valors surten en una frase (pantalla ampla) o en tres valors amb nom (estreta)
  i, per a un lector de pantalla, en una sola regió `polite` («Flux de caixa — Desembre del 2026: entrades … · sortides
  … · variació …», precedida del rang quan el dibuix canvia de finestra). Sota el dibuix, com es llegeix («Sortides dibuixades cap avall; imports en positiu.») i una frase amb
  el màxim i el mínim dels mesos amb moviment (amb els empats: «3 mesos amb 0,00 €»). L'escala va del valor més baix al
  més alt amb el 0 sempre marcat. El dibuix mostra 12 mesos (6 o 3 si l'espai útil, en unitats de text, és estret: text
  gran al mòbil), amb el rang visible («Gràfic: juliol – desembre del 2026») i «‹ ›»; l'escala, la frase, els totals i
  la taula són de tot el període. Si no hi cap cada mes, l'eix en posa un de cada dos («gen., març, maig…»), mai una
  inicial, i el mes triat sempre hi té etiqueta.

  Una societat que no ha registrat mai res (cap factura, despesa, cobrament ni moviment de tresoreria, cap compte amb
  saldo inicial: `firstSteps`, del servidor) comença amb tres primers passos; un període sense cap registre
  (`hasActivity`, per registres i no per imports) té el detall en una línia. Si l'Inici no es pot carregar, ho diu («No hem pogut carregar l'Inici.») amb «Torna-ho a provar». Amb una moneda que no és la de la societat no
  hi ha resultat: mana «Ingressos en USD» i el resultat diu que no està disponible (les despeses es registren a la
  moneda de la societat); sense res al període, el detall és una sola línia que ho diu. Cada
  xifra porta a la llista filtrada (per cobrar vençut → Vendes › Factures amb `paymentStatus=overdue`; per pagar vençut
  → Despeses amb `payment=overdue`; incompletes → `incomplete=true`). Tot ho calcula el servidor en una sola lectura
  (`GET /accounting/dashboard`); la pàgina només ho pinta.
  - **Meritació:** ingressos = base (`net_total`) de les factures i rectificatives emeses, per data de factura (les
    rectificatives resten). Una factura anul·lada també compta: a Whitespring només s'anul·la amb la seva rectificativa
    sencera, que ja la resta el mes que s'emet (treure-la també la restaria dues vegades); així els ingressos del període
    són exactament la base del registre de factures emeses. Els esborranys, mai. Despeses = cost de les despeses
    registrades i no arxivades per data del document, sense la part convertida en actius, més l'amortització del
    període (com «Per categoria»); les inversions del període es mostren apart, informatives. Resultat = ingressos −
    despeses.
  - **Caixa:** ingressos = cobraments pel dia de cobrament (també d'una factura després anul·lada: els diners van
    entrar) + ajustos positius dels comptes; despeses = despeses pagades pel dia de pagament (el que va carregar el banc
    o, si no, el que calia pagar) + ajustos negatius. Les transferències mai compten. Els ajustos compten pel dia que es
    van fer, també si són d'abans de la data inicial del compte.
  - **Moneda:** res no es converteix. Factures i cobraments compten a la seva moneda: amb una altra moneda que la de la
    societat, l'inici en dona els ingressos i el per cobrar, i les despeses (que només existeixen a la moneda de la
    societat) **no s'apliquen**: la pàgina ho diu en lloc de pintar 0 (a caixa només hi compten els ajustos negatius dels
    comptes d'aquella moneda). S'ofereixen les monedes de les factures, les dels comptes actius i la de la societat.
  - **Desconegut ≠ 0:** les despeses incompletes (d'una altra moneda sense canvi, o pagades sense import conegut) no
    sumen i se'n diu el nombre; també el dels actius amb part de l'amortització del període desconeguda. Per pagar
    compta apart les despeses sense pagar d'import desconegut, i a «Últims» una despesa incompleta no té import, mai 0.
    També es diu quants cobraments i despeses pagades del període no tenen compte.
  - Per cobrar i per pagar són una foto d'avui (no depenen del període) i coincideixen amb els filtres de vençudes de les
    llistes. Per pagar és a la moneda de la societat.
- **Gràfics:** Unovis (Apache-2.0), només al navegador i només a l'Inici. Cada gràfic té títol, una descripció lligada al
  dibuix (com es llegeix, el rang si en mostra una part i la frase), llegenda amb text i marques (mai només color: la
  vora discontínua, el ratllat, la línia amb punts) i «Mostra la taula mensual» amb una taula de les mateixes xifres i
  els totals; un mes sense dada no té barra i a la taula diu «—», mai 0. Colors del tema en clar i fosc (la línia, en
  pissarra pròpia, no el color de la marca), sense animació si la persona en demana menys, sense tooltips (tot és
  accessible amb el teclat i el tacte) i sense desplaçament lateral a 320 px ni amb el text al 200 %.
- **Comptes de tresoreria** (Configuració › Comptes; crear-los i editar-los és d'un admin, en persona, amb la marca):
  cada compte d'una societat és un **banc**, una **caixa** o una **targeta**, amb moneda, saldo inicial amb signe i la
  data d'aquest saldo (per defecte avui). L'IBAN només és obligatori (i es comprova) per a un banc; caixa i targeta
  l'accepten si se'n posa. Només un banc pot ser el compte per defecte, i les factures i els pressupostos només ofereixen
  i accepten bancs (l'IBAN surt al PDF); els cobraments i el pagament de despeses ofereixen tots els comptes actius. Els
  comptes que ja existien són bancs amb saldo inicial 0 el dia que es van crear. La moneda d'un compte ja no es pot
  canviar quan hi ha passat algun moviment (`409 currency_in_use`). S'arxiven, mai s'esborren: un compte arxivat conserva
  el saldo i els moviments, però no n'accepta de nous. Cada compte de la llista enllaça a la seva fitxa.
- **Moviments i saldo** (fitxa `/accounting/accounts/{id}`): els moviments d'un compte **es deriven** del que ja hi ha
  —cobraments rebuts al compte (+) i despeses registrades i no arxivades pagades des d'ell (− el que va carregar el banc
  o, si no, el que calia pagar)— més els **manuals**: la **transferència** entre dos comptes actius de la mateixa
  societat i la mateixa moneda (resta a l'origen i suma al destí) i l'**ajust** d'un compte amb concepte (comissions,
  aportacions, correccions; entrada o sortida). Saldo a un dia = saldo inicial + moviments des de la data inicial fins
  aquell dia, a la moneda del compte. Un moviment anterior a la data inicial no compta i el compte diu quants n'hi ha; el
  que no és de la moneda del compte (una despesa pagada des d'un compte en dòlars, una despesa incompleta sense import
  carregat) tampoc, i també es compta apart. Els manuals no s'editen (s'esborren, amb confirmació, i es tornen a crear),
  mai són futurs (`400 moved_on_future`) i un compte d'una altra societat, arxivat, repetit o d'una altra moneda és
  `400 invalid_account`. La fitxa: saldo d'avui i inicial amb els avisos en paraules; moviments d'un període (per
  defecte els últims 90 dies, com a molt 366) amb el saldo després de cada un, entre «Saldo anterior» i «Saldo al final
  del període», el document enllaçat i «Entrada/Sortida» en text; «Transferència» i «Ajust» (diàlegs; només amb el
  compte actiu) i «Exporta».
- **Exportacions** (CSV amb fórmules neutralitzades i JSON; cadascuna, una sola lectura): a Vendes › Factures,
  «Exporta» (per defecte el trimestre actual; com a molt 366 dies, `400 invalid_date_range`) dona el **registre de
  factures emeses** (factures i rectificatives emeses o anul·lades per data de factura, una fila per tipus d'impost amb
  base i impost, client i NRT tal com es van emetre, i el total, el cobrat i el pendent d'avui a la primera fila de cada
  document; totals per moneda i per tipus) i el **registre de cobraments** (data, factura, client, import, moneda,
  mètode i compte; la nota interna no hi surt). A la fitxa d'un compte, els seus moviments del període amb el saldo. Un
  número negatiu ja no porta apòstrof al CSV (una rectificativa continua sent un número).
- **Agents i assistent:** amb la marca, un agent llegeix l'inici, els comptes, els moviments i els registres (sempre en
  JSON) i anota transferències i ajustos directament (anoten, no mouen diners); crear i editar comptes és d'un admin en
  persona. L'assistent troba les eines amb «com anem», «resum de comptabilitat», «pendent de cobrar», «saldo»,
  «transferència», «passa … del banc a la targeta», «comissió del banc», «moviments» o «registre de factures», i deixa
  pendent esborrar un moviment fins que la persona ho confirma.
- Spec: [accounting-treasury](../product/specs/accounting-treasury.md).

### Comptabilitat: nòmines i dividends (v0.41.0)
Les nòmines que la societat paga i el que reparteix als socis, registrats tal com els diu la gestoria. Whitespring no
calcula nòmines ni presenta la CASS ni l'IRPF: anota el que diu cada nòmina, comprova que quadra i en mou el net de la
tresoreria.
- **Qui:** només amb la marca de comptabilitat, al servidor, com la resta del mòdul (també per API, MCP i l'assistent).
  Registrar, editar i pagar és directe també per als agents amb la marca; esborrar una nòmina o un dividend i arxivar
  un empleat o un soci es confirmen. Els percentatges per defecte només els canvia una persona administradora.
- **Personal i socis** (`/accounting/people`, una entrada nova del grup Comptabilitat): pestanyes **Nòmines**,
  **Dividends**, **Empleats** i **Socis**; amb més d'una societat, un selector a dalt. Els formularis s'obren a la
  mateixa pàgina, com els de Proveïdors.
- **Empleats:** nom, NIA, document, número de la CASS, IBAN, correu, dates d'alta i baixa i, si cal, la persona de
  l'equip que és (només un vincle: no dona accés). S'arxiven, mai s'esborren.
- **Nòmina:** empleat, mes, tipus (ordinària, paga extra o liquidació; una sola ordinària per empleat i mes), brut,
  CASS (base = el brut si no es diu; 6,5 % del treballador i 15,5 % de l'empresa per defecte, editables per nòmina i per
  societat a Configuració › Nòmines; si la nòmina diu un altre import, mana), retenció d'IRPF (l'import de la nòmina,
  mai calculat), altres deduccions amb concepte i notes. Mentre s'escriu, el servidor en dona la CASS, el **net**
  (brut − CASS treballador − IRPF − altres, mai negatiu) i el **cost per a l'empresa** (brut + CASS empresa). «Ja s'ha
  pagat» demana la data (mai futura) i el compte (actiu, de la societat i en la seva moneda): el net en surt a
  tresoreria aquell dia («Nòmina pagada» als moviments del compte). La CASS i l'IRPF retinguts surten quan es liquiden
  (avui, com un ajust). La llista d'un any té els totals del servidor i diu quines falten per pagar.
- **Dividends:** soci, tipus (dividend, dividend a compte o altra distribució), exercici, data de pagament, brut,
  retenció (0 per defecte) i el compte o la targeta d'on surt el net («Dividend pagat» als moviments). Socis: nom, NRT,
  participació opcional (els actius sumen com a molt el 100 %) i persona de l'equip.
- **Al resultat:** el cost d'una nòmina és **despesa de personal**: a l'Inici suma a les despeses pel mes de la nòmina
  (a «Cobrat i pagat», el net pagat pel dia del pagament), amb una línia «Personal (nòmines)» a «Despeses per
  categoria» i una frase que en diu l'import; al resum de despeses, un bloc a part. Un dividend **mai** és despesa ni
  resta del resultat: l'Inici en diu l'import a part. Cap dels dos surt als llibres de factures rebudes ni de
  retencions, ni a cap import d'IGI.
- **Període tancat:** una nòmina d'un mes tancat no es crea, ni se'n canvien els imports, ni s'esborra (el pagament sí
  que es pot anotar); un dividend d'una data tancada, tampoc.
- **Agents i assistent:** totes les rutes són eines MCP (menys els percentatges per defecte); l'assistent les troba amb
  «nòmina», «sou», «empleat», «CASS», «IRPF», «dividend», «repartiment» o «soci».
- Spec: [payroll-dividends](../product/specs/payroll-dividends.md).

### Portal de client
Refet a la v0.48.0: el client veu de seguida què li toca i com va; l'equip ho porta tot des d'una pestanya.

- **Tot neix privat.** L'equip prepara esborranys («Com va», novetats, versions, peticions, fites, enllaços, persona de
  contacte) i els publica junts, tot o res, amb un sol avís i un sol correu per persona (permís «Publicació»). Si algú ha
  canviat un esborrany mentrestant, no surt res i es torna a ensenyar. Cada cosa publicada es pot retirar des de
  l'historial, que diu què quedarà a la vista.
- **Què hi troba el client**, només dels projectes concedits amb el portal obert: «Et toca a tu» (versions per aprovar i
  peticions, amb la data), com va en una frase, el camí de fites, novetats, enllaços i la persona de contacte; **Fitxers**
  (tots, amb versions i «Baixa-ho tot» en un ZIP) i **Converses** (cada tema amb el seu fil i el que no ha llegit). Un
  projecte acabat es continua consultant, amb el correu de la persona de contacte o el d'ajuda de Configuració.
- **Versions:** un fitxer o una adreça web, amb aprovació opcional i data de resposta. El client la mira a pantalla
  completa, la compara amb l'anterior i l'aprova o demana canvis. Els PDF s'obren a part (sense miniatura).
- **Peticions al client:** fitxers, fotos, un text o una resposta curta, amb data. El que envia es pot retirar fins que
  l'equip ho mira. **Recordatoris** manuals, com a molt un al dia per element.
- **«Escriu-nos»:** un dubte, un canvi o un problema, amb un sol camp. Els fitxers passen per l'antivirus (si n'hi ha) i
  per la quota.
- **La pestanya Portal del projecte:** «Ens toca», «Esperem» i «Ja fet», afegir coses, publicar i, al costat, la
  previsualització amb les mateixes pantalles i projeccions que el client. La primera vegada, tres passos (què feu, què hi
  surt, qui ho veurà) i «Revisa i obre'l», que publica i obre alhora.
- **Pausar:** el client deixa de veure el projecte; el que es publica o es respon mentrestant s'entrega un sol cop en
  reobrir, igual que quan algú accepta la invitació més tard.
- **Accessos:** la pestanya Portal del client diu qui hi entra i a què. Un projecte amb portal ja no pot canviar de client.
- Les respostes del portal són projeccions explícites: mai costos, marges, estimacions, tasques internes ni hores
  detallades. Comentaris interns i de client són audiències separades i immutables.
- No hi són (decidit): factures i pressupostos, hores, última visita del client, recordatoris automàtics ni push per als clients.
- **Límits coneguts:** tancar una sol·licitud amb un motiu mentre el portal està en pausa no s'afegeix a l'avís de
  reobertura (el motiu sí que es veu en entrar), i les respostes entregades en reobrir no marquen la conversa com a no llegida.
- Specs: [client-portal](../product/specs/client-portal.md); d'abans, [economia-i-portal](../product/specs/economia-i-portal.md)
  i [portal-client](../product/specs/portal-client.md).

### Avisos i correu
- Avisos dins l'app (campana) i, si hi ha SMTP, per correu, amb preferències per tipus. Correu per bústia de sortida a PostgreSQL: un error de correu mai fa fallar l'acció.
- Per a l'equip, també com a notificació push si la instal·lació té claus VAPID (vegeu «App instal·lable»).
- **La campana (v0.36.3):** el panell s'obre amb un toc encara que el botó no prengui el focus (Safari a l'iPhone,
  l'iPad i el Mac), es tanca tocant fora o amb Esc (el focus torna a la campana) i, al mòbil, és un full de l'amplada
  de la pantalla, sota la capçalera i per sobre de la barra de pestanyes. Un selector «Recents / No llegits primer»
  tria l'ordre: amb «No llegits primer», els no llegits van a dalt i els llegits a sota de «Ja llegits», cada grup del
  més recent al més antic. La tria es recorda per persona en aquell navegador. Al mòbil, el menú «Més» té una entrada
  «Avisos» amb el nombre de no llegits que tanca el menú i obre el panell. L'API accepta el mateix ordre
  (`order=recent|unread_first` a `GET /me/notifications` i `GET /portal/notifications`; per defecte, `recent`).
  Spec: [notifications-mobile-order](../product/specs/notifications-mobile-order.md).
- **Marcar un avís com a llegit sense obrir-lo (v0.38.0):** a la campana de l'equip, cada avís no llegit té un botó ✓
  «Marca com a llegit» (44 px al dit); al tàctil, lliscar la fila a l'esquerra més de 80 px fa el mateix (un
  desplaçament sobretot vertical és la llista que es mou, no un lliscament). Fa servir la crida de sempre
  (`POST /me/notifications/read` amb l'id) i el focus torna a la fila. La campana del portal no canvia. Spec:
  [visual-redesign](../product/specs/visual-redesign.md).
- Spec: [us-diari](../product/specs/us-diari.md).

### App instal·lable (v0.25.0)
- **És la mateixa app web** (PWA): s'instal·la des del navegador a Mac, Windows, iPhone, iPad i Android, sense cap
  botiga. Una sola app per a tothom: s'obre a «Avui», i un usuari de client va al portal com sempre.
- **Instal·lar-la:** el botó «Instal·la l'app» de la fila del compte (i una targeta a la pàgina d'avisos del portal)
  obre un diàleg. A Chrome i Edge hi ha el botó «Instal·la»; a l'iPhone, l'iPad i el Safari del Mac, els passos
  escrits («Comparteix» → «Afegeix a la pantalla d'inici»; «Fitxer» → «Afegeix al Dock»). No es mostra quan l'app ja
  corre instal·lada. A iOS l'app instal·lada demana iniciar sessió un cop.
- **Dreceres de la icona:** Avui, Tasques, Planificació i Temps (Android en mostra tres; iOS, cap).
- **Identitat** (Configuració → General, només administració): «Nom curt de l'app» (fins a 12 caràcters; buit = el
  nom visible) i «Icona de l'app», una imatge quadrada de 512 px o més amb vista prèvia quadrada i rodona. Sense
  icona pròpia, la marca neutra de Whitespring. La mateixa icona fa de favicon. La finestra pren el to de la
  superfície de l'app (clar o fosc), no el color de marca. Les apps ja instal·lades conserven la icona antiga fins
  que es tornen a instal·lar o el sistema l'actualitza.
- **Sense connexió, amb l'app oberta:** una franja «Sense connexió» a dalt; el que s'ha escrit es conserva i res es
  desa en local. Quan el servidor torna a respondre, la franja marxa i les dades es rellegeixen soles; si hi ha un
  diàleg obert o canvis sense desar, no es toca res i la franja ofereix «Actualitza les dades». El temporitzador
  rellegeix el servidor.
- **Sense connexió, en obrir l'app:** on hi ha service worker, una pàgina pròpia «Sense connexió» amb «Torna-ho a
  provar», que es recupera sola. El worker només respon càrregues de pàgina i només desa aquesta pàgina: mai HTML
  d'una persona, respostes de l'API ni fitxers. On es registra ho tria la instal·lació (`PWA_WORKER`): `all` (a tot
  arreu), `push` (només als dispositius amb el push activat; valor per defecte fins que es mesuri en un mòbil real)
  o `off`.
- **Versió nova:** una franja «Hi ha una versió nova» amb «Recarrega». Mai recarrega sola, i «Recarrega» pregunta
  sempre abans: on l'app sap que hi ha canvis sense desar ho diu («Vols descartar els canvis?»); a la resta de
  pàgines, que no en porten registre, pregunta igualment («Vols recarregar la pàgina ara?»).
- **Insígnia:** on la plataforma ho admet, la icona porta el nombre d'avisos sense llegir, el mateix que la campaneta:
  el total que compta el servidor (`GET /me/notifications/unread-count`), no només els de la llista que es veu, i el
  mateix que porta un push.
  Amb l'app oberta la posa la campaneta; amb l'app tancada, el número arriba amb cada push (pendent de comprovar en
  un dispositiu real).
- **Notificacions push (opcional, només l'equip):** apagades sense claus VAPID, i Integracions ho diu. Cada persona
  les activa per dispositiu a Configuració → Avisos, a la targeta «Notificacions en aquest dispositiu»: «Activa les
  notificacions en aquest dispositiu» demana el permís del navegador en aquell clic i el dispositiu surt a «Els meus
  dispositius», on se'n pot treure qualsevol (també des d'un altre) i «Envia una prova» diu què ha respost el servei
  de notificacions. Quan no es poden activar, la targeta diu per què amb paraules: la instal·lació no té claus,
  `PWA_WORKER=off`, el navegador no les admet, l'iPhone o l'iPad les obre en una pestanya (cal instal·lar l'app a la
  pantalla d'inici primer, i el botó n'explica els passos) o el permís està blocat (i com tornar-lo a donar).
- **Què porta un push:** el titular de la campaneta (el nom del recurs, mai el contingut), sense icona pròpia (el
  sistema hi posa la de l'app instal·lada o la del navegador). Tocar-lo porta la finestra oberta de l'app a la pàgina
  del recurs sense recarregar-la (les preguntes de «canvis sense desar» continuen valent) o, si no n'hi ha cap,
  n'obre una.
- **Què rep cadascú:** quan la instal·lació envia push, cada tipus d'avís té un interruptor «Push» al costat del de
  «Correu»; d'entrada, només els nou que demanen acció (tasca assignada, comentari, sol·licitud i resposta del
  client, versió aprovada o amb canvis demanats, proposta rebuda, missatge d'un agent i sessió massa llarga).
  Lliurament de millor esforç: la campaneta continua sent la referència.
- **Cicle de vida al dispositiu:** «Desactiva-les en aquest dispositiu» treu la subscripció del navegador, el
  dispositiu del servidor i, amb `PWA_WORKER=push`, el service worker, tot de seguida; tancar la sessió fa el mateix.
  Cada cop que l'app s'obre, el dispositiu refresca la seva subscripció, i només això: el dispositiu que hi ha a la
  llista és el consentiment de la persona. Si el servidor ja no el coneix (l'han tret des d'un altre dispositiu, o la
  sessió va acabar: caducada, contrasenya restablerta, compte desactivat), el navegador deixa de ser un dispositiu,
  ho diu un cop («Les notificacions d'aquest dispositiu s'han aturat…») i la persona les torna a activar amb un clic
  (el permís ja hi és). En un navegador compartit, la subscripció que hi va deixar una altra persona es treu en lloc
  de passar a qui entra. Si la instal·lació canvia les claus, un dispositiu que el servidor coneix es torna a
  subscriure sol en obrir l'app.
- **Límits coneguts:** un dispositiu va lligat a la sessió que el va activar. Tancar-la el treu, i passats 7 dies
  sense obrir l'app la sessió caduca i el push s'atura fins que la persona torna a entrar i les torna a activar en
  aquell dispositiu (un clic). Els clients del portal no
  tenen push. No hi ha widgets ni apps natives.
- Spec: [installable-app](../product/specs/installable-app.md).

### App de Mac (v0.32.0)
- **Una app nativa per al Mac** (repositori públic `whitespring-mac`, Swift i SwiftUI, sense dependències), amb
  macOS 15 o posterior. Des de la 0.2.0 (2026-12-08) té una **finestra amb l'app web** de la instal·lació, icona al
  Dock i ⌘Tab (Enrere, Endavant, Torna a carregar, Avui i zoom al menú Visualització), i a més el menú de la barra
  de menús. Les pàgines de la instal·lació s'obren a la finestra; qualsevol altra adreça, al navegador. Les finestres
  que obre la pàgina (la vista prèvia del PDF) s'obren a l'app i les baixades van a Baixades. La finestra no rep push.
- **Què ensenya:** la tasca en marxa i el temps en `h:mm` (es refresca amb cada lectura, cada 30 s); sense temporitzador,
  només la icona. Al menú: «Atura», «Canvia de tasca» (la suggerida i les alternatives d'«Ara toca», màxim 8), o
  «Comença la suggerida» si no n'hi ha cap en marxa; «Apunta a la llista…», «Obre Whitespring» (la finestra),
  «Actualitza», «Configuració…» i «Surt».
- **Apunta a la llista:** una drecera global (⌃⌥Espai per defecte; ⌃⌥N, ⌃⌥W o ⌃⇧Espai a Configuració de l'app) obre
  un camp flotant sobre qualsevol app; Retorn ho afegeix a la llista ràpida d'avui i Esc el tanca.
- **Dades al moment:** llegeix `GET /timer` cada 30 s, en despertar el Mac i després de cada acció, i compta amb el
  rellotge del servidor. «Ara toca» es rellegeix com a màxim cada 2 minuts. Cada acció porta la seva `Idempotency-Key`.
- **Sense connexió:** l'element de la barra canvia d'icona, el menú diu «Sense connexió» i les accions queden
  desactivades; no es posa res a la cua. Un error de l'API es diu al menú amb el text del codi.
- **Entrar (un sol cop):** la primera vegada la finestra demana l'adreça de la instal·lació (comprova que respon
  `GET /api/v1/settings/public`) i hi mostra la pàgina d'inici de sessió de la web. Quan la persona hi ha entrat, la
  barra de menús demana el seu accés amb la pàgina de consentiment OAuth, a la mateixa finestra (cal `MCP_OAUTH=on`);
  la resposta torna per l'esquema privat de l'app, sense passar pel navegador. Si no ho aprova, ho pot tornar a fer amb
  «Connecta la barra de menús…». Sense OAuth, Configuració de l'app demana un token personal de lectura i escriptura.
  Els tokens es desen al Clauer del Mac (només en aquest Mac) i les galetes de la web, a l'app. «Tanca la sessió»
  revoca el token, tanca la sessió web, esborra les galetes de l'app i torna a demanar l'adreça. Si l'accés de la
  barra caduca o es revoca, el menú ofereix de tornar-lo a connectar.
- **Baixar-la:** Configuració → Accés per API i la landing enllacen a la baixada si la instal·lació la configura
  (`NUXT_PUBLIC_DESKTOP_APP_URL`). Es distribueix com a DMG fora de l'App Store.
- Spec: [desktop-app](../product/specs/desktop-app.md).

### API, agents i MCP
- `/api/v1` amb un contracte Zod per ruta (validació + OpenAPI), errors amb `data.code` estable, `Idempotency-Key`, `version` (409 `stale`), filtres i límits; tokens personals i d'agent `read`/`write` amb límit de peticions.
- Servidor MCP a `/mcp` amb una eina per ruta, en grups, i eines i prompts curats (què faig ara, planifica la setmana…). OAuth opcional (`MCP_OAUTH=on`) per a assistents com claude.ai.
- **Propostes:** el que un agent no pot fer sol (publicar al client, imports, i des de la v0.26.0 emetre, enviar i cobrar factures) ho proposa; una persona amb el permís ho revisa, ho pot editar i ho aprova o rebutja. Les despeses (v0.27.0) no: registrar-les o marcar-les pagades és directe i neixen per revisar.
- **Converses** entre persones i agents, amb safata per als agents (ells hi passen a llegir; Whitespring no els crida).
- Fora del xat amb l'assistent (més avall) i de «Proposa línies» dels pressupostos (v0.26.0, amb el mateix model), Whitespring no crida cap model d'IA.
- Specs: [acces-api](../product/specs/acces-api.md), [agents-mcp](../product/specs/agents-mcp.md), [agents-actius](../product/specs/agents-actius.md).

### Xat amb l'assistent (v0.21.0, opcional)
- ⌘J (Ctrl+J) obre una barra ràpida des de qualsevol pàgina: una conversa nova cada cop, amb la resposta a sota;
  «Obre la conversa» la continua al modal gran i «Continua «…»» recupera l'última (v0.24.0). El botó «Assistent» de
  la capçalera obre el modal gran, amb les converses a l'esquerra i «Nova conversa» (al mòbil, a pantalla sencera).
  Totes dues saben on ets (projecte, client, objectiu o la tasca oberta).
- Demanes coses en una frase («crea'm el projecte Web Acme amb un pressupost de 4.500 €», «hem gastat 300 € en
  llicències al projecte X», «com va el client Y») i l'assistent les fa a Whitespring com tu, amb els teus permisos; la
  resposta arriba en directe i cada pas surt com una línia enllaçada al que ha creat o tocat.
- Els imports, el que veu el client i el que arxiva, cancel·la o esborra surten com una targeta: «Confirma», «Revisa la
  proposta» o «Rebutja».
- Fils privats i desats; la pàgina «Assistent» té l'historial (cerca, arxivats, canviar el títol, esborrar).
- L'admin l'activa per a l'equip intern a Configuració → Integracions, amb avís de dades, límits mensuals i retenció, i
  en veu l'ús per persona sense el contingut. Cada persona pot connectar el seu propi ChatGPT (Codex) a Configuració →
  Assistent.
- Sense proveïdor configurat, l'app funciona igual i el panell ho explica. Spec: [agent-chat](../product/specs/agent-chat.md).
- **v0.22.0:** el xat arriba a tot amb una frase («actualitza Acme: hem fet reunió i li passarem proposta»): el CRM
  (reunió amb proper pas, etapa, plantejats), la llista ràpida i «avui» són al nucli, i l'assistent troba la resta amb
  una cerca d'eines. **Enganxa una transcripció** (o notes) d'una reunió: l'assistent en treu els canvis en una llista
  per revisar —agrupada per client o projecte, actual al costat de proposat, amb la frase que ho justifica—; imports,
  «perdut» i els clients dubtosos surten desmarcats, i s'apliquen els que marques. La reunió desa el resum; la
  transcripció només queda al fil. Spec: [assistant-transcripts](../product/specs/assistant-transcripts.md).

### Còpies i portabilitat
- Exportació JSON de dades amb referències a fitxers; còpies de BD i fitxers a Dokploy; restauració provada en una instal·lació neta. Vegeu [deployment.md](deployment.md).

### Automatitzacions (v0.9.0)
- Regles «quan passa X, fes Y» per projecte (el responsable) o per a tota la instal·lació (l'administració). Disparadors:
  tasques (creada, canvi d'estat o de responsable), portal (el client aprova o demana canvis, sol·licitud nova o que
  canvia d'estat, fitxer, comentari), venciments (a punt de vèncer, vençuda), llindar d'hores del pressupost, propostes
  resoltes, programacions (dia, setmana o mes) i, des de la v0.30.0, la salut d'un projecte que
  empitjora (`project.health_worsened`, fins a en risc o només fins a fora de pla). Condicions «és un de / no és cap de»; d'1 a 5 accions en ordre: avisar,
  crear o canviar una tasca, escriure a un agent i enviar un webhook signat.
- Actuen com qui les crea, amb els permisos revisats a cada execució; el que fa una regla no en dispara cap altra; cap
  acció publica res al client. Neixen desactivades, es proven en sec i tenen registre de 90 dies.
- Es pausen soles si el creador perd permisos, si fallen 10 cops seguits o si passen de 100 execucions per hora, i
  avisen el creador i l'administració.
- Els agents les llegeixen i en proposen; les aprova qui les podria crear.
- Webhooks: Configuració → Webhooks (administració), opcionals amb `ENCRYPTION_KEY`.
- Spec: [automatitzacions](../product/specs/automatitzacions.md).

## Interfície

- Català via i18n (cap text dur). Aspecte de brutalisme suau sobre la paleta per defecte («Minerva afinada»: pedra, paper, tinta, pissarra, corall): contorns de tinta d'1,5 px, cantonades arrodonides i ombra dura només al que s'acciona; sis tons de categoria que es distingeixen entre ells; focus de teclat en indi i corall només per a incidències; mode clar i fosc. Des de la v0.34.0, cada persona en pot triar un altre tema (vegeu «Temes»).
- Dates en llenguatge natural i imports en notació local; estats amb to i text; estats buits i d'error amb el pas següent; confirmacions amb diàleg propi.
- Navegació lateral amb icones; al mòbil, barra inferior (Avui, Tasques, Planificació, Temps, Més). Paleta ⌘K amb cerca global i accions sobre la tasca, i dreceres de teclat (v0.33.0, vegeu «Tot amb el teclat»).
- Accessible (A19): teclat a tot arreu, focus visible, alternativa al drag-and-drop, estats no només per color; matriu automàtica amb axe a escriptori i 375 px, clar i fosc.
- Les integracions absents (SMTP, calendari, antivirus, push, Typst per als PDF de factures, Akaunting, Minervaly) s'expliquen a la UI; mai se simulen.
- Instal·lable com a app (v0.25.0): manifest propi de cada instal·lació, franges de «Sense connexió» i de versió nova als dos layouts.

## Fora del producte

Comptabilitat formal (partida doble, llibres oficials, presentació d'impostos, nòmines calculades; el registre de gestió de pressupostos i factures sí que hi és des de la v0.26.0, el de despeses des de la v0.27.0, el d'actius des de la v0.28.0 i la tresoreria des de la v0.29.0), connexió amb el banc, conciliació bancària i importació d'extractes, conversió de moneda, inici personalitzable per persona, previsions i pressupost vs real, amortització que no sigui lineal (degressiva, per unitats), deteriorament, revaloració, lliure amortització automàtica, càlcul de la regularització de l'impost dels béns d'inversió, assentaments i llibre oficial de béns d'inversió, imputar un actiu a un projecte, factura electrònica (també la rebuda d'un proveïdor), digitalització certificada de justificants, OCR i visió de tiquets dins l'app, correu entrant, consulta automàtica de tipus de canvi, pagaments parcials de despeses, passarel·les de pagament, CRM complet (un CRM lleuger arriba a la v0.10.0), signatura electrònica, IA pròpia (un model entrenat o allotjat per Whitespring; l'assistent de la v0.21.0 crida un proveïdor extern opcional), xat entre persones, multiempresa, plugins, control de presència. Vegeu [AGENTS.md](../AGENTS.md#fora-del-mvp-no-construir-ni-taules-buides).
