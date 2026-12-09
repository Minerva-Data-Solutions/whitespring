# Avisos al mòbil i no llegits primer

## Version & scope

v0.36.3 · brief: [notifications-mobile-order](../features/notifications-mobile-order.md). Camí ràpid de pathfinder, amb
dues peces: la campana, i l'ordre de la llista. L'API només hi guanya un paràmetre opcional i no hi ha cap migració.

## Causa (reproduïda el 2026-12-09, build de la v0.36.2)

`NotificationBell.vue` fa servir el desplegable de DaisyUI (`.dropdown` / `.dropdown-content`) amb un `v-if="open"`
propi. DaisyUI 5 amaga el contingut amb aquesta regla:

```css
.dropdown:not(details, .dropdown-open, .dropdown-hover:hover, :focus-within) .dropdown-content { display: none }
```

Per tant, el panell només es mostra quan el botó té el focus. Ho hem comprovat a 390 px:

| Cas | `aria-expanded` | `display` del panell | Focus |
|---|---|---|---|
| Toc sense focus (és el que fa Safari a l'iOS) | `true` | `none` | `BODY` |
| Toc amb focus (Chrome i Android) | `true` | `flex` | `BUTTON` |
| El focus surt amb el panell obert | `true` | `none` | `BODY` |

Hi ha dos efectes més:

- **A l'escriptori**, si es clica fora, el panell s'amaga per CSS però `open` continua sent `true`. El clic següent
  sobre la campana el «tanca» i no es veu res; cal un segon clic per obrir-lo.
- **Amb el menú del mòbil obert** («Més»), `drawer-content` és `inert` i la capa del calaix tapa la campana. El menú no
  té cap entrada d'avisos: només hi ha *Configuració › Avisos*, que porta a les preferències.

Les proves e2e no ho detecten perquè tots els projectes de Playwright fan servir Chrome amb clics de ratolí, que sí donen
el focus al botó.

Captures d'abans i després a [docs/screenshots/v0.36.3](../../docs/screenshots/v0.36.3/README.md).

## Decisions locked

- **Un panell propi, no el desplegable de DaisyUI** (INICIAL). El contenidor passa a ser `relative`, i el panell,
  `absolute right-0 top-full`, que només depèn de `open`. Un `pointerdown` a fora i Esc el tanquen; Esc torna el focus a
  la campana. Afegir `dropdown-open` també funcionaria, però continuaríem depenent d'una regla de DaisyUI que ja ens ha
  fallat un cop.
- **Al mòbil, un full ample** (INICIAL). Per sota de 640 px, el panell és `fixed`, amb `inset-x` de 16 px, just sota la
  capçalera i amb `max-height` calculada sobre `100dvh` sense la capçalera ni la barra de pestanyes (incloent-hi
  `safe-area-inset-bottom`).
- **Ordre a l'API: un paràmetre opcional** (INICIAL). Es fa servir `order=recent|unread_first`, i per defecte és
  `recent`, que és el comportament i el `summary` d'ara. No canviem l'ordre per defecte perquè un client de l'API o un
  agent que llegeix «newest first» no ho ha de notar.
- **Selector «Recents / No llegits primer»** (CONFIRMAT, propietari, 2026-12-09). Dos botons amb `aria-pressed` (el
  patró de l'app), el triat amb una marca de check a més del to. La campana demana l'ordre triat; amb «No llegits
  primer», els llegits queden en una segona llista amb l'etiqueta «Ja llegits».
- **On es recorda la tria** (INICIAL, el propietari ho deixa a criteri nostre). Per persona en aquell navegador, amb
  `usePersistedRef` i l'id de l'usuari a la clau, com els filtres i les vistes de la resta de l'app. Una preferència al
  servidor hauria demanat una columna, una migració i una ruta nova per a una tria de vista.
- **«Avisos» al menú «Més»** (CONFIRMAT, propietari, 2026-12-09). Entrada amb el nombre de no llegits (el mateix de la
  campana, compartit amb `useNotificationBell`). Tanca el menú i, quan la capçalera ja no és inert, obre el panell i hi
  posa el focus.
- **Sense Safari real a les proves** (CONFIRMAT, propietari, 2026-12-09). La prova imita el toc de l'iPhone dins de
  Chrome amb un `click` sense focus.
- **Sense índex nou.** La consulta filtra per `user_id` i n'ordena com a màxim 200 files. L'índex `notifications_user
  (user_id, created_at)` ja hi és suficient.

## Behaviors

- B1 Un toc a la campana sense focus mostra el panell (iPhone, iPad i Safari al Mac).
- B2 Si es clica o es toca fora, el panell es tanca i `aria-expanded` passa a `false`. Un sol toc el torna a obrir.
- B3 Esc tanca el panell i torna el focus a la campana.
- B4 A 375 i 390 px, el panell queda dins la pantalla, sota la capçalera i per sobre de la barra de pestanyes.
- B5 `order=unread_first` retorna primer els no llegits i després els llegits. Cada grup va del més recent al més antic,
  i `limit` s'aplica després d'ordenar.
- B6 Sense `order`, o amb `order=recent`, la llista és la d'ara. Un `order` desconegut retorna 400.
- B7 El portal fa el mateix, amb el seu permís (`grantOf`). Un client sense accés no obté res.
- B8 La campana de l'equip i la del portal tenen el selector; amb «No llegits primer» mostren els no llegits a dalt i
  «Ja llegits» a sota, i la tria es recorda després de recarregar.
- B9 Al mòbil, «Avisos» del menú «Més» porta el nombre de no llegits, tanca el menú i obre el panell amb el focus a dins.

## Build tickets

- **OR-1 Ordre a l'API.**
  - Afegir `order` a `listNotifications` i `portalNotifications` a `server/contracts/routes.ts`. El `summary` ha de dir
    què fa cada valor.
  - A `server/services/notifications.ts`, ordenar així: `(read_at is null) desc, created_at desc`. Cal passar `order` a
    `portal.ts`.
  - Proves:
    - `tests/notifications.test.ts`: B5, B6 i `limit`.
    - `tests/client-notices.test.ts`: B7.
    - `tests/contracts.test.ts`: l'`order` desconegut.

  Fet quan les proves de servei i de contracte passen, i l'OpenAPI i l'eina MCP mostren el paràmetre.
- **OR-2 La campana que s'obre sempre.**
  - A `app/components/NotificationBell.vue`: el panell propi, el tancament per fora i per Esc, el full ample al mòbil,
    el selector d'ordre i el separador. `app/composables/useNotificationBell.ts` comparteix el comptador i l'ordre
    d'obrir amb el menú; `app/layouts/default.vue` hi afegeix «Avisos».
  - A `i18n/locales/ca.json`: «Ja llegits», «Ordre dels avisos», «Recents», «No llegits primer» i «{n} sense llegir».
  - Una e2e nova, `e2e/notifications.spec.ts`, als projectes `notifications` (1280 px) i `notifications-mobile`
    (390 px), que comprova de B1 a B4, B8 i B9. El toc «iOS» es fa amb `dispatchEvent('click')`, que no dona el focus.
  - A `e2e/a11y.spec.ts`, la campana de l'equip oberta, i la de l'equip i la del portal amb «No llegits primer».
  - `e2e/connection.spec.ts` no canvia: un clic a la campana encara l'obre i el següent la tanca.

  Fet quan la e2e passa a 390 px sense focus i axe no troba res.
- **OR-3 Docs i versió.**
  - Docs: `docs/product-spec.md` (la campana), `docs/decisions.md` i `docs/verification.md`.
  - Captures d'abans i després a `docs/screenshots/v0.36.3/`.
  - Versió: `package.json` passa a 0.36.3.
  - Passar `bun run check:docs`.
