# L'arbre de la feina — spec

## Version & scope

**v0.42.0** · brief [features/work-tree.md](../features/work-tree.md).

**Dins:** R1–R7 del brief: servei, ruta, camp `tree` a `GET /today`, preferència, arbre a «Ara» i opció a
Configuració › Temps. **Fora:** app de Mac.

**v0.44.0:** R8 i R9: espècies, arbres a Equip, bosc i dibuix nou.

## Decisions locked

Del propietari (xat, 2026-12-16), CONFIRMAT: creix amb el total d'hores a l'empresa; 10 nivells a 0 · 5 · 25 · 75 ·
200 · 500 · 1.000 · 2.000 · 4.000 · 8.000 h; 3D i es pot girar; el model simplificat del prototip v3. Detall a la
[decisió 01](../plans/work-tree/decisions/01-concepte-nivells-i-aspecte.md).

Decisions de spec, INICIALS:

- **Servei:** `server/services/work-tree.ts` › `getWorkTree(actor, now)`. Suma `least(coalesce(ended_at, now), now) −
  started_at` de les sessions de la persona, unides a tasca → projecte → àrea, amb `work_areas.kind <> 'personal'`.
  Avui = el mateix, des de la mitjanit de la zona horària de la instal·lació. Les sessions posteriors a `now` no compten.
  `growingNow` = hi ha una sessió oberta que compta.
- **Nivells:** `shared/utils/work-tree.ts` › `treeLevel(totalMinutes)`, el mateix al servidor i a l'app. Cada nivell és
  un tram igual de creixement (`(i + fracció) / 9`); a 8.000 h o més, nivell 10 i creixement 1.
- **Llavor de forma:** `treeSeed(userId)` (FNV-1a): la mateixa persona sempre té el mateix arbre. No és secret.
- **Ruta:** `GET /api/v1/me/tree` (`myWorkTree`, etiqueta Access, `auth: 'any'`), resposta `WorkTree`. Agents d'empresa:
  `403 agent_not_allowed`; usuaris de client: `403 forbidden`. Com que és interna i JSON, també surt com a eina MCP.
- **`GET /today`** porta `tree` (el mateix objecte), o `null` per als agents.
- **Preferència:** `user.show_work_tree boolean not null default true` (migració `0061_work_tree`), a `Me`
  (`showWorkTree`) i a `PATCH /me/preferences`. Amagar-lo no canvia el que respon l'API.
- **Dibuix (v0.44.0):** `app/utils/work-tree/`, tot pur menys les dues últimes peces. `species.ts` fa el pla de tota la
  vida d'un arbre (espècie + llavor); `crown.ts` descriu la copa com una distància (volums que es fonen) i la converteix
  en triangles; `scene.ts` ajunta terra, fusta, copa, flors i fulles en una sola malla amb la llum ja calculada a cada
  vèrtex; `gl.ts` la pinta d'una sola vegada; `pictures.ts` fa les imatges quietes (Equip, bosc, espècies) amb un sol
  llenç WebGL amagat, una per fotograma. `TodayTree.client.vue` es carrega a part
  (`LazyTodayTree`) i espera un `nextTick` a `onMounted` (el `<canvas>` d'un component `.client` hi és un tic després).
- **En directe:** l'app suma als minuts del servidor els minuts sencers des de `serverNow` mentre `growingNow`, i
  redibuixa només quan canvia un minut, la mida o el tema.
- **Colors:** clars o foscos segons la lluminositat real del fons de la targeta (també temes propis). L'arbre fa servir
  colors d'il·lustració fixos; el text i la barra de nivell, els del tema.
- **Interacció:** arrossegar en horitzontal el gira (amb una mica d'inèrcia); amb el ratolí, en vertical l'inclina.
  `touch-action: pan-y` deixa desplaçar la pàgina. Teclat: fletxes i Inici; doble clic recentra. Sense «reduir el
  moviment», la càmera s'acosta suaument quan l'arbre creix; amb, salta.
- **Accessibilitat:** el `<canvas>` és `role="img"` amb un `aria-label` que diu el nivell, les hores i com girar-lo; el
  text visible ho repeteix. «Nou nivell» és un `role="status"`.
- **Sense WebGL:** el text i la barra es veuen igual; el llenç queda buit.
- **Context perdut:** si Safari el llença, es torna a crear quan el retorna.

Espècies i equip (v0.44.0), CONFIRMAT i INICIAL a la [decisió 02](../plans/work-tree/decisions/02-especies-i-arbres-de-l-equip.md):

- **Espècie:** `user.tree_species` (`oak` per defecte, `bonsai`, `fir`, `pine`, `cherry`; check a la BD), `species` a
  `WorkTree` i `treeSpecies` a `Me` i a `PATCH /me/preferences`.
- **Què veu l'equip:** `SharedTree` = `{ species, level, seed }`. Ni minuts, ni creixement, ni avui. El dibuix fa servir
  `levelGrowth(level)`, el punt mig del nivell.
- **Mostrar-lo:** `user.share_work_tree` (per defecte `true`), `shareWorkTree` a `Me` i a `PATCH /me/preferences`.
- **Rutes:** `GET /api/v1/team/trees` (`listTeamTrees`, etiqueta Access, `auth: 'any'`): les persones actives que el
  mostren, de més a menys hores. `GET /tasks/team` porta `tree` a cada fila (null si l'amaga, per a un agent, per a
  «Sense responsable» i quan qui pregunta és un agent d'empresa). Agents d'empresa: `403 agent_not_allowed`; clients: `403 forbidden`.
- **Mateixa escala:** al bosc tots es miren des de la distància d'un arbre adult de la seva espècie, de manera que un de
  jove es veu petit i cap espècie sembla més vella que una altra; a la llista, a mig camí, perquè un brot es distingeixi.

## Verification

`tests/work-tree.test.ts` (servei, permisos, preferència, `GET /today`), `tests/work-tree-scene.test.ts` (el dibuix
només creix, és estable per persona, una fulla per 15 minuts, flors i fruits als seus nivells, a les cinc espècies),
`tests/initials.test.ts`, `e2e/work-tree.spec.ts` (espècie amb el teclat, amagar-lo, Equip i bosc) i
`tests/contracts.test.ts` (forma de la resposta). Captures a la instal·lació de desenvolupament: tema clar i fosc,
mòbil, girat.
