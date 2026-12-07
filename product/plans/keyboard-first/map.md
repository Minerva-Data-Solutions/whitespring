# Tot amb el teclat

## Destination

Un brief i una spec slim de **`keyboard-first`**, sense decisions obertes. L'objectiu és que una persona trobi una
tasca, l'obri, li canviï l'estat, la persona, el venciment o la prioritat, hi comenci el temporitzador o la planifiqui,
i passi a la següent, tot sense ratolí i més de pressa que ara. Les mateixes accions han de quedar disponibles per
API per als agents.

## Notes

- **Encàrrec del propietari (xat, 2026-12-07):** «un pathfinder sobre les hotkeys i sobre interaccions que puguem fer
  sempre des del teclat. m'agradaria poder trobar una tasca (ja es pot fer), canviar l'estat i varies cosetes més tot
  des del teclat perquè sigui molt més ràpid de treballar».
- **Recerca (2026-12-07):**
  - [01 el teclat avui](./assets/01-el-teclat-avui.md): l'inventari del codi a `main`.
  - [02 eines de teclat i regles](./assets/02-eines-de-teclat-i-regles.md): Linear, Things, Todoist, GitHub i Jira;
    WCAG 2.1.4; teclat espanyol del Mac; dreceres reservades.
- **Ja existeix:**
  - ⌘K busca tasques, projectes i clients;
  - la navegació «g + lletra»;
  - les tecles `c`, `t` i `l` amb la paleta;
  - el cursor de franja a Planificació;
  - els blocs d'Avui amb fletxes.
  - Vegeu l'[asset 01](./assets/01-el-teclat-avui.md).
- **Regla del producte (AGENTS.md):** tot ha de ser operable per API i per agents. El teclat és una manera ràpida de
  cridar les mateixes rutes; cap regla de negoci queda al navegador.
- **App de Mac (v0.32.0):** té la seva pròpia drecera global (⌃⌥Espai). No afecta la web.
- **Forge:** tiquets locals. Pla, no fer.
- **Versió:** v0.33.0, després de l'app de Mac (v0.32.0). CONFIRMAT pel propietari (2026-12-07).
- **Resultat:** [brief](../../features/keyboard-first.md) · [spec](../../specs/keyboard-first.md).

## Decisions so far

- [El teclat a Whitespring avui](./decisions/01-el-teclat-a-whitespring-avui.md) — ⌘K busca però no actua; el full
  de tasca apaga les dreceres; les llistes no tenen fila activa; `/` i Bloq Maj fallen al teclat català.
- [Eines de teclat i regles](./decisions/02-eines-de-teclat-i-regles.md) — ⌘K sobre el que tens davant, una lletra
  obre un selector, J/K + X, `?`, desfer amb un avís; les dreceres d'una tecla s'han de poder apagar.
- [El model de teclat](./decisions/03-el-model-de-teclat.md) — tasca actual = full obert o fila activa; ⌘K hi
  actua; lletres S A I D P E T L + Enter amb un selector; sense números; J/K dins del full.
- [Llistes, selecció i bloc](./decisions/04-llistes-seleccio-i-accions-en-bloc.md) — fila activa amb una parada de Tab;
  X, Maj+↑↓, ⌘A; tauler amb fletxes i `S`; Tasques primer.
- [Cerca, obrir i crear](./decisions/05-cerca-obrir-i-crear.md) — sense accents; estat, persona i venciment; «Les meves
  obertes» i «Recents»; obrir al lloc; `c` obre el full.
- [Desfer, confirmar i errors](./decisions/06-desfer-confirmar-i-errors.md) — avís amb «Desfés» i ⌘Z, cap diàleg;
  `409` rellegeix; el bloc diu quines han xocat.
- [Accessibilitat, teclats i ajuda](./decisions/07-accessibilitat-teclats-i-ajuda.md) — «Dreceres d'una tecla»
  apagables; Bloq Maj, `/` amb Maj, ⌘/Ctrl; `?` amb cerca.
- [API, abast i versió](./decisions/08-api-abast-i-versio.md) — v0.33.0; `PATCH /tasks` en bloc; la resta, FUTUR.

## Not yet specified

Res: les 22 preguntes estan respostes (CONFIRMAT, 2026-12-07, «Tot per defecte»).

## Out of scope

- Dreceres globals del sistema (fora del navegador): són de l'app de Mac ([desktop-app](../desktop-app/map.md)).
- Una línia d'ordres o de text lliure per a l'assistent: ⌘J ja hi és.
- Moure una tasca a un altre projecte, comentaris de tasca, la UI de subtasques, la sintaxi en línia en crear i les
  dreceres personalitzables: FUTUR, al [backlog](../../backlog.md).
