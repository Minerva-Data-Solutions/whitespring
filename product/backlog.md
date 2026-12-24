# Backlog del propietari

Peticions apuntades per atacar després, encara sense pathfinder. Cada una passa a un mapa a `product/plans/` quan
toqui. Ordre d'arribada, no de prioritat.

## 2026-11-17

1. **Editor de descripcions tipus Notion** a tasques i tiquets: blocs, menú `/`, i una opció de `/` per cridar un
   agent d'IA. Primer, recerca d'una biblioteca lliure (MIT/BSD/Apache/ISC, res de GPL al bundle). Toca la línia «IA
   pròpia fora del MVP» d'AGENTS.md (els agents externs sí, des de la v0.7.0): decidir-ho amb el propietari. La nota
   de la llista ràpida (v0.11.0) en podria fer servir el mateix. El propietari el vol com a pathfinder just després
   de `quick-list-goals`.
   → Fet a la v0.12.0 ([mapa `block-editor`](plans/block-editor/map.md), publicada 2026-11-18). El tauler per estat (punt 6) continua pendent.
2. **Hores d'una tasca repartides per dies:** posar el total d'hores d'una tasca i repartir-les en dies.
   → Fet a la v0.14.0 ([mapa `task-hours-by-day`](plans/task-hours-by-day/map.md), publicada 2026-11-19): registrar temps oblidat repartit en dies.
3. **Calendari de planificació més maco:** canviar el widget per un de lliure (OSS), bonic i molt fàcil de fer
   servir.
4. **Crear arrossegant al calendari:** arrossegar sobre una franja buida crea el bloc o l'esdeveniment directament,
   com a Google Calendar.
   → Punts 3 i 4 fets a la v0.15.0 ([mapa `planning-calendar`](plans/planning-calendar/map.md), publicada 2026-11-20): graella pròpia millorada (cap biblioteca lliure feia el teclat) i crear arrossegant, amb un clic o amb el teclat.
5. **Canviar l'àrea d'un projecte des de la UI:** l'API ja ho fa (`PATCH /api/v1/projects/{id}` amb `areaId`; a una
   àrea personal en treu els participants), però la fitxa del projecte no ho ofereix. Petit: falta el camp i el
   diàleg d'avís.
   → Fet a la v0.16.0 ([mapa `project-area`](plans/project-area/map.md), publicada 2026-11-23): «Mou a una altra àrea…» amb un resum del servidor. No era tan petit: moure no s'auditava i podia amagar feina d'altres persones.
6. **Tasques en tauler per estat:** moure-les arrossegant d'un estat a un altre; clicar-les per obrir-les i
   afegir-hi més coses (amb l'editor del punt 1); i, a sota, un minimapa com el de Jira amb tots els estats que, en
   arrossegar-lo, desplaça el tauler real (per a qui no té trackpad). Alternativa de teclat obligatòria.
   → Fet a la v0.13.0 ([mapa `task-board`](plans/task-board/map.md), publicada 2026-11-18).

## 2026-11-23

Proposta de Claude a partir del que ja fa Whitespring; el propietari les vol totes cinc, en aquest ordre.

7. **Tancament del mes, «a punt per facturar»:** per client i mes, què s'hauria de facturar (hores facturables
   arrodonides, preu tancat, costos repercutibles), revisar-ho, tancar el període (les hores tancades ja no s'editen
   sense reobrir-lo, amb motiu i auditat) i exportar-ho per a Akaunting (CSV/JSON, també per API). No factura.
   → Fet a la v0.17.0 ([mapa `month-close`](plans/month-close/map.md), publicada 2026-11-23): Economia → «Tancament», sense emetre factures.
8. **Bosses d'hores (contractes de manteniment):** un tercer tipus de contracte amb hores mensuals contractades, el
   que sobra passa al mes següent (o no), avisos al 80 % i al 100 %, i les hores de més a part. Decidir si el client
   veu el consum al portal (avui les hores no es publiquen mai).
   → Fet a la v0.18.0 ([mapa `hour-bank`](plans/hour-bank/map.md), publicada 2026-11-23): tipus de contracte «bossa d'hores»; el client no en veu res.
9. **Previsió de capacitat:** per persona i per a 4–8 setmanes, hores disponibles (jornada, vacances, festius) contra
   les compromeses (blocs i estimació pendent de les tasques assignades), amb avisos de sobrecàrrega. No és control
   de presència.
   → Fet a la v0.19.0 ([mapa `capacity`](plans/capacity/map.md), publicada 2026-11-24): jornada, festius, absències i vista «Capacitat»; no és control de presència.
10. **Plantilles de projecte:** desar un projecte com a plantilla (tasques, estimacions, fites amb dates relatives,
    pressupost) i crear-ne de nous des d'aquí o en guanyar un plantejat del pipeline.
    → Fet a la v0.23.0 ([mapa `project-templates`](plans/project-templates/map.md), publicada 2026-11-30).
11. **Salut dels projectes:** una vista de cartera amb els projectes en risc i el motiu (pressupost cremat per davant
    de l'avanç, fites vençudes, cap activitat en dues setmanes, sol·licituds del client sense resposta), també per API
    per als agents.
    → Planificat per a la v0.30.0: [mapa `project-health`](plans/project-health/map.md), [spec](specs/project-health.md) (2026-12-02).

## 2026-12-01

12. **Notificacions push per als clients del portal:** els tres avisos del portal (actualització publicada, versió
    nova d'un lliurable, resposta a una sol·licitud) també per push, activat pel client al seu dispositiu. El
    propietari ho deixa per després de la v0.25.0, on el push és només per a l'equip
    ([decisió](plans/installable-app/decisions/08-el-portal-de-client-tambe-s-instal-la.md)).
13. **Widget del temporitzador i app companya (iPhone i Mac):** tornar-ho a mirar unes quatre setmanes després de
    publicar la v0.25.0, amb el que l'equip hagi trobat a faltar fent servir la PWA. Si es fa: una app petita en Swift
    (inici de sessió, temporitzador i widget) contra `/api/v1/timer`, primer a iOS
    ([decisió](plans/installable-app/decisions/09-apps-natives-i-widgets-despres-de-la-pwa.md),
    [recerca](plans/installable-app/assets/04-widgets-i-apps-natives.md)).

14. **Comptabilitat (prioritat 1):** pressupostos i factures des del client i la seva proposta, amb línies, impostos,
    numeració, PDF, enviament i cobraments; despeses amb proveïdors, categories, subscripcions, actius i nòmines; i un
    panell de tresoreria. Tot per API, MCP i assistent, només per a l'administrador i el comptable.
    → En marxa: [mapa `accounting`](plans/accounting/map.md) (2026-12-01), en quatre versions des de la v0.26.0.

## 2026-12-04

15. **Avui, el dia d'un cop d'ull:** en entrar, cada persona veu el que ha de fer durant el dia (urgents, programació
    del dia, prioritats, estats, llista ràpida i la resta), molt visual i amb gràfics de la mateixa biblioteca que la
    comptabilitat; refactorització d'UI i UX amb el nasty judge.
    → Planificada: [mapa `today-cockpit`](plans/today-cockpit/map.md) · [spec](specs/today-cockpit.md) (2026-12-04), v0.31.0.

## 2026-12-07

16. **Tot amb el teclat:** trobar una tasca, canviar-ne l'estat i més coses sense ratolí.
    → Planificada: [mapa `keyboard-first`](plans/keyboard-first/map.md) · [spec](specs/keyboard-first.md) (2026-12-07), v0.33.0.
17. **Després de `keyboard-first`** (FUTUR, [decisió](plans/keyboard-first/decisions/08-api-abast-i-versio.md)):
    moure una tasca a un altre projecte (avui l'API no ho permet), comentaris de tasca, la UI de subtasques, la sintaxi
    en línia en crear (`@persona`, dates al títol) i les dreceres personalitzables.
18. **Inici de comptabilitat d'un cop d'ull** (captura d'Akaunting): per cobrar, per pagar i flux de caixa amb el nostre estil.
    → Planificada: [spec](specs/accounting-home-glance.md) (2026-12-07), v0.35.0.

## 2026-12-15

19. **Venciments al calendari:** arrossegar les tasques que vencen (els triangles de la fila «Vencen» de Planificació)
    al calendari per fer-les a una hora.
    → Planificada: [spec](specs/plan-due-tasks.md) (2026-12-15), v0.40.0.

## 2026-12-24

20. **Portal de client, el que va quedar de l'última revisió** ([informe](v0.48.0/judge/04-security-code/astra.md); cap
    ensenya dades a qui no toca):
    - Una versió publicada en pausa i arxivada abans de reobrir no s'avisa quan es recupera, tot i que el client la veu (H4).
    - Una invitació de client que ja era a la cua de correu abans de la v0.48.0 s'envia encara que s'hagi revocat; l'enllaç no
      funciona (H5).
    - Si la base de dades falla just després d'enviar un correu, es pot repetir tot el lot. Passa des d'abans de la v0.48.0 (H12).
    - Converses molt llargues sense paginar.
