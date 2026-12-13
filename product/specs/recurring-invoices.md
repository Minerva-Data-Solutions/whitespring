# Factures recurrents · v0.39.0

[Brief](../features/recurring-invoices.md) · [decisions](../plans/recurring-invoices/map.md).
CONFIRMAT el 2026-12-13 per a quotes fixes amb extres revisables, termini o durada indefinida, emissió automàtica,
avisos a persones i agents i enviament opcional autoritzat per una persona per contracte. Detall INICIAL delegat.

## Comportament i recorreguts

- Vendes › Factures recurrents. Alta per client i societat, un concepte i import net per contracte. Mostra
  tres quotes abans de desar. El servei comença el primer dia encara pendent. Una factura per quota, sense consumir
  fites ni bosses. Des del client es pot filtrar. Cada document porta el període al concepte.
- Cada N setmanes o mesos (inclou 3, 6 i 12 mesos), des de l’aniversari o per mesos naturals. Ancora original
  al final dels mesos curts. Prorrata pels dies civils coberts en mesos naturals i fi parcial, a cèntims.
  A l’inici o l’endemà de la fi. Fi inclusiva o nombre de períodes. Sense fi per defecte.
- Alta en esborrany automàtic. Activar emissió o emissió amb correu és una acció separada, amb aprovació comptable
  i versió. El correu exigeix confirmar exactament el destinatari. En canviar preu o durada cal reautoritzar.
  Revocar actua sobre les execucions futures. No es pot recuperar un correu ja encarregat.
- Afegir o retirar un extra únic per a la quota següent. Amb extra queda un esborrany de revisió manual.
  Les factures ja creades es gestionen al circuit ordinari, sense regenerar-les per esborrat o rectificació.
- Pausar atura la generació, reprendre omet els venciments anteriors a avui. Saltar consumeix un període.
  Finalitzar és definitiu. Ampliar el termini abans del final o crear un nou contracte, sense pròrroga tàcita.
- Planificador diari local i execució a demanda. Bloqueig per contracte, un únic resultat per període i cap efecte
  abans d’hora. Retards anteriors a avui sempre a esborrany. Error abans de crear conserva la quota i avisa.
  Si falla el correu es recupera des de la factura emesa. Cua no equival a recepció. Avisar de generació, incidència
  i final, amb un avís previ. Sense dades de client ni imports a l’avís.

## Contracte HTTP i persistència

Sota /api/v1/recurring-invoices, marca comptable. GET llista amb clientId, legalEntityId, status, limit i offset,
retorna {items,total}. GET /{id} detall. POST /preview i POST alta reben
{clientId,legalEntityId,description,amount,startOn,unit:'week'|'month',every:1..24,alignment:'anniversary'|'calendar',
timing:'advance'|'arrears',endOn?:date|null,count?:number|null,taxRateId?:uuid|null,taxExemptionId?:uuid|null}.
En ometre impost es proposa l’habitual. Preview retorna {upcoming, currency, recipient, taxName, taxPercent}. Període =
{startOn,endOn,issueOn,amount} (base fixa neta). Recurs = camps d’alta normalitzats, id, version, clientName,
entityName, currency, taxName, taxPercent, status (active/paused/completed/cancelled), mode (draft/issue/send), recipient (actual),
authorizedEmail (nullable), nextOn (nullable), nextMode (efecte previst o null), nextReview (extra, late o null), nextNetTotal (net amb prorrata i extra o null),
canRun, canExtend, mailAvailable, extra ({description,amount} o null), error (codi o null), upcoming,
history (últims 50, {startOn,endOn,issueOn,invoiceId,number,status,sentAt}, últims quatre camps nullable excepte status).
POST /{id}/action amb {version,action} i camps segons l’acció. Accions pause, resume, skip, cancel, run (una quota
vençuda), update (amount, endOn, count, taxRateId, taxExemptionId), extra (extra o null), authorize (mode i email per send).
Resposta recurs. Agents proposen les mutacions excepte alta en esborrany. Confirmació destructiva per cancel i skip.
Errors estables, version, Idempotency-Key. Dates civils ISO. Models Drizzle recurringInvoices i recurringInvoicePeriods.
Estats de document i enviament llegits de la factura. L’API no retorna cap contingut de projecte.

## Tiquets de construcció

### OR-1 — Del contracte a la factura

Objectiu i abast. Completar el circuit anterior a partir dels serveis de facturació i avisos existents.
Dependències publicades a v0.38.0. Acabat quan les accions funcionen per UI, API i agents, els tests demostren
que l’emissió i l’enviament respecten l’autorització i els reintents no dupliquen cap quota.

- [x] Calendari, diners, alta, previsualització i control de versions.
- [x] Execució transaccional, permisos, incidències, avisos i historial.
- [x] Vendes, detall, edició, teclat, mòbil, proves, revisió i documentació.

#### Què s’ha implementat

- Migració 0059, dues taules i unicitat per contracte i període. La factura conserva la relació encara que
  s’editi. Si s’elimina un esborrany, el període processat queda a l’historial i no es torna a facturar.
- Execució a partir de les 08.00 locals, avís fins a tres dies abans i fins a 24 quotes endarrerides per passada.
  Un error que impedeix preparar el document manté la quota pendent. Si falla l’emissió es conserva l’esborrany.
  Si falla la cua de correu es conserva la factura numerada. Una incidència persistent només avisa una vegada.
- El servidor comparteix la previsió del mode efectiu amb el planificador i suma l’extra al net prorratejat.
  El formulari mostra el net, els impostos i el total abans d’autoritzar l’emissió. Els extres sempre es revisen.
- Es pot ampliar un últim període complet ja facturat a l’avançada mentre el servei encara està cobert.
  Si la darrera quota estava retallada, cal un contracte nou a partir de l’endemà per evitar buits de cobertura.
- [Contracte i permisos](../../docs/integrations.md#factures-recurrents-de-venda-v0390) ·
  [Proves i revisió](../../docs/verification.md).
