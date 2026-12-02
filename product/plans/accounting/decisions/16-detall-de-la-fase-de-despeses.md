## Question

Amb la forma general ja decidida ([despeses, proveïdors, subscripcions i avisos](./11-despeses-proveidors-subscripcions-i-avisos.md)),
quin és el detall de la fase 2 que l'spec necessita: versió, impostos i retencions d'una despesa, moneda estrangera,
justificants, enllaç amb projectes, recurrents, avisos, revisió dels agents i exportació per al gestor?

## Done means

Cada pregunta de la llista té resposta del propietari o una proposta marcada INICIAL, i l'spec
`accounting-expenses` es pot escriure sense tornar a obrir cap pregunta de producte.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (xat, 2026-12-02)

## Blocked by

- [Despeses rebudes a Espanya i Andorra](./15-despeses-rebudes-a-espanya-i-andorra.md) (només les preguntes d'impostos)

## Forge

- Gitea: TBD
- GitHub: TBD

## Preguntes (2026-12-02, cada una amb la proposta)

1. Versió → despeses v0.27.0; salut dels projectes passa a v0.28.0.
2. Impost suportat → 1..N línies d'impost per despesa (base, tipus, quota, règim); per defecte una.
3. Deduïble → tipus de justificant (completa, simplificada qualificada, simplificada, tiquet, cap); el servidor només
   dedueix l'impost amb completa o simplificada qualificada amb quota separada; si no, l'impost és cost.
4. % deduïble → per categoria (atencions 0 %, vehicle 50 %…), editable a cada despesa.
5. Inversió del subjecte passiu → règim propi; l'app calcula la quota amb l'impost de la societat.
6. Retencions rebudes → línia de retenció (IRPF professional, lloguer, IRNR) amb tipus configurables per societat; redueix
   l'import a pagar, no la despesa; res de presentar models.
7. Moneda estrangera → import i moneda originals + tipus de canvi i font + base en EUR, entrats a mà o per l'agent; import
   carregat en EUR opcional; sense consulta automàtica de canvis.
8. Proveïdors → taula pròpia, separada de clients; avís si el NIF ja existeix.
9. Duplicats → mateix proveïdor + número de document: 409 `duplicate_expense`; mateixa data i total sense número: avís.
10. Revisió → sense esborrany; les dels agents neixen «per revisar» i una persona les marca revisades.
11. Pagament → pendent o pagada (data, mètode, compte), venciment opcional; sense pagaments parcials.
12. Categories inicials → llista genèrica editable (vegeu el xat), plana, compartida per les societats.
13. Justificants → diversos fitxers per despesa amb origen (foto, escaneig, original electrònic); l'original es desa
    intacte amb hash; avís «sense justificant».
14. Pujada → UI amb càmera, enllaç `/u/` d'un sol ús ampliat a despeses i pujada directa per API amb token.
15. Projecte → cost directe = base en EUR + impost no deduïble; repercutible opcional; bloqueig del tancament del mes.
16. Esborrar → arxivar amb confirmació; treu també el cost directe.
17. Recurrents → «Despeses recurrents» (subscripcions, lloguer, assegurances), mensual/trimestral/anual/cada N mesos,
    import estimat, despesa «per confirmar» a cada renovació, avís 3 dies abans.
18. Avisos → `expense_recurring_due` i `expense_payable_overdue`, push per defecte, per a tothom amb la marca.
19. Exportació → llibre de rebudes (CSV i JSON) per societat i període, i retencions per trimestre; ZIP de justificants a
    la fase 3.
20. Factura electrònica B2B 2028 → res ara; la data de pagament ja hi és.
21. Atencions a clients → total anual de la categoria visible; el límit de l'1 % el calcula el gestor.
22. Període tancat → data de tancament per societat que bloqueja altes i edicions anteriors (409 `period_closed`); la
    mou un admin de comptabilitat.
23. UI → Comptabilitat › Despeses, Proveïdors, Recurrents; Configuració › Categories i retencions; alta ràpida al mòbil.
24. Assistent intern → registra despeses per text; sense foto.

## Answer

El propietari accepta totes les propostes (xat, 2026-12-02): les 24 preguntes de dalt queden **CONFIRMADES** tal com
estan escrites. Categories inicials (12): Lloguer, Subministraments, Telecomunicacions, Programari i subscripcions,
Material d'oficina, Equips informàtics, Serveis professionals, Assegurances, Comissions bancàries, Impostos i taxes,
Publicitat, Formació, Desplaçaments i vehicle, Dietes de viatge, Atencions a clients (0 % deduïble), Altres.

Conseqüències que l'spec concreta (INICIAL):
- «Base en EUR» vol dir a la moneda de la societat que rep la despesa (avui EUR a totes dues); el cost directe d'un
  projecte en una altra moneda respon `409 currency_mismatch`, com avui.
- Els tipus de retenció i el «període tancat» són configuració de cada societat; res d'un país al codi ni al seed.
- Els vuit punts del gestor de l'[asset 15](../assets/15-despeses-rebudes-a-espanya-i-andorra.md) no bloquegen la
  construcció: són configuració (tipus, categories, % deduïble).
