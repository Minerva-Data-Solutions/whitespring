## Question

Amb la forma general ja decidida ([actius, amortitzacions i nòmines](./12-actius-amortitzacions-i-nomines.md)) i la
[recerca d'Andorra i Espanya](./17-actius-i-amortitzacions-a-andorra-i-espanya.md), quin és el detall de la fase
d'actius i amortitzacions que l'spec necessita: versió, origen i cost d'un actiu, relació amb les despeses, categories,
quadre, canvis, baixa, actius anteriors, exportacions, agents i UI?

## Done means

Cada pregunta de la llista té resposta del propietari o una proposta marcada INICIAL, i l'spec `accounting-assets` es
pot escriure sense tornar a obrir cap pregunta de producte.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (xat, 2026-12-03)

## Blocked by

- [Actius i amortitzacions a Andorra i Espanya](./17-actius-i-amortitzacions-a-andorra-i-espanya.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Preguntes (2026-12-03, cada una amb la proposta)

1. Versió → **v0.28.0 `accounting-assets`**, només actius i amortitzacions, abans de la tresoreria; les nòmines i les
   tarifes de cost queden per a una fase posterior; la salut dels projectes passa a v0.29.0.
2. Origen → des d'una despesa («Converteix en actiu») i també a mà (actius sense despesa a Whitespring).
3. Una despesa, diversos actius → sí (una factura amb tres portàtils fa tres actius); la suma dels costos no pot passar
   del cost de la despesa (`409`).
4. Cost → proposat pel servidor: base + impost no deduïble a la moneda de la societat (com el cost directe); editable
   per sumar-hi despeses accessòries (transport, instal·lació). Una despesa sense tipus de canvi no es pot convertir.
5. Despesa convertida → continua al llibre de rebudes tal com és; al resum per categoria surt apart com a «Inversions»
   i no suma al cost del període; hi suma l'amortització del període.
6. Projectes → una despesa imputada a un projecte no es pot convertir en actiu, ni una de convertida s'imputa (`409`).
7. Categories d'actiu → taula pròpia compartida per les societats: nom, material o intangible, vida per defecte en
   mesos i anys mínim i màxim opcionals. Joc inicial editable sense rangs: Equips informàtics (4 anys), Programari (5),
   Mobiliari (6), Instal·lacions (8), Vehicles (6), Altres (5).
8. Fora del rang de la categoria → avís, no error.
9. Dates → data d'adquisició i data de posada en funcionament (inici de l'amortització), per defecte la de la despesa.
10. Prorrata → quadre mensual; el primer i l'últim mes, per dies. Ajust per societat «mes sencer» per a qui ho prefereixi.
11. Arrodoniment → cèntims; l'últim mes absorbeix la diferència perquè el total sigui exactament cost − residual.
12. Valor residual → 0 per defecte, editable.
13. Mètode → només lineal. Per accelerar, una vida més curta. Sense lliure amortització automàtica: un llindar opcional
    per societat a partir del qual l'app suggereix convertir una despesa en actiu (buit per defecte).
14. Canvis de vida útil o de valor residual → revisió cap endavant amb data d'efecte i motiu, auditada; el que ja s'ha
    amortitzat no canvia.
15. Període tancat → el mateix `expenses_closed_until` de la societat impedeix tot canvi que toqui mesos tancats
    (cost, dates, revisions o baixes amb efecte anterior) (`409 period_closed`).
16. Quadre → calculat pel servidor a partir de l'actiu i les seves revisions, mai desat; sempre el mateix resultat.
17. Baixa → data, tipus (venda, rebuig, pèrdua, donació), import obtingut opcional i factura emesa opcional; el servidor
    en calcula el resultat (import − valor net) i amortitza fins a la data. Desfer una baixa fora del període tancat.
    Arxivar un actiu entrat per error és una altra cosa (no surt enlloc).
18. Actius anteriors a Whitespring → alta amb l'amortització acumulada a una data de tall.
19. Fitxa → número d'inventari automàtic per societat (sèrie `asset`, `A-{N:4}`), persona assignada opcional (un
    usuari), número de sèrie, ubicació, notes i fitxers propis (garantia); els justificants són els de la despesa.
20. Regularització de l'IVA/IGI → no es calcula; marca «bé d'inversió» i data de fi del període, per al gestor.
21. Exportacions → registre d'actius per any (cost, amortització de l'any, acumulada, valor net, baixes) i quadre
    mensual, en CSV i JSON, també com a eines MCP.
22. Agents → tot directe (no mou diners): crear, convertir, revisar la vida útil i donar de baixa; la baixa i arxivar
    demanen confirmació a l'assistent. Sense «per revisar».
23. Avisos → cap de nou ni push; a la llista, l'estat «amortitzat del tot».
24. UI → Comptabilitat › Actius (llista amb valor net, filtres per categoria, estat i persona), fitxa amb el quadre,
    «Converteix en actiu» a la fitxa de la despesa; Configuració › Categories d'actiu i el llindar; mòbil i teclat (A19).

## Answer

El propietari accepta totes les propostes (xat, 2026-12-03, «Totes bé»): les 24 preguntes de dalt queden
**CONFIRMADES** tal com estan escrites.

Conseqüències que l'spec concreta (INICIAL):
- La fase 4 del mapa es parteix: `accounting-assets` (v0.28.0) ara; nòmines i tarifes de cost en una fase posterior,
  amb el brief [actius i nòmines](../../../features/accounting-assets-payroll.md) reduït a les nòmines.
- «Inversions» al resum vol dir el cost de les despeses convertides; l'«Amortització del període» és la suma de les
  quotes mensuals dels actius de la societat dins el període.
- Els vuit anys inicials de les categories són genèrics i caben dins els rangs d'Andorra i d'Espanya de l'asset 17; el
  gestor els ajusta (punts 1–3 de l'asset).
