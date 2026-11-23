# 01 — La capacitat en eines comparables

> Recerca per al pla `capacity` («Previsió de capacitat»), tiquet 01. Data: 2026-11-23. Fonts primàries: centres d'ajuda i documentació d'API oficials. `support.getharvest.com` retorna 403 i l'article d'Asana no es pot llegir de manera automàtica: el que se'n diu surt dels fragments indexats de les pàgines oficials i es marca **(fragment)**. També es marquen així les dades que només s'han vist en fragments de cerca d'altres eines. El que no s'ha pogut comprovar porta **UNVERIFIED**. Asana i monday només es fan servir com a contrast.

## Resum

- **Disponible = jornada − festius − absències.** Totes les eines parteixen d'una **jornada per dia de la setmana** amb un valor per defecte de l'empresa i una excepció per persona (Float `work_days_hours`, Kantata *Workweek*, Productive per *cost rate*, Runn per contracte, Toggl *custom per-day schedule*). Harvest Forecast fa servir hores setmanals + dies laborables. La jornada parcial no és un tipus: és una jornada diferent. Kantata hi afegeix **data d'efecte**: només n'hi ha una d'activa i la nova tanca l'anterior.
- **Festius: calendaris per país o regió** que s'importen d'una llista (Float, Runn, Resource Guru, Teamwork, Productive, Toggl) i es completen a mà. Cada persona té **un sol** grup o calendari. Runn no els sincronitza: si l'administració pública canvia un festiu, cal corregir-lo a mà.
- **Absències:** per dies o per hores (Float, Runn `minutesPerDay`, Harvest «All day» desmarcat, Resource Guru amb hores). L'aprovació és opcional o va a part (Float *approvals*, Productive *approval policies*, Toggl *Time Off Pro*). Una absència pendent **no** resta disponibilitat (Productive).
- **Compromès = assignacions planificades** a Float, Resource Guru, Runn, Harvest i Kantata. **Les eines basades en tasques reparteixen l'estimació a parts iguals entre l'inici i el venciment** (Teamwork, Productive Workload, Asana (fragment)), saltant-se els dies sense disponibilitat (Productive). Si la tasca no té dates, va a una safata «Unplanned» (Teamwork). Si no té estimació, té un avís «no estimate» (Productive). Teamwork pot restar el temps ja registrat (`useLoggedTime`).
- **El que és provisional es mostra a part.** Tentative, waiting list i placeholders no compten per defecte o tenen un interruptor (Runn *Tentative Toggle*, Productive «Include Tentative», Resource Guru). Les reunions del calendari extern resten capacitat només en algunes eines i de forma opcional (Teamwork amb Outlook, Toggl). Teamwork hi posa filtres: com a mínim 2 convidats i no rebutjades.
- **Sobrecàrrega = compromès > disponible**, en vermell i amb les hores de més. Hi ha una escala de verds o blaus per a l'ocupació. Runn és l'única amb llindars publicats (75/50/25 %). La granularitat és diària al detall i setmanal o mensual en vistes llargues. Pel que fa als avisos, Harvest Forecast envia un resum setmanal amb les persones sobrecarregades (fragment); la resta ho deixa a la vista.
- **Privacitat de les absències:** Toggl mostra un «Time off» genèric a qui no gestiona absències. Resource Guru limita la vista a «View themselves only». Productive deixa veure absències només a coordinadors i càrrecs superiors, mentre que el rol *Staff* només veu les seves. Runn i Harvest mostren el tipus i les notes a qui pot veure la planificació. Cap eina documenta un motiu xifrat o ocult per a l'administrador.
- **API:** Float, Runn, Resource Guru, Productive, Teamwork i Kantata exposen jornades, absències i festius. Teamwork exposa a més la càrrega calculada (`/workload.json`, `/people/utilization.json`). Harvest Forecast **no té API pública**.

## Taula comparativa

| Eina | Jornada | Festius | Absències | Compromès | Sobrecàrrega | Privacitat d'absències | API |
|---|---|---|---|---|---|---|---|
| Float | Dies i hores per defecte i per persona | Per país/regió + *team holidays*; 1 grup per persona | Hores o dia; tipus amb saldos; aprovació opcional | Allocations (tentative a part); esdeveniments de Google importats com a allocations | Fons vermell = *overtime*; utilització en h o % | Visibilitat del calendari per rol (tothom / departament / només un mateix); notes: UNVERIFIED | `work_days_hours`, `/timeoffs`, festius |
| Resource Guru | Disponibilitat per recurs | Importats per país/regió | Tipus fixos; hores; resta disponibilitat | Bookings confirmats i pendents d'aprovació; waiting list i tentative no | Heatmap verd→taronja; avís en conflicte; *elastic overtime* | «View themselves only» | `availability:read`, `downtimes:read` (fragment) |
| Harvest Forecast | h/setmana + dies laborables | *Time Off* per a «Everyone» | Projecte *Time Off*; dia o hores | Assignments | Heatmap verd (més fosc = més ple), vermell = overbooked; mode per daltonisme (fragment) | Qui pot veure la planificació | Sense API pública |
| Productive | Per *cost rate*, per dia | Calendari per subsidiària o persona | *Absence categories*, pagades/no; aprovació per polítiques | Bookings; Workload reparteix l'estimació entre dates | Vermell més fosc = més sobrecàrrega | *Staff* només veu les seves (fragment) | `/bookings` (absència), `/holidays` |
| Runn | Contracte (h/dia, dies) | *Holiday Group* per país/regió | Total o parcial; només admin/manager | Assignments; tentative i placeholders amb interruptor | Verd 75–100 % lliure … blau fosc + barra vermella | Tipus i notes visibles en passar-hi per sobre | `/time-offs/leave`, `/time-offs/holidays` |
| Teamwork.com | Hores de feina al perfil | *Time off groups* per geografia | *Unavailable time* amb tipus | Estimació de tasques amb dates, a parts iguals | Barra vermella | Clients i col·laboradors sense accés | `/workload.json`, `/people/utilization.json` |
| Kantata | *Workweek* per dia, amb data d'efecte | Calendaris de festius | L'empleat o el responsable, segons configuració | Allocations soft/hard | Barres roses/vermelles per sobre de la capacitat | Per compte (fragment) | `/time_off_entries`, `/holidays` |
| Toggl (Plan) | h/setmana o per dia | Per país del perfil o un sol país | Registre propi; aprovació amb add-on | Estimació de tasques programades; esdeveniments de calendari | «X h free / over» | «Time off» genèric | UNVERIFIED |

## 1. D'on surten les hores disponibles

- **Jornada.** Float: valor per defecte del compte, que la persona sobreescriu amb `work_days_hours` (hores per dia). Kantata: *Account Default Workweek* amb hores per dia; els dies amb 0 h no són laborables. Hi ha *Custom Workweek* per persona amb **Start Date** i una de sola activa. Productive: dies i hores del *cost rate profile* (5 × 8 h × 20 dies = 160 h). Harvest Forecast: hores per setmana (per defecte o per persona) que es reparteixen entre els dies laborables (fragment). Runn: contracte amb `availableDays` per dia de la setmana; el *rostered day off* és un 0 en aquell dia. Toggl: total setmanal, 8 h per dia o horari per dia.
- **Festius.** Float: *Company settings › Time off › Public holidays*, amb país i regió, revisió de la llista, festius propis i *team holidays* per a tothom. Si hi havia allocations aquell dia, s'esborren. Runn: *Holiday Group* amb país i regió opcional, un per persona. No s'admeten festius passats i els canvis oficials no se sincronitzen. Resource Guru: importació per país i regió (els festius importats no es poden editar, només esborrar). Teamwork: *time off group* per geografia, que gestionen els *site admins*. Productive: calendari per ubicació o per persona.
- **Absències.** Float: tipus definits per l'administració, amb saldos. Amb *approvals* activades, la persona sol·licita i el responsable aprova abans que l'absència surti al calendari. Una absència parcial no esborra assignacions. Resource Guru: tipus fixos (*Vacation*, *Sick leave*…), hores d'inici i fi. L'absència **resta** disponibilitat (no l'ocupa) i, si cau sobre una reserva, mostra un conflicte. Runn: absència total (disponible = 0, i les assignacions es redueixen) o parcial (no es redueixen i pot sortir sobrecàrrega). Només hi poden entrar absències els admins i els managers amb permís; els *contributors* les han de demanar al seu responsable. Productive: aprovació per polítiques. Sense política assignada, s'aprova automàticament, i mentre és pendent no resta. Toggl: registre personal sense aprovació; les polítiques i els saldos requereixen *Time Off Pro* (fragment). Kantata: per defecte només l'administració, però es pot obrir als responsables o a cada persona.

## 2. Què compta com a compromès

- **Assignacions planificades** (Float *allocation*, Resource Guru *booking*, Runn i Harvest *assignment*, Kantata *allocation*): són la base de totes les eines de planificació de recursos. Resource Guru té reserves de «Total Hours» que reparteixen hores en un període; el que no hi cap va a la *waiting list*.
- **Estimacions de tasques.** Teamwork: compten si la tasca té dates, estimació i una persona assignada. L'estimació es reparteix **a parts iguals** entre l'inici i el venciment, i es pot redistribuir a mà per dies. Si la tasca només té venciment, tot cau aquell dia. Les tasques sense dates van a *Unplanned tasks* i les recurrents compten com a *placeholders*. Productive Workload: reparteix l'estimació entre l'inici i la fi. Els caps de setmana, els festius i les absències aprovades tenen disponibilitat 0 i el que hi cau no compta. Les tasques sense estimació surten amb un avís. Asana: reparteix l'esforç a parts iguals. Sense data d'inici, tot va al venciment, i hi ha queixes que reparteix en caps de setmana (fragment). Toggl: compta l'estimació de les tasques programades en dies laborables (fragment).
- **Provisional.** Runn i Productive tenen un interruptor per incloure el que és *tentative*. Resource Guru no compta el que és tentative ni la waiting list, però sí el que està pendent d'aprovació. Float marca les assignacions com a *Tentative*. Els placeholders de Runn representen «unmet demand», agregada per rol.
- **Calendari extern.** Teamwork (Outlook): compta els esdeveniments amb 2 o més convidats, acceptats, en dubte o fora de l'oficina; no compta els rebutjats. Ho agrupa en una fila diària d'*Unavailable time* i només resta capacitat amb el filtre «Adjust availability based on calendar data». Els esdeveniments privats surten com a «Busy». Toggl: els esdeveniments de Google i Outlook resten capacitat. Float: els esdeveniments importats es converteixen en allocations, sense els que són de tot el dia.
- **Doble comptatge.** Cap eina documenta com gestiona una tasca que ja té un bloc planificat i alhora una reunió. Les mesures que sí apareixen són aquestes: Runn substitueix una absència quan hi cau un festiu, sense sumar-los. Resource Guru fa que les absències **restin** disponibilitat en lloc de sumar-se al compromès. Teamwork resta el temps registrat de l'estimació (`useLoggedTime`).

## 3. Sobrecàrrega: com es mostra

- **Regla comuna:** compromès > disponible. Float pinta el fons de vermell (*overtime*). Resource Guru mostra el 100 % i les hores d'*overtime* a part. Teamwork posa la barra en vermell. Toggl indica «X h over».
- **Escales.** Runn té el llindar més explícit: verd per al 75–100 % lliure, tres blaus i, per sota de 0, blau fosc amb barra vermella. Harvest i Productive fan servir verds o vermells cada cop més intensos. Resource Guru va del neutre al taronja, sense llindars numèrics. Harvest té un mode per a daltònics (blau→groc) (fragment). Per a absències i festius: ratllat gris (Teamwork, Kantata, Toggl), negre per a un dia sencer d'absència (Harvest) o ratlles vermelles quan una absència topa amb feina planificada (Harvest, monday).
- **Granularitat i horitzó.** Runn: diari a la vista de setmana, setmanal a la de mes i trimestre, mensual a la d'any. Toggl: aquesta setmana o aquest mes; altres períodes requereixen un add-on. Teamwork treballa dia a dia. Float i Harvest ofereixen dia, setmana i mes.
- **Avisos.** Harvest envia un correu setmanal amb les persones sobrecarregades (fragment). Resource Guru avisa en el moment de la reserva (*clash*) i ofereix *waiting list* o *overtime*. Toggl i Float avisen d'un conflicte amb una absència quan es planifica.

## 4. Visibilitat

- Float: l'administració ho veu tot. Als *Managers* i *Members* se'ls pot limitar a «Everyone / Specific department(s) / Themself only». No documenta si les notes de l'absència s'amaguen (UNVERIFIED). Dels esdeveniments privats de Google en treu el títol.
- Resource Guru: «View themselves only» amaga les absències i la utilització dels altres, també al correu diari (fragment). Toggl: qui no gestiona absències veu «Time off» sense el nom de la política ni l'estat. Productive: per defecte, els rols Coordinator, Manager i Admin veuen totes les absències, i *Staff* només les seves (fragment). Runn: passant-hi per sobre, es veuen el tipus i les notes. Teamwork: clients i col·laboradors no hi tenen accés, i només es veuen les tasques dels projectes on la persona és membre.
- **Cap eina amaga el tipus a l'administració.** La privacitat del motiu, per tant, és una decisió nostra.

## 5. API

Float v3: `work_days_hours` a les persones i `/timeoffs` (amb hores per dia o `full_day`, filtrable per dates); festius públics i d'equip (fragment). Runn: `POST /time-offs/leave` (`minutesPerDay` ≥ 15, fusiona solapaments), `GET /time-offs/leave`, `/rostered-off`, `/holidays` i contractes amb `availableDays`. Els festius no s'importen per API (fragment). Resource Guru: àmbits `availability:read` i `downtimes:read`, i `/custom_available_periods` (fragment). Productive: absències com a `/bookings` lligades a un *event* (categoria), amb `/holidays` i `/events`. Teamwork v3: `GET /workload.json` (`useLoggedTime`, `includeCalendarEvents`) i `GET /people/utilization.json`. Kantata: `/time_off_entries` i `/holidays` (amb `holiday_calendar_ids`). Harvest Forecast: «doesn't currently have a public API» (fragment). Cap eina documenta un endpoint de «disponibilitat calculada» per persona i període, excepte Teamwork.

## Proposta per a Whitespring

Totes les propostes són INICIAL, perquè les decideixen els tiquets 02–04.

**Dades noves**
- **Jornada**: minuts per dia de la setmana (dl–dg), amb un valor per defecte de l'empresa (dl–dv 8 h) i una excepció per persona **amb data d'efecte** (com Kantata), perquè canviar la jornada no reescrigui setmanes ja passades. La jornada parcial és simplement una jornada amb menys minuts. L'hora d'inici de jornada que ja existeix es manté com a dada de planificació.
- **Festius**: un o més **calendaris de festius** de l'empresa, amb dates i un nom. Cada persona en té un i hi ha un calendari per defecte. Es mantenen a mà o per API/CSV, sense cap servei extern obligatori. Importar un ICS públic és opcional i FUTUR. Es pot marcar mig dia com a festiu indicant minuts.
- **Absències**: persona, interval de dates i «dia sencer» o minuts per dia. Hi ha **una sola classe** («No disponible»): sense tipus, sense saldos, sense aprovació. Una nota opcional **només visible per a la persona**. La poden crear la mateixa persona i qui gestiona l'equip. L'autoria i la data queden a `audit_events`, sense el contingut de la nota. Afegir tipus, saldos o aprovacions ens convertiria en una eina de RRHH.

**Disponible** = minuts de jornada del dia − festiu − absències, amb un mínim de 0.

**Compromès** (per persona i dia)
1. **Blocs planificats** del dia (no `cancel·lats`), retallats a l'interval del dia.
2. **Estimació pendent de tasques assignades i obertes**: `max(0, estimate − temps registrat − blocs futurs de la tasca)`, perquè el que ja està planificat en un bloc no compti dues vegades. Es reparteix **en proporció a la disponibilitat** de cada dia, des d'avui (o des de la data d'inici, si en té) fins al venciment, saltant-se els dies amb disponibilitat 0. Una tasca vençuda carrega el primer dia disponible i queda marcada com a «vençuda». Una tasca sense venciment o sense estimació **no suma 0 en silenci**: va a «Sense data» o «Sense estimació», amb un recompte i unes hores apart (com l'*Unplanned* de Teamwork). **Desconegut ≠ zero.**
3. **Calendari extern** (opcional, per persona): la unió dels intervals ocupats dins de la jornada, **traient-ne els que són blocs de Whitespring sincronitzats** (v0.8.0) i els que se solapen amb blocs. Es mostra com una capa separada «Reunions» i no s'inclou al total si la persona no ho activa.
4. `estimated_remaining_minutes` del projecte, menys les estimacions de tasques assignades, es mostra com a **demanda no assignada** de l'equip (com els placeholders de Runn), mai repartida entre persones. Les bosses d'hores no generen compromís per si soles. Els projectes plantejats (CRM) poden ser una capa «provisional» amb interruptor (FUTUR).

**Sobrecàrrega i vista**
- **Granularitat setmanal**, amb detall per dia. L'horitzó és de **6 setmanes** per defecte, a escollir entre 4 i 8, sempre des de la setmana actual i **mai cap enrere**.
- Ocupació = compromès / disponible. La vista mostra tres estats: **Lliure** (< 85 %), **Ple** (85–100 %) i **Sobrecarregat** (> 100 %, amb «+X h»). Quan la disponibilitat és 0 i hi ha compromís, l'estat és «Sense disponibilitat», sense dividir per zero. Cada estat porta text, icona i patró, no només color. Les absències es mostren ratllades i amb l'etiqueta «No disponible».
- **Avisos**: una notificació a la persona i a qui gestiona l'equip quan una setmana de l'horitzó passa a «Sobrecarregat», amb deduplicació per setmana. Quan planifiques un bloc sobre una absència o un festiu, avís de conflicte. També genera un esdeveniment per a les automatitzacions.

**Visibilitat**: la capacitat la veu qui ja pot veure la càrrega de l'equip. Les absències es mostren com a «No disponible» a tothom, **administració inclosa**. La nota la veu només la persona. La feina de l'**àrea personal** només compta a la vista de la mateixa persona, mai a la de l'equip ni a l'API d'altres, d'acord amb l'invariant del tiquet 05. Els clients no hi tenen accés.

**Lluny del control de presència**: no hi ha fitxatges, ni comparació d'hores reals amb la jornada, ni «hores no treballades», ni puntualitat, ni informes d'absències per persona, ni històric. La jornada és un **paràmetre de planificació**, no un contracte. La previsió només mira endavant.

**API** (definició de fet): `GET /api/v1/capacity?from&weeks&personIds` (per persona i setmana: disponible, blocs, estimacions repartides, reunions i sense data o estimació, amb el detall per dia a demanda). També CRUD de `work-schedules`, `holiday-calendars` i `absences`, amb `version` i `Idempotency-Key`. Els agents hi accedeixen amb els mateixos àmbits que les persones. Una absència creada per un agent passa per `personOnly` o per l'actor de la persona.

## Fonts

- Float — Public and team holidays: https://support.float.com/en/articles/3281892-public-and-team-holidays
- Float — Capacity planning and resource scheduling: https://support.float.com/en/articles/13847946-capacity-planning-and-resource-scheduling
- Float — Glossary: https://support.float.com/en/articles/8820706-the-float-glossary
- Float — Schedule time off: https://support.float.com/en/articles/440604-schedule-time-off
- Float — Work on weekends and public holidays (fragment): https://support.float.com/en/articles/28906-work-on-weekends-and-public-holidays
- Float — Google Calendar: https://support.float.com/en/articles/2795210-google-calendar
- Float — Access rights: https://support.float.com/en/articles/5215287-access-rights
- Float — API (fragment): https://developer.float.com/api_reference.html · https://developer.float.com/tutorial_importing_your_team.html
- Resource Guru — Time off: https://help.resourceguruapp.com/en/articles/1957378
- Resource Guru — Schedule Heatmap: https://help.resourceguruapp.com/en/articles/3381954
- Resource Guru — Booking clashes (fragment): https://help.resourceguruapp.com/en/articles/1955778
- Resource Guru — Permissions (fragment): https://help.resourceguruapp.com/en/articles/1954946
- Resource Guru — API (fragment): https://resourceguruapp.com/docs/api
- Harvest Forecast — Scheduling time off: https://help.getharvest.com/forecast/schedule/plan/scheduling-time-off/
- Harvest Forecast — Analyzing your team's time (fragment): https://help.getharvest.com/forecast/schedule/analyze/analyzing-your-team/
- Harvest Forecast — Setting capacity (fragment): https://help.getharvest.com/forecast/schedule/faqs/how-change-default-hours-per-week/
- Harvest Forecast — Color-blind mode (fragment): https://help.getharvest.com/forecast/faqs/faq-list/color-blind-mode/
- Harvest Forecast — Does Forecast have an API? (fragment): https://help.getharvest.com/forecast/faqs/faq-list/api/
- Productive — Capacity and Availability: https://help.productive.io/en/articles/2651833-capacity-and-availability-everything-you-need-to-know
- Productive — Workload Layout: https://help.productive.io/en/articles/9352785-workload-layout-overview
- Productive — Tentative Bookings / Capacity Indicators (fragment): https://help.productive.io/en/articles/8582323-tentative-bookings · https://help.productive.io/en/articles/4575430-capacity-indicators
- Productive — Absence approval / visibility (fragment): https://help.productive.io/en/articles/10165926-setting-up-absence-approval-policies · https://help.productive.io/en/articles/9311304-viewing-team-absences-in-the-resource-planner
- Productive — API (fragment): https://developer.productive.io/bookings.html · https://developer.productive.io/holidays.html
- Runn — Time Off Overview: https://help.runn.io/en/articles/1659069-time-off-overview
- Runn — People Planner Overview: https://help.runn.io/en/articles/4293043-people-planner-overview
- Runn — Public Holidays: https://help.runn.io/en/articles/7005576-public-holidays
- Runn — People Access / Scheduled Leave (fragment): https://help.runn.io/en/articles/9829171-people-access · https://help.runn.io/en/articles/7209600-scheduled-leave
- Runn — API (fragment): https://developer.runn.io/reference/post_time-offs-leave · https://developer.runn.io/changelog/19-february-2024
- Teamwork.com — Workload Planner Overview: https://support.teamwork.com/projects/workload/workload-planner-overview
- Teamwork.com — Managing Capacity in the Workload: https://support.teamwork.com/projects/workload/managing-capacity-in-the-workload
- Teamwork.com — Time off: https://support.teamwork.com/projects/planning/time-off
- Teamwork.com — Plan Capacity with Outlook Calendar Events: https://support.teamwork.com/projects/planning/plan-capacity-with-outlook-calendar-events
- Teamwork.com — Unavailable Time (fragment): https://support.teamwork.com/projects/schedule/unavailable-time
- Teamwork.com — API workload / utilization (fragment): https://apidocs.teamwork.com/docs/teamwork/v3/workload/get-projects-api-v3-workload-json · https://apidocs.teamwork.com/docs/teamwork/v3/people/get-projects-api-v3-people-utilization-json
- Kantata — Custom Workweeks: https://knowledge.kantata.com/hc/en-us/articles/215807427-Custom-Workweeks-Overview
- Kantata — Time Off Overview: https://knowledge.kantata.com/hc/en-us/articles/360011134474-Time-Off-Overview
- Kantata — Resource Center / allocations (fragment): https://knowledge.kantata.com/hc/en-us/articles/115004362073-Resource-Center-Overview
- Kantata — API (fragment): https://developer.kantata.com/tag/Time-Off-Entries/ · https://developer.kantata.com/tag/Holidays/
- Toggl — Timeline: https://docs.toggl.com/overview-of-the-timeline-page
- Toggl — Availability settings (fragment): https://docs.toggl.com/availability-settings-time-off-work-hours-and-public-holidays
- Asana — Workload (fragment; la pàgina no es pot llegir): https://help.asana.com/s/article/portfolio-workload-and-universal-workload
- monday.com — Workload Widget (fragment): https://support.monday.com/hc/en-us/articles/360010699760-The-Workload-Widget
