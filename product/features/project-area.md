# Canviar l'àrea d'un projecte

## Version

**v0.16.0** (CONFIRMAT pel propietari, 2026-11-20): és el punt 5 del backlog. L'API ja movia projectes, però sense
avisar, sense auditar i sense cap regla per al que deixa de ser visible.

## Plan

- Mapa: [project-area](../plans/project-area/map.md) · Forge: tiquets locals
- Spec: [specs/project-area.md](../specs/project-area.md) · Recerca: [01](../plans/project-area/assets/01-moure-projectes-entre-espais-en-eines-comparables.md)

## Description

- **«Mou a una altra àrea…»** a la pestanya «Edita» del projecte: tries l'àrea i un diàleg, calculat pel servidor, diu
  abans de confirmar qui el deixarà de veure, qui el veurà de nou, què es netejarà i si res ho impedeix.
- **Res a mitges:** les tasques obertes de qui perd l'accés es desassignen, els seus blocs futurs s'esborren i les seves
  regles es pausen; les hores es queden. Un temporitzador en marxa, o el portal obert i les hores d'altres cap a l'àrea
  personal, ho impedeixen.
- **Igual per API i agents:** la mateixa vista prèvia i la mateixa ordre; els agents ho proposen i una persona ho aprova.

## Value

Moure un projecte deixa de ser un canvi silenciós que pot amagar feina d'altres persones: es veu què passarà, queda
registrat, i qui perd l'accés no es queda amb tasques que ja no pot obrir.

## Primary User Stories

1. Com a membre de dues àrees, moc «Web Acme» de «Disseny» a «Desenvolupament» i, abans de confirmar, veig que la Bo el
   deixarà de veure i que 3 tasques seves quedaran sense assignar.
2. Com a persona, passo un projecte meu de prova a la meva àrea personal; si té hores d'altres o el portal obert, el
   diàleg em diu què he de fer abans.
3. Com a persona, trec un projecte de la meva àrea personal cap a una àrea d'empresa i el diàleg em diu que ara el veurà
   tot l'equip.
4. Com a agent, demano la vista prèvia d'un canvi d'àrea i el proposo; una persona l'aprova.
5. Com a la Bo, rebo un avís que «Web Acme» ha canviat d'àrea i que ja no hi tinc accés.

## Requirements

- R1 Pot moure qui veu el projecte i és membre de l'àrea de destí (o el destí és visible per a tot l'equip); admin
  inclosa, sense excepcions; mai a una àrea arxivada ([02](../plans/project-area/decisions/02-qui-pot-canviar-l-area-i-cap-a-on.md)).
- R2 Àrea personal: només la pròpia, en tots dos sentits ([02](../plans/project-area/decisions/02-qui-pot-canviar-l-area-i-cap-a-on.md)).
- R3 Bloquegen: un temporitzador en marxa de qui perd l'accés; cap a l'àrea personal, el portal obert o hores d'altres
  persones ([03](../plans/project-area/decisions/03-que-passa-amb-el-que-deixa-de-ser-visible.md)).
- R4 Es netegen: tasques obertes de qui perd l'accés (desassignades), els seus blocs futurs (esborrats), les seves regles
  (pausades), participants cap a personal, vincles amb objectius d'empresa; es queden les hores i el client
  ([03](../plans/project-area/decisions/03-que-passa-amb-el-que-deixa-de-ser-visible.md)).
- R5 Avís a qui perd tasques assignades, sense dir l'àrea de destí; tot el canvi a l'auditoria
  ([03](../plans/project-area/decisions/03-que-passa-amb-el-que-deixa-de-ser-visible.md)).
- R6 Vista prèvia del servidor (`preview`) i diàleg «Mou el projecte», desactivat amb el motiu si res ho impedeix
  ([04](../plans/project-area/decisions/04-el-dialeg-i-l-avis.md)).
- R7 Per API i MCP: ruta pròpia amb `preview`, `version` i `Idempotency-Key`; els agents ho proposen (aprovació); el
  `PATCH` amb `areaId` segueix les mateixes regles.
- R8 Compleix A19: el diàleg i el recorregut, també només amb el teclat.

## Constraints

- Permisos al servidor. L'àrea personal invisible per a tothom excepte el seu propietari: la vista prèvia no diu mai
  res d'una àrea que qui mira no veu.
- Revocar accés no esborra historial: les hores no es toquen mai.
- Cap dependència nova.

## Dependencies

- Àrees i participants (v0.1–v0.5), propostes amb aprovació (v0.7.0), automatitzacions (v0.9.0), objectius (v0.11.0).
