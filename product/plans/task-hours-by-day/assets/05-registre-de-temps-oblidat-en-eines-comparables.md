# 05 · Registre de temps oblidat en eines comparables

Recerca feta el 2026-11-19 per al tiquet
[05-registre-de-temps-oblidat-en-eines-comparables](../decisions/05-registre-de-temps-oblidat-en-eines-comparables.md).
Fonts primàries (centres d'ajuda, documentació oficial, referències d'API). On només hi ha fòrums o extractes del
cercador, es diu; el que no s'ha pogut comprovar porta **NO VERIFICAT**. No s'ha entrat a cap eina amb compte: tot surt
de documentació pública. El centre d'ajuda de Harvest (`support.getharvest.com`) respon 403 a la lectura automàtica:
les seves citacions vénen de l'extracte del cercador i es marquen *(extracte)*; la referència d'API de Harvest sí que
s'ha llegit sencera. La referència d'API de Toggl es renderitza amb JavaScript i no s'ha pogut llegir.

## Pregunta

Com resolen Toggl Track, Clockify, Harvest, Everhour, Timely, Tempo (Jira), Productive.io i Kimai afegir temps passat
que no es va cronometrar: graella setmanal de durades o entrades amb inici i final; hora proposada després de l'última
entrada o al primer forat; repartir un total entre dies; quina hora d'inici reben les durades del full d'hores;
solapaments, dies buits, redondeig, teclat, desament en bloc, marca d'entrada manual, límit enrere i temps d'altri?

## Resum

- **Dos models de dades.** (a) *Durada sense hora* — Harvest per defecte, Everhour, Tempo (l'hora d'inici és opcional);
  (b) *sessions amb inici i final* — Toggl, Clockify, Timely, Kimai (mode per defecte). Les eines del model (b) que tenen
  graella de durades **inventen una hora d'inici**: Toggl busca forats i si no 08:00, Clockify fa servir l'«inici del
  dia» del perfil (09:00 per defecte), Kimai una hora fixa configurable, Tempo DC 00:00. Whitespring és del model (b)
  amb restricció de no solapament: és el cas més exigent.
- **Només Toggl documenta «omple el forat»** a la graella: «look for free slots between Time Entries», i si no n'hi ha,
  l'horari laboral des de les 08:00, sense creuar mitjanit (crea una entrada nova en lloc de passar al dia següent).
- **«Continua des de l'última entrada»**: Clockify en mode manual posa com a inici el final de l'entrada anterior; a
  Toggl només existeix a l'app d'iOS («Set to last stop time», fòrum) i a la web no (resposta de Toggl al fòrum).
  Tempo Cloud, amb «Log All Activities», fa créixer les activitats per tapar forats dins la jornada laboral.
- **Repartir un total entre dies**: cap eina té «6 h → 3/2/1 per dies». Tempo té *Period*: la **mateixa** quantitat
  cada dia d'un interval (un registre per dia), opcionalment amb dies no laborables. La resta ho resol amb la graella
  setmanal: una cel·la per dia és el repartiment de facto.
- **Solapaments**: Kimai té l'opció «Allow overlapping time entries» (desactivada → ni un minut de solapament); Toggl
  els permet i només els senyala (fòrum); Tempo Cloud en mostra només una per franja. Cap documenta què passa quan una
  durada de graella no cap.
- **Dies buits**: hora fixa (Toggl 08:00, Clockify «Day start», Kimai `default_begin`, Tempo DC 00:00, Tempo Cloud
  l'inici de la jornada de la persona). Kimai avisa que el valor per defecte «now» «is most likely not what you want».
- **Redondeig**: a informes, no a les dades (Clockify, Toggl calendari només «snap» de 5/10 min al dibuixar; Timely
  «snap» opcional). Kimai sí que arrodoneix els registres aturats (inici cap avall, final i durada cap amunt).
- **Teclat**: Tab per avançar dia a dia a la graella (Toggl, Harvest), `N` nova entrada (Harvest), `M` mode manual
  (Toggl), `w` registrar (Tempo DC), Ctrl/Cmd+Enter desa (Timely). Formats de durada lliures (`2h`, `2:00`, `2.75`,
  `9-17`, `9-` = fins ara a Productive).
- **Desament**: la graella desa sola cel·la a cel·la (Toggl, Harvest); Kimai «weekly hours» desa la setmana sencera.
  Cap eina documenta una vista prèvia ni un desament atòmic de diversos dies.
- **Límit enrere**: data de bloqueig per l'admin (Toggl, Clockify fix o recurrent, Harvest, Kimai amb període de
  gràcia, Productive automàtic, Everhour); els admins en queden exempts. El futur: Tempo limita dies endavant
  (0 = res de demà), Kimai «Allow time entries in the future».
- **Temps d'altri**: sempre admin o manager amb permís explícit (Harvest «Teammates», Clockify, Tempo «Log Work for
  Others», Kimai `edit_other_timesheet`, Productive, Everhour). Auditoria documentada: Productive (Audit Log amb
  camps vells i nous) i Clockify (Enterprise, desactivada per defecte, un any).
- **Marca de «afegit després»**: només Toggl ho fa explícit, i de manera pobra (descripció «System Added Time Entry»).
  La resta no ho documenta.

## Toggl Track

- **Graella (Timesheet view)**: una fila per projecte, una cel·la per dia; entrades amb decimals (5.5 = 5 h 30 min);
  Tab avança dins la fila i desa en sortir de la cel·la o amb Enter [toggl-ts].
- **Hora d'inici de les entrades de graella**: «look for free slots between Time Entries otherwise it will follow the
  Work hours (starting from 8am)»; si l'entrada supera 16 h comença a l'inici del dia; no es pot creuar mitjanit, i
  aleshores es crea una entrada nova [toggl-ts]. A Toggl 2.0 la nova entrada «automatically starts at 8:00 AM» perquè
  surti a dalt del dia [toggl2-ts].
- **Reduir una cel·la** amb diverses entrades: Toggl 2.0 retalla primer la més recent [toggl2-ts]; Track prioritza
  modificar l'entrada que se solapa amb una altra [toggl-ts].
- **Marca**: les entrades de graella reben la descripció «System Added Time Entry» [toggl-ts].
- **Mode manual**: per a temps ja acabat; `M` alterna temporitzador/manual, Tab i Shift+Tab entre camps, Enter al `+`
  desa [toggl-manual]. La documentació **no** diu que l'inici sigui el final de l'entrada anterior; una resposta de
  Toggl al fòrum diu que no existeix a la web, i a iOS hi ha «Set to last stop time» amagat [toggl-forum-last].
- **Calendari**: clicar o arrossegar crea l'entrada amb inici i final de la franja; «snap» de 5 o 10 min; si l'admin
  amaga inici/final, les entrades comencen a mitjanit; només 90 dies enrere a la vista [toggl-cal].
- **Solapaments**: permesos; un representant diu que no es poden prohibir per espai de treball [toggl-forum-overlap]
  *(fòrum)*.
- **Bloqueig**: data fixa; ningú crea ni edita fins a aquella data inclosa; els admins sí [toggl-lock].
- **Temps d'altri / auditoria**: **NO VERIFICAT** a la documentació llegida.

## Clockify

- **Manual**: inici i final o durada (`2h`, `200`, `2:00`, `2.75`); una durada sola pren l'hora actual com a inici;
  en entrades consecutives «end time of the previous entry will be the start time of the next one»; Tab entre camps
  i Enter a ADD [clk-manual]. Permet dates futures [clk-manual].
- **Graella (Timesheet)**: «Copy last week» (files o files amb temps) i plantilles amb Add/Replace/Skip si hi ha
  conflicte [clk-ts]. L'hora d'inici de les entrades de graella depèn de l'«inici del dia» del perfil (09:00 per
  defecte); el menú «⋯» de la cel·la permet triar-la a mà [clk-forum-start] *(fòrum, resposta de Clockify)*; el camp
  «Day start» és a *Profile settings → Preferences* [clk-profile] *(extracte)*.
- **Solapaments**: **NO VERIFICAT**.
- **Bloqueig**: data fixa o horari setmanal/mensual; no pot afectar avui ni el futur (per això hi ha «Force timer»,
  que desactiva l'entrada manual); admins i propietaris en queden exempts [clk-lock] [clk-ws].
- **Temps d'altri**: només admins, o admins i managers d'equip, segons configuració [clk-ws] [clk-ts].
- **Auditoria**: registre opcional (Enterprise), desactivat per defecte, guarda qui, què i quan durant un any
  [clk-audit] *(extracte)*.
- **Redondeig**: regla per defecte dels informes (p. ex. amunt a 15 min) [clk-ws].

## Harvest

- **Mode**: preferència de compte «Track time via duration» (per defecte) o «via start and end time»; en mode
  d'hores, la **vista setmanal es desactiva** perquè no hi ha camps d'inici i final [harv-prefs] *(extracte)*. La
  vista setmanal és per a «bulk entry», molts dies o setmanes de cop, i desa sola en uns segons [harv-week]
  *(extracte)*.
- **API**: dues maneres de crear exclusives segons `wants_timestamp_timers`: `hours` (sense hora) o
  `started_time`/`ended_time`; si falta `hours` o `ended_time`, l'entrada queda en marxa. `user_id` permet crear per a
  un altre si ets manager amb permís d'editar l'equip. Camps `is_locked` i `locked_reason`. No documenta cap control de
  solapament ni de dates futures [harv-api].
- **Teclat**: `N` nova entrada o fila, Esc tanca, Tab entre dies de la setmana [harv-week] [harv-members]
  *(extracte)*.
- **Temps d'altri**: botó «Teammates» per a admins i managers amb permís [harv-week] *(extracte)*.
- **Bloqueig**: aprovació bloqueja la setmana; data de bloqueig d'admin («Lock until»); només els admins poden
  desbloquejar [harv-lock] *(extracte)*.

## Everhour

- Temps per durada i dia: «+» al costat d'una data passada a la llista, «Add Task» a la graella; els admins de l'equip
  poden posar hores a una persona des del full d'equip [eh-past].
- Intervals amb inici i final: van fer una versió amb un registre per interval i la van **retirar** (tornen a una
  línia per tasca i dia) [eh-intervals]. Hora d'inici per defecte, solapaments: **NO VERIFICAT**.
- Bloqueig d'edició per als membres després d'un període o en aprovar, amb el motiu en un tooltip [eh-lock]
  *(extracte)*.

## Timely

- Entrada per durada («Logged time») o amb marques d'inici i final (fletxa doble a l'Hour Editor), o arrossegant a la
  línia de temps; «snap» opcional a intervals; Ctrl/Cmd+Enter desa des de qualsevol camp [tim-create].
- Les «memòries» (activitat capturada automàticament) es converteixen en entrades; memòries simultànies no sumen temps
  [tim-memory]. És l'equivalent a «suggeriments» per omplir el dia.
- Bloqueig: les entrades marcades com a facturades només les edita un admin [tim-create].
- Hora per defecte, solapaments, temps d'altri: **NO VERIFICAT**.

## Tempo Timesheets (Jira)

- **Period**: al formulari, interruptor *Period* + data d'inici i final [tempo-form]; a DC «All dates from start date
  to end date in Period worklog show the same time» [tempo-dc-log], és a dir, **la mateixa quantitat cada dia**, i un
  usuari diu que genera un registre per dia [tempo-community] *(fòrum)*. Casella «Include non-working days»
  [tempo-search] *(extracte)*.
- **Hora d'inici**: opcional; a Cloud obligatòria només a la vista Calendari, i el formulari recorda l'última opció
  [tempo-form]. A DC, si s'activa, «The current time is used as default» per a avui i **00:00** per als altres dies
  [tempo-dc-config].
- **Omplir la jornada**: «Log All Activities» registra les activitats suggerides; s'expandeixen només dins la jornada
  laboral, les veïnes creixen fins a trobar-se al mig del forat, la primera fins a l'inici de la jornada i l'última fins
  al final; no s'expandeixen dies futurs, caps de setmana ni festius; sense inici i final, l'hora per defecte és l'inici
  de la jornada de la persona; només una targeta per franja [tempo-activities].
- **Límits**: dies endavant configurables (90 per defecte, 0 = res de demà); cap límit enrere documentat
  [tempo-dc-config] [tempo-cloud-config].
- **Altri**: permís «Log Work for Others»; el camp *User* només surt amb permís [tempo-dc-log] [tempo-form].
- **Teclat**: `w` obre el formulari (DC) [tempo-dc-log].

## Productive.io

- Durada, interval o tots dos («5 hours», «9:00am–2:00pm»); si falten camps obligatoris es desa com a esborrany privat
  [prod-day]. A la graella es pot escriure l'interval a la cel·la (`9-17`, `9:30-17`, `9 to 5`); `9-` vol dir «des de
  les 9 fins ara»; un nombre ≥ 10 són minuts i < 10 hores [prod-tips].
- **Altri**: admins i managers; crear, editar, aprovar i desaprovar queda a l'Audit Log amb camps vells i nous i «the
  person the time was logged for or who created the entry»; les entrades no es marquen diferent [prod-others].
- **Bloqueig**: període després del qual els fulls es bloquegen sols; permís «Manage locked time entries» [prod-lock]
  *(extracte)*. Hora per defecte i solapaments: **NO VERIFICAT**.

## Kimai (AGPL-3.0, només patrons)

- **Modes**: per defecte (data, inici, final, durada lliures), *time-clock* (res editable) i *duration* (només durada;
  l'inici surt de «Default start-time») [kimai-config]. A la 1.14, `default_begin: 07:30` i l'avís que «now» no sol ser
  el que vols [kimai-114].
- **Weekly hours**: graella setmanal tipus full de càlcul; totes les entrades del dia «intentionally use the same start
  time» i «There is no way to determine the correct chronological order»; buidar la durada esborra; **es desa la
  setmana sencera** [kimai-weekly].
- **Solapaments**: «Allow overlapping time entries»; desactivat, ni un minut [kimai-config]. **Futur**: «Allow time
  entries in the future». **Durada màxima** per registre [kimai-config].
- **Bloqueig**: període de bloqueig amb gràcia; permisos `lockdown_grace_timesheet` i `lockdown_override_timesheet`;
  els registres exportats es bloquegen [kimai-config] [kimai-ts].
- **Altri**: `edit_other_timesheet`, `view_other_timesheet` [kimai-ts].
- **Redondeig**: sobre registres aturats, inici avall i final/durada amunt, o al més proper [kimai-search]
  *(extracte)* [kimai-rounding].

## Comparativa

| Eina | Graella de durades | Hora d'inici de la graella | Omple forats | Repartir entre dies | Solapaments | Límit enrere | Temps d'altri |
|---|---|---|---|---|---|---|---|
| Toggl | Sí | Forat lliure; si no, 08:00 | Sí (graella) | Per cel·les | Permesos, senyalats | Data fixa (admin exempt) | NO VERIFICAT |
| Clockify | Sí | «Day start» del perfil (09:00) | Manual: final de l'anterior | Per cel·les | NO VERIFICAT | Data fixa o recurrent | Admin / manager |
| Harvest | Sí (només mode durada) | Sense hora | No | Per cel·les | No documentat | Data i aprovació | Admin / manager amb permís |
| Everhour | Sí | Sense hora | No | Per cel·les | — | Període o aprovació | Admin d'equip |
| Timely | No (línia de temps) | — | Memòries | No | NO VERIFICAT | Facturades | NO VERIFICAT |
| Tempo | Sí | 00:00 (DC) / inici jornada (Cloud) | Log All Activities | *Period*: igual cada dia | 1 per franja (vista) | No documentat (futur sí) | «Log Work for Others» |
| Productive | Sí (accepta intervals) | NO VERIFICAT | No | Per cel·les | NO VERIFICAT | Automàtic | Admin / manager, auditat |
| Kimai | Sí (weekly hours) | `default_begin` fix | No | Per cel·les | Opció per prohibir-los | Lockdown + gràcia | `edit_other_timesheet` |

## Proposta per a Whitespring

Encaixa amb les sessions actuals (`time_entries`, `source: 'timer' | 'manual'`, `EXCLUDE` per persona, `future_interval`,
`reason` i auditoria per a temps d'altri). La part de regles queda per als tiquets 06–08; aquí, la recomanació.

**1. Flux d'entrada (tiquet 06).** Acció «Afegeix temps fet» a la tasca (i a la pàgina Temps, triant tasca). Un
formulari de files, no una graella setmanal: cada fila = **dia + durada + hora d'inici (opcional)**. Camp de total
opcional que només ajuda (proposa repartir; les files manen). La primera fila és avui o l'últim dia laborable, i «+ dia»
proposa el dia següent a l'última fila. Formats de durada lliures com Clockify/Productive (`3`, `3h`, `2:30`, `1.5`,
`90m`) i interval opcional a l'hora (`9-11`). Ordre de Tab: dia → durada → inici → següent fila; Enter a l'última fila
afegeix una fila; Ctrl/Cmd+Enter desa (Timely). Sense arrossegar (A19).

**2. Hora d'inici per defecte (tiquet 07).** Es calcula **al servidor** per a cada fila sense hora, en la zona de
l'operadora, amb les sessions tancades i obertes de la persona aquell dia i les files anteriors de la mateixa petició:

- *Dia amb temps*: començar al **final de l'última sessió del dia** (l'exemple del propietari: fins a les 10:00 →
  10:00–12:00; és el patró «final de l'anterior» de Clockify). Si no hi cap abans de mitjanit o d'ara, provar el
  **primer forat prou gran** del dia (patró Toggl). Mai partir un tros en dos forats sense que la persona ho demani
  (que afegeixi dues files).
- *Dia buit*: hora fixa d'inici de jornada. Cal una configuració nova `workdayStart` a nivell d'instal·lació (INICIAL
  09:00, com Clockify; Toggl en fa servir 08:00). Mai 00:00 (Tempo) ni «ara» (Kimai ho desaconsella). Per persona: FUTUR.
- *Avui*: el final no pot passar d'ara. Si `workdayStart + durada > ara`, ancorar al final: `ara − durada` (com el
  `9-` de Productive, però al revés), sempre dins del dia i sense solapar.
- Si la persona escriu l'hora, se'n respecta; el servidor no la mou.

**3. Quan no hi cap.** No moure res en silenci ni passar al dia següent (Toggl tampoc no creua mitjanit). La fila
falla amb un codi estable i la vista prèvia ho mostra: `no_gap` (cap forat prou gran el dia), `crosses_midnight`
(inici explícit + durada passa de les 24:00 locals), `future_interval` (ja existeix), `overlap` (ja existeix, amb els
conflictes). Durada > 24 h o ≤ 0 → `invalid_interval`. Els canvis d'horari d'estiu es calculen en hora local real.

**4. Desament atòmic amb vista prèvia (tiquet 08).** Una ruta nova, p. ex. `POST /time-entries/batch`, amb
`Idempotency-Key`: `{ userId?, taskId, note?, billable?, reason?, preview?, items: [{ date, minutes, startTime? }] }`
(màx. ~31 files). `preview: true` respon les sessions calculades (`startedAt`, `endedAt` per fila) i els errors per
fila **sense escriure**; és la comprovació real, com `POST /imports/csv` (el `dryRun` de l'MCP no arriba al servidor).
Sense `preview`: una sola transacció que recalcula (no confia en la vista prèvia), insereix totes les sessions o cap;
si l'`EXCLUDE` salta per una carrera, 409 `overlap` amb la fila afectada. La UI fa sempre preview → confirmar.
Una ruta, un contracte a `server/contracts/routes.ts`, i surt sola com a eina MCP.

**5. Temps d'altri i agents.** Les mateixes regles que `POST /time-entries`: permís, `reason` obligatori i **un**
`audit_event` per lot amb la llista de sessions creades (o un per sessió; decidir al tiquet 08). Els agents no poden
ser propietaris de temps (`personOnly`, com avui `agent_not_allowed`); si un assistent OAuth pot registrar temps
oblidat per a la persona que l'ha autoritzat és un punt obert del mapa.

**6. Marca «afegit després».** No posar text a la descripció (anti-patró de Toggl). Ja n'hi ha prou amb
`source: 'manual'`, i `created_by ≠ user_id` per al temps d'altri. Si cal agrupar un lot (desfer-lo, auditoria), un
`batch_id` opcional; si no, res de columnes noves.

**7. Altres.** Hores exactes al minut, sense redondeig a la dada (l'increment de facturació del projecte només s'aplica
als informes, com Clockify/Toggl). Sense límit enrere per ara; una data de bloqueig amb exempció d'admin és el patró
comú (Toggl, Clockify, Harvest, Kimai) i queda FUTUR. Corregir una sessió oberta oblidada ja té camí (`needsReview` +
`PATCH`); no barrejar-ho amb aquesta acció.

## Fonts

Toggl Track
- [toggl-ts] https://support.toggl.com/adding-time-entries-in-timesheet-view
- [toggl2-ts] https://docs.toggl.com/using-the-timesheet-view
- [toggl-manual] https://support.toggl.com/manual-mode
- [toggl-cal] https://support.toggl.com/tracking-time-in-the-calendar-view
- [toggl-lock] https://support.toggl.com/locking-time-entries
- [toggl-forum-last] https://community.toggl.com/t/snapping-an-activity-to-an-existing-activity/4299 ·
  https://community.toggl.com/t/bring-back-the-old-ios-feature-toggl-track-where-you-can-set-the-beginning-time-to-the-ls/3033
  *(fòrum, extracte)*
- [toggl-forum-overlap] https://community.toggl.com/t/can-i-disable-overlapping-time-entries-for-a-workspace-or-organisation/749
  *(fòrum, extracte)*

Clockify
- [clk-manual] https://clockify.me/help/track-time-and-expenses/adding-time-manually
- [clk-ts] https://clockify.me/help/time-tracking/timesheet-view
- [clk-ws] https://clockify.me/help/administration/workspace-settings
- [clk-lock] https://clockify.me/help/extra-features/lock-timesheets
- [clk-forum-start] https://forum.clockify.me/t/how-to-change-default-start-time-for-timesheet-hours-from-9-00-am/3295 *(fòrum)*
- [clk-profile] https://clockify.me/help/administration/profile-settings *(extracte)*
- [clk-audit] https://clockify.me/help/administration/audit-log *(extracte)*

Harvest
- [harv-api] https://help.getharvest.com/api-v2/timesheets-api/timesheets/time-entries/
- [harv-prefs] https://support.getharvest.com/hc/en-us/articles/360048179912 *(extracte; 403)*
- [harv-week] https://support.getharvest.com/hc/en-us/articles/360048687531 *(extracte; 403)*
- [harv-members] https://support.getharvest.com/hc/en-us/articles/360048181612 *(extracte; 403)*
- [harv-lock] https://support.getharvest.com/hc/en-us/articles/46563687732877-Understanding-Timesheet-Lock ·
  https://support.getharvest.com/hc/en-us/articles/360048181832 *(extracte; 403)*

Everhour
- [eh-past] https://support.everhour.com/article/189-how-to-add-time-for-the-past
- [eh-intervals] https://everhour.com/blog/introducing-time-intervals-functionality-an-interim-release/
- [eh-lock] https://support.everhour.com/article/492-lock-time-editing *(extracte)*

Timely
- [tim-create] https://www.timely.com/help/handbook/classic/creating-time-entries/
- [tim-memory] https://www.timely.com/help/handbook/classic/logging-hours-using-memory/

Tempo
- [tempo-form] https://help.tempo.io/timesheets/latest/the-log-time-form
- [tempo-cloud-config] https://help.tempo.io/timesheets/latest/configuring-logging-time-options
- [tempo-activities] https://help.tempo.io/timesheets/latest/logging-time-to-your-activities
- [tempo-dc-log] https://help.tempo.io/timesheets-dc/latest/logging-time-in-a-timesheet-tempo-server
- [tempo-dc-config] https://help.tempo.io/timesheets-dc/latest/configuring-logging-time-options-tempo-server
- [tempo-community] https://community.atlassian.com/t5/Jira-questions/Log-times-on-a-weekly-basis-on-Issue/qaq-p/2700963 *(fòrum, extracte)*
- [tempo-search] https://ideas.tempo.io/ideas/T-I-2507 *(petició, extracte)*

Productive.io
- [prod-day] https://help.productive.io/en/articles/9464612-day-view-in-my-time
- [prod-tips] https://help.productive.io/en/articles/2179620-time-tracking-tips-and-tricks
- [prod-others] https://help.productive.io/time-management/tracking-time-for-others
- [prod-lock] https://help.productive.io/en/articles/5951852-lock-time-entries *(extracte)*

Kimai
- [kimai-config] https://kimai.org/documentation/configurations.html
- [kimai-ts] https://www.kimai.org/documentation/timesheet.html
- [kimai-weekly] https://www.kimai.org/documentation/weekly-times.html
- [kimai-rounding] https://www.kimai.org/documentation/rounding.html
- [kimai-114] https://kimai.org/documentation/1.14/timesheet.html *(extracte)*
- [kimai-search] https://kimai.org/documentation/1.30.0/configurations.html *(extracte)*

No verificat: referència d'API de Toggl (camp `duronly`, si l'API comprova solapaments); solapaments a Clockify,
Productive i Timely; hora d'inici que reben les durades a Productive i Everhour; temps d'altri a Toggl i Timely; cos
complet dels articles de Harvest (només extractes); com tracta Tempo Cloud l'hora d'inici en un *Period*.
