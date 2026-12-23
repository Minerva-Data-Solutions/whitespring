# L'arbre de la feina — brief

## Version

**v0.42.0**: funció nova i petita a Avui, amb una ruta de lectura nova (`GET /api/v1/me/tree`) i una preferència
personal (una columna nova a `user`).

**v0.44.0** (2026-12-23): cinc espècies per triar i els arbres de l'equip ([decisió 02](../plans/work-tree/decisions/02-especies-i-arbres-de-l-equip.md)).

## Plan

Camí ràpid de pathfinder: [mapa](../plans/work-tree/map.md), decisió
[01](../plans/work-tree/decisions/01-concepte-nivells-i-aspecte.md) i tres prototips.

## Description

A «Ara», sota les accions, hi ha un arbre en 3D que es pot girar arrossegant-lo. Creix amb totes les hores que la
persona ha registrat a l'empresa, en deu nivells, de la llavor (0 h) a l'arbre centenari (8.000 h). Cada dia treu una
fulla nova per cada 15 minuts de feina d'avui, i mentre corre el temporitzador la fulla nova va creixent. A sobre hi diu
el nivell i les hores; a sota, quant falta per al nivell següent.

## Value

La feina feta no es veu: les hores es queden en llistes. L'arbre en fa una cosa que creix i que és teva. Un arbre gran
vol dir molta feina a l'empresa; les fulles d'avui fan que es noti el dia, encara que l'arbre ja sigui gran. No castiga
res: aturar o interrompre una sessió no treu res.

## Primary User Stories

1. Obro Avui i veig el meu arbre, «Nivell 5 · Arbre jove · 312 h treballades a l'empresa», amb nou fulles verd llima de
   les 2 h 06 d'avui.
2. Engego el temporitzador: cada minut la fulla nova creix una mica, i cada 15 minuts en surt una altra.
3. Arrossego l'arbre per veure'l pel darrere; amb el focus a sobre, les fletxes el giren i Inici el recentra.
4. Quan arribo a 500 h surt «Nou nivell: Arbre» i l'arbre treu flors.
5. Si no el vull, l'amago a Configuració › Temps.
6. Un assistent connectat amb el meu compte llegeix `GET /api/v1/me/tree` i em diu quant em falta per al nivell següent.

## Requirements

- R1. El servidor calcula el total, les hores d'avui, el nivell, on comença el següent i el creixement 0…1
  ([spec](../specs/work-tree.md)).
- R2. Compten les sessions de la persona fins ara (l'oberta fins ara), menys les de la seva àrea personal.
- R3. Només la persona (o un assistent que actua per ella); agents d'empresa i clients, 403.
- R4. Una fulla per cada 15 minuts d'avui; la més nova creix amb el temporitzador.
- R5. 3D, es pot girar amb el ratolí, el dit (en horitzontal; en vertical la pàgina es desplaça) i el teclat; amb
  «reduir el moviment» no hi ha inèrcia.
- R6. Es carrega a part, sense biblioteques, i només dibuixa quan alguna cosa canvia.
- R7. Es pot amagar per persona; per defecte es veu.
- R8 (v0.44.0). La persona tria l'espècie entre cinc; no canvia ni les hores ni el nivell.
- R9 (v0.44.0). A Tasques › Equip i al bosc, l'equip veu l'espècie i el nivell de qui el mostra; mai les hores, el
  creixement exacte ni les fulles d'avui. Cadascú el pot amagar a l'equip. Els agents i els clients no en veuen cap.

## Out of scope

Pujar una foto com a avatar, l'arbre a l'app de Mac, avisos per correu o push en
pujar de nivell.
