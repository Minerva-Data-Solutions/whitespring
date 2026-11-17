# 01 · CRM lleuger en eines comparables

Recerca feta el 2026-11-16 per al tiquet
[01-crm-lleuger-en-eines-comparables](../decisions/01-crm-lleuger-en-eines-comparables.md).
Fonts primàries (centres d'ajuda i documentació d'API oficials). On només hi ha fòrums, blogs de tercers o extractes
del cercador, es diu; el que no s'ha pogut comprovar porta **NO VERIFICAT**. Algunes pàgines d'ajuda de Folk no es
deixen llegir (404 a la lectura automàtica); en aquests casos la citació ve de l'extracte del cercador i es marca
*(extracte)*.

## 1. Etapes, targeta, perduts i historial

| Eina | Targeta del kanban | Etapes per defecte | Perdut / en pausa | Historial d'etapa |
|------|--------------------|--------------------|-------------------|-------------------|
| Pipedrive | **L'oportunitat (deal)**, enllaçada a persona i organització | Pipeline d'exemple de 5 etapes editable; els noms no surten a l'ajuda oficial (*Qualified, Contact Made, Demo Scheduled, Proposal Made, Negotiations Started* només a tercers: NO VERIFICAT) | Guanyat/Perdut surten de la vista activa; en marcar perdut demana un motiu (lliure per defecte, o llista predefinida fins a 100). Si és obligatori: NO VERIFICAT (només fòrum) | *Rotting*: avisa quan una oportunitat passa massa dies a la mateixa etapa |
| HubSpot (gratuït) | **L'oportunitat (deal)** | Appointment scheduled 20 % · Qualified to buy 40 % · Presentation scheduled 60 % · Decision maker bought-in 80 % · Contract sent 90 % · Closed won 100 % · Closed lost 0 % | Cal tenir etapes de guanyat i de perdut; `Closed lost reason` és un camp (text) que es pot fer obligatori a l'etapa amb «Required» | *Date entered/exited stage* i *Time in stage*: només Professional/Enterprise |
| Folk | **L'oportunitat (deal)**, objecte afegit a persones i empreses | No documentades | No documentat | NO VERIFICAT |
| Attio | **L'oportunitat (deal)**; objecte desactivat per defecte | Lead · In Progress · Won 🎉 · Lost (configurables) | Lost és una etapa més | «Track time in stage» amb temps objectiu (comptador vermell); historial d'edició d'atributs només Pro+ ; informe *Time in stage* |
| Notion (guia oficial) | **El client** (una fila per client o potencial); import com a propietat numèrica | Exemples: Lead, Prospect, Active, Inactive | «Inactive» com a etapa; sense motius | No (cap historial d'etapes integrat a la guia) |

Fonts:
- Pipedrive, vista de pipeline (camps de la targeta, guanyat/perdut fora de la vista, ordre per propera activitat):
  https://support.pipedrive.com/en/article/pipeline-view
- Pipedrive, pipeline d'exemple de 5 etapes, probabilitat d'etapa i *rotting*:
  https://support.pipedrive.com/en/article/how-can-i-customize-my-pipeline-stages · Noms de les etapes (tercer):
  https://prospeo.io/s/pipedrive-sales-pipeline
- Pipedrive, motius de pèrdua (lliure per defecte, predefinits, comentari desat com a nota):
  https://support.pipedrive.com/en/article/lost-reasons · obligatorietat només a fòrum:
  https://community.pipedrive.com/discussion/13999/reason-for-loss-mandatory-to-optional
- HubSpot, etapes i probabilitats per defecte, guanyat i perdut obligatoris, propietats «Required» per etapa:
  https://knowledge.hubspot.com/object-settings/set-up-and-customize-pipelines
- HubSpot, propietats per defecte (`Closed lost reason`, `Date entered stage`, `Time in current stage`, `Next step`,
  `Next activity date`, `Weighted amount`): https://knowledge.hubspot.com/properties/hubspots-default-deal-properties
- Folk, objecte Deals enllaçat a persones i empreses, camps de plantilla (Status, Deal value, Deal owner, Closed at):
  https://help.folk.app/en/articles/9552366-track-deals
- Attio, objecte Deals i etapes per defecte: https://docs.attio.com/docs/standard-objects/standard-objects-deals.md ·
  kanban, temps a l'etapa, historial d'edició:
  https://attio.com/help/reference/managing-your-data/views/create-and-manage-kanban-views
- Notion, CRM simple amb una entrada per client, etapes d'exemple, vista Board per Status:
  https://www.notion.com/help/guides/simple-crm-for-strengthening-client-relationships-and-managing-work · Les
  etapes concretes de la plantilla «Sales CRM» de Notion: NO VERIFICAT (la pàgina no les descriu)

**Patró:** les quatre eines de vendes posen l'**oportunitat** a la targeta; només el CRM fet amb Notion posa el
**client**, que és el que ha confirmat el propietari. La conseqüència és que les etapes de Whitespring han de descriure
la **relació amb el client** (potencial → en conversa → client actiu…), no el tancament d'una venda, i el guanyat/perdut
viu als projectes plantejats.

## 2. Registre d'activitat (reunió, trucada, nota, correu)

| Eina | Camps d'una activitat registrada a mà | Editar / esborrar | Adjunts |
|------|---------------------------------------|-------------------|---------|
| Pipedrive | Títol, tipus (call, meeting, task, deadline, email, lunch o propi), data, hora, durada, lloc, notes (privades del compte), convidats, descripció (va al calendari), responsable, enllaç a deal/persona/organització, ocupat/lliure; marca de «fet» | Data editable fins i tot enrere; l'hora de «fet» és la real; esborrar des de llista o calendari | NO VERIFICAT a l'article d'activitats |
| HubSpot | Data i hora, descripció amb format, associacions; trucada: resultat, direcció (entrant/sortint), tipus, contactes; reunió: resultat, tipus, assistents. Sense durada a l'escriptori | No descrit a l'article (NO VERIFICAT) | Imatges a l'escriptori; fitxers des del mòbil |
| Folk | Tipus (trucada, cafè, reunió, xarxa social o emoji), data (passada o futura), descripció; compartit amb l'equip per defecte; compta per «Last interaction» | NO VERIFICAT | NO VERIFICAT |
| Attio | Reunió: títol, resum curt, data i hora, participants, registres enllaçats. Trucada i altres: formulari configurable. En beta | Menú ⋮ → editar / esborrar | NO VERIFICAT |
| Notion | Base de dades de notes de reunió dins la pàgina del client: una entrada per trucada o reunió amb el que s'ha dit, propers passos i accions | Com qualsevol pàgina | Sí (pàgina) |

Fonts:
- Pipedrive, camps de «Schedule an activity», edició de la data, esborrar: https://support.pipedrive.com/en/article/activities
- HubSpot, registre manual (camps de trucada/reunió, imatges, fitxers al mòbil, tasca de seguiment):
  https://knowledge.hubspot.com/records/manually-log-activities-on-records
- Folk, nova interacció (tipus, data, descripció, compartida): https://help.folk.app/en/articles/7012167-log-a-new-interaction
- Attio, activitats (camps de reunió, editar/esborrar, beta, plans):
  https://attio.com/help/reference/managing-your-data/records/add-record-activities
- Notion: guia de CRM simple (enllaç de la secció 1)

**Patró:** el mínim comú és **tipus + data(-hora) + text lliure + persones**; la resta (resultat, durada, direcció)
és opcional o depèn del pla. HubSpot i Folk separen la nota (sense data d'interacció) de la interacció.

## 3. Propers passos, tasques i recordatoris

| Eina | Camps | Recordatori | Endarrerits | A la targeta |
|------|-------|-------------|-------------|--------------|
| Pipedrive | Una activitat futura és el proper pas (mateixos camps que la secció 2) | Alerta a l'app, resum per correu o correu separat **1 h abans** (Sales Assistant) | Fletxa vermella = endarrerida; verda = avui; groc = **sense activitat**; gris = futura | Sí: les oportunitats s'ordenen per propera activitat; les urgents dalt |
| HubSpot | Títol, tipus (call/email/to-do), prioritat, associacions, assignat, cua, data i hora, recordatori, notes, repetició | Correu al propietari («At task due time», «1 hour before» o data pròpia); resum diari a les 8 h dels dies feiners | Pestanya «Overdue» a Tasques; una tasca vençuda **no** compta com a `Next activity date` (fòrum + canvi anul·lat) | Les targetes poden mostrar l'última i la propera activitat |
| Folk | Recordatori a persona, empresa o oportunitat; col·laboratiu; només per data | A la safata d'entrada *(extracte)* | Es mostra com a passat en gris *(extracte)* | NO VERIFICAT |
| Attio | Contingut, data límit (instant), assignats, registres enllaçats, completada | Resum diari (vençudes i d'avui), correu i app per separat; **no** avisa de tasques creades per API | Vermell = vençuda, taronja = aquesta setmana | NO VERIFICAT |
| Notion | Propietat Date amb hora | Push i safata; correu només si l'app no és oberta; recordatoris a altres persones no funcionen en bases de dades; sense recurrència | No (cal filtre) | No |

Fonts:
- Pipedrive, icones de colors i ordre: https://support.pipedrive.com/en/article/how-are-deals-ordered-in-the-pipeline-view
  · recordatoris: https://support.pipedrive.com/en/article/activity-reminder-emails
- HubSpot, crear tasques: https://knowledge.hubspot.com/tasks/create-tasks · recordatoris i resum diari:
  https://knowledge.hubspot.com/tasks/task-reminders-and-daily-digest · seccions de la targeta (última/propera activitat):
  https://knowledge.hubspot.com/object-settings/customize-the-redesigned-board-view *(extracte)* · `Next activity date` i vençudes:
  https://developers.hubspot.com/changelog/updates-to-next-activity-and-last-activity-property-groups i
  https://community.hubspot.com/t5/HubSpot-Ideas/Past-Due-Activities-Still-Count-as-quot-Next-Activity-Date-quot/idi-p/193410 (fòrum)
- Folk, recordatoris: https://help.folk.app/en/articles/5658439-set-reminders-on-your-contacts *(extracte)*
- Attio, tasques: https://attio.com/help/reference/productivity-collaborating/tasks *(extracte)* · API de tasques:
  https://docs.attio.com/rest-api/endpoint-reference/tasks/create-a-task.md
- Notion, recordatoris: https://www.notion.com/help/reminders

**Patró:** el proper pas és una tasca o activitat **futura amb data, responsable i enllaç al registre**. La
senyal més útil és la de Pipedrive: «sense proper pas» és un estat visible al mateix nivell que «endarrerit».

## 4. Valor del pipeline

| Eina | Total per columna | Ponderat | Moneda | Sense import |
|------|-------------------|----------|--------|--------------|
| Pipedrive | NO VERIFICAT a l'article de la vista | Probabilitat per etapa o per oportunitat (la de l'oportunitat mana) | NO VERIFICAT | NO VERIFICAT |
| HubSpot | Total i ponderat per etapa; resum de la vista | `Weighted amount` = import × probabilitat (canvia amb l'etapa si no s'edita a mà) | Moneda per oportunitat si el compte en té diverses; conversió a la moneda preferida a la vista | NO VERIFICAT |
| Folk | Recompte per defecte; es pot canviar a suma d'un camp numèric | No | NO VERIFICAT | NO VERIFICAT |
| Attio | Càlculs al peu de la columna | No documentat | Atribut de moneda (USD per defecte) | Càlcul «buit / ple» |
| Notion | Recompte per defecte; suma si hi ha propietat Number | No | Format del número | No es distingeix de 0 |

Fonts: articles de pipeline de cada eina (seccions 1 i 3); HubSpot vista i conversió de moneda:
https://knowledge.hubspot.com/object-settings/customize-the-redesigned-board-view *(extracte)* · Notion Board:
https://www.notion.com/help/boards

**Patró:** el ponderat és cosa d'eines de vendes amb previsió (fora d'abast a Whitespring). Cap eina documenta com
distingeix «sense import» de 0 a la suma; és un buit que Whitespring ha de cobrir per l'invariant *desconegut ≠ zero*.

## 5. Guanyat → projecte

- **Pipedrive Projects:** «Mark as won and create a project» des del detall de l'oportunitat; el projecte queda
  enllaçat a l'oportunitat, la persona i l'organització, i hi apareixen fitxers, notes i correus de l'oportunitat
  enllaçada; un *handover brief* en resumeix les dades. https://support.pipedrive.com/en/article/projects-by-pipedrive
  · Queixa d'usuaris: les activitats de la plantilla no queden enllaçades a l'oportunitat (fòrum):
  https://community.pipedrive.com/discussion/comment/46555
- **HubSpot, Folk, Attio:** cap pas integrat documentat al pla gratuït; el patró habitual és una automatització
  externa (Zapier) que crea el projecte en una altra eina. NO VERIFICAT a les ajudes oficials.
- **Notion:** el client i els seus projectes viuen al mateix espai (relacions entre bases de dades); no hi ha pas de
  conversió, només canviar l'etapa.

**Patró:** el traspàs útil copia poc (client, nom, import) i **enllaça** la resta en lloc de duplicar-la.

## 6. Accessibilitat del kanban

- **Les eines:** Pipedrive, Attio i Notion només documenten arrossegar; cap documenta una alternativa de teclat
  (pipeline-view, Attio kanban, https://www.notion.com/help/boards). HubSpot permet canviar l'etapa editant la
  propietat (edició massiva) en lloc d'arrossegar: https://knowledge.hubspot.com/records/manage-records-in-board-view
- **Atlassian (Pragmatic drag and drop):** cada element arrossegable ha de permetre el mateix resultat amb controls
  aptes per a tecnologia d'assistència; un botó «Més (…)» o un botó-menú a la nansa amb els moviments possibles; si
  cal més dades, el menú obre un diàleg amb formulari; **evitar les fletxes** com a control (confonen sense context
  visual i obliguen JAWS a canviar de mode); nom accessible que inclogui l'element; anunciar amb una regió *live* el
  nom, la posició d'origen i la de destinació; tornar el focus al disparador, i restaurar-lo a mà si l'element canvia
  de columna. https://atlassian.design/components/pragmatic-drag-and-drop/accessibility-guidelines ·
  https://atlassian.design/components/pragmatic-drag-and-drop/design-guidelines
- **WAI-ARIA:** `aria-grabbed` i `aria-dropeffect` estan obsolets des d'ARIA 1.1; no s'han de fer servir.
  https://www.w3.org/TR/wai-aria-1.2/ · L'APG no té cap patró específic de kanban (NO VERIFICAT exhaustivament).

## 7. Trampes conegudes

1. **Dades velles.** Oportunitats inactives en etapes actives amaguen la realitat i fan inútils els totals; la
   resposta de les eines és fer visible l'antiguitat (*rotting* de Pipedrive, temps objectiu d'Attio).
   https://www.pipedrive.com/en/blog/sales-pipeline-health
2. **Sense proper pas.** Una oportunitat sense activitat programada no diu si avança (mateix article); Pipedrive ho
   marca en groc a la targeta.
3. **Massa etapes o etapes vagues.** Afegeixen feina i colls d'ampolla; «In progress» s'interpreta diferent per
   cada persona. Cal definir cada etapa per una fita observable (Pipedrive, article de salut i de personalització).
   El límit de «5–7 etapes» és d'un tercer: NO VERIFICAT.
4. **Motius de pèrdua en text lliure.** No es poden agregar; per això Pipedrive i HubSpot ofereixen llistes
   predefinides (articles de motius de pèrdua i propietats de HubSpot).
5. **Proper pas vençut que desapareix.** A HubSpot una tasca vençuda deixa de comptar com a propera activitat i el
   registre sembla «sense res» (fòrum i canvi anul·lat citats a la secció 3). Endarrerit ≠ sense proper pas.
6. **Avisos que no arriben per API.** Attio no avisa de tasques creades per API (secció 3): a Whitespring trencaria
   la regla «agents = actors».
7. **Activitat no registrada.** Si registrar costa, no es fa; el mínim de camps ha de ser molt petit (Folk: tipus,
   data, text).

## 8. Proposta per a Whitespring

Tot INICIAL, per decidir als tiquets 02–05. Coherent amb els punts CONFIRMATS del [mapa](../map.md).

**Etapes inicials (tiquet 02)** — descriuen la relació, cada una amb una fita observable:

| Etapa | Entra quan… |
|-------|-------------|
| Potencial | Sabem qui és, encara no hi hem parlat |
| En conversa | Hi ha hagut una primera reunió o trucada |
| Proposta enviada | Té almenys un projecte plantejat enviat |
| Client actiu | Té almenys un projecte real obert |
| En pausa | Client sense projecte obert o conversa aturada, amb intenció de reprendre |
| Perdut | No ha anat endavant; demana **motiu d'una llista curta** (+ text opcional) |

- Sis columnes, cap ponderació. «En pausa» i «Perdut» es poden plegar. Arxivar el client continua sent l'acció per
  treure'l del kanban (arxivar abans d'esborrar).
- Cada canvi d'etapa queda a `audit_events` amb autor, etapa d'origen i de destinació; la data d'entrada a l'etapa
  actual es guarda al client per mostrar «dies a l'etapa».

**Targeta del client (mínim):** nom · responsable comercial · etapa · proper pas (què i data; estats **Endarrerit**,
**Avui** i **Sense proper pas** amb text i icona, no només color) · dies a l'etapa · nombre de projectes oberts ·
amb permís «Imports»: suma dels imports estimats dels plantejats oberts, **per moneda**, i «N sense import» quan
n'hi ha (mai comptats com a 0).

**Entrada d'activitat (mínim):**

| Camp | Notes |
|------|-------|
| `kind` | `meeting` · `call` · `note` · `email` |
| `occurredAt` | Instant (UTC); per defecte ara; editable enrere |
| `body` | Text (Markdown); per als correus, el text enganxat |
| `subject` | Opcional (assumpte del correu, títol de la reunió) |
| `contactIds`, `userIds` | Opcionals: contactes del client i persones internes presents |
| `emailDirection` | Només `email`: `received` · `sent` |
| autor, `createdAt`, `version` | Automàtics; editar l'autor o l'administració, auditat; esborrar = arxivar |

Adjunts: fora del primer abast (FUTUR), o reutilitzar els fitxers existents si el tiquet 03 ho decideix.

**Proper pas (mínim, tiquet 04):** `title` · `clientId` (+ `plannedProjectId` opcional) · `assigneeId` (persona;
per defecte el responsable comercial) · `dueDate` (data civil) + `dueTime` opcional · `status` (`open` · `done` ·
`cancelled`) · `taskId` quan es converteix en tasca. Avís in-app (i correu si hi ha SMTP) el dia del venciment, o
abans de l'hora si n'hi ha; surt a Avui fins que es tanca; vençut = **Endarrerit**, no desapareix. Els passos creats
per API o per agent avisen igual que els de la UI.

**Valor (tiquet 05):** suma sense ponderar dels imports estimats, separada per moneda, només amb «Imports»; sense
import = absent i comptat a part. Guanyat → projecte en esborrany amb client, nom i (amb permís) import com a
pressupost inicial, enllaçat al plantejat; no es copien activitats, s'hi enllaça.

**Alternativa de teclat al kanban:**
- Cada targeta és un enllaç a la fitxa més un botó «Moure "Acme"…» que obre un menú amb les altres etapes; «Perdut»
  obre un diàleg amb el motiu. Sense dreceres de fletxes com a única via.
- Després de moure: regió *live* «Acme mogut de Potencial a En conversa» i focus al botó de la targeta a la nova
  columna.
- La fitxa del client té el camp d'etapa en un formulari normal, i hi ha una vista de llista/taula amb el mateix
  filtre: tres camins sense arrossegar. El drag-and-drop crida el mateix endpoint (`PATCH` d'etapa amb `version`).
