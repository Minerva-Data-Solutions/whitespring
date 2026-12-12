# 01 — Ofertes, plantilles de servei i projectes en eines comparables

> Recerca per al pla `offer-to-project`, tiquet 01. Data: 2026-12-11. Continua la [recerca de plantilles de projecte](../../project-templates/assets/01-les-plantilles-en-eines-comparables.md)
> (què copia una plantilla, rols, dates relatives a una àncora, API d'instanciar) i no la repeteix.
> Fonts primàries: centres d'ajuda i documentació d'API oficials. El centre d'ajuda de monday retorna 403 i les pàgines d'Asana no es
> poden llegir de manera automàtica: el que se'n diu surt de fragments indexats de pàgines oficials i es marca **(fragment)**. Els
> fòrums oficials es marquen **(fòrum)**. El que no s'ha pogut comprovar en una pàgina primària porta **UNVERIFIED**.

## Resum

- **Cap eina té una sola plantilla que porti alhora l'oferta i l'execució.** Les que més s'hi acosten són Odoo (un *producte de
  servei* amb plantilla de projecte i política de facturació: confirmar la venda crea el projecte) i Accelo (pressupostos i projectes
  comparteixen les mateixes plantilles). Scoro i Teamwork converteixen les **línies del pressupost** en fases i tasques, però sense
  plantilla de projecte. Productive separa plantilles de pressupost (serveis) i de projecte (tasques).
- **Dependències: fi → inici amb un marge fix en dies, o res.** Accelo, Scoro i monday (mode *Strict*) tenen marge fix; Productive,
  Teamwork, Asana i Odoo no en tenen. **Cap eina admet un marge en interval («1–1,5 setmanes») ni un buit obert («quan toqui»).**
  L'equivalent més proper a un buit obert és l'*Auto Start* d'Accelo: la tasca comença quan les dependències es compleixen **i**
  arriba la data prevista.
- **Quan una tasca s'endarrereix**, hi ha tres comportaments: moure les següents sola (Accelo, Scoro, monday *Strict*, Productive
  amb un interruptor), moure-les només si se solapen (Asana *Consume buffer*, monday *Flexible*) o no fer res i marcar el conflicte
  (Asana *None* amb línia vermella, monday *No action*, Odoo). Teamwork **pregunta** en canviar la data: «només aquesta tasca» o
  «amb les dependents».
- **Cobraments en percentatge: sí; lligats a un esdeveniment: poc.** Productive (esborranys «% del total» amb data, o un pressupost
  per fase que crea l'esborrany en marcar-lo lliurat), Accelo (% del pressupost, % completat), Scoro (prepagament en %), Odoo
  (bestreta en %, fites amb % que marquen quantitat lliurada en completar les tasques). **Cap eina factura sola**: com a molt
  deixa la quantitat a punt o crea un esborrany.
- **Cap eina bloqueja una tasca fins que es cobra.** Accelo ho mostra com a nota lliure a la factura («Work will not begin until this
  invoice is paid»); Odoo pot exigir un prepagament en línia per confirmar la venda, i el projecte només neix en confirmar-la.
- **Retocar abans de crear és mínim.** Productive (triar què s'inclou + pas «People and dates»), Scoro (pantalla de tasques des del
  pressupost: nom, dates, responsables, incloure o no cada línia) i Teamwork (assistent amb «Review the tasks»). Odoo i Accelo
  creen primer i s'edita després.
- **Vincle i visibilitat:** Scoro, Teamwork i Odoo mantenen el lligam projecte ↔ pressupost/venda; **Productive no lliga el projecte
  al *deal*** (cal fer-ho a mà). Les dades econòmiques es veuen per permisos separats, i el que veu de l'estat de cobrament un membre
  sense permís financer no està documentat enlloc.

## Per eina

### Productive.io

- **Plantilles:** les *budget templates* fixen serveis, tipus de servei, aprovacions, moneda i plantilles de document, no fases ni
  tasques ([budget templates](https://help.productive.io/en/articles/9230093-budget-templates)). Guanyar un *deal* converteix el
  *deal* en «origin deal» del pressupost: «the two stay linked»; els serveis es copien i, si es vol, també temps, despeses i reserves
  ([deals i pressupostos](https://help.productive.io/en/articles/9819347-understanding-the-link-between-deals-and-budgets)).
- **Dependències:** només *Blocking*, *Waiting on* i *Linked*; sense tipus FS/SS ni marge. Tancar una tasca actualitza l'estat de les
  dependents ([dependencies](https://help.productive.io/en/articles/6278091-task-dependencies)). Al Gantt, l'interruptor per persona
  «Move dependent tasks» desplaça les posteriors els mateixos dies quan es mou un venciment, sense preguntar; les tancades no es
  mouen ([Gantt](https://help.productive.io/en/articles/9490132-moving-dependent-tasks-and-skipping-weekends-in-the-gantt-layout)).
  Les plantilles conserven les dependències i fan servir dates amb nom ± dies.
- **Cobrament:** mètodes «temps i despeses», «import total/restant» i «% del total». Facturació per fites: diversos esborranys al
  mateix pressupost amb % i data futura (p. ex. 4 × 25 %), o un pressupost per fase que crea l'esborrany en marcar-lo **lliurat**.
  Les fites de facturació són a part de les fites del projecte: l'ajuda recomana crear-ne una de paral·lela perquè l'equip la vegi
  ([milestone billing](https://help.productive.io/en/articles/11169423-how-to-set-up-milestone-billing-in-productive),
  [invoicing methods](https://help.productive.io/en/articles/4656350-understanding-invoicing-methods)). Bloqueig per cobrament: cap;
  com a molt, una automatització sobre l'estat de pagament que crea una tasca (UNVERIFIED).
- **Abans de crear:** «Everything» o «I Want to Choose What to Include» i un pas «People and dates»
  ([using templates](https://help.productive.io/en/articles/16880831-using-project-templates)).
- **Vincle i permisos:** el projecte creat des d'un *deal* guanyat **no** queda lligat; s'hi ha d'afegir a mà
  ([adding a deal](https://help.productive.io/en/articles/10722098-adding-a-deal-to-a-project)). Factures: «veure-les totes» o
  «només les dels pressupostos on soc membre», i permisos separats per editar esborranys, finalitzar, enviar, veure i editar cobraments
  ([invoicing permissions](https://help.productive.io/en/articles/10599410-custom-invoicing-permissions)). El conjunt *Manager* veu
  l'ús del pressupost però no ingressos, cost ni marge (UNVERIFIED, fragment).

### Accelo

- **Plantilles:** pressupostos i projectes comparteixen les **mateixes plantilles de projecte**; es pot posar un pla sencer amb hores
  i imports dins d'un pressupost i amagar al client les hores internes
  ([best practices: quotes](https://help.accelo.com/webinars/best-practices/quotes/)). Calendari de pagaments al pressupost: no trobat
  (UNVERIFIED).
- **Dependències:** fi → inici, implícites (estructura projecte → fita → tasca) o creades; **marge** en dies abans/després o a la
  columna `Dependency:Delay` («7:3» = comença 3 dies després que acabi l'element 7). *Auto Start*: desactivat, «quan es compleixin les
  dependències» o «quan es compleixin **i** arribi la data d'inici prevista»; s'executa cada dia
  ([dependencies & auto start](https://help.accelo.com/guides/user/modules/projects/dependencies-and-auto-start/)). Si una tasca va
  tard, les dependents es desplacen soles; acabar abans només les avança amb «Acceleration»; amb *Fixed Schedule* = No, les dates
  d'inici es reprogramen ([edit a project](https://help.accelo.com/guides/user/modules/projects/edit-a-project/)).
- **Cobrament:** factura de projecte per feina feta, **% del pressupost**, **% completat** (porta el facturat fins a X %) o pressupost
  restant, amb detall per fita. Sempre manual; cap factura automàtica en completar una fita
  ([project invoices](https://help.accelo.com/guides/user/modules/billing-and-invoices/invoices/projects/)). Cap disparador per
  cobrament documentat ([triggers](https://help.accelo.com/faq/automating-your-business-processes/triggers-and-notifications/)).
- **Abans de crear:** «Convert to Project» obre el formulari de projecte (tipus, estat, responsable, contacte); no es trien elements
  ([convert quote](https://help.accelo.com/guides/user/modules/sales/quotes/convert-quote-to-project/)). *Planned Start* es
  sobreescriu quan el projecte comença de debò
  ([adding a project](https://help.accelo.com/guides/user/modules/projects/adding-a-project/)).
- **Permisos:** *Financial Visibility* en dos nivells, «Hours, Rates and Budgets» o «Hours-Only»; editar plans i plantilles el
  requereix ([user permissions](https://help.accelo.com/webinars/best-practices/user-permissions/)). Què veu de l'estat de factures
  qui no el té: UNVERIFIED.

### Scoro

- **Plantilles:** els **subtítols del pressupost es converteixen en fases** en crear el projecte des del pressupost, i «Create tasks
  from quote» converteix els serveis en tasques dins de cada fase
  ([subheadings to phases](https://support.scoro.com/hc/en-us/articles/12662971059469)). Les plantilles de projecte (fases, fites,
  paquets de tasques) **no es poden fer servir** en crear des d'un pressupost
  ([project templates](https://support.scoro.com/hc/en-us/articles/12163596753677)). Amb *quote timelines*, les línies porten dates i
  les tasques les hereten ([quotes](https://support.scoro.com/hc/en-us/articles/38466965358861)).
- **Dependències:** FS, SS, FF, SF (les avançades s'activen per l'admin); **«Buffer time»** en dies (positiu = marge, negatiu =
  avançament). Moure una tasca al Gantt **reprograma soles les dependents** i el temps planificat segons els forats de l'equip; sense
  marge, només es mouen si hi ha conflicte. A les plantilles, «Back-to-back phases» encadena fases fi → inici
  ([task dependencies](https://support.scoro.com/hc/en-us/articles/44960884639757)). Canviar l'inici del projecte desplaça fases,
  tasques i reserves mantenint l'espai ([projects](https://support.scoro.com/hc/en-us/articles/18792528987533)).
- **Cobrament:** facturació parcial des del pressupost (%, quantitat, import o % objectiu, amb el facturat per línia) i **factura de
  prepagament** en % que es descompta de la final
  ([partial invoicing](https://support.scoro.com/hc/en-us/articles/12664930887181)); factures programades periòdiques
  ([scheduled](https://support.scoro.com/hc/en-us/articles/12665315807117)). Res lligat a acabar una fase ni cap tasca que esperi un
  cobrament (UNVERIFIED: no trobat).
- **Abans de crear:** formulari prefixat (només les hores totals són editables) i una pantalla de tasques on es reanomenen, es
  canvien dates i responsables, s'inclouen o no les línies subcontractades o s'afegeixen paquets
  ([tasks from quote](https://support.scoro.com/hc/en-us/articles/12662919591565)). Les dates de fase s'editen després de desar
  ([project from quote](https://support.scoro.com/hc/en-us/articles/12662893203597)).
- **Vincle i permisos:** el botó «Create project» només hi és mentre el pressupost no té projecte; crear-lo marca el pressupost
  com a confirmat i alimenta la taula «Quoted vs Actual». Pressupostos: veure'ls tots, només els lligats als meus projectes o
  contactes, o cap; veure factures d'altres és un permís separat
  ([invoice list](https://support.scoro.com/hc/en-us/articles/12664734092941)).

### Teamwork.com

- **Plantilles:** convertir un pressupost demana tipus de projecte (*Tentative* o *Confirmed*); les línies de tasca → tasques, les
  d'assignació → hores planificades, i un pressupost (cap, preu fix, T&M, *retainer*). Triar plantilla en convertir: no documentat
  (UNVERIFIED) ([manage quotes](https://support.teamwork.com/projects/finance/manage-quotes)). Des de HubSpot, «Create project» des
  de zero o de plantilla; una automatització per etapa del *deal* **ha de** fer servir plantilla
  ([HubSpot app](https://support.teamwork.com/projects/hubspot/teamwork-hubspot-app),
  [automations](https://support.teamwork.com/projects/automations/hubspot-automations)); Teamwork CRM té un camp *Template* opcional
  ([CRM](https://support.teamwork.com/crm/teamwork/creating-a-project-from-a-lead-or-opportunity)).
- **Dependències:** fi → inici i fi → fi; tasca bloquejada amb icona vermella; sense marge documentat (UNVERIFIED)
  ([dependencies](https://support.teamwork.com/projects/tasks/setting-task-dependencies)). En canviar una data: «Adjust this task
  only», «…including dependents» o «…including subtasks and dependents»
  ([dates with dependencies](https://support.teamwork.com/projects/tasks/changing-dates-of-tasks-with-dependencies)); a la vista
  *Timeline* les dependents es mouen soles ([timeline](https://support.teamwork.com/projects/tasks/timeline-view)).
- **Cobrament:** factura per temps i despeses o preu final fix
  ([invoice](https://support.teamwork.com/projects/finance/adding-an-invoice)); la guia PSA parla de factures per «milestone triggers»
  i terminis de preu fix, sense instruccions (UNVERIFIED)
  ([PSA reference](https://support.teamwork.com/projects/agency-professional-services/teamwork-psa-product-hierarchy-ps-use-case-reference)).
- **Abans de crear:** assistent curt: detalls (dates opcionals), «Review the tasks», pressupost, crear.
- **Vincle i permisos:** el projecte queda lligat al pressupost; els *Tentative* només els veuen admins i admins de projecte. Permisos
  per projecte: «View Project Budget» (lectura), «Manage Budget», «Profitability» (avisa que mostra tarifes de cost d'altres) i «Can
  access billing» (també dona temps i tarifes); els col·laboradors externs no en poden tenir
  ([project permissions](https://support.teamwork.com/projects/planning-managing-work/setting-user-permissions-on-a-project)).

### Asana

- **Plantilles:** una regla converteix una tasca (p. ex. d'un formulari) en projecte des d'una plantilla, i des del maig de 2026 hi
  assigna rols de projecte (fragment, [release notes](https://help.asana.com/s/article/release-notes);
  [fòrum](https://forum.asana.com/t/can-a-form-submission-trigger-a-project-template/1034189)). API:
  `instantiateProject` amb `requested_dates`, `requested_roles` i `is_strict`, asíncron
  ([API](https://developers.asana.com/reference/instantiateproject)). Sense pressupostos ni facturació.
- **Dependències:** FS, SS, FF, SF (fragment, [dependency types](https://help.asana.com/s/article/dependency-types)); **sense
  marge** (fòrum, [dependencies with lags](https://forum.asana.com/t/dependencies-with-lags/1153817)). Opció per projecte:
  **Maintain buffer** (es conserva el buit entre tasques), **Consume buffer** (el buit s'esgota i només es mou si hi ha solapament) o
  **None**; les completades no es mouen i un conflicte es pinta amb una línia vermella (fragment,
  [auto-shifting](https://help.asana.com/hc/en-us/articles/25314260053275-Auto-shifting-dates-for-dependent-tasks)).
- **Abans de crear:** només es trien les dates d'àncora (inici o venciment) (fragment,
  [project templates](https://help.asana.com/s/article/project-templates)).

### monday.com

- **Plantilles:** la plantilla *monday CRM Ultimate*, en guanyar un *deal*, crea elements als taulers d'*onboarding* i de *factures i
  cobraments* (fragment, [CRM Ultimate](https://support.monday.com/hc/en-us/articles/360013494979-monday-CRM-Ultimate)); el bloc
  «Create project in portfolio» crea un projecte des d'una plantilla de tauler (fragment,
  [portfolio automations](https://support.monday.com/hc/en-us/articles/19335820533266-Portfolio-solution-automations)).
- **Dependències:** FS, SS, FF, SF a la UI; modes **Flexible** (només es mou si se solapa), **Strict** (es mou la mateixa quantitat;
  únic mode amb marge/avançament, saltant dies no laborables) i **No action** (fletxes sense moure dates) (fragment,
  [dependencies](https://support.monday.com/hc/en-us/articles/360007402599-Dependencies-on-monday-com)); a l'API
  `dependency_mode: flexible | strict | no_action` ([API](https://developer.monday.com/api-reference/reference/dependency)).
- **Vincle:** taulers connectats per automatització (fragment,
  [cross-board](https://support.monday.com/hc/en-us/articles/360011393900-Cross-board-automations)). Abans de crear: UNVERIFIED.

### Odoo (Vendes + Projecte) — patró diferent

- **El servei porta la plantilla:** un producte de servei amb *Create on Order* = Projecte / Projecte i tasca / Tasca i una
  **plantilla de projecte**: confirmar la comanda crea el projecte des de la plantilla
  ([milestones invoicing](https://www.odoo.com/documentation/19.0/applications/sales/sales/invoicing/milestone.html)).
- **Fites amb %:** cada fita té *Quantity (%)*; es dona per assolida quan totes les seves tasques estan fetes o cancel·lades, i
  llavors omple la quantitat **lliurada** de la línia de venda, **sense crear la factura**. Els % no es copien de la plantilla
  ([project milestones](https://www.odoo.com/documentation/19.0/applications/services/project/project_management/project_milestones.html)).
  Bestretes en % o import, descomptades de la final
  ([down payments](https://www.odoo.com/documentation/18.0/applications/sales/sales/invoicing/down_payment.html)); un pressupost pot
  exigir un **prepagament en línia del X %** per confirmar-se (fragment,
  [quotations](https://www.odoo.com/documentation/19.0/applications/sales/sales/sales_quotations/create_quotations.html)).
- **Dependències:** pestanya *Blocked by*; la successora queda en estat *Waiting* i no pot passar a *In Progress* fins que les
  predecessores estiguin aprovades, fetes o cancel·lades. Sense marge ni reprogramació nativa
  ([task dependencies](https://www.odoo.com/documentation/19.0/applications/services/project/tasks/task_dependencies.html)).
- **Vincle:** la comanda té botons *Projects* i *Tasks*; fites i fulls d'hores porten la línia de venda (*Sales Order Item*). El panell
  de rendibilitat del projecte mostrava xifres d'accés comptable i a la 19.2 s'ha tret; els substituts demanen permisos comptables
  (fòrum, [dashboard](https://www.odoo.com/forum/help-1/dashboard-on-projects-ee19-ff-303947)).

### HubSpot (només el patró)

- Un *workflow* sobre l'etapa del *deal* «Closed won» crea un registre de l'objecte *Projects* (Professional/Enterprise), associat al
  *deal* i al contacte ([projects object](https://knowledge.hubspot.com/records/understand-and-use-projects-object)); les plantilles
  per a aquest objecte encara no existien el gener de 2026 (fòrum,
  [project templates](https://community.hubspot.com/t/project-object-templates/139396)).

## Patrons aplicables a Whitespring

1. **El servei és la plantilla, i la tria es fa a l'oferta.**
   *Qui:* Odoo (producte de servei → plantilla de projecte), Accelo (mateixa plantilla al pressupost i al projecte), Teamwork amb
   HubSpot (l'automatització exigeix plantilla).
   *Recomanació:* ampliar `project_templates` (v0.23.0) en lloc de crear una entitat nova: la «plantilla de servei» és una plantilla
   de projecte que, a més, porta un pla de cobrament i, opcionalment, línies de pressupost. El plantejat (`planned_projects`) guarda
   el `templateId` des que es planteja, i guanyar-lo el fa servir sense tornar a preguntar.

2. **Dependència fi → inici amb marge mínim, màxim opcional o obert.**
   *Qui:* marge fix en dies a Accelo, Scoro (*Buffer time*, també negatiu) i monday (*Strict*); cap eina té intervals ni buits oberts.
   *Recomanació:* una sola mena de dependència (fi → inici) amb `lagMinDays` (per defecte 0) i `lagMaxDays` opcional (`null` = obert,
   «sense marge fix»). La data proposada surt del mínim; el màxim només serveix per avisar («fora del marge previst»). És més ric que
   el que fan les eines comparables, però és exactament l'exemple de la formació (1–1,5 setmanes; «Impartició» sense marge fix).
   Per a «Impartició», el patró d'Accelo és útil: data prevista que fixa la persona, i la dependència només impedeix que comenci abans.

3. **Quan una tasca s'endarrereix: proposar, no moure sol.**
   *Qui:* moure sol (Accelo, Scoro, Productive amb interruptor, monday *Strict*), moure només si hi ha solapament (Asana *Consume
   buffer*, monday *Flexible*), preguntar (Teamwork: «només aquesta» / «amb les dependents»), res + conflicte visible (Asana *None*,
   Odoo).
   *Recomanació:* el comportament de Teamwork a l'API: en canviar una data amb dependents, la resposta (o un `dryRun`) retorna el
   desplaçament proposat de les següents, i una ordre explícita l'aplica (`shiftDependents: true`). Per defecte, cap data es mou en
   silenci; les tasques tancades no es mouen mai; un conflicte (la successora comença abans del mínim) es mostra com a avís, no com
   a bloqueig. Encaixa amb «proposar ≠ executar» dels agents.

4. **Cobraments en % lligats a un esdeveniment que deixa la fita «a punt», no una factura feta.**
   *Qui:* Productive (pressupost per fase lliurat → esborrany), Odoo (fita assolida quan les tasques estan fetes → quantitat lliurada,
   sense factura), Accelo i Scoro (% del pressupost, prepagament en %). Cap factura sola.
   *Recomanació:* el pla de cobrament de la plantilla es materialitza a `quote_milestones` (ja tenen % o import) amb un disparador:
   `on_win`, `on_task_done` (una tasca o fase concreta) o `on_project_end`. Quan es compleix, la fita passa a «a punt per facturar» i
   avisa qui té la marca de comptabilitat; emetre continua sent una acció amb `approval: 'accounting'`. Com Odoo, els % es validen
   (sumen 100 % o es mostra la diferència) i, com indica la regla «desconegut ≠ zero», sense import a l'oferta la fita és només un %.

5. **Tasca que espera un cobrament: estat d'espera, no bloqueig dur.**
   *Qui:* ningú ho té. Odoo té l'estat *Waiting* per a dependències entre tasques i el prepagament per confirmar la venda; Accelo ho
   resol amb una nota a la factura.
   *Recomanació:* permetre que una tasca de la plantilla depengui d'una fita de cobrament («Elaboració del temari» després del primer
   cobrament). Al projecte la tasca es veu «En espera del cobrament» fins que la fita queda cobrada (o algú amb permís la
   desbloqueja manualment, amb auditoria). És un avís de planificació, no un pany: la feina urgent no s'ha d'aturar per un retard
   d'administració. Ens diferencia i resol una demanda explícita del propietari.

6. **«Prepara el projecte»: àncora + vista prèvia editable + triar què s'inclou.**
   *Qui:* Productive («I Want to Choose What to Include» + «People and dates»), Scoro (pantalla de tasques: nom, dates, responsables,
   incloure o no), Teamwork (vista prèvia de dates, «Review the tasks»). Odoo i Accelo creen primer i retoquen després, i Odoo perd
   els % de la plantilla.
   *Recomanació:* una pantalla de materialització abans de crear: data d'inici (àncora única), dates calculades per la cadena de
   dependències, rols → persones, i poder treure, afegir o moure tasques i ajustar cada data. Tot surt d'un sol endpoint amb `dryRun`
   (vista prèvia) i el mateix cos sense `dryRun` crea el projecte en una transacció amb `Idempotency-Key`. El que es retoca aquí no
   modifica la plantilla.

7. **El projecte recorda d'on ve, i el vincle es fa sol.**
   *Qui:* Scoro (el pressupost queda confirmat i alimenta «Quoted vs Actual»), Teamwork (projecte ↔ pressupost i ↔ *deal*), Odoo
   (botons a la comanda, línia de venda a fites i hores). Productive és el contraexemple: el projecte des d'un *deal* guanyat no queda
   lligat i s'ha de fer a mà.
   *Recomanació:* en guanyar, lligar automàticament projecte ↔ plantejat ↔ pressupost ↔ client (ja tenim `planned_projects.project_id`
   i el pressupost lligat; afegir el lligam fita de cobrament ↔ tasca/fase disparadora). Una oferta només pot tenir un projecte (com
   el botó de Scoro que desapareix).

8. **L'equip veu l'estat, no els diners.**
   *Qui:* Productive (veure factures «només dels pressupostos on soc membre», enviar/cobrar com a permisos separats; el *Manager* veu
   ús sense ingressos), Accelo («Hours-Only»), Teamwork (pressupost, rendibilitat i facturació com a permisos separats per projecte).
   Cap eina documenta què veu de l'estat de cobrament un membre sense permís financer.
   *Recomanació:* una projecció pròpia per als membres del projecte sense la marca de comptabilitat: cada fita de cobrament amb
   etiqueta i estat (`pending | ready | invoiced | paid`), sense imports, percentatges ni enllaços a factures; prou per entendre per
   què una tasca està «en espera del cobrament». La resta continua darrere de `requireAccounting`.

## Fonts

- Productive: [budget templates](https://help.productive.io/en/articles/9230093-budget-templates) ·
  [deals i pressupostos](https://help.productive.io/en/articles/9819347-understanding-the-link-between-deals-and-budgets) ·
  [task dependencies](https://help.productive.io/en/articles/6278091-task-dependencies) ·
  [Gantt: moure dependents](https://help.productive.io/en/articles/9490132-moving-dependent-tasks-and-skipping-weekends-in-the-gantt-layout) ·
  [project templates](https://help.productive.io/en/articles/2179607-project-templates) ·
  [using templates](https://help.productive.io/en/articles/16880831-using-project-templates) ·
  [invoicing methods](https://help.productive.io/en/articles/4656350-understanding-invoicing-methods) ·
  [milestone billing](https://help.productive.io/en/articles/11169423-how-to-set-up-milestone-billing-in-productive) ·
  [adding a deal to a project](https://help.productive.io/en/articles/10722098-adding-a-deal-to-a-project) ·
  [invoicing permissions](https://help.productive.io/en/articles/10599410-custom-invoicing-permissions) ·
  [permission groups](https://help.productive.io/en/articles/12001310-permission-groups-and-permissions) (fragment)
- Accelo: [quotes best practices](https://help.accelo.com/webinars/best-practices/quotes/) ·
  [dependencies & auto start](https://help.accelo.com/guides/user/modules/projects/dependencies-and-auto-start/) ·
  [edit a project](https://help.accelo.com/guides/user/modules/projects/edit-a-project/) ·
  [project invoices](https://help.accelo.com/guides/user/modules/billing-and-invoices/invoices/projects/) ·
  [triggers](https://help.accelo.com/faq/automating-your-business-processes/triggers-and-notifications/) ·
  [convert quote](https://help.accelo.com/guides/user/modules/sales/quotes/convert-quote-to-project/) ·
  [adding a project](https://help.accelo.com/guides/user/modules/projects/adding-a-project/) ·
  [user permissions](https://help.accelo.com/webinars/best-practices/user-permissions/)
- Scoro: [subheadings to phases](https://support.scoro.com/hc/en-us/articles/12662971059469) ·
  [project templates](https://support.scoro.com/hc/en-us/articles/12163596753677) ·
  [quotes](https://support.scoro.com/hc/en-us/articles/38466965358861) ·
  [task dependencies](https://support.scoro.com/hc/en-us/articles/44960884639757) ·
  [projects](https://support.scoro.com/hc/en-us/articles/18792528987533) ·
  [partial invoicing](https://support.scoro.com/hc/en-us/articles/12664930887181) ·
  [scheduled invoices](https://support.scoro.com/hc/en-us/articles/12665315807117) ·
  [tasks from quote](https://support.scoro.com/hc/en-us/articles/12662919591565) ·
  [project from quote](https://support.scoro.com/hc/en-us/articles/12662893203597) ·
  [invoice list](https://support.scoro.com/hc/en-us/articles/12664734092941)
- Teamwork: [manage quotes](https://support.teamwork.com/projects/finance/manage-quotes) ·
  [HubSpot app](https://support.teamwork.com/projects/hubspot/teamwork-hubspot-app) ·
  [HubSpot automations](https://support.teamwork.com/projects/automations/hubspot-automations) ·
  [CRM → project](https://support.teamwork.com/crm/teamwork/creating-a-project-from-a-lead-or-opportunity) ·
  [task dependencies](https://support.teamwork.com/projects/tasks/setting-task-dependencies) ·
  [dates with dependencies](https://support.teamwork.com/projects/tasks/changing-dates-of-tasks-with-dependencies) ·
  [Gantt](https://support.teamwork.com/projects/planning-managing-work/using-the-gantt-chart) ·
  [timeline](https://support.teamwork.com/projects/tasks/timeline-view) ·
  [invoice](https://support.teamwork.com/projects/finance/adding-an-invoice) ·
  [PSA reference](https://support.teamwork.com/projects/agency-professional-services/teamwork-psa-product-hierarchy-ps-use-case-reference) ·
  [project permissions](https://support.teamwork.com/projects/planning-managing-work/setting-user-permissions-on-a-project)
- Asana: [instantiateProject](https://developers.asana.com/reference/instantiateproject) ·
  [dependency types](https://help.asana.com/s/article/dependency-types) (fragment) ·
  [auto-shifting](https://help.asana.com/hc/en-us/articles/25314260053275-Auto-shifting-dates-for-dependent-tasks) (fragment) ·
  [project templates](https://help.asana.com/s/article/project-templates) (fragment) ·
  [release notes](https://help.asana.com/s/article/release-notes) (fragment) ·
  [fòrum: lags](https://forum.asana.com/t/dependencies-with-lags/1153817) ·
  [fòrum: shift dependents](https://forum.asana.com/t/introducing-a-new-option-to-shift-dependent-tasks-in-your-timeline/215172)
- monday: [dependency API](https://developer.monday.com/api-reference/reference/dependency) ·
  [dependencies](https://support.monday.com/hc/en-us/articles/360007402599-Dependencies-on-monday-com) (fragment) ·
  [CRM Ultimate](https://support.monday.com/hc/en-us/articles/360013494979-monday-CRM-Ultimate) (fragment) ·
  [portfolio automations](https://support.monday.com/hc/en-us/articles/19335820533266-Portfolio-solution-automations) (fragment)
- Odoo: [milestones invoicing](https://www.odoo.com/documentation/19.0/applications/sales/sales/invoicing/milestone.html) ·
  [project milestones](https://www.odoo.com/documentation/19.0/applications/services/project/project_management/project_milestones.html) ·
  [down payments](https://www.odoo.com/documentation/18.0/applications/sales/sales/invoicing/down_payment.html) ·
  [quotations](https://www.odoo.com/documentation/19.0/applications/sales/sales/sales_quotations/create_quotations.html) (fragment) ·
  [task dependencies](https://www.odoo.com/documentation/19.0/applications/services/project/tasks/task_dependencies.html) ·
  [time & materials](https://www.odoo.com/documentation/17.0/applications/sales/sales/invoicing/time_materials.html)
- HubSpot: [projects object](https://knowledge.hubspot.com/records/understand-and-use-projects-object) ·
  [fòrum: project templates](https://community.hubspot.com/t/project-object-templates/139396)
