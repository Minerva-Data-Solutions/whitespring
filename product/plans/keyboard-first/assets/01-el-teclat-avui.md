# El teclat a Whitespring avui (2026-12-07)

Inventari del codi a `main` (`cda7cfc`). Camins relatius a l'arrel del repositori.

## Dreceres globals

Un sol component, `app/components/KeyboardShortcuts.vue` (muntat a `app/layouts/default.vue`), escolta `keydown` a la
finestra:

- **⌘K / Ctrl+K** obre la paleta i **⌘J / Ctrl+J** l'assistent. Totes dues funcionen fins i tot escrivint i amb un
  diàleg obert.
- La resta no funcionen si hi ha un `<dialog>` obert (també el full de tasca), si s'està escrivint (`isTyping`:
  input, textarea, select, contentEditable) o si es prem ⌘, Ctrl o Alt:
  - **g + lletra** en 1,2 s: a Avui, o Objectius, p Projectes, t Tasques, l Planificació, h Temps, c Clients, s
    Configuració, e Economia (amb `canViewFinance`).
  - **/** obre la paleta, només si no es prem Maj.
  - **l** obre la paleta per triar una tasca i planificar-la.
  - **c** obre la paleta per crear una tasca.
  - **t** atura el temporitzador si n'hi ha un en marxa, sense confirmació; si no, obre la paleta per triar la tasca.
  - **← → w** canvien de setmana a Planificació i Temps.
  - **?** obre l'ajuda.
- No es detecta la plataforma: la capçalera sempre ensenya «⌘K», també a Windows.

## Paleta (⌘K)

- Fitxers: `app/components/CommandPalette.vue` i `app/composables/usePalette.ts`.
- Busca a `GET /api/v1/search` a partir de 2 lletres. Busca per subcadena, sense plegar accents: el títol de les
  tasques i el nom dels projectes i els clients, 8 per grup.
- Amb la cerca buida ensenya accions (temporitzador, planificar, nova tasca; nova despesa i nou actiu amb la marca de
  comptabilitat) i les pàgines.
- **No pot actuar sobre un resultat.** Triar una tasca porta a la pàgina del projecte amb el full obert: es perd la
  pàgina on eres. Els resultats no ensenyen l'estat, la persona ni el venciment.
- La cerca té ↑↓ (sense donar la volta), Enter i Esc. Esc tanca tota la paleta, també des d'un submode.
- El peu diu «? per veure totes les dreceres», però dins la paleta «?» no funciona.

## Per pàgina

- **Avui:** ⌘Z desfà l'últim moviment. A la línia del temps, sobre un bloc amb el focus: ← → el mouen 15 min, Maj+← →
  canvien la durada, Enter el mou. Les files de tasques són parades de Tab: no hi ha navegació per llista. Hi ha
  contradiccions: el botó «Nou bloc» diu `L` i el «Comença» d'Ara diu `t`, però les tecles fan una altra cosa.
- **Tasques (llista):** cap tecla. Cada fila són 5 o 6 parades de Tab (començar, títol, projecte, estat amb un
  `<select>` que desa a cada canvi, planificar, agent).
- **Tauler:** «Mou…» obre una llista de botons d'estat, però el focus no hi entra i no té fletxes. No hi ha navegació
  entre targetes.
- **Full de tasca** (`TaskSheet.vue`, `?task=<id>`): un diàleg modal. Ordre de Tab des del títol: títol, estat,
  prioritat, persona, estimació, venciment, fita, objectiu, descripció, «Afegeix temps fet». Cada camp desa en canviar,
  amb `version`. **Amb el full obert no funciona cap drecera global**: per començar el temporitzador cal tornar enrere
  amb Maj+Tab.
- **Projecte:** les pestanyes tenen fletxes, Inici i Fi. La llista de tasques del projecte és com la de Tasques.
- **Planificació:** té un cursor de franja amb fletxes, Maj per allargar i Enter per crear. Sobre un bloc: fletxes,
  `d` per copiar-lo, Supr per esborrar-lo i Enter per editar-lo. Va bé.
- **Llista ràpida:** Alt+↑↓ reordena; «Mou a…» és una llista de botons sense fletxes.

## Què es pot canviar d'una tasca (API)

`PATCH /tasks/{id}` amb `version` (409 `stale`). Camps:

- títol i descripció
- estat: `pending`, `ready`, `in_progress`, `blocked`, `in_review`, `done` o `cancelled`
- prioritat: `low`, `normal`, `high` o `urgent`
- persona, fita, pare, estimació, venciment i objectiu

El temporitzador fa servir `POST /timer/start|stop|switch` i planificar `POST /planned-blocks`.

**No existeix:** moure una tasca a un altre projecte, comentaris a les tasques, crear subtasques des de la UI (el camp
`parentId` hi és) i cap canvi en bloc.

## Buits per a «trobar → obrir → canviar»

- **Trobar i obrir.** ⌘K, 2 lletres i esperar; obrir et treu de la pàgina on eres. Els resultats no diuen en quin
  estat és la tasca.
- **Canviar estat, persona o venciment.** No hi ha drecera: cal Tab fins al camp (2, 4 o 6 parades) i un `<select>`
  natiu. No hi ha «assigna-me-la» ni «venç demà».
- **Temporitzador i planificar** no funcionen amb el full obert.
- **Llistes.** No hi ha fila activa, ni selecció, ni accions en bloc.
- **Tasca següent.** Dins el full no es pot passar a la tasca següent.
- **Dreceres sense provar.** Cap e2e prova `g x`, `c`, `/`, `w` ni actuar des de la paleta.

## Paranys de teclat que ja hi ha

- **/** en un teclat espanyol o català és Maj+7, i el codi demana que no es premi Maj: no funciona mai.
- **Bloq Maj:** les lletres es comparen amb `e.key` sense passar-les a minúscula, així que amb Bloq Maj activat no
  funciona cap drecera d'una lletra.
- **⌘K a l'editor de descripcions** vol dir «enllaç», i probablement obre la paleta alhora (no s'ha comprovat).
- **L'ajuda («?»)** no llista `g o`, ⌘Z d'Avui, les tecles de la línia del temps ni Alt+↑↓, i no separa Mac i
  Windows.

## Plans relacionats

L'app de Mac (v0.32.0, [desktop-app](../../desktop-app/map.md)) té una sola drecera global del sistema, ⌃⌥Espai, per
apuntar a la llista ràpida. No diu res de la web.
