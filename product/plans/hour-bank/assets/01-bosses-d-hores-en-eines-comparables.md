# 01 — Bosses d'hores en eines comparables

> Recerca per al pla `hour-bank` («Bosses d'hores»), tiquet 01. Data: 2026-11-23. Fonts primàries: centres d'ajuda oficials. Els centres d'ajuda de Harvest i Scoro retornen 403 a la lectura automàtica: el que se'n diu surt dels fragments indexats de les mateixes pàgines oficials i es marca **(fragment)**. Algunes pàgines d'Accelo han canviat d'adreça (404); s'han fet servir les vigents. El que no s'ha pogut comprovar porta **UNVERIFIED**.

## Resum

- **La bossa viu gairebé sempre al projecte, com un pressupost recurrent** (Productive *recurring budget*, Teamwork *retainer budget*, Harvest *Budget resets every month*, Paymo *retainer project*, Clockify/Toggl amb *reset*). **Accelo és l'excepció:** el *Retainer* és un objecte propi lligat a l'empresa client, amb períodes, i hi pot entrar feina de projectes i tiquets. Kimai admet pressupostos de client que sumen diversos projectes.
- **El període estàndard és el mes natural**; trimestral i anual són opcions (Teamwork, Paymo, Productive, Toggl). Cap eina documenta **prorrateig** del primer mes; Kimai diu explícitament que no prorrateja i Harvest acumula «una quota sencera per mes actiu» (fragment).
- **Sobrants:** tres eines tenen *rollover* d'una casella, sense límit ni caducitat documentats: Productive, Teamwork i Accelo. Harvest, Clockify, Toggl, Kimai i Paymo **reinicien** a zero cada període (el sobrant es perd en l'eina; el contracte pot dir una altra cosa).
- **Excés:** dos models. (1) **Es descompta del període següent** (Accelo *Subtract excess from subsequent periods*, Teamwork «subtract overspend», Productive amb rollover negatiu). (2) **Es factura a part** a una tarifa d'excés (Accelo *Excess Rate*; Productive T&M sense límit). La resta només ho **informa**.
- **Temps que compta:** facturable (Productive: facturable i aprovat; Clockify, Kimai: només facturable; Accelo: no facturable exclòs). Teamwork deixa triar *All / Billable / Non-billable*. Cap eina documenta un arrodoniment propi de la bossa.
- **Avisos per percentatge** (Teamwork amb destinataris i canal per llindar; Toggl 50/75/100 % a admin, PM o equip; Productive un sol % al propietari del pressupost; Harvest per correu en superar el %, i es reinicien cada mes). Accelo pot avisar també el **contacte del client** (fragment).
- **Client:** Productive deixa que el client vegi un pressupost (total, consumit, restant, temps total; **mai les entrades**). Accelo ho mostra al *Client Portal* (fragment). Teamwork depèn del permís «View project budget».
- **Canviar condicions:** Accelo i Paymo apliquen els canvis **només als períodes futurs**; Teamwork obliga a esborrar i recrear el pressupost per canviar període, tipus o rollover; Productive desa cada ocurrència com un pressupost propi.

## Taula comparativa

| Eina | On viu | Període | Hores / diners | Sobrants | Excés | Temps que compta | Avisos | Client |
|---|---|---|---|---|---|---|---|---|
| Productive | Pressupost recurrent d'un projecte (també des d'un *deal* guanyat) | Setmanal … anual; fi opcional | Hores per servei; import del pressupost | Rollover d'hores (positiu i negatiu), editable i recalculable | Rollover negatiu; T&M amb límit factura fins al límit | Facturable aprovat (client) / treballat (intern) | 1 % del temps facturable vs estimat → propietari del pressupost | Total, consumit, restant, temps total; sense entrades |
| Harvest | Projecte | Mes natural | Hores o import (T&M, no facturable, preu fix en hores); «Fees reset monthly» per a preu fix | Reinici a zero; no es trasllada | Només informat | Temps (i despeses) del mes | Correu en superar el % (cada mes); desactivats a «Fees reset monthly» (fragment) | UNVERIFIED |
| Teamwork.com | Pressupost del projecte (un d'actiu) | Mensual o trimestral | Temps o import | Casella «add unspent hours» | Casella «subtract overspend» | All / Billable / Non-billable | Llindars % amb destinataris, correu o push | Permís «View project budget» |
| Accelo | *Retainer* propi, de l'empresa client; hi entra feina de tiquets i projectes | Fix (longitud) o il·limitat; auto-renovació | Hores fixes, valor fix o il·limitat; *Pre-Paid* o *Post-Paid* | «Rollover unused period allowance» en tancar període | «Subtract excess» o *Excess Rate* | No facturable exclòs (fragment) | Llindar (p. ex. 90 %) a gestor i contacte del client (fragment) | *Client Portal* amb consum (fragment) |
| Scoro | Projecte *retainer* (cada període, un mini-projecte) | Per períodes; nombre de períodes | Hores per període + quota | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| Kimai (OSS) | Activitat, projecte o client | `lifetime` o `monthly` | Temps i/o import | Reinici; sense prorrateig | Bloqueig opcional («overbooking») | Només facturable | — | — |
| Clockify | Projecte (estimació o pressupost) | Setmanal, mensual, anual | Temps o import | Reinici a 0 % | Informat | Només facturable | Per estat del projecte (detall a part) | Rols interns |
| Toggl Track | Projecte recurrent | Setmanal … anual | Estimació en temps | Reinici; suggeriment d'estimació | Informat | Temps registrat | 50/75/100 % a admin, PM o equip | — |
| Paymo | Projecte *retainer* | Mensual, trimestral, anual | Temps o import + tarifa | UNVERIFIED | UNVERIFIED | Feina registrada | Llindar del pressupost | UNVERIFIED |

Freshdesk / Zendesk: no s'ha trobat cap borsa d'hores de suport nativa; Zendesk té una app *Time Tracking* per tiquet i la facturació va per apps de tercers (UNVERIFIED, no rellevant per al model).

## 1. On viu la bossa i si cobreix diversos projectes

- **Projecte:** Productive (pressupost recurrent dins el projecte; un projecte pot tenir diversos pressupostos), Teamwork (un sol pressupost actiu per projecte, sense dates encavalcades), Harvest, Paymo, Scoro, Clockify, Toggl. Cap d'aquestes documenta una bossa compartida entre projectes.
- **Contracte propi:** Accelo. El *Retainer* té empresa, contacte, gestor, data d'inici i de fi, i una **plantilla de període**; la feina de tiquets i projectes s'«assigna» al període (*Allocate Work*), i es pot moure de període amb *Manage & Approve Time*.
- **Client:** Kimai té pressupostos de client (permís `budget_customer`), però no comproven la coherència amb els dels projectes.

## 2. Període, quantitat i inici a mig període

- Mes natural per defecte; Harvest reinicia el dia 1. Clockify reinicia el dia 1 per defecte. Productive genera ocurrències des d'una data i pot generar la següent a mà per planificar.
- Quantitat: hores (Productive per servei; Teamwork, Paymo, Kimai, Toggl), import (Teamwork, Paymo, Harvest, Clockify) o totes dues. Accelo: hores fixes, valor fix o il·limitat, amb **preu prepagat** (línia «Period Fee») o postpagat.
- **Prorrateig:** cap eina el fa. Kimai: el pressupost mensual compta sencer cada mes, «regardless of» els dies o les dates del projecte. Harvest: una quota sencera per mes natural actiu (fragment). Accelo i Teamwork fixen dates d'inici i fi, sense prorrateig documentat (UNVERIFIED).

## 3. Hores no consumides

- **Es perden** (o, més exactament, l'eina no les trasllada): Harvest, Clockify, Toggl, Kimai.
- **Passen al següent sense límit:** Productive (activable en qualsevol moment; columna «Rolled over time» per servei, editable a mà; «Recalculate rolled over time» refà els valors amb el temps aprovat i esborra els manuals menys els del primer pressupost; desactivar-ho esborra totes les dades de rollover). Teamwork (barra de *surplus* i historial per període: Total, Used, Added, Subtracted). Accelo (en **tancar** el període, el sobrant va al següent període disponible).
- **Amb límit o caducitat:** cap eina ho documenta. Ni Productive ni Teamwork ni Accelo parlen de límits ni de caducitat (UNVERIFIED que no existeixin).
- Seguiment: com a quantitat afegida al període següent (Productive, Teamwork, Accelo), no com a lots amb data.

## 4. Excés

- **Descomptat del període següent:** Accelo (exemple oficial antic: 10 h de període, 13 h 20 min fetes → 6 h 40 min al següent; fragment), Teamwork, Productive (rollover negatiu).
- **Facturat a part:** Accelo (*Excess Rate*; a la factura, les hores i tarifes de la secció *Services*, i l'opció «Include Excess (Pre-paid)» per afegir l'excés de períodes anteriors). Productive: amb T&M amb límit es factura fins al límit; sense límit, les hores reals.
- **Només informat:** Harvest, Clockify, Toggl, Kimai (que pot bloquejar el registre si se supera el pressupost). Harvest suggereix registrar les hores de més com a no facturables (article «How can my team track over-budget hours as non-billable?»).

## 5. Quin temps compta

- Facturable: Kimai, Clockify, Accelo (fragment). Productive: facturable i, si cal aprovació, només l'aprovat; els serveis no facturables d'un pressupost de client no fan rollover. Teamwork: configurable. Harvest i Toggl: tot el temps del període.
- Arrodoniment: no s'ha trobat cap regla específica de la bossa; s'aplica el de l'eina (UNVERIFIED).

## 6. Avisos

- Teamwork: diversos llindars (p. ex. 50/75/90 %), cadascun amb destinataris i tipus (correu o push).
- Toggl: per projecte o tasca, 50/75/100 %, a admin, PM o equip; funciona amb projectes recurrents i avisa sobre dades existents quan es crea.
- Productive: un percentatge del temps facturable sobre l'estimat (per defecte a la configuració), només al **propietari del pressupost**; per a més llindars, automatitzacions.
- Harvest: correu en superar el % dins de cada mes; Accelo: gestor i contacte del client (fragment).

## 7. Què en veu el client

- Productive: «Client can view this budget»; el client veu serveis, temps facturable, total, consumit i restant; **no veu entrades de temps**; vista prèvia «View as a client».
- Accelo: el client segueix el consum del contracte al *Client Portal* (fragment). Teamwork: permisos de projecte per a usuaris client. Harvest, Clockify, Toggl, Kimai: sense vista de client documentada.

## 8. Canviar condicions mantenint l'historial

- Accelo: editar la plantilla «not retroactive»; els períodes existents no canvien.
- Paymo: els canvis només s'apliquen als períodes futurs.
- Teamwork: es pot canviar import, data de fi, tarifa i avisos; tipus, temps comptat, període, inici o rollover obliguen a esborrar i recrear (i esborrar treu el pressupost d'informes i factures).
- Productive: cada ocurrència és un pressupost; «Edit recurring» afecta les noves. Desmarcar el rollover esborra l'historial de rollover (anti-patró per a nosaltres).

## Proposta per a Whitespring

**On viu (INICIAL).** Un **tercer tipus de contracte del projecte**, `hour_bank`, al costat de `fixed_price` i `hourly` (com Productive, Teamwork, Harvest; és el que demana el propietari). Una bossa compartida entre diversos projectes d'un client (model Accelo) queda com a **FUTUR**; el model de dades no la impedeix (la bossa té id propi i apunta al projecte).

**Dades (INICIAL).**
- `hour_bank_terms` (versions, mai sobreescrites): `projectId`, `effectiveFrom` (primer mes, `YYYY-MM`), `includedMinutes`, `monthlyFee` (decimal, moneda del projecte), `rolloverMonths` (0 = es perden; 1 = només el mes següent; `null` = sense caducitat), `rolloverCapMinutes` (opcional), `overagePolicy` (`bill` | `deduct_next` | `report`), `overageRate` (obligatori si `bill`), `billingIncrementMinutes` (1/6/15/30, com `hourly`), `version`.
- `hour_bank_months` (llibre per mes, derivat al servidor): mes, minuts inclosos, traspassats d'entrada (per lots amb mes d'origen, consum FIFO: primer el més antic), consumits, sobrant traspassat, caducat, excés, i `frozenAt` quan es tanca el mes.
- Desconegut ≠ zero: sense condicions vigents per a un mes → la bossa d'aquell mes és «sense condicions», no 0 h.

**Regles.**
- Període: **mes natural** (el mateix que el tancament). Inici a mig mes: **sense prorrateig automàtic** (cap eina en fa); el primer i l'últim mes es poden ajustar a mà (hores i quota) amb motiu i auditoria. INICIAL.
- Temps que compta: sessions **facturables**, arrodonides per sessió amb `billingIncrementMinutes`. Les no facturables no consumeixen bossa.
- Sobrants: segons `rolloverMonths` i el límit; els que caduquen queden registrats com a «caducats», no desapareixen.
- Excés: `bill` (per defecte) → línia a part a `overageRate`; `deduct_next` → minuts negatius al mes següent (Accelo/Teamwork); `report` → només es mostra.

**Encaix amb el tancament del mes.** Per client × societat × moneda × mes, una bossa genera:
- una línia nova `hour_bank_fee` (quota del mes, de les condicions vigents; o l'import ajustat a mà);
- si hi ha excés i `bill`, una línia `hours` marcada com a excés (minuts × `overageRate`);
- les sessions consumides dins la bossa **no** generen línies `hours` (ja les cobreix la quota); es veuen com a detall informatiu del llibre.
Tancar el mes congela el llibre d'aquell mes (com congela línies i sessions). Com que el traspàs del mes M alimenta M+1, **no es pot tancar M+1 abans que M** per a la mateixa bossa, i reobrir M exigeix que M+1 estigui obert; mentre M és obert, el traspàs de M+1 es mostra com a provisional.

**Avisos (INICIAL).** Al 80 % i al 100 % dels minuts disponibles del mes (inclosos + traspassats), per al responsable del projecte i els administradors; des del planificador amb `dedupeKey` `hour-bank:<id>:<YYYY-MM>:<80|100>`, i també en aturar una sessió. Una sessió que fa passar del 100 % no es bloqueja (diferent de Kimai): l'excés el resolen les regles.

**API i agents.** `/api/v1/projects/:id/hour-bank` (condicions vigents i historial), `.../hour-bank/terms` (nova versió, `version` + 409 `stale`, `Idempotency-Key`), `.../hour-bank/months?from&to` (llibre). Crear o canviar condicions i ajustos de mes porten `approval: 'finance'`; tot auditat. Canviar condicions mai recalcula mesos tancats; una versió nova s'aplica des de `effectiveFrom` endavant (model Accelo/Paymo).

**Què podria veure el client — DECISIÓ DEL PROPIETARI.** Avui les hores no es publiquen mai al portal. Opcions:
- **A.** Res (com ara).
- **B.** Un resum mensual publicat explícitament per projecte: hores incloses, traspassades, consumides, restants i excés; **sense sessions, persones ni costos** (model Productive). Recomanació, si el propietari vol obrir-ho.
- **C.** B + avisos per correu al contacte del client al 80/100 % (model Accelo).

## Fonts

- Productive — Recurring budgets: https://help.productive.io/en/articles/2179582-recurring-budgets
- Productive — Retainer hours rollover: https://help.productive.io/en/articles/9902502-retainer-hours-rollover
- Productive — Time warnings on budgets: https://help.productive.io/en/articles/6068107-time-warnings-on-budgets
- Productive — What can a client see on a budget: https://help.productive.io/en/articles/2179670-what-can-a-client-see-on-a-budget
- Productive — Giving clients access to budgets and timesheets: https://help.productive.io/en/articles/2179616-giving-clients-access-to-budgets-and-timesheets
- Harvest — How to set project budgets (fragment): https://support.getharvest.com/hc/en-us/articles/360048686811
- Harvest — Fixed fee projects: recurring monthly (fragment): https://support.getharvest.com/hc/en-us/articles/47889121432461-Fixed-fee-projects-recurring-monthly
- Harvest — Budget email alerts (fragment): https://support.getharvest.com/hc/en-us/articles/4407283487629
- Harvest — Over-budget hours as non-billable (fragment): https://support.getharvest.com/hc/en-us/articles/360053188252-How-can-my-team-track-over-budget-hours-as-non-billable
- Harvest — Blog, monthly budgets (2018): https://www.getharvest.com/blog/2018/06/more-powerful-budgeting-to-keep-your-monthly-retainers-on-track
- Teamwork.com — Retainer budgets: https://support.teamwork.com/projects/project-budgets/retainer-budgets
- Accelo — Retainers (índex): https://help.accelo.com/guides/user/modules/retainers/
- Accelo — Add a Retainer: https://help.accelo.com/guides/user/modules/retainers/add-a-retainer/
- Accelo — Edit a Retainer: https://help.accelo.com/guides/user/modules/retainers/edit-retainer/
- Accelo — Close Period: https://help.accelo.com/guides/user/modules/retainers/close-period/
- Accelo — Automatic Period Renewal: https://help.accelo.com/guides/user/modules/retainers/automatic-period-renewal/
- Accelo — Retainer Invoicing: https://help.accelo.com/guides/user/modules/billing-and-invoices/invoices/retainer-invoicing/
- Accelo — Usage tracking / portal (fragment): https://accelo.com/platform/features/usage-tracking/
- Scoro — Retainer project (fragment, 403): https://support.scoro.com/hc/en-us/articles/17315051342477
- Kimai — Projects (budgets): https://kimai.org/documentation/project.html
- Clockify — Project budget: https://clockify.me/help/projects/project-budget
- Toggl Track — Alerts: https://support.toggl.com/en/articles/2220838-alerts · Recurring projects: https://support.toggl.com/recurring-projects
- Paymo — Retainer projects: https://help.paymoapp.com/projects/how-to-create-and-use-retainer-projects
- Zendesk — Time Tracking app: https://support.zendesk.com/hc/en-us/articles/4408828227098
