# Tot amb el teclat

## Version

**v0.33.0** (CONFIRMAT pel propietari, 2026-12-07), publicada el 2026-12-07. Després de l'app de Mac (v0.32.0).

## Plan

- Mapa: [keyboard-first](../plans/keyboard-first/map.md) · Forge: tiquets locals
- Spec: [specs/keyboard-first.md](../specs/keyboard-first.md) · Recerca:
  [01 el teclat avui](../plans/keyboard-first/assets/01-el-teclat-avui.md),
  [02 eines de teclat i regles](../plans/keyboard-first/assets/02-eines-de-teclat-i-regles.md)

## Description

- **Trobar, obrir i canviar una tasca sense ratolí:** ⌘K busca i, amb una tasca davant, en mostra les accions; una
  lletra obre un selector (estat, persona, venciment, prioritat, estimació) on s'escriu i Enter aplica.
- **Llistes que es recorren amb fletxes:** fila activa a Tasques, al projecte i a Avui; J/K per baixar i pujar, Enter
  per obrir, X per seleccionar i canviar-ne moltes alhora.
- **Sense por:** cada canvi es pot desfer amb un avís o ⌘Z; `?` ensenya totes les dreceres; qui no vol dreceres d'una
  tecla les apaga.
- **Les mateixes accions per API:** una ruta nova de canvis en bloc perquè els agents facin el mateix que la selecció.

## Value

Canviar l'estat, la persona o el venciment d'una tasca passa de quatre o cinc clics a dues tecles, i revisar una llista
de tasques es fa sense deixar el teclat. Per a qui treballa tot el dia a Whitespring, és el canvi que més temps estalvia.

## Primary User Stories

1. Com a la Bo, premo ⌘K, escric «fitxa», → sobre «Maquetar la fitxa», «Estat», «Fet», Enter: feta sense obrir-la.
2. Com a la Mia, a Tasques baixo amb J, premo `S`, escric «rev», Enter: «En revisió». Premo `D`, escric «divendres»,
   Enter.
3. Com a la Bo, marco quatre tasques amb X, premo `A` i les assigno a la Mia d'un cop; me n'adono que una no era, ⌘Z.
4. Com a la Mia, obro una tasca amb Enter, hi començo el temporitzador amb `T` i passo a la següent amb J sense tancar
   el full.
5. Com a agent, canvio l'estat de deu tasques amb una crida i sé quines han xocat amb un canvi d'una persona.
6. Com a persona que fa servir un lector de pantalla, apago les dreceres d'una tecla i tot continua funcionant amb ⌘K i
   les fletxes.

## Requirements

- R1 **Tasca actual i lletres:** el full obert o la fila activa; `S` estat, `A` persona, `I` assignar-me-la, `D`
  venciment, `P` prioritat, `E` estimació, `T` temporitzador, `L` planificar, `Enter` obrir; sense números
  ([03](../plans/keyboard-first/decisions/03-el-model-de-teclat.md)).
- R2 **Selectors amb filtre** comuns per a totes les lletres: escriure filtra, ↑↓ mou, Enter aplica, Esc tanca.
- R3 **Fila activa** a Tasques, al projecte, a Avui i al tauler; una parada de Tab; J/K i fletxes
  ([04](../plans/keyboard-first/decisions/04-llistes-seleccio-i-accions-en-bloc.md)).
- R4 **Selecció i bloc:** X, Maj+↑↓, ⌘A, Esc; estat, persona, assignar-me-les, venciment i prioritat sobre totes.
- R5 **Full de tasca:** lletres fora dels camps, J/K per a la següent i l'anterior de la llista d'origen.
- R6 **⌘K actua:** accions de la tasca actual a dalt; cerca sense accents amb estat, persona i venciment; «Les meves
  obertes» i «Recents» amb el camp buit; → o Tab sobre un resultat en mostra les accions; obrir no navega
  ([05](../plans/keyboard-first/decisions/05-cerca-obrir-i-crear.md)).
- R7 **Crear:** `c` crea i obre el full.
- R8 **Desfer i errors:** avís amb «Desfés» i ⌘Z; cap diàleg; `409` rellegeix i ho diu; el bloc diu quines han xocat
  ([06](../plans/keyboard-first/decisions/06-desfer-confirmar-i-errors.md)).
- R9 **Accessibilitat i teclats:** preferència «Dreceres d'una tecla»; Bloq Maj, `/` amb Maj, ⌘/Ctrl segons el sistema,
  res amb ⌥; `?` amb totes les dreceres i cerca; `aria-keyshortcuts`
  ([07](../plans/keyboard-first/decisions/07-accessibilitat-teclats-i-ajuda.md)).
- R10 **API:** ruta de canvis en bloc amb `version` per tasca, resultat per tasca i `Idempotency-Key`; eina MCP
  ([08](../plans/keyboard-first/decisions/08-api-abast-i-versio.md)).

## Constraints

- **La UI és un client més:** cada tecla crida una ruta de `/api/v1` que ja existeix o la nova de bloc; cap regla al
  navegador.
- **Res desat al dispositiu:** «Recents» la calcula el servidor; la preferència viu a la base de dades.
- **No trencar el que ja hi ha:** ⌘K, ⌘J, «g + lletra», `c`, `t`, `l`, el cursor de Planificació i les fletxes d'Avui
  continuen igual.
- **Accessible:** WCAG 2.2 AA; focus visible; cap estat només per color; el lector de pantalla anuncia el canvi i
  l'avís.

## Dependencies

- Full de tasca (`TaskSheet.vue`, `?task=`), paleta (`CommandPalette.vue`), dreceres (`KeyboardShortcuts.vue`), avisos
  (`ToastStack.vue`) i la pila de desfer d'Avui (`useUndoStack`).
- Rutes de tasques (`PATCH /tasks/{id}`, `GET /tasks`), temporitzador, blocs i `GET /search`.

## Out of scope (FUTUR, al backlog)

Moure una tasca a un altre projecte, comentaris de tasca, la UI de subtasques, la sintaxi en línia en crear
(`@persona`, dates) i les dreceres personalitzables. Dreceres globals del sistema: són de l'app de Mac.
