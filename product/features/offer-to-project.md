# De l'oferta al projecte: plantilles de servei

## Version

**v0.37.0** (CONFIRMAT pel propietari, 2026-12-11), després del retoc del menú lateral (v0.36.5, publicada). El
redisseny visual de Projectes, Tasques, Avui, economia del projecte i Clients va a la v0.38.0 (`visual-redesign`).

## Plan

- Mapa: [plans/offer-to-project/map.md](../plans/offer-to-project/map.md) (decisions 01–09 tancades, 2026-12-11; la 09
  es va publicar a la v0.36.5). Forge: tiquets locals.
- Prototip triat: [08-prototip-r2-claude.html](../plans/offer-to-project/assets/08-prototip-r2-claude.html).
- Spec: [specs/offer-to-project.md](../specs/offer-to-project.md).

## Description

Una **plantilla de servei** (les plantilles de projecte de la v0.23.0, ampliades) descriu com es fa un servei: fases,
tasques encadenades «després de» una altra amb un marge (fix, rang o obert), tasques en paral·lel, un pla de cobrament
en percentatges amb el seu moment i, per a qui porta la comptabilitat, les línies del pressupost. L'**oferta** (el
projecte plantejat, rebatejat a la UI) tria el servei; en guanyar-la es demana la data d'arrencada i **«Prepara el
projecte»** deixa retocar dates, marges, tasques i persones abans de crear-ho tot d'un cop. El projecte queda lligat a
l'oferta, al pressupost i al client, les tasques mantenen les dependències («Reprograma les N següents», mai sol) i una
fase acabada deixa el seu cobrament «a punt per facturar».

## Value

Cada formació, web o auditoria es planteja, es ven i s'arrenca igual, sense oblidar cap pas ni cap cobrament, i una
persona nova pot muntar un projecte complet seguint el servei. L'equip sap què ve després de cada tasca i quin cobrament
s'espera, i comptabilitat sap quan pot facturar sense haver-ho de preguntar.

## Primary User Stories

1. Com a responsable comercial, creo una oferta per a un client triant el servei «Formació» en una targeta que ja
   n'ensenya les fases i els cobraments.
2. Quan el client diu que sí, marco l'oferta guanyada, confirmo la data d'arrencada i, a «Prepara el projecte», moc
   l'«Elaboració del temari» una setmana; les tasques següents es recalculen i en creo el projecte d'un cop.
3. Com a responsable del projecte, quan la «Validació de l'índex» s'endarrereix, veig «Reprograma les 3 següents», en
   miro la vista prèvia i l'aplico.
4. Com a persona de comptabilitat, rebo un avís quan s'acaba la fase «Impartició»: el segon cobrament del 50 % és «a punt
   per facturar» i en faig l'esborrany de factura des del projecte.
5. Com a agent, creo l'oferta, en demano la vista prèvia de «Prepara el projecte» (`preview: true`) i la proposo;
   reprogramo amb `preview` abans d'executar.

## Requirements

- R1 Plantilles de servei: fases amb to, tasques «després de» amb `lagMinDays`/`lagMaxDays` (nul = obert), marca «en
  paral·lel», pla de cobrament en % (en guanyar · en acabar la fase · en acabar el projecte · una data), espera d'un
  cobrament per tasca i línies de pressupost (marca de comptabilitat). Una plantilla de la v0.23.0 funciona igual.
- R2 Oferta = projecte plantejat amb una plantilla triada; «Oferta» a tota la UI (l'API continua sent
  `planned-projects`); filtre per servei; «Crea el pressupost» surt omplert amb les línies i el pla.
- R3 Guanyar demana la data d'arrencada (si hi ha servei); «Prepara el projecte» (ara o més tard) amb dates calculades,
  marges, tasques, rols, tot o res; actiu amb data d'inici; la casella d'acceptar el pressupost surt desmarcada.
- R4 Dependències reals al projecte (final → inici, un predecessor, sense cicles), «Reprograma les N següents» amb vista
  prèvia; marge obert = «per programar».
- R5 Cobraments: espera que avisa i no bloqueja (treure-la queda auditat); fase acabada → «a punt per facturar» + avís a
  comptabilitat; res es factura sol; sense marca, percentatges i moments.
- R6 Bloc «Origen» al projecte (oferta, client, servei; pressupostos amb la marca de comptabilitat).
- R7 Tasques en paral·lel no surten com a conflicte a Avui (les sessions reals continuen sense solapaments).
- R8 Tot per API, MCP i assistent (`preview` a preparar i a reprogramar; imports i comptabilitat per proposta;
  destructives amb confirmació); plantilla d'exemple «Formació» que l'operador afegeix quan vol.

## Constraints

- Permisos al servidor; la marca de comptabilitat és una paret (els membres del projecte no veuen imports, pressupostos
  ni factures); imports amb permís financer; desconegut ≠ zero; diners exactes.
- Mai es mou cap data sola: reprogramar sempre és una ordre explícita. Mai es factura sol.
- Canviar una plantilla no toca els projectes creats; aplicar-la a un projecte existent continua fora.
- Accessible: tot amb teclat, sense arrossegar, 390 px, estats mai només per color.
- Sense dependències noves. Res al portal.

## Dependencies

- Plantilles de projecte (v0.23.0), pipeline i projectes plantejats (v0.10.0), pressupostos i pla de facturació
  (v0.26.0), dies laborables (v0.19.0), Avui (v0.31.0), avisos i push (v0.25.0).
