# 01 · Repartiment d'hores en eines comparables

Recerca feta el 2026-11-18 per al tiquet
[01-repartiment-d-hores-en-eines-comparables](../decisions/01-repartiment-d-hores-en-eines-comparables.md).
Fonts primàries (centres d'ajuda, documentació oficial, notes de producte i repositoris). On només hi ha fòrums,
peticions de funcionalitat o extractes del cercador, es diu; el que no s'ha pogut comprovar porta **NO VERIFICAT**. No
s'ha entrat a cap eina amb compte: tot surt de documentació pública. Els centres d'ajuda de ClickUp, Forecast i
monday.com tornen 403 a la lectura automàtica: en aquests casos la citació ve de l'extracte del cercador i es marca
*(extracte)*.

## Pregunta

Com resolen Float, Runn, Resource Guru, Teamwork.com, Forecast, Asana (Workload), ClickUp, monday.com (Workload),
Productive.io i Toggl Plan posar un total d'hores a una tasca i repartir-lo en dies: hores per dia sense hora o blocs
amb hora; repartiment manual, uniforme entre dues dates o automàtic segons la capacitat; dies laborables i festius; què
passa quan canvia el total, les dates o la persona; com conviu amb el temps registrat; on es veu; i com es fa sense
arrossegar? Hi ha alguna eina lliure (MIT/BSD/Apache) que ho faci?

## Resum

- **Dos objectes diferents.** Les eines de planificació de recursos (Float, Runn, Resource Guru, Productive) treballen
  amb una **assignació** (*allocation*, *assignment*, *booking*): persona + interval de dates + minuts per dia, **sense
  hora**. Les eines de tasques (Asana, ClickUp, monday, Teamwork, Toggl) no creen cap objecte: la **càrrega** es
  calcula al vol a partir de l'estimació i de les dates d'inici i venciment de la tasca.
- **L'hora del dia és opcional i és un altre tipus.** Float («Specific time») i Resource Guru («Specific Time», p. ex.
  9–10 h) tenen blocs amb hora, però com a **variant** de l'assignació, no com a pas posterior. Cap eina documenta
  convertir automàticament les hores d'un dia en blocs amb hora.
- **El repartiment per defecte és uniforme** entre l'inici i el final: total ÷ dies laborables (Float amb «Fixed end
  date», Runn «Total Effort», Productive «Total», Asana, Teamwork, monday, Toggl, Forecast per a tasques).
- **Tres fonts de veritat possibles**, i cada eina en tria una: (a) hores/dia fixes i el total en surt (Float per
  defecte, Runn «Effort», Resource Guru «Hours Per Day»); (b) el total fix i les hores/dia en surten (Float «Fixed end
  date», Runn «Total Effort», Productive «Total»); (c) el total fix i el sistema el col·loca segons la disponibilitat
  (només **Resource Guru «Total Hours»**, amb llista d'espera per al que no hi cap).
- **Edició per dia a mà**: Teamwork («Split capacity», cel·la per dia, ressalta en vermell si la suma no quadra amb
  l'estimació), ClickUp («Work by Day», *(extracte)*), Toggl 2.0 (estimació «daily»; el total se'n deriva) i Forecast
  per a assignacions de projecte. Asana **no** ho permet (petició oberta des del juny del 2025).
- **Dies laborables, festius i absències**: es salten els caps de setmana gairebé sempre; les absències de dia sencer
  **redueixen** les hores de l'assignació (Runn, Float amb data fixa) o les envien a llista d'espera (Resource Guru).
  Asana i ClickUp tenen inconsistències documentades amb els caps de setmana.
- **Canvis**: on el total és la font, canviar dates **redistribueix** (Float fix, Runn, Resource Guru recalcula amb
  total, dates, persona o flexibilitat); Resource Guru pregunta si s'aplica **només als dies futurs** o a tot el rang.
  Productive sincronitza dates de tasca i reserves (mou, escurça, avisa). Ningú documenta què passa amb el repartiment
  quan canvia la persona d'una tasca, excepte Resource Guru (recalcula).
- **Diverses persones**: Teamwork i Toggl 2.0 **divideixen** l'estimació entre assignats (igual per defecte, o a mà);
  Float i Resource Guru no permeten repartiment per total amb diverses persones (una assignació per persona).
- **Temps registrat**: el pla **no es redueix** amb el temps fet (Toggl 2.0 ho diu explícitament; Float fa
  «suggeriments» de registre a partir del pla però no toca l'assignació). Les «hores restants» són una **xifra a part**:
  Productive en té dues variants configurables (estimació − planificat, o estimació − (fet + planificat futur)).
  ClickUp té peticions perquè la càrrega reflecteixi el que queda; no consta que s'hagi fet.
- **On es veu**: a la fila de cada persona d'una graella per dies o setmanes (planificador, *heatmap*, Workload) i a la
  fitxa de la tasca (Productive: pestanya «Bookings» amb tres xifres). La **sobrecàrrega** es marca en vermell
  respecte a una **capacitat per persona** (Float, Runn, Forecast, ClickUp, Teamwork); sense capacitat no hi ha avís.
- **Teclat**: poca cosa documentada. Float `T` obre el formulari després de seleccionar dies; Resource Guru `Enter`
  desa; Runn té menú de clic dret i dreceres; Teamwork i monday només descriuen ratolí. **El formulari amb camps
  numèrics** (total, hores/dia, dates) és l'alternativa real a arrossegar a totes.
- **OSS**: cap eina amb llicència MIT/BSD/Apache trobada ho fa. OpenProject (GPL-3.0) ho té a «Resource management»
  però és **Enterprise** (17.7, agost 2026); Plane, Leantime, Kimai i Worklenz són AGPL-3.0 i no documenten
  repartiment per dies.

## Per eina

### Float

- Unitat estàndard: **h/dia**, preomplerta amb la disponibilitat de la persona; per a més d'un dia, «Total hours» és
  editable. Per defecte la data de final és **flexible** (canviar h/dia mou el final); amb «**Fixed end date**» el rang
  es bloqueja i el total es reparteix **uniformement** entre els dies laborables (90 h en 3 setmanes = 6 h/dia).
  [allocate-time], [fixed-end-date] (28-10-2024).
- «**Specific time**»: hora d'inici i de final, en la zona de l'equip. [allocate-time]
- Festius i absències: si s'afegeix temps lliure després d'una assignació amb data fixa, **es redueix el total** i
  s'avisa el creador i el responsable del projecte. Treballar en dia no laborable compta com a hores extres.
  [allocate-time]
- Diverses persones: «Assigned to» n'accepta diverses, però **data fixa i percentatge només per a una**. [allocate-time]
- Sobrecàrrega: el fons de l'assignació es torna **vermell** si supera la capacitat del dia. [allocate-time]
- Temps registrat: el pla genera **suggeriments** de registre; registrar o esborrar el suggeriment «does not affect
  the allocation». Hi ha informe «Logged vs. Scheduled». [time-tracking]
- Teclat: `T` obre el menú de planificació després de seleccionar dates. [allocate-time]

### Runn

- Assignació = persona + projecte + rang. «**Effort**» (h/dia, per defecte la jornada del contracte) i «**Total
  Effort**»; Effort × dies laborables = Total. Canviar els dies laborables **només canvia el Total**. Arrodoneix al minut
  per dia; si el total no es divideix exacte, **ajusta lleugerament el total**. Fins a 24 h/dia. [runn-edit]
- Absències de dia sencer **redueixen automàticament** les hores de l'assignació i es restauren si s'esborren; mitges
  jornades no. Els festius **sobreescriuen** les assignacions d'aquell dia. Cap de setmana sense capacitat: una
  assignació hi crea sobreutilització. [runn-timeoff], [runn-holidays], [runn-weekend]
- Sense hora del dia (NO VERIFICAT que n'hi hagi cap opció; no consta a la documentació consultada).
- «Split» talla una assignació en dues; menú de clic dret i dreceres de teclat per a les accions. [runn-edit]

### Resource Guru

- Tres tipus de reserva: «**Hours Per Day**», «**Total Hours**» i «**Specific Time**» (p. ex. 9–10 h). [rg-bookings]
- «Total Hours»: total + rang; el sistema el col·loca **on hi ha disponibilitat**, primer per setmanes (40 h en dues
  setmanes → 20 + 20). Flexibilitat **Fluid / Limited / Rigid**. Recalcula quan canvien total, rang, persona o
  flexibilitat, o quan hi ha absències o reserves noves. Si abasta passat i futur, pregunta «**Apply to future dates
  only**» o tot el rang. El que no hi cap va a la **llista d'espera** (p. ex. 16 h 30 min col·locades, 3 h 30 min en
  espera). No es pot repetir ni assignar a diverses persones. Convertir-la en «Hours Per Day» és irreversible.
  [rg-total]
- Mai col·loca hores en caps de setmana, dies no laborables o absències. [rg-total]
- Teclat: `Enter` desa; la resta és arrossegar (Shift+arrossegar copia). [rg-bookings]

### Teamwork.com

- Al Workload Planner, l'estimació es reparteix **uniformement** entre l'inici i el venciment (8 h en 4 dies = 2 h/dia).
  [tw-capacity]
- «**Split capacity**» (menú en passar per sobre o clic dret): s'edita **cada cel·la de dia**; si la suma supera o no
  arriba a l'estimació, es marca en **vermell**. Amb diverses persones, divisió **igual per defecte** i ajustable; un
  triangle vermell indica estimació no repartida del tot. [tw-capacity], [tw-using]
- La capacitat descompta el temps no disponible; filtre opcional «**Include logged time in remaining capacity**».
  [tw-using]
- Teclat: no documentat; tot és ratolí. [tw-using]
- Què passa amb un repartiment manual quan canvien les dates: **NO VERIFICAT**.

### Forecast (forecast.app)

- Dues coses separades: **assignacions de projecte** (repartiment uniforme per defecte, camp «Distribution»
  editable dia a dia) i **assignar persones a tasques** (el temps es reparteix uniformement en la durada de la tasca i
  **no es pot repartir a mà**). Mode combinat: la utilització és el màxim de les dues («Demand»). Heatmap verd/vermell.
  *(extracte)* [fc-alloc], [fc-tasks], [fc-heatmap]
- Absències, canvis de dates i teclat: **NO VERIFICAT** (pàgines no llegibles).

### Asana (Workload)

- Esforç en hores o punts, **dividit uniformement** entre els dies laborables de la tasca (10 h de dilluns a diumenge
  = 2 h per dia feiner); una tasca només de cap de setmana el reparteix en aquests dos dies. *(extracte de l'article
  oficial)* [asana-help]
- Cal persona assignada i dates; inici + venciment per a més precisió. Un fil del fòrum (juny 2026) diu que encara
  reparteix en caps de setmana en alguns casos. [asana-weekend]
- **No hi ha repartiment desigual**: petició oberta del 4-6-2025, sense resposta d'Asana; la solució de les usuàries
  és crear subtasques diàries. [asana-request]

### ClickUp

- Per defecte, l'estimació d'una tasca de diversos dies es reparteix **uniformement** (peticions de funcionalitat).
  [cu-split]
- «**Work by Day**»: editar l'esforç per dia des de la vista Workload (període Dia) o des de l'estimació de la tasca
  desplegant el rang; per setmana o mes també, i es desa en assignacions diàries. Segueix les dates de la tasca (es pot
  posar esforç en cap de setmana); un dia amb capacitat 0 es mostra en vermell. *(extracte; pàgina oficial 403)*
  [cu-workbyday]
- La càrrega **no resta el temps registrat** (petició oberta). [cu-remaining]
- Avís de sobrecàrrega amb opcions d'allargar el venciment o mantenir dates: només en guies de tercers, **NO
  VERIFICAT**.

### monday.com (Workload)

- Necessita una columna de data o cronologia i, opcionalment, una de número, fórmula o estimació de temps com a
  esforç; en vista per dies, la capacitat es divideix entre els 5 dies laborables. *(extracte)* [mon-workload]
- Que l'esforç es reparteixi uniformement entre els dies de la cronologia només consta al fòrum de la comunitat.
  [mon-community]. Repartiment manual per dia: no consta (**NO VERIFICAT**).

### Productive.io

- Reserva (*booking*) amb tres mètodes: **hores/dia**, **percentatge** de capacitat, **total** (10 h en 10 dies =
  1 h/dia). Opció provisional (*tentative*). Sense hora del dia. Diverses persones = una reserva per persona (pla
  Ultimate). [prod-booking]
- **Reserves sobre tasques**: el formulari es preomple amb persona, rang i l'**estimació inicial** de la tasca.
  [prod-task-bookings]
- Sincronia de dates: moure la tasca **mou les reserves** igual; escurçar-la mou o escurça les reserves que no hi
  caben; allargar una reserva fora de la tasca allarga la tasca (amb permís) o es bloqueja; avisa sempre. [prod-sync]
- Insígnies a la tasca: Total planificat, Planificat futur i, segons configuració, **Estimació − planificat** o
  **Estimació − (fet + planificat futur)**; poden ser negatives si no hi ha estimació o s'ha superat. [prod-badges],
  [prod-left]

### Toggl Plan / Toggl 2.0

- Toggl Plan: estimació **per dia o total**; a la línia de temps, el total es mostra com a total ÷ dies de la tasca;
  canviar dates no canvia el total. [tp-tasks], [tp-q2-2021]
- Toggl 2.0 (producte nou que substitueix Plan): estimació «**daily**» per dies concrets, el **total se'n deriva**;
  «Daily estimates are **not reduced by time already logged**». Amb diverses persones l'estimació es **divideix** (igual
  o per hores o percentatge), no es multiplica. [toggl-daily], [toggl-multi]
- Capacitat amb hores laborables, absències i festius: només a pàgines de màrqueting (**NO VERIFICAT** a l'ajuda).

### Eines lliures

| Eina | Llicència | Repartiment per dies |
|------|-----------|----------------------|
| OpenProject | GPL-3.0 | «Resource management» (17.7, 2026-08-05): assignacions contra horaris laborables i absències; **Enterprise add-on** (Premium/Corporate). Detall per dia **NO VERIFICAT**; una especificació (RESMA-84) reparteix l'excés en els dies laborables de la finestra [op-17-7], [op-blog], [op-resma84] |
| Plane | AGPL-3.0 | No documentat [plane] |
| Leantime | AGPL-3.0 | No documentat (calendari i fulls d'hores) [leantime] |
| Kimai | AGPL-3.0 | No: només registre de temps i pressupostos [kimai] |
| Worklenz | AGPL-3.0 | «Resource Management» amb planificador; per dia **NO VERIFICAT** [worklenz] |

Cap amb llicència MIT/BSD/Apache trobada. A més, totes les que en tenen són copyleft fort: només inspiració, no codi.

## Taula comparativa

| Eina | Objecte | Hora del dia | Font de veritat | Repartiment | Per dia a mà | Festius/absències | Diverses persones | Temps registrat |
|------|---------|-------------|-----------------|-------------|--------------|-------------------|-------------------|-----------------|
| Float | Assignació | Opcional («Specific time») | h/dia o total (data fixa) | Uniforme en laborables | No (dividir en assignacions) | Redueix el total i avisa | Sí, però data fixa només 1 | Suggeriments; no toca el pla |
| Runn | Assignació | No | Effort o Total Effort | Uniforme | No («Split») | Redueix hores; festiu sobreescriu | Una per persona | Separat (actuals) |
| Resource Guru | Reserva | Tipus a part | Total | **Segons disponibilitat** (Fluid/Limited/Rigid) | No | Mai hi col·loca; llista d'espera | No (Total Hours) | No documentat |
| Teamwork | Càlcul | No | Estimació | Uniforme | **Sí** (Split capacity, vermell si no quadra) | Capacitat descompta | Divideix | Filtre opcional |
| Forecast | Assig. / càlcul | No | Total | Uniforme | Projecte sí, tasca no | NO VERIFICAT | NO VERIFICAT | NO VERIFICAT |
| Asana | Càlcul | No | Estimació | Uniforme (feiners) | **No** | Inconsistent | Una persona | No |
| ClickUp | Càlcul + edició | No | Estimació | Uniforme | Sí (Work by Day, extracte) | Capacitat 0 en vermell | NO VERIFICAT | No resta |
| monday | Càlcul | No | Columna d'esforç | Uniforme (fòrum) | No consta | 5 dies laborables | Per columna de persones | No |
| Productive | Reserva (sobre tasca) | No | h/dia, %, total | Uniforme | No | NO VERIFICAT | Una per persona | Insígnies: 2 fórmules |
| Toggl | Estimació | No | Total o per dia | Uniforme / per dia | **Sí** (daily) | Màrqueting | Divideix | **No es redueix** |

## Proposta per a Whitespring

Encaix amb el que ja hi ha: **venciment** (`tasks.due_date`, data civil), **blocs** (`planned_blocks`, instants amb
hora, sense solapaments per persona), **càrrega** (`planningLoad`, suma blocs per persona i dia en la zona de
l'operadora) i **sessions** (`time_entries`). La proposta afegeix una sola peça, la de les eines de recursos: hores per
dia **sense hora**, de manera que els blocs segueixin sent l'únic objecte amb hora.

1. **Entitat nova `task_day_plans`** (INICIAL; nom definitiu al tiquet 02): `task_id`, `user_id`, `day` (`date`
   civil), `minutes` (`integer > 0`), `version`, timestamps; únic per (`task_id`, `user_id`, `day`). Un dia sense fila
   = no planificat, mai 0 h. Sense hora d'inici: el moment exacte és cosa dels blocs.
2. **El total és `estimate_minutes`** (sense camp nou). La suma de dies **no ha de quadrar**: la fitxa mostra
   «Repartit 10 h de 12 h · falten 2 h» o «sobren 1 h», en text i no només en color (patró Teamwork). Sense estimació,
   es pot planificar igualment per dies i es mostra «12 h planificades · sense estimació», sense percentatge
   (desconegut ≠ zero).
3. **Crear el repartiment**: acció «Reparteix» amb `from` (per defecte avui), `to` (per defecte el venciment),
   `userId` (per defecte la responsable) i el total (per defecte estimació − ja planificat en dies futurs). Divideix
   **uniformement** en dies laborables (dilluns–divendres, INICIAL; sense calendari de festius ni capacitat al MVP),
   arrodonint a 15 min i posant la resta al primer dia perquè la suma quadri exacta. Amb `dryRun` retorna la
   proposta sense desar (agents i previsualització de la UI). Després, **edició per dia a mà** (patró Teamwork /
   Toggl).
4. **Res es recalcula sol** (a diferència de Float o Resource Guru, que necessiten capacitat que no tenim): si canvia
   l'estimació, el venciment o la responsable, la fitxa ho mostra («2 dies planificats després del venciment»,
   «repartit a una altra persona») i ofereix «Torna a repartir **només els dies que queden**» (patró Resource Guru
   «future dates only»). Els dies passats no s'editen ni s'esborren: són el pla que hi havia.
5. **Temps registrat ≠ pla** (patró Toggl 2.0 i Float): les sessions **no redueixen** les hores del dia. La fitxa
   mostra tres xifres separades: estimació, planificat (passat / futur) i fet (sessions). «Queden» = estimació − fet,
   només si hi ha estimació; mai es dedueix progrés de les hores.
6. **Blocs dins del dia, sense duplicar**: un bloc de la mateixa persona i tasca el mateix dia **consumeix** el pla
   d'aquell dia. Càrrega per persona i dia = minuts de blocs + Σ per tasca de `max(0, pla − blocs d'aquella tasca
   aquell dia)`. `planningLoad` retorna les dues parts per separat (`blockedMinutes`, `unscheduledMinutes`) per poder
   pintar «6 h amb hora + 2 h sense hora». A Planificació, una franja «Sense hora» a dalt de cada dia amb fitxes
   «Tasca · 2 h» i una acció «Programa…» que obre el formulari de bloc preomplert (hora, durada) — mai una conversió
   automàtica.
7. **Sense avisos de sobrecàrrega** fins que hi hagi capacitat per persona (totes les eines comparables en depenen).
   Mentrestant, la càrrega mostra el total del dia sense jutjar-lo; la capacitat queda a «Not yet specified» del mapa.
8. **Una persona per fila, diverses per tasca**: el model ja ho admet (`user_id` a cada fila). Que una tasca de
   responsable única tingui dies per a altres persones es decideix al tiquet 02; si es permet, el total es reparteix,
   no es multiplica (Teamwork, Toggl). Ruta amb `personOnly`: els agents no poden ser la persona planificada.
9. **API i agents**: `GET /api/v1/tasks/{id}/day-plans`, `PUT /api/v1/tasks/{id}/day-plans` (substitueix el conjunt
   d'una persona, amb `version` → 409 `stale`, `Idempotency-Key`) i `POST /api/v1/tasks/{id}/day-plans/spread`
   (amb `dryRun`). La càrrega amb el pla a `GET /api/v1/planning/load`. Interns: res al portal (estimacions i hores són
   internes), res a l'àrea personal d'altri, auditoria normal d'edicions.
10. **Teclat i mòbil**: el repartiment és una **graella de camps numèrics** (un per dia, etiquetats amb el dia i la
    persona), editable amb Tab i fletxes; «Reparteix» és un formulari. No cal arrossegar res; arrossegar una fitxa de
    «Sense hora» a una hora és una drecera opcional que sempre té «Programa…».
11. **Calendari connectat i ICS**: el pla **no s'hi publica** (no té hora); només els blocs, com ara.

## Fonts

Float
- [allocate-time] https://support.float.com/en/articles/4188692-allocate-time
- [fixed-end-date] https://float.com/whats-new/fixed-end-date
- [time-tracking] https://support.float.com/en/articles/3616990-time-tracking

Runn
- [runn-edit] https://help.runn.io/en/articles/3386862-editing-assignments
- [runn-timeoff] https://help.runn.io/en/articles/1659069-time-off
- [runn-holidays] https://help.runn.io/en/articles/7005576-public-holidays (extracte) ·
  https://help.runn.io/en/articles/7020757-can-i-schedule-work-on-a-public-holiday (extracte)
- [runn-weekend] https://help.runn.io/en/articles/5751906-weekend-assignments

Resource Guru
- [rg-total] https://help.resourceguruapp.com/en/articles/10258882
- [rg-bookings] https://help.resourceguruapp.com/en/articles/1955394

Teamwork.com
- [tw-capacity] https://support.teamwork.com/projects/workload/managing-capacity-in-the-workload
- [tw-using] https://support.teamwork.com/projects/workload/using-the-workload-planner

Forecast (tot extracte; 403)
- [fc-alloc] https://support.forecast.app/hc/en-us/articles/4803949658769-Allocating-People-to-Projects ·
  https://support.forecast.app/hc/en-us/articles/4906277647889-Creating-Allocations
- [fc-tasks] https://support.forecast.app/hc/en-us/articles/4831301627409-Assigning-People-to-Tasks
- [fc-heatmap] https://support.forecast.app/hc/en-us/articles/4775562212753-Reviewing-your-resource-heatmap-People-Schedule

Asana
- [asana-help] https://help.asana.com/s/article/portfolio-workload-and-universal-workload (extracte; el cos no es
  deixa llegir)
- [asana-weekend] https://forum.asana.com/t/workload-and-timeline-allocating-work-on-weekends/1143060 (fòrum)
- [asana-request] https://forum.asana.com/t/ability-to-adjust-estimated-time-allocation-per-day-in-workload-view/1068568 (fòrum)

ClickUp
- [cu-workbyday] https://help.clickup.com/hc/en-us/articles/42549668616599-Use-Work-by-Day (extracte; 403)
- [cu-split] https://feedback.clickup.com/feature-requests/p/split-time-estimate-across-multiple-days (petició)
- [cu-remaining] https://feedback.clickup.com/feature-requests/p/workload-view-to-reflect-time-remaining (petició)

monday.com
- [mon-workload] https://support.monday.com/hc/en-us/articles/360010699760-The-Workload-View (extracte; 403) ·
  https://support.monday.com/hc/en-us/articles/360010166559-Resource-management-with-Workload (extracte)
- [mon-community] https://community.monday.com/t/workload-calculation/115961 (fòrum)

Productive.io
- [prod-booking] https://help.productive.io/en/articles/9036702-booking-details-explained
- [prod-task-bookings] https://help.productive.io/en/articles/13558026-creating-and-managing-bookings-on-tasks
- [prod-sync] https://help.productive.io/en/articles/13558034-how-task-and-booking-dates-stay-in-sync
- [prod-badges] https://help.productive.io/en/articles/16051551-task-scheduling-badges-explained
- [prod-left] https://help.productive.io/en/articles/14301513-left-to-schedule-in-resource-planner-beta

Toggl
- [tp-tasks] https://support.plan.toggl.com/article/102-creating-and-editing-tasks
- [tp-q2-2021] https://toggl.com/blog/toggl-plan-q2-2021
- [toggl-daily] https://docs.toggl.com/daily-estimates-in-toggl-2.0
- [toggl-multi] https://toggl.com/product/multi-assignee-daily-estimates

Eines lliures
- [op-17-7] https://www.openproject.org/docs/release-notes/17-7-0/
- [op-blog] https://www.openproject.org/blog/resource-management-capacity-planning/
- [op-resma84] https://community.openproject.org/journals/1753301/diff/description (especificació, extracte)
- [plane] https://github.com/makeplane/plane · [leantime] https://github.com/Leantime/leantime ·
  [kimai] https://github.com/kimai/kimai · [worklenz] https://github.com/Worklenz/worklenz
- Llicència d'OpenProject (GPL-3.0): https://github.com/opf/openproject (**NO VERIFICAT** en aquesta sessió; dada
  coneguda)

No verificat: cos dels articles oficials de ClickUp, Forecast, monday i Asana (només extractes); què fan Teamwork,
Forecast i monday amb un repartiment manual quan canvien les dates; avís de sobrecàrrega de ClickUp; capacitat amb
festius a Toggl 2.0; detall per dia de l'«Resource management» d'OpenProject; repartiment per dies a Worklenz.
