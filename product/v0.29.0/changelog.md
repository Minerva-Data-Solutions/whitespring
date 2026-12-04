# Changelog — v0.29.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **en construcció** (2026-12-03).

## [0.29.0] — sense publicar

### Added

- Registres de vendes per al gestor (OR-6): `GET /invoices/register` (factures i rectificatives emeses d'un interval
  per data de factura, una fila per tipus d'impost amb base i impost, client i NRT tal com es van emetre, i cobrat i
  pendent d'avui; les anul·lades hi són marcades, els esborranys mai) i `GET /invoice-payments/register` (cobraments
  d'un interval: data, factura, client, import, moneda, mètode i compte), en CSV o JSON (amb totals per moneda i per
  tipus), com a molt 366 dies (`400 invalid_date_range`). Són eines MCP en JSON. A Vendes › Factures, «Exporta» els
  descarrega per al període triat (per defecte, el trimestre actual).
- Comptes de tresoreria (OR-2): cada compte d'una societat és un **banc**, una **caixa** o una **targeta** (`kind`), amb
  un saldo inicial amb signe (`openingBalance`) a una data (`openingDate`, per defecte avui). L'IBAN només és obligatori
  per a un banc. Configuració › «Comptes» permet crear-los i editar-los (tipus, saldo i data inicial). Migració
  `0050_accounting_treasury` (també la taula `treasury_movements` per a l'OR-3).
- Moviments i saldo dels comptes (OR-3): el saldo d'un compte és el saldo inicial més els cobraments rebuts, les
  despeses pagades des d'ell (el que va carregar el banc, si no el que calia pagar), les transferències i els ajustos
  des de la data inicial, a la moneda del compte (res no es converteix: el que és d'una altra moneda o d'abans de la
  data inicial no compta i es diu quants n'hi ha). `GET /bank-accounts/{id}` (amb el saldo d'avui),
  `GET /bank-accounts/{id}/movements` (un període, per defecte els últims 90 dies, com a molt 366, amb el saldo després
  de cada moviment) i `…/movements/export` (CSV o JSON); la llista de comptes porta el saldo d'avui.
  `POST /legal-entities/{id}/treasury-movements` anota una **transferència** entre dos comptes de la societat i la
  mateixa moneda o un **ajust** (comissions, aportacions, correccions) d'un compte (`400 invalid_account`,
  `400 moved_on_future`); `DELETE /treasury-movements/{id}` l'esborra. Els agents amb la marca els anoten directament
  (no mouen diners); l'assistent deixa pendent esborrar-los. Auditat sense imports. Pàgina nova
  `/accounting/accounts/{id}` amb el saldo, els moviments del període, «Transferència», «Ajust» i «Exporta»;
  Configuració › Comptes hi enllaça cada compte amb el seu saldo d'avui.
- Inici de comptabilitat, per API (OR-4): `GET /accounting/dashboard` dona en una sola lectura el resum d'una societat
  per a un període de mesos (per defecte, de gener al mes actual; com a molt 36, `400 invalid_month_range`), a una
  moneda (per defecte la de la societat; res no es converteix) i per **meritació** (factures emeses menys rectificatives
  per data de factura; cost de les despeses sense la part en actius, més l'amortització) o per **caixa** (cobraments i
  despeses pagades pel dia que es van moure, més els ajustos dels comptes; les transferències mai): ingressos, despeses
  i resultat, cada mes (amb les entrades i sortides de caixa), el que queda per cobrar i per pagar avui (obert, vençut i
  vençut per antiguitat: 1–30, 31–60, 61–90 i més de 90 dies, igual que els filtres de vençudes de les llistes), despeses
  per categoria, ingressos per client (els cinc primers i la resta), el saldo de cada compte, els cobraments i pagaments
  sense compte, les últimes factures, despeses i cobraments, i les monedes que té. Les despeses incompletes es compten,
  no se sumen; amb una altra moneda, les despeses no s'apliquen i ho diu (`expensesApply`). És l'eina MCP
  `accountingDashboard`; l'assistent la troba amb «com anem», «resum de comptabilitat», «pendent de cobrar» o «saldo».
- Gràfics (OR-5a): biblioteca **Unovis** 1.8.1 (`@unovis/ts`, `@unovis/vue`, Apache-2.0) i tres components de dades:
  `ChartMonthlyBars` (barres per mes d'una a tres sèries i una línia opcional, com ingressos, despeses i resultat),
  `ChartHorizontalBars` (una barra per categoria o client, de més a menys) i `ChartCard` (títol, resum en una frase,
  llegenda amb text, el dibuix com a imatge amb nom i «Mostra la taula mensual» amb una taula de les mateixes xifres). Un mes
  sense dada no té barra ni punt i a la taula surt «—», mai 0. Colors del tema en clar i fosc, sense animació si la
  persona en demana menys, i sense desplaçament lateral a 375 px. La biblioteca només es carrega al navegador, en un
  fragment a part, a les pàgines que dibuixen un gràfic (l'Inici).
- **Inici de comptabilitat** (OR-5b): Comptabilitat › Inici resumeix una societat com la pàgina d'inici d'Akaunting.
  A dalt: societat (si n'hi ha més d'una), període (Aquest any · Aquest mes · Aquest trimestre · Trimestre passat ·
  Últims 12 mesos · Any passat · Interval de mesos), moneda (si n'hi ha més d'una) i **Facturat | Cobrat i pagat**, amb què vol
  dir cadascun en una frase; el criteri, el període i la societat es recorden en aquest navegador i van a l'adreça (un
  enllaç obre la mateixa vista, encara que qui l'obre en recordi una altra). A sota: ingressos, despeses (amb
  l'amortització i el que s'ha convertit en actius) i resultat (amb signe i «Resultat positiu» o «Resultat negatiu»; a
  caixa, la «Variació de caixa»; en una altra moneda, «Ingressos en USD» i el resultat no disponible), el que queda
  **per cobrar** i **per pagar** avui (no vençut, vençut i, plegat, per antiguitat), el flux de caixa i els ingressos i
  despeses per mes (amb el resultat mensual a sota i una frase amb els valors del mes triat), les despeses per categoria
  conciliades amb el total, els ingressos per client, el saldo de cada compte i l'activitat recent (factures, despeses
  i cobraments, sigui quin sigui el període). Cada xifra porta a la llista que
  l'explica, ja filtrada. El que no se suma (despeses en una altra moneda, despeses sense canvi, amortització
  desconeguda, cobraments sense compte) es diu amb paraules i un enllaç; una càrrega fallida ho diu amb «Torna-ho a
  provar» (mai zeros) i una societat sense res encara ensenya els primers passos. «Nova factura» i «Nova despesa» hi són
  a mà.
- Agents i assistent (OR-7): un agent amb la marca de comptabilitat fa tota la tresoreria per MCP (grup `Accounting`):
  llegeix l'inici pels dos criteris, els comptes amb el saldo, els moviments d'un compte (també l'exportació, sempre en
  JSON) i els registres de vendes, i anota transferències i ajustos directament (sense proposta; un reintent amb la
  mateixa `Idempotency-Key` n'anota un). Crear i editar comptes continua sent d'un administrador en persona
  (`agent_not_allowed`). Les instruccions del servidor MCP presenten l'inici i la tresoreria en una frase. L'assistent
  troba les eines amb «transferència», «traspàs», «passa … del banc a la targeta», «comissió del banc», «ajust»,
  «moviments», «caixa», «targeta» i «tresoreria», i deixa pendent esborrar un moviment fins que la persona ho confirma.
- Proves d'accessibilitat i teclat de l'Inici i la tresoreria (OR-8): `e2e/accounting-treasury.spec.ts` (escriptori i
  375 px) recorre el menú de Comptabilitat, els controls de l'Inici comparant cada xifra amb l'API, les taules dels
  gràfics, les llistes que obre una xifra, la transferència, l'ajust i l'exportació d'un compte, Configuració › Comptes i
  els registres de Vendes, només amb el teclat; la matriu d'axe hi suma 13 vistes (Inici a meritació, caixa, USD, amb les
  taules obertes, buit i amb error; la fitxa d'un compte i els seus diàlegs; el formulari de comptes; «Exporta» de
  Vendes; les llistes filtrades), sense cap violació ni desplaçament lateral. Cada execució de Playwright comprova que el
  build del navegador no porta codi de mapes ni de disposició de grafs (`elkjs`, MapLibre, Leaflet).

### Changed

- Comptabilitat és un grup del menú amb quatre entrades: Inici (`/accounting`, el resum de l'OR-5b),
  Vendes (`/accounting/sales`: factures, pressupostos i catàleg), Despeses (`/accounting/expenses`: despeses,
  proveïdors, recurrents i actius) i Configuració (`/accounting/settings`). Cada entrada queda marcada també a les
  fitxes que en depenen. Els enllaços antics `/accounting?tab=…` (també amb `clientId`) porten a la pàgina nova; les
  tornades de les fitxes, la targeta del client, la paleta d'ordres i els avisos de despeses recurrents apunten a les
  adreces noves (OR-1).
- Vendes › Factures i Despeses › Despeses accepten els seus filtres per l'adreça (`paymentStatus`, `status`,
  `legalEntityId`, `from`, `to`, `payment`, `incomplete`, `categoryId`…, com ja feia `clientId`): els aplica amb la
  resta buits, obre «Filtres» i els treu de l'adreça. Factures té dos filtres nous: «Pendents (també les vençudes)» i
  «Emeses i anul·lades»; `new=1` obre «Nova factura» (OR-5b).
- Les exportacions CSV ja no posen un apòstrof davant d'un número negatiu (`-209.00`): només un text que comença per
  `=`, `+`, `-` o `@` i que no és un número es neutralitza (OR-6).
- La moneda d'un compte ja no es pot canviar quan hi ha passat algun cobrament, despesa pagada, transferència o ajust
  (`409 currency_in_use`, OR-4).
- La cerca d'eines de l'assistent ignora paraules buides («del», «les», «com», «aquest»…): «del» ja no puntua com a
  «delete» (OR-4).
- Contractes de tresoreria i de l'inici més precisos per als models: què compta cada criteri (meritació: base de les
  factures i cost de les despeses per data del document; caixa: diners rebuts i pagats pel dia que es van moure, amb els
  ajustos), que un moviment anota i no mou diners i que els cobraments i les despeses pagades no s'hi tornen a anotar, i
  d'on surt l'`id` per esborrar un moviment. A l'assistent, «banc» ja és un compte bancari (el banc d'hores es troba amb
  «banc d'hores» o «bossa d'hores») (OR-7).
- Els comptes que ja existien passen a ser bancs amb saldo inicial 0 el dia que es van crear. Les factures i els
  pressupostos només accepten i ofereixen comptes de tipus banc (`400 invalid_bank_account`), i només un banc pot ser el
  compte per defecte; un banc sense IBAN és `400 validation_error` (OR-2).
- Inici de comptabilitat, revisió UI/UX (ronda 1): tres seccions («Resultat del període», «Situació avui», «Detall
  del període»); el resultat mana amb el signe i una paraula, i el vençut és una targeta pròpia. El control del criteri
  és «Calcula segons» i a caixa les xifres són «Entrades · Sortides · Saldo del període». Les categories i els clients
  són una llista (nom sencer, import i barra), amb una línia que concilia el total; els gràfics comencen amb una frase
  curta, tenen el 0 marcat i els mesos alineats al trimestre. Al mòbil els controls es pleguen sota «Canvia» i els
  comptes són files. Les llistes que obre l'Inici diuen el seu abast («Factures vençudes · Exemple Serveis»).
- Inici de comptabilitat, rondes 2 i 3: el criteri es diu «Facturat | Cobrat i pagat»; a caixa, «Variació de caixa»
  en lloc de «Saldo del període» i «Saldo net» («Saldo» només per als comptes). Una moneda sense despeses no dona cap
  resultat i, sense res al període, el detall és una línia. Cada gràfic té un mes triat («‹ ›») amb una frase dels seus
  valors i el resultat (o la variació) en un gràfic propi a sota. Les categories es concilien amb el total
  («Per categoria … + amortització … = despeses …»). Només s'atenua el que canvia mentre es carrega. Al mòbil, el compte
  és una llista amb «Import · Saldo» en una línia. Un enllaç a l'Inici diu sempre la societat, el període i el criteri,
  i obre la mateixa vista en qualsevol navegador.
- Inici de comptabilitat, ronda 4: els comptes són files planes (tres, els que estan en negatiu i «Mostra els N
  comptes»), i una societat amb comptes amb saldo ja no queda als primers passos. El resultat diu que no és el saldo
  dels comptes; el control es diu «Criteri de càlcul». Al mòbil, el flux de caixa té «Entrades i sortides | Variació
  neta». El gràfic del resultat té marques regulars i el mes triat es veu a les barres; un interval de més de 12 mesos
  es dibuixa 12 en 12 («‹ Gràfic: … ›»). Les files de categories i clients són enllaços sencers, l'activitat recent diu
  «Total» i «Pendent», i mentre es carrega es diu «Dades anteriors: …» i «Carregant el trimestre passat…».
- Inici de comptabilitat, ronda 5: els primers passos i l'activitat del període els decideix el servidor pels registres
  (`firstSteps`, `hasActivity`), no pels imports. El resultat ja no porta insígnia i, a sota, diu el vençut d'avui amb
  enllaços. Els comptes surten amb el per defecte primer, els negatius i els de saldo més gran. Al mòbil, ingressos i
  despeses en una fila i «Com es calcula?». A caixa, «Pagaments per categoria» i «Cobraments per client». La frase dels
  gràfics no tria mesos sense moviment i diu els empats; l'eix mai posa inicials. Esborrar un moviment és un botó amb
  vora i nom propi, i una llista oberta des de l'Inici té per títol el que mostra.
- Inici de comptabilitat, ronda 6: un resultat que deixa fora amortització o despeses sense canvi és «Resultat
  provisional» i diu, sota l'import, que pot disminuir i on revisar-ho. El mes triat sempre té etiqueta a l'eix. L'avís
  de cobraments sense compte diu la moneda (`unassigned.currencies`). Les llistes obertes des de l'Inici diuen el
  període amb l'any, i esborrar una transferència nomena els dos comptes i diu que canvien els dos saldos.
- Registrar un moviment de tresoreria mentre s'edita el compte ja no pot fer un deadlock: la societat es bloqueja abans
  que els comptes.
- `GET /accounting/dashboard` afegeix `hasActivity` i `figures.recordedExpenses` (camps nous, compatibles): la UI ja no
  decideix sola si una societat és buida ni suma res per conciliar les categories. També `latest.invoices[].pending`
  (el que queda per cobrar de cada factura, com a la llista), `firstSteps` (la societat no ha registrat mai res) i, a
  cada mes, `accrualCount` i `cashCount` (quants registres té); `hasActivity` ara es compta per registres.
- A 375 px, la fitxa d'un compte i l'Inici amb «Mostra la taula mensual» obert ja no es desplacen de costat: la taula es
  desplaça dins la seva regió. Els botons d'esborrar un moviment diuen quin moviment esborren (OR-8).
