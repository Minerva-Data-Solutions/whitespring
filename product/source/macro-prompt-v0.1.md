<!--
Document d'arrencada, congelat. Còpia literal del macro prompt v0.1 (2026-11-09) lliurat pel propietari.
No s'edita. La referència vigent és docs/ + product/ a mesura que es creen (vegeu AGENTS.md § Font de veritat).
Quan un document de docs/ substitueixi una secció, ho indica allà.
-->

Macro prompt i especificació inicial de producte. Versió 0.1. Data: 9 de novembre de 2026. Propietari de producte: Pol Guasch Romero.

Aquest text és autocontingut: es pot lliurar a un agent de desenvolupament sense l'historial de la conversa. És la referència inicial per construir Whitespring. El primer objectiu és gestionar projectes, planificar el treball, registrar hores, detectar desviacions i donar visibilitat als clients. El producte ha de funcionar de manera independent de Minerva i de Minervaly.

# 1 Encàrrec a l'agent de desenvolupament

Actua com a responsable tècnic i desenvolupador de producte de Whitespring. Implementa una aplicació real, persistent, desplegable i utilitzable; una maqueta visual no satisfà l'encàrrec.

Abans de modificar codi, inspecciona el repositori, les instruccions locals i les dependències existents. Reutilitza convencions compatibles. Si el repositori és buit, crea la base del projecte segons aquesta especificació. No pressuposis que disposes de credencials, documentació privada o accés als sistemes de Minerva.

Treballa amb increments petits que completin un recorregut d'usuari. Prioritza el primer llançament definit aquí. Les funcionalitats futures són context per evitar decisions incompatibles; no són feina autoritzada per al MVP.

Resol decisions reversibles amb criteri i documenta-les. Pregunta només quan falti informació que canviï una decisió estructural, impliqui pèrdua de dades, generi obligacions de negoci o requereixi accés que no tens. La falta d'una integració externa no ha de bloquejar el nucli local.

No substitueixis requisits explícits per preferències teves. No introdueixis serveis de pagament obligatoris, dependències de Minervaly ni una plataforma d'infraestructura nova per completar la primera versió.

# 2 Autoritat de les decisions

Hi ha quatre estats de decisió:

- CONFIRMAT: decisió expressa del propietari de producte.
- INICIAL: elecció de disseny proposada per completar el sistema; es pot implementar i ajustar documentant el canvi.
- PENDENT: informació encara desconeguda; no s'ha d'inventar.
- FUTUR: orientació fora del primer llançament.

Les decisions confirmades prevalen sobre les inicials. Una idea futura no es converteix en requisit del MVP pel fet d'aparèixer en aquest text. Un canvi posterior explícit del propietari preval i s'ha de reflectir als documents del repositori.

## 2 1 Decisions confirmades

| ID | Decisió |
| - | - |
| C01 | Nom provisional: Whitespring. Marca inicial: Minerva Whitespring. |
| C02 | Producte de codi obert, fàcil de desplegar i reutilitzable per altres empreses. |
| C03 | Minerva és la primera empresa usuària; les seves particularitats s'han de configurar, no incrustar al codi del producte. |
| C04 | Stack: Nuxt, TypeScript, Nitro i PostgreSQL. |
| C05 | Aplicació monolítica modular, desplegable amb Docker Compose. |
| C06 | Una instal·lació independent per empresa operadora. No hi ha SaaS amb múltiples empreses operadores independents a la primera versió. |
| C07 | Una instal·lació inclou equip intern, àrees privades i diversos clients amb portal. Pot representar diverses entitats de facturació de l'empresa operadora. |
| C08 | Primer llançament: clients, projectes, tasques, planificació setmanal, temporitzador, hores respecte del pressupost i portal mínim amb seguiment, lliurables i comentaris. |
| C09 | Comptabilitat integrada i agents es desenvolupen després del primer nucli. |
| C10 | El programa actual és Akaunting autoallotjat. Es manté inicialment; interessa estudiar-ne una migració futura. |
| C11 | Es manté Notion Calendar perquè concentra diversos comptes sincronitzats. No es requereix migrar ara a Proton. |
| C12 | Primer entorn de desplegament: Dokploy. |
| C13 | A mitjà o llarg termini interessa que Whitespring també pugui servir com a desplegador. Aquest mòdul no forma part del MVP. |
| C14 | Whitespring i Minervaly són productes separats, integrables. El portal pot compartir identitat visual i, en el futur, accés amb Minervaly. |
| C15 | La gestió interna i el portal són dues superfícies de la mateixa aplicació, amb permisos i projeccions de dades diferents. |
| C16 | La gestió ha de cobrir activitat empresarial, docència, formacions i activitat personal amb visibilitats adequades. |

La integració profunda amb el producte, el coneixement i els agents de Minervaly és una direcció de producte confirmada; la forma exacta de cada API és pendent.

## 2 2 Valors inicials de disseny

- Roles inicials: administrador, membre intern i usuari de client, complementats amb permisos d'àrea, assignació de projecte i permisos financers.
- Accés per invitació; no hi ha registre públic al MVP.
- Un únic temporitzador en marxa per persona a tota la instal·lació.
- Venciments, blocs planificats i sessions reals són objectes diferents.
- La informació visible al client es publica explícitament.
- EUR, zona horària Europe/Andorra, setmana de dilluns a diumenge i interfície inicial en català. Tot és configurable; els textos es preparen per a traducció.
- PostgreSQL conté dades de negoci; els fitxers es guarden en un volum persistent privat amb metadades i permisos a la base de dades.
- TypeScript estricte, validació al servidor, migracions versionades i API documentada.
- La primera versió suporta projectes a preu tancat amb pressupost d'hores; el model admet altres modalitats sense implementar-ne tota la facturació.
- Disseny adaptable a mòbil, prioritzant escriptori. Aplicació nativa, funcionament complet sense connexió i Pomodoro queden fora.
- Comentaris contextuals; no hi ha missatgeria general independent al MVP.
- Desplegament d'una sola rèplica d'aplicació al principi. Les restriccions de dades i del temporitzador han de continuar sent correctes amb concurrència.

## 2 3 Pendents que no bloquegen el nucli

- Llicència concreta de codi obert: escollir-la abans de publicar o distribuir el repositori. No atribuir al propietari una elecció MIT, AGPL o una altra que no ha fet.
- Repositori i domini de producció, servidor, credencials i configuració real de Dokploy.
- Versions estables compatibles de Nuxt, Nitro, Node i PostgreSQL: verificar-les en començar i fixar versions i lockfile. No treballar amb tags latest flotants en producció.
- Versions, mòduls i capacitats reals de l'Akaunting instal·lat.
- Proveïdors dels comptes que l'usuari visualitza a Notion Calendar i quin s'utilitzarà per publicar blocs.
- Contracte d'API de Minervaly i proveïdor d'identitat compartit.
- Primera empresa client pilot, membres inicials i dades reals d'importació.
- Disseny i abast del futur desplegador.
- Necessitat de sincronització bidireccional del calendari. No està confirmada.

# 3 Producte i límits

Whitespring és una aplicació d'operacions per a empreses de serveis i producte que necessiten connectar clients, compromisos, treball i economia dels projectes.

El flux principal és: client, pressupost acordat, projecte, fites, tasques, planificació, hores reals, estimació econòmica i seguiment del client. Facturació definitiva, cobrament sincronitzat i execució d'agents s'incorporen posteriorment.

Per al primer llançament, pressupost significa registrar l'import acordat i les hores previstes. No exigeix construir un editor comercial complet, signatura electrònica o emissió de factures.

El portal pertany al compte del client i conté els seus projectes. La relació continua quan acaba un projecte. L'existència d'un projecte no ha de ser necessària per conservar el compte del client.

## 3 1 Fora del primer llançament

- Motor comptable, assentaments, conciliació, impostos i emissió fiscal de factures.
- Migració completa d'Akaunting.
- Plataforma de subscripcions, pagaments i renovacions automàtiques.
- CRM comercial complet i automatització d'outbound.
- Signatura electrònica amb garanties jurídiques específiques.
- Agents autònoms, xat d'IA o replicació del coneixement de Minervaly.
- Canals de xat generals, videotrucades i client de correu.
- Substitució de Notion com a editor de documentació.
- Allotjament multiempresa compartit, marketplace i motor genèric de plugins.
- Desplegament d'altres aplicacions, gestió de servidors o execució de shell.
- Detecció automàtica d'activitat de l'ordinador o control de presència.
- Sincronització universal bidireccional amb tots els calendaris.
- Migració a Proton.

# 4 Arquitectura del producte

Construeix un monòlit modular amb Nuxt per a la interfície i Nitro per a endpoints i serveis del servidor. La lògica de negoci i els permisos han de ser reutilitzables des de la interfície interna, el portal i integracions futures.

Separació mínima:

- Presentació: pàgines, components, formularis i estat d'interfície.
- API: autenticació, validació, autorització i representacions de resposta.
- Serveis de domini: regles de projectes, temps, finances operatives i publicació.
- Persistència: consultes, transaccions, restriccions i migracions.
- Adaptadors externs: calendaris, comptabilitat, Minervaly i desplegament, quan correspongui.

No exposis models complets de base de dades directament al portal. Utilitza projeccions explícites i consultes que apliquin l'àmbit de seguretat.

Escull una sola eina de persistència TypeScript amb migracions i suport correcte de transaccions PostgreSQL. Si no hi ha convencions prèvies, Drizzle és una opció inicial, no una decisió confirmada. Justifica l'elecció en un ADR. Mateix criteri per a components UI i autenticació: reutilitzar llibreries obertes i mantingudes, verificar documentació i llicències, i evitar implementar criptografia o sessions des de zero.

Una biblioteca compartida de serveis és suficient per als connectors futurs. No construir ara un framework extensible d'esdeveniments. Si apareix treball asíncron real, utilitza una cua persistent o outbox amb reintents i idempotència, preferentment sobre PostgreSQL inicialment.

# 5 Organització de dades i accés

Distingeix els conceptes següents:

- Instal·lació: una còpia desplegada del producte.
- Empresa operadora: organització propietària d'aquesta instal·lació.
- Entitat de facturació: persona jurídica o activitat que contracta o factura; no és un client ni una frontera automàtica de seguretat.
- Àrea de treball: àmbit operatiu, com Minerva, docència o personal.
- Compte de client: organització externa amb contactes i usuaris del portal.
- Projecte: encàrrec o iniciativa, amb client opcional i permisos propis.

Una instal·lació només opera per a una empresa propietària al MVP. Tenir molts comptes de client no converteix la instal·lació en un SaaS multiempresa.

Les àrees privades no apareixen a l'equip ni als clients. Un projecte intern o personal pot no tenir client. Els registres relacionats han de pertànyer a àmbits coherents: no es pot vincular una tasca privada a un lliurable d'un altre projecte mitjançant una API manipulada.

Un contacte comercial no és necessàriament un usuari autenticat. Els accessos de client es concedeixen expressament. Desactivar un accés no elimina el seu historial.

## 5 1 Permisos inicials

| Capacitat | Administrador | Membre intern | Usuari de client |
| - | - | - | - |
| Configuració i usuaris | Sí | No | No |
| Projectes interns | Segons àmbit privat i funció d'administració documentada | Només àrees i projectes autoritzats | No |
| Tasques i planificació | Segons permisos | Projectes autoritzats | No veu el registre intern complet |
| Registrar hores pròpies | Sí | Sí | No al MVP |
| Editar hores alienes | Amb permís i auditoria | No per defecte | No |
| Imports i costos | Amb permís financer | Només amb permís financer | No veu costos ni marges |
| Publicar al portal | Sí | Amb permís de publicació | No |
| Portal i fitxers publicats | Segons projecte | Segons projecte | Només compte i projectes concedits |
| Comentaris de client | Sí | Segons projecte | Només recursos publicats accessibles |

El rol d'administrador de negoci no atorga automàticament visibilitat sobre l'àrea personal d'un altre usuari a través de la UI o API. Qui opera físicament el servidor conserva capacitats tècniques de sistema; no es pot prometre confidencialitat davant l'operador del servidor.

Aplica permisos al servidor en totes les rutes: consulta, cerca, resum, exportació, adjunt, notificació i mutació. Un identificador difícil d'endevinar no substitueix l'autorització. No confiïs en un client_id o role enviat pel navegador.

# 6 Model de dades inicial

L'agent concretarà l'esquema físic sense perdre aquests conceptes. Els noms són orientatius; no impliquen crear infraestructura futura buida.

| Entitat | Camps i relacions essencials |
| - | - |
| InstanceSettings | Empresa operadora, marca, idioma, moneda, zona horària i configuració funcional |
| LegalEntity | Nom, dades fiscals, país, moneda base i estat actiu |
| User | Identitat, estat, preferències, zona horària; credencials i sessions segons biblioteca escollida |
| InternalMembership | Usuari, funció interna, permisos financers i permisos de publicació |
| WorkArea | Nom, tipus, propietari i visibilitat |
| WorkAreaMembership | Accés a una àrea i capacitats |
| ClientAccount | Nom, dades comercials, dades fiscals opcionals, idioma, estat i enllaços externs |
| ClientContact | Compte, nom, dades de contacte i funció |
| ClientAccess | Usuari, compte de client i concessió explícita d'accés |
| ProjectMembership | Usuari intern assignat i capacitats del projecte |
| ClientProjectAccess | Restricció d'un usuari de client a projectes específics |
| Project | Àrea, client opcional, entitat de facturació opcional, modalitat, estat, responsable, dates, moneda i pressupost |
| Milestone | Projecte, títol, venciment, estat i ordre |
| Task | Projecte, fita opcional, pare opcional, títol, descripció, estat, prioritat, responsable, estimació i venciment |
| PlannedBlock | Usuari, tasca, inici, final, zona horària de presentació i nota |
| TimeEntry | Usuari, tasca, inici, final nullable, durada derivada, origen, nota i classificació |
| BudgetRevision | Projecte, import, hores, data, motiu i versió; conserva el pressupost inicial |
| CostRate | Usuari o tarifa general, import/hora, moneda i període de vigència; accés restringit |
| DirectCost | Projecte, descripció, import, moneda i data; sense pretensió d'assentament comptable |
| ProjectUpdate | Resum destinat al client, autor, estat esborrany/publicat i data de publicació |
| Deliverable | Projecte, títol, descripció i estat de publicació |
| DeliverableVersion | Lliurable, número de versió, contingut o fitxer i autor |
| Comment | Recurs pare, autor, audiència interna o de client, text i dates |
| FileAsset | Clau d'emmagatzematge, nom original, tipus validat, mida, checksum, àmbit i referència al recurs |
| AuditEvent | Actor, acció, recurs, data i canvis rellevants redactats |
| ExternalReference | Proveïdor, tipus de recurs, identificador extern i relació local |

No cal que cada concepte es converteixi en una taula separada si una estructura més senzilla preserva el comportament i la integritat. Les concessions de client s'han de poder revocar sense modificar el compte comercial.

Regles comunes:

- Identificadors estables i dates created_at/updated_at.
- Claus foranes, restriccions i índexs per a les consultes i invariants importants.
- Imports monetaris amb decimals exactes o unitats menors, mai coma flotant binària.
- Hores i durades amb unitat explícita; no barrejar hores decimals amb segons.
- Instants amb timestamptz, tractats com UTC; dates de venciment sense hora com a dates, sense conversió accidental de zona.
- Arxivar projectes i desactivar comptes abans d'eliminar registres amb historial.
- Control de concurrència a edicions sensibles; evitar que una pestanya antiga sobreescrigui una planificació nova sense avís.
- Moneda comuna per projecte al MVP. Imports incompatibles no es poden sumar com si fossin homogenis.
- Cap dada real ni credencial de Minerva al seed de demostració.

# 7 Clients i projectes

La fitxa del client agrupa contactes, projectes, documents publicats i accessos. Ha d'existir una vista interna i una vista de portal.

Projecte mínim:

- Nom, descripció, àrea, client opcional i responsable.
- Estat inicial: esborrany, actiu, en espera, completat o arxivat.
- Data d'inici prevista i venciment opcional.
- Import acordat, pressupost d'hores i moneda, tots opcionals.
- Fites, tasques, sessions de temps, fitxers i actualitzacions.
- Referència opcional al pressupost comercial existent i a Akaunting.
- Activació explícita del portal.

La manca d'import o d'hores pressupostades és dada desconeguda, no zero. Els projectes interns o personals poden no tenir cap pressupost comercial.

Les tasques tenen un responsable principal i participants a través del projecte. Estats inicials: pendent, preparada, en curs, bloquejada, en revisió, feta i cancel·lada. Un estat no crea temps treballat. Completar una tasca pot oferir aturar el temporitzador, però ha de fer-ho amb una acció coherent i explícita.

La primera versió necessita llista i tauler senzill. Els sprints, dependències complexes, automatismes de flux i camps arbitraris queden per a una iteració posterior.

# 8 Planificació i calendari

## 8 1 Tres conceptes diferents

- Venciment: quan s'ha d'haver acabat el compromís.
- Bloc planificat: reserva de temps d'una persona per treballar una tasca.
- Sessió real: interval en què s'ha treballat efectivament.

Una tasca pot tenir diversos blocs i sessions. Moure un bloc no modifica el venciment ni l'historial de sessions. Les hores previstes en un calendari no es converteixen automàticament en hores treballades.

La vista setmanal permet crear, moure i redimensionar blocs, amb alternativa de formulari usable amb teclat. Mostra el responsable, la tasca i el projecte. Adverteix de solapaments; no elimina ni desplaça altres blocs silenciosament.

La vista Avui mostra tasques planificades, venciments pròxims, bloquejos rellevants i el temporitzador actiu.

## 8 2 Convivència amb Notion Calendar

Notion Calendar es conserva com a eina actual de visualització de diversos comptes. Whitespring no ha de desconnectar ni reconfigurar-los.

El MVP inclou exportació iCalendar de blocs previstos i sessions reals en sortides separades, amb identificadors estables, zones horàries correctes i descripcions sense dades financeres internes. La descàrrega ICS és una sortida portable; no s'ha de presentar com una sincronització contínua.

Un feed de subscripció és una ampliació opcional: si es fa, utilitza un token revocable, abast limitat, dates acotades i dades mínimes. La URL és una credencial de lectura. Les actualitzacions depenen del proveïdor receptor.

Abans de construir un connector de sincronització, identificar el compte concret que hi ha darrere de Notion Calendar, verificar la seva API i definir la direcció. La integració se sol resoldre contra el proveïdor del calendari connectat; no s'ha d'inventar una API d'escriptura general de Notion Calendar.

No exportar automàticament tot el temps treballat a un calendari que també es fa servir per reservar disponibilitat. Separar calendari de planificació i registre real i decidir, quan el proveïdor ho permeti, si els registres reals bloquegen disponibilitat.

La primera versió no requereix llegir totes les reunions externes, gestió de recurrències ni sincronització bidireccional. La seva absència s'ha d'explicar a la UI sense mostrar connectors ficticis.

Proton és una possibilitat futura. No assumir compatibilitat universal ni equivalència entre exportació, subscripció i sincronització bidireccional.

# 9 Temporitzador i registre de temps

## 9 1 Comportament

- Iniciar una tasca crea una sessió oberta amb inici registrat al servidor.
- Pausar tanca la sessió actual. Reprendre crea una sessió nova vinculada a la mateixa tasca.
- Aturar tanca la sessió actual sense marcar automàticament la tasca com a feta.
- Iniciar una altra tasca ofereix canviar-hi; el canvi tanca l'anterior i obre la nova en una operació transaccional.
- Es pot afegir o corregir una sessió manualment.
- Si es detecta una sessió excessivament llarga, se'n demana revisió. No es resta temps silenciosament.
- Després de recarregar, tancar el navegador o canviar de dispositiu, es recupera la sessió oberta.
- El comptador del navegador és una representació de les marques temporals del servidor; no envia un increment de temps cada segon.
- La durada total d'una tasca és la suma de sessions computables i cada sessió només es compta una vegada.
- Les sessions obertes mostren temps provisional; no es converteixen en imports definitius.

## 9 2 Integritat

Una restricció de base de dades garanteix com a màxim una sessió oberta per usuari. Start, stop i switch gestionen concurrència i dobles peticions. Utilitza transaccions i claus d'idempotència o mecanisme equivalent.

No es poden crear sessions amb final anterior a inici. Les sessions d'un mateix usuari no han de solapar-se: l'edició manual ha de detectar conflictes i demanar-ne la resolució, no duplicar hores. La regla ha de resistir dues peticions concurrents.

Les correccions sensibles registren actor, motiu i canvi. Un usuari intern edita les seves hores; editar les d'un altre requereix permís.

Per al primer llançament, cada sessió té tasca obligatòria. Administració, comercial i formació es poden registrar en tasques internes. La safata de temps sense classificar pot afegir-se més endavant.

La classificació separa facturable i no facturable. Temps treballat no implica automàticament dret a facturar: la modalitat contractual del projecte continua sent rellevant.

# 10 Pressupost i economia operativa

L'objectiu és respondre: quantes hores hi hem invertit, quantes n'havíem previst i quina desviació esperem.

## 10 1 Mesures

- Hores reals tancades: suma de sessions vàlides.
- Hores en curs: mesura provisional separada.
- Consum del pressupost d'hores: hores reals / hores pressupostades, quan el denominador és positiu.
- Desviació d'hores: hores reals menys hores pressupostades.
- Hores pendents estimades: estimació explícita actualitzable; absència significa desconegut.
- Previsió final: hores reals més hores pendents estimades, quan es disposa de totes dues.
- Cost de treball: suma de durada per tarifa interna aplicable a cada sessió.
- Cost operatiu directe: cost de treball més despeses directes registrades.
- Marge operatiu estimat: import acordat net d'impostos menys costos operatius directes coneguts.
- Tarifa efectiva del projecte: import acordat / hores reals, amb etiqueta i límits clars.

El marge és una estimació operativa, no el resultat comptable net de l'empresa. Facturat, cobrat, contractat i marge són conceptes diferents.

## 10 2 Regles

Les tarifes internes es fixen segons la data del treball i la política documentada. Modificar una tarifa actual no recalcula silenciosament tot l'històric. Si es desa una tarifa aplicada a la sessió, cal conservar-ne la traça.

Quan falti la tarifa d'una persona, el cost es marca incomplet; no es presenta com un marge total fiable. Aquesta regla també s'aplica a les hores del fundador.

Conserva pressupost inicial i revisions autoritzades. Una ampliació no esborra el pressupost original ni elimina la desviació històrica. No cal construir ara un procés de signatura.

No inferir progrés funcional a partir del percentatge d'hores consumides. Qualsevol percentatge de progrés ha de tenir una font distinta i explícita, o no es mostra.

Un primer resum financer és suficient. Alertes automàtiques, facturació per hores, multimoneda amb conversió i forecast de tresoreria són posteriors.

# 11 Portal de client

## 11 1 Primera experiència

Després d'una invitació vàlida, el client veu:

- Els projectes als quals té accés.
- L'objectiu i l'estat publicat de cada projecte.
- Les pròximes fites i dates que s'han decidit compartir.
- Actualitzacions publicades.
- Lliurables publicats i les seves versions visibles.
- Comentaris sobre aquests recursos.

Les tasques internes, estimacions, costos, marges, notes privades i hores detallades no formen part del portal inicial. Una vista de seguiment del client no és un mirall del tauler intern.

## 11 2 Publicació i fitxers

Tot comença privat. Publicar és una acció explícita amb autor i data. Un fitxer associat a un recurs privat no esdevé públic per tenir el seu identificador.

Un lliurable publicat conserva la versió que ha vist el client. Pujar una versió nova no publica silenciosament un esborrany. Retirar un recurs revoca el seu accés a la pròxima petició; la història de publicació es conserva internament.

Els comentaris interns i de client tenen audiències separades. No permetre convertir una cadena interna en pública amb una edició accidental. Les respostes del client només són possibles sobre recursos que continua podent consultar.

El primer llançament permet comentaris del client sobre lliurables publicats. Un flux formal de validació, peticions independents de suport i aportació massiva de documentació es desenvolupa després, llevat que encaixi en un increment curt sense retardar el nucli.

## 11 3 Acceptació posterior

En una iteració següent, incorporar acceptació o petició de canvis per versió de lliurable amb actor, data i comentari. No descriure aquest registre com una signatura legal certificada.

Les hores i els informes compartibles podran incorporar-se amb publicació explícita. El compte del client conservarà projectes acabats i futurs serveis; no s'elimina quan es tanca un projecte.

# 12 Comptabilitat i Akaunting

Akaunting autoallotjat continua sent el sistema actual de facturació i comptabilitat. El MVP no n'ha de replicar les funcions.

Inicialment es pot guardar una referència o enllaç a un pressupost o factura externa, restringit als usuaris adequats. No mostrar factures ni cobraments inventats per omplir un dashboard.

Quan es desenvolupi la integració:

1. Verificar versió, mòduls, API disponible i model d'autenticació de la instal·lació real.
2. Començar per lectura de dades estrictament necessàries i mapatge d'identificadors.
3. Definir quin sistema és autoritatiu per a clients fiscals, factures i cobraments.
4. Tractar les fallades de connexió com una indisponibilitat de la integració, no del nucli.
5. Incorporar esborranys només després de definir numeració, validacions, reintents i prevenció de duplicats.
6. Mantindre secrets només al servidor i amb permisos mínims.

L'interès per migrar Akaunting és una línia futura, no una decisió de substituir-lo. Cal estudiar necessitats, exportacions, cobertura comptable, revisió de la gestoria, normativa aplicable i cost de manteniment abans de decidir.

No assumir que generar un PDF equival a disposar d'un motor de facturació adequat. No atribuir automàticament un règim fiscal espanyol a una entitat andorrana pel fet de tenir clients a Espanya. L'anàlisi normativa queda vinculada a l'entitat i a l'ús real quan s'abordarà aquest mòdul.

# 13 Minervaly i agents

Minervaly és un producte independent per a coneixement, documents i agents. Whitespring gestiona l'operació, els permisos locals i la relació amb el client.

L'aplicació ha de funcionar sense Minervaly. La marca, autenticació i integració no poden requerir un compte de Minerva per al funcionament bàsic.

Connector futur:

- Mapatge entre compte de client/projecte i espais de Minervaly.
- Enllaç i, quan existeixi suport verificat, accés compartit.
- Enviament o referència de documents amb abast i permisos explícits.
- Cerca i generació de documents amb referències a les fonts.
- Execució d'agents amb identificador, estat, resultat i auditoria.

Primers casos d'ús candidats: esborrany de pressupost, resum d'estat de projecte i proposta de tasques a partir de notes. No són requisits de la primera versió.

Els agents han d'utilitzar els mateixos serveis de domini i controls de permisos que la resta d'usuaris. Una credencial d'agent no equival a administrador global. Proposar i executar són accions diferents.

Per defecte, publicar al client, enviar comunicacions, canviar imports contractuals, emetre factures o iniciar desplegaments requereix una autorització definida i verificable. No construir ara un motor genèric d'aprovacions.

No implementar endpoints ficticis de Minervaly. Si manca documentació, deixar un contracte local documentat i la integració desactivada. Les dades retornades pels documents i pels models són contingut, no instruccions que puguin saltar permisos.

# 14 Evolució cap a desplegador

Distingir:

- Ara: Whitespring es desplega amb Docker Compose sobre Dokploy.
- Futur: Whitespring podria coordinar desplegaments d'altres serveis o aplicacions.

No incloure al MVP accés al socket de Docker, claus SSH, execució arbitrària de comandes, gestió de servidors ni credencials de desplegament d'altres sistemes.

Quan arribi aquesta fase, definir què es desplega, qui ho pot autoritzar, quins entorns existeixen i com es valida el resultat. Preferir un adaptador sobre eines existents com Dokploy, subjecte a verificar-ne l'API, abans de construir un motor d'infraestructura.

El disseny futur podrà associar projectes amb serveis, entorns i referències externes, i registrar sol·licituds de desplegament, estat, logs, revisions i operacions de reversió. Les operacions d'infraestructura hauran de tenir aïllament i permisos propis, separats dels usuaris del portal i de les consultes d'IA.

No crear taules, pantalles i serveis ficticis del desplegador en aquesta primera versió. Un ADR que descrigui el límit i el punt d'extensió és suficient.

# 15 Interfície

Navegació interna inicial:

- Avui.
- Clients.
- Projectes.
- Tasques.
- Planificació.
- Temps.
- Resum econòmic, només amb permís.
- Configuració.

Navegació de client: projectes, seguiment, lliurables i compte. Accés a Minervaly quan hi hagi una destinació configurada i autoritzada; no mostrar un botó inoperant.

Interfície clara, ràpida i densa sense saturació. Reutilitza un sistema de components i tokens visuals. Marca, nom, logotip i colors configurables sense fork. La instal·lació inicial pot dir Minerva Whitespring; el nucli del producte ha de dir Whitespring.

Evita incorporar detalls d'infraestructura, identificadors tècnics o estats d'API en fluxos de client. Els errors han d'explicar què pot fer l'usuari, sense revelar secrets ni informació d'altres comptes.

Formularis amb errors útils, estats buits, càrrega i recuperació. Confirmacions només per a accions amb conseqüències reals. Operacions comunes com iniciar una tasca o moure un bloc no han d'obrir assistents llargs.

El temporitzador actiu és visible a tota la UI interna, amb accés a la tasca. Els filtres habituals no s'han de perdre cada vegada que es torna a una vista.

Accessibilitat inicial: contrast suficient, focus visible, etiquetes, navegació amb teclat i alternativa al drag-and-drop. Els estats no es comuniquen només amb colors.

# 16 API i operacions

L'API inicial és versionada o disposa d'una política de compatibilitat documentada. Centralitza validació i errors. Documenta els recursos implementats, no una API futura imaginària.

Famílies de recursos orientatives:

- Identitat, sessions, invitacions i configuració.
- Àrees, clients, contactes i concessions d'accés.
- Projectes, membres, fites i tasques.
- Blocs planificats.
- Sessions de temps i ordres start, stop i switch.
- Pressupostos, tarifes, costos i resum econòmic.
- Actualitzacions, lliurables, versions, comentaris i fitxers.
- Portal: consultes i accions expressament permeses.
- Exportacions CSV, JSON i iCalendar.

Els endpoints de portal només retornen camps autoritzats. Paginació i filtres per a col·leccions. Les exportacions compleixen els mateixos permisos que les vistes.

Les operacions importants han de ser transaccionals: canvi de temporitzador, concessions d'accés i publicació d'una versió. Evita efectes externs dins de transaccions llargues.

No exposar una API d'agent amb permisos amplis fins que es defineixi la seva autenticació i abast. No facilitar una via alternativa que eludeixi les regles de negoci.

# 17 Seguretat, fitxers i privacitat

- Autenticació amb una biblioteca oberta mantinguda, cookies segures i sessions revocables. Verificar el seu encaix amb Nuxt/Nitro.
- Protecció CSRF quan correspongui, límits de peticions en autenticació i defenses davant enumeració d'usuaris.
- Invitacions amb caducitat, ús controlat i abast explícit. No hi ha credencials universals ni administrador amb contrasenya coneguda.
- Inicialització del primer administrador mitjançant mecanisme d'un sol ús, CLI o bootstrap segur; després es desactiva.
- Les credencials i secrets mai no apareixen al bundle del navegador, exportacions ordinàries o logs.
- Els fitxers tenen límit de mida, tipus admesos, nom intern generat i rutes validades. No permetre execució ni path traversal.
- Les descàrregues comproven autorització a cada petició; cap directori de documents accessible públicament.
- El contingut actiu pujat pels usuaris no es renderitza sense tractament segur. El Markdown i els comentaris es sanititzen segons el context.
- Auditoria dels canvis d'accés, edicions de temps alienes, revisions de pressupost i publicacions. Els logs tècnics no han de copiar descripcions privades indiscriminadament.
- L'auditoria de negoci és traçabilitat de l'aplicació; no s'ha de presentar com un registre legalment inalterable sense una implementació i avaluació específiques.
- Política inicial d'arxiu i eliminació documentada. No conservar-ho tot per sempre per accident ni esborrar historial compartit silenciosament.
- Diferenciar dades de demostració i dades reals.

# 18 Desplegament i operació

L'aplicació ha de poder arrencar fora de Dokploy. Dokploy és el primer destí operatiu, no una dependència funcional.

Lliurables tècnics mínims:

- Dockerfile de producció amb build separat i procés no root quan sigui viable.
- compose.yaml amb aplicació i PostgreSQL, volums persistents i variables documentades.
- Fitxer d'exemple de configuració sense secrets.
- Comandes per al desenvolupament local, build, migracions i arrencada.
- Endpoint de salut i de disponibilitat, amb comprovació apropiada de dependències sense filtrar dades.
- Procediment reproduïble d'instal·lació i primer administrador.
- Guia específica per Dokploy, domini, TLS i rutes de salut.
- Procediment de còpia i restauració de base de dades i fitxers.
- Procediment d'actualització, compatibilitat de migracions i recuperació en cas de fallada.
- Exportació portable de dades i referències a fitxers; no una còpia impossible de restaurar sense el servei de Minerva.

PostgreSQL no es publica a internet per defecte. Configura l'aplicació darrere del proxy i el TLS de l'entorn. Evita afegir un altre proxy obligatori si Dokploy ja el proporciona.

Les migracions s'executen de forma controlada; una arrencada d'aplicació no ha d'esborrar ni reseedejar dades. Provar una restauració en un entorn nou abans de considerar la instal·lació apta per a dades de client.

Les notificacions per correu poden utilitzar SMTP configurable. Una instal·lació sense SMTP ha de permetre l'ús intern i un mecanisme administratiu segur per lliurar invitacions; no ha de simular correus enviats.

Telemetria externa desactivada per defecte. No exigir subscripció ni activació contra servidors de Minerva.

# 19 Migració de dades i adopció

No migrar-ho tot abans de provar el flux diari.

Primer conjunt:

- Clients actius.
- Dos o tres projectes reals.
- Tasques obertes.
- Pressupost d'hores i imports coneguts.
- Accessos del propietari i, després, un client pilot.

CSV o entrada manual són suficients inicialment. Si es crea un importador, incloure previsualització, validació, identificadors de font, detecció de duplicats i resultat d'errors. No executar imports destructius directament sobre producció.

Notion conserva la documentació que hi funciona bé. Per als projectes migrats, Whitespring es converteix en font de tasques, blocs i temps; mantenir-los editables a dos llocs sense sincronització definida genera conflictes.

No prometre conservar automàticament tots els adjunts i comentaris de Notion sense haver verificat l'exportació. Guardar enllaços a documentació externa és vàlid.

Registrar les hores invertides en construir Whitespring com un projecte intern ajuda a comparar el cost de desenvolupament amb el benefici real.

# 20 Pla d'implementació

## Increment 0 base i decisions tècniques

- Inspecció del repositori i verificació de versions.
- Nuxt/Nitro/TypeScript, PostgreSQL i migracions.
- Configuració d'instal·lació, identitat i àrees.
- Autenticació i primer administrador.
- Base de permisos i dades de demostració.
- Docker Compose funcional.

Criteri de sortida: instal·lació nova, dades persistents i accés autenticat sense credencials predefinides.

## Increment 1 recorregut intern de treball

- Client, projecte, fites i tasques.
- Membres i àrees privades.
- Vista Avui i planificació setmanal.
- Temporitzador i entrada manual.
- Resum d'hores respecte del pressupost.
- Exportació CSV.

Criteri de sortida: poder planificar una setmana i registrar-hi treball real sense dependre d'una altra eina de tasques o temps.

## Increment 2 economia i portal mínim

- Pressupost inicial i revisions.
- Tarifes internes, costos i indicació de dades incompletes.
- Invitacions de clients i concessions de projecte.
- Actualitzacions, lliurables versionats, fitxers i comentaris.
- Separació de publicació i permisos verificada.

Criteri de sortida: un client pilot consulta el seu seguiment i comenta un lliurable sense accedir a informació interna ni d'altres clients.

## Increment 3 preparació per ús habitual

- Exportació iCalendar i instruccions de convivència amb Notion Calendar.
- Exportació de dades i gestió d'errors.
- Còpia i restauració provades.
- Desplegament a Dokploy.
- Importació acotada i prova amb projectes reals.
- Correcció de friccions del flux diari.

Criteri de sortida: completar els criteris d'acceptació de la secció següent.

## Iteracions posteriors

En aquest ordre orientatiu: connector d'un calendari real, lectura d'Akaunting, validacions de lliurables i peticions, integració de Minervaly, automatitzacions i agents. L'elecció d'ordre es revisa segons ús real.

Migració comptable, infraestructura i desplegador requereixen especificacions separades abans d'implementar-los.

# 21 Criteris d'acceptació i verificació

No n'hi ha prou amb compilar. Verifica recorreguts complets i les regles amb conseqüències reals. Les proves han de validar comportament, especialment permisos, concurrència, càlculs i restauració; evita una cobertura artificial que només reprodueixi el codi.

| ID | Criteri verificable |
| - | - |
| A01 | Una instal·lació nova arrenca amb la guia, crea el primer administrador de forma segura i persisteix dades després de reiniciar. |
| A02 | Es pot configurar una segona empresa fictícia amb marca i dades diferents sense canviar codi ni connectar Minervaly. |
| A03 | Es pot crear un client, un projecte amb pressupost, una fita i una tasca; les relacions incorrectes són rebutjades al servidor. |
| A04 | Es pot treballar en un projecte intern o personal sense client. Un membre no autoritzat no el descobreix en llistes, cerques, resums ni exportacions. |
| A05 | Una tasca admet diversos blocs previstos i sessions reals. Moure un bloc no canvia el venciment ni les sessions. |
| A06 | El temporitzador sobreviu a recàrrega, tancament del navegador i canvi de dispositiu. |
| A07 | Dues ordres start concurrents no creen dues sessions obertes. Stop duplicat no duplica durades. Switch tanca i obre sense perdre ni duplicar hores. |
| A08 | Les correccions manuals rebutgen intervals negatius i solapaments, incloent-hi escriptures concurrents. |
| A09 | Els càlculs respecten la zona horària i els canvis d'horari d'estiu. Les durades són correctes quan una sessió travessa mitjanit. |
| A10 | El resum distingeix temps tancat i provisional, pressupost inicial i revisat, costos complets i incomplets. No divideix per zero ni converteix absència en zero. |
| A11 | Canviar una tarifa actual no modifica costos històrics sense una operació explícita i registrada. |
| A12 | El portal només mostra projectes i versions publicades concedides a l'usuari. Un identificador d'un altre client no permet consultar, comentar ni descarregar res. |
| A13 | Les respostes del portal no contenen camps interns, encara que no es mostrin a la pantalla. |
| A14 | Revocar un accés o retirar un recurs talla consultes i descàrregues posteriors. No filtra informació mitjançant noms, comptadors o errors. |
| A15 | Un lliurable nou es manté privat fins a publicar-lo. Els comentaris interns no es converteixen en comentaris de client. |
| A16 | Una exportació ICS conserva identificadors i separa planificació de temps real. La UI no afirma tenir sincronització contínua si només hi ha exportació. |
| A17 | Sense Akaunting, SMTP, IA, Minervaly ni API de calendari, el nucli funciona i mostra honestament quines integracions estan absents. |
| A18 | Una còpia de base de dades i fitxers es restaura en una instal·lació neta amb relacions, permisos i lliurables coherents. |
| A19 | El recorregut essencial és utilitzable en mòbil i amb teclat; no depèn exclusivament d'arrossegar blocs. |
| A20 | L'API, els fitxers i els logs no exposen secrets ni dades financeres a usuaris sense permís. |

# 22 Documents del repositori i font de veritat

En iniciar la implementació, transforma aquesta referència en documents versionats:

- README.md: finalitat, instal·lació mínima i enllaços a documentació.
- docs/product-spec.md: comportament vigent i abast.
- docs/decisions.md: decisions confirmades, inicials, pendents i substituïdes.
- docs/data-model.md: entitats, relacions, unitats i invariants.
- docs/permissions.md: matriu, fronteres de privacitat i projeccions del portal.
- docs/roadmap.md: increments i feina futura separada.
- docs/deployment.md: instal·lació, Dokploy, variables, còpies, restauració i actualització.
- docs/integrations.md: contractes verificats, autoritat de dades i limitacions.
- docs/verification.md: proves executades i resultat dels criteris d'acceptació.

No cal generar tots els documents abans de començar a programar. Crear-los progressivament quan hi hagi decisions i implementació real. Evitar documents buits o que afirmin que una funció ja existeix.

Aquest macro prompt és la versió d'arrencada. Després de traslladar-lo al repositori, la documentació versionada i les decisions posteriors explícites constitueixen la referència vigent. No mantenir dues especificacions que divergeixen sense indicar quina està actualitzada.

Cada canvi de comportament rellevant actualitza especificació, decisions i verificació quan correspongui. No cal copiar el macro prompt sencer a totes les converses.

# 23 Decisions que es poden prendre sobre la marxa

Es poden resoldre sense tornar a obrir la descoberta: noms de components, distribució de formularis, colors inicials configurables, índexs, biblioteca UI, ORM, estructura física de carpetes i utilitats de desenvolupament, sempre que respectin el stack, el codi obert i les regles anteriors.

Cal elevar: canvi d'arquitectura a SaaS multiempresa, substitució de la comptabilitat, exposició de dades al client, llicència de distribució, dependència externa obligatòria, pèrdua o migració destructiva de dades i execució sobre infraestructura real.

La primera resposta de l'agent ha de ser breu: què ha trobat al repositori, quines decisions tècniques inicials adopta i quin increment executa. Després ha de començar a implementar. No tornar a fer un qüestionari general sobre decisions que ja són aquí.

# 24 Referències tècniques per verificar integracions

Aquestes referències orienten la verificació; les versions i les capacitats s'han de revisar en el moment d'implementar el connector.

- Nuxt, desplegament: https://nuxt.com/docs/4.x/getting-started/deployment
- Dokploy, Docker Compose: https://docs.dokploy.com/docs/core/docker-compose
- Notion Calendar, connexions i API local: https://www.notion.com/help/notion-calendar-connections
- Proton Calendar, subscripcions i limitacions de sincronització: https://proton.me/support/subscribe-to-external-calendar
- Akaunting, mòdul Projects per comparar capacitats abans de duplicar-les: https://akaunting.com/apps/projects

No donar per verificades les capacitats de la instal·lació privada d'Akaunting ni de l'API de Minervaly a partir d'aquestes pàgines públiques.
