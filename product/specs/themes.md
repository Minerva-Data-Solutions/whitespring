# Temes — spec

## Version & scope

**v0.34.0** · brief [features/themes.md](../features/themes.md) · camí ràpid (sense mapa).

Dins: sis temes predeterminats, preferència per persona, tema per defecte de la instal·lació, temes propis (privats o
compartits) amb editor, vista prèvia i contrast, importar i exportar JSON, API i MCP.
Fora: tipus de lletra, radis i ombres; temes al portal de client; CSS lliure; temes per projecte o per àrea; canvi
automàtic per hora del dia.

## Decisions locked

Totes INICIAL, acceptades pel propietari el 2026-12-07 («tot per defecte»):

1. **Versió:** v0.34.0 (funció, no hotfix; la v0.32.0 és l'app de Mac).
2. **Qui tria:** cada persona, a El meu compte, desat al servidor (`user.theme`); l'admin tria el per defecte de la
   instal·lació (`instance_settings.default_theme`, `auto` per defecte). Sense preferència, la persona veu el de la
   instal·lació.
3. **Predeterminats:** `auto` (segons el sistema, com ara), `whitespring-light`, `whitespring-dark`, `dracula`, `nord`,
   `solarized-light`. Ids estables. Les paletes oficials es mapen als colors de Whitespring en construir-ho; si un color
   oficial no arriba al contrast (p. ex. el text `base00` de Solarized sobre `base3`, uns 4,1:1), es pren el to oficial
   més proper que hi arribi (`base01`) i es documenta.
4. **Temes propis:** els crea qualsevol persona interna (o agent); privats per defecte; `shared: true` els fa visibles i
   triables per tot l'equip intern. Només els edita qui els ha creat o un admin (si són compartits). L'admin pot posar
   un tema compartit com a per defecte.
5. **Colors definibles** (llista tancada; claus del JSON): `background`, `surface`, `text`, `line`, `primary`,
   `primaryText`, `accent`, `success`, `warning`, `error`, `focus`, `toneSky`, `toneSage`, `toneSand`, `toneRose`,
   `toneLilac`, `toneTeal`; més `base: 'light' | 'dark'`. Els que falten es prenen de Whitespring clar o fosc segons la
   base. Res de tipus de lletra ni radis.
6. **JSON:** format propi `{ "format": "whitespring-theme/1", "name", "base", "colors": { … } }`, el mateix que exporta.
   Importar també accepta un tema de DaisyUI 5 (claus `--color-base-100`, `--color-base-200`, `--color-base-content`,
   `--color-primary`, …, i `color-scheme`), en text CSS del bloc `@plugin "daisyui/theme"` o en JSON; el que no es
   reconeix s'ignora i es diu.
7. **Editor:** selectors de color (amb camp hex), vista prèvia en viu (botons, camp, targeta, insígnies d'estat, avís,
   un tros de la línia del temps d'Avui) i l'informe de contrast mentre s'edita. L'informe el calcula el servidor
   (`dryRun`); el navegador només el pinta.
8. **Contrast:** refusa (`400 theme_contrast`, amb el detall) si `text` sobre `background` o `surface`, o `primaryText`
   sobre `primary`, és per sota de 4,5:1. Avís (es desa igualment) si `line` o `focus` sobre `background` < 3:1, o
   `text` sobre algun to < 4,5:1.
9. **Seguretat:** només `#rgb` o `#rrggbb` (es desa normalitzat a `#rrggbb` en minúscules), validats amb Zod al servidor.
   El CSS d'un tema propi el genera el servidor a partir dels colors validats; mai text de l'usuari dins d'un `<style>`.
   Nom: text pla, 1–60 caràcters.
10. **Color de marca:** el `primaryColor` de Configuració només s'aplica als temes Whitespring (com ara); els altres
    porten el seu primari.
11. **Portal de client:** no canvia (Whitespring automàtic amb el color de marca); els temes són de l'equip intern.
12. **Sense parpelleig:** el render del servidor posa `data-theme` a `<html>` i, si és un tema propi, un `<style>` amb
    les variables, abans de pintar. Sense sessió (login, invitació): el per defecte de la instal·lació.
13. **API i agents:** temes per `/api/v1/themes` (eines MCP); un agent pot crear, editar i compartir temes; la
    preferència d'una persona és `personOnly`; arxivar un tema és `confirm: 'destructive'`. Cap `approval`: no toca
    imports ni el que veu el client.

## User stories & flows

- **Triar:** El meu compte › Aparença: una graella de mostres (nom, quatre colors, «Clar»/«Fosc») amb el tema actual
  marcat; triar aplica a l'instant i desa. Fletxes i Enter per triar; cada mostra diu el nom en text.
- **Crear:** «Nou tema» (des d'un base) o «Importar JSON» → editor. Cada color amb selector i hex; vista prèvia al costat;
  l'informe de contrast a sota amb ✓/avís/error en text. «Desa» és desactivat mentre hi ha un error de contrast.
- **Compartir i per defecte:** a l'editor, «Compartir amb l'equip»; a Configuració › Aparença (admin), el desplegable
  del tema per defecte (predeterminats + compartits).
- **Exportar:** «Exporta JSON» descarrega el format propi.
- **Arxivar:** qui el va crear (o un admin, si és compartit); qui el tenia triat torna al per defecte de la instal·lació,
  i si era el per defecte, la instal·lació torna a `auto`. Arxivat no s'esborra: el creador el pot recuperar.

## Architecture touchpoints

- `app/assets/css/main.css`: els predeterminats com a `@plugin "daisyui/theme"` + els seus `--tone-*`, `--focus`,
  `--late`, `--shadow-ink`; el color de marca limitat als temes Whitespring.
- `server/services/themes/` (nou): presets, validació, contrast (WCAG, luminància relativa), conversió DaisyUI, CSS.
- `server/database/schema/themes.ts` (nou) + `user.theme`, `instance_settings.default_theme`.
- `server/contracts/routes.ts` + `responses.ts`; MCP automàtic.
- SSR: un plugin de servidor que resol el tema de la persona i l'escriu a `useHead` (`htmlAttrs['data-theme']`, `style`).
- `app/pages/settings.vue` (El meu compte › Aparença; Configuració › Aparença), `ThemeEditor.vue`, `ThemePreview.vue`.
- `app.vue`: `theme-color` del tema actiu.
- `NOTICE`: atribució de Dracula, Nord i Solarized (MIT).

## API

| Ruta | Què |
|---|---|
| `GET /themes` | Predeterminats + els meus + compartits (arxivats amb `archived=true`, només els meus) |
| `GET /themes/{id}` | Un tema (predeterminat o propi visible) amb els colors resolts; `?format=export` = JSON propi |
| `POST /themes` | Crea (`Idempotency-Key`; `dryRun: true` = només l'informe de contrast) |
| `POST /themes/import` | `{ text }` JSON propi o DaisyUI 5 → crea (o `dryRun`: el tema llegit + l'informe + claus ignorades) |
| `PATCH /themes/{id}` | Nom, base, colors, `shared` (`version`; `dryRun`) |
| `POST /themes/{id}/archive` · `/restore` | Arxivar (`confirm: 'destructive'`) i recuperar |
| `PATCH /me/preferences` | `theme` (id predeterminat o uuid visible; `null` = el de la instal·lació); `personOnly` |
| `PATCH /settings` | `defaultTheme` (admin; predeterminat o compartit) |

Errors: `theme_contrast` (amb `data.checks`), `invalid_theme` (JSON o colors no vàlids, amb el camí), `theme_not_found`
(404 també per a un tema privat d'una altra persona), `theme_not_shared` (per defecte d'instal·lació amb un tema no
compartit), `stale`, `forbidden`.

## Schema

- `themes`: `id` uuid, `name` text, `base` (`light`|`dark`, check), `colors` jsonb (només claus de la llista, hex
  normalitzat), `owner_id` → `user`, `shared` bool, `archived_at` timestamptz null, `version` int, timestamps.
- `user.theme` text null (id predeterminat o uuid com a text; validat pel servei, no FK).
- `instance_settings.default_theme` text not null default `'auto'`.
- Migració additiva.

## Behaviors

Per ordre de risc:

1. Un color que no és `#rgb`/`#rrggbb`, una clau desconeguda o un nom amb més de 60 caràcters → `400 invalid_theme`; mai
   arriba a cap `<style>`.
2. Text o text de botó per sota de 4,5:1 → `400 theme_contrast` amb cada comprovació; `dryRun` retorna el mateix
   informe sense desar.
3. El tema privat d'una altra persona no existeix per a mi (404 a `GET`, a `PATCH` i com a preferència).
4. Un agent no pot canviar la preferència d'una persona (`personOnly`); sí crear i compartir temes.
5. Arxivar un tema triat torna les persones al per defecte; arxivar el per defecte torna la instal·lació a `auto`.
6. Edicions concurrents amb `version` → `409 stale`.
7. La pàgina surt del servidor amb `data-theme` (i el `<style>` d'un tema propi): sense parpelleig ni en carregar.
8. Importar un tema de DaisyUI 5 llegeix les claus conegudes i diu les ignorades; exportar i tornar a importar dona el
   mateix tema.
9. El color de marca només canvia el primari dels temes Whitespring.
10. Axe en verd a Avui, Tasques, un projecte i Configuració amb cada predeterminat.

## Build tickets

### OR-1 — Predeterminats i preferència

Done means: es pot triar qualsevol dels sis predeterminats a El meu compte (i el per defecte a Configuració), la pàgina
ja surt amb el tema i axe passa amb cadascun.

- [ ] `main.css`: Dracula, Nord i Solarized clar com a temes DaisyUI amb els seus tons; color de marca limitat.
- [ ] `user.theme`, `instance_settings.default_theme`; `PATCH /me/preferences` i `PATCH /settings`.
- [ ] Plugin SSR + `theme-color`; Aparença a El meu compte i a Configuració.
- [ ] Proves de servei i contracte; axe de les vistes clau amb cada tema; `NOTICE`.

### OR-2 — Temes propis per API

Done means: `/api/v1/themes` crea, llegeix, edita, comparteix, arxiva i importa temes amb validació, contrast i permisos,
i les rutes surten a l'OpenAPI i com a eines MCP.

- [ ] Esquema `themes` + migració; servei `themes/` (validació, contrast, DaisyUI, CSS generat).
- [ ] Contractes, `confirm: 'destructive'` a arxivar (`tests/assistant.test.ts`), errors traduïts.
- [ ] Proves: comportaments 1–6 i 8.

### OR-3 — Editor amb vista prèvia

Done means: una persona crea, importa, edita, exporta i comparteix un tema des de la UI, veient la vista prèvia i el
contrast en viu, amb teclat.

- [ ] `ThemeEditor.vue`, `ThemePreview.vue`; informe amb `dryRun` (amb espera curta entre canvis).
- [ ] e2e: crear, importar DaisyUI, error de contrast, compartir i triar; axe de l'editor.

### OR-4 — Docs i verificació

Done means: `docs/` (product-spec, data-model, permissions, integrations, decisions, deployment) i `verification.md` diuen
el que fa la v0.34.0, amb les proves executades.

## Implementació (v0.34.0) — on difereix del pla

Decisions preses en construir-ho, INICIALS (el detall a [docs/product-spec.md](../../docs/product-spec.md#temes-v0340-construïda-sense-publicar)):

- **`preview`, no `dryRun`:** el camp que només comprova es diu `preview` (com a `moveProject` i `addWorkedTime`),
  perquè `dryRun` és reservat per l'MCP (el de l'eina, que no crida l'API). Torna `ThemePreview`: el tema tal com
  quedaria, les `variables` CSS (i `color-scheme`) i l'informe `contrast`; un error de contrast no fa fallar la
  previsualització, el diu l'informe.
- **Predeterminats de només lectura:** `PATCH`, arxivar i recuperar un id predeterminat és `403 forbidden` (no 404). Un
  predeterminat s'exporta amb tots els colors; un tema propi, només els seus.
- **Colors de les paletes oficials** (comentats al costat de cada valor a `shared/utils/theme-presets.ts`; la prova
  `tests/themes-presets.test.ts` comprova que el CSS i el codi coincideixen i que tots passen el contrast):
  - Mapatge: fons = la pàgina (`base-200`), superfície = targetes i camps (`base-100`), línies = contorns (`base-300`).
  - **Dracula:** tots els colors principals són oficials; la pàgina és el fons fosc del kit d'UI de Dracula (`#21222c`),
    les targetes el Background, les línies el Comment.
  - **Nord:** línies `nord9` (`nord3` fa 1,7:1 sobre `nord0`), focus `nord13` (apart del primari `nord8`), error i
    incidències `nord11` barrejat a parts iguals amb `nord6` (`#d6a8af`, cap vermell ni taronja oficial arriba a 4,5:1
    sobre `nord1`).
  - **Solarized clar:** text `base02` (`base00` fa 3,6:1 i `base01` 4,4:1 sobre `base2`), primari `base01` amb text
    `base3` (cap accent arriba a 4,5:1 amb cap text oficial), error i incidències vermell barrejat 80/20 amb `base03`
    (`#b03130`).
  - Els sis tons de categoria de les tres paletes no són colors oficials: són tints dels accents de cada paleta fets
    perquè el text hi arribi a 4,5:1.
- **Incidències (`--late`):** cada predeterminat en porta un que fa 4,5:1 com a text sobre fons i targetes; un tema
  propi fa servir el seu `error`.
- **Color de marca:** només al Whitespring clar (i a Automàtic amb el sistema clar); Whitespring fosc conserva el to
  més clar de sempre per contrast.
- **Sense plugin de servidor:** el CSS d'un tema propi viatja a `/me` (`activeTheme`: `id`, `base`, `surface`, `css`) i
  `app.vue` l'escriu amb `useHead` (`data-theme` a `<html>`, `<style>` i `theme-color`) en el render del servidor. El
  `<style>` d'un tema propi és `:root[data-theme="custom"]{…}`, generat pel servidor només amb els colors validats: el
  **nom mai hi arriba**, i el navegador encara descarta el que no tingui exactament aquesta forma.
- **Abans d'entrar:** `GET /settings/public` diu `defaultTheme` només si és un predeterminat; un tema compartit és de
  l'equip i la pàgina d'entrada segueix el sistema. Els usuaris de client tenen `theme: null` i `activeTheme` `auto`.
- **Tries que deixen de valer:** arxivar un tema posa a nul la tria de tothom (creador inclòs) i torna la instal·lació a
  `auto` si era el seu per defecte; deixar-lo de compartir fa el mateix excepte amb el creador. Recuperar-lo no torna
  cap tria. A més, en llegir `/me` una tria que ja no es pot fer simplement no s'aplica (pròpia → instal·lació →
  `auto`).
- **Recuperar:** el creador i, si continua compartit, un admin; `GET /themes?archived=true` només llista els propis.
- **Importació de DaisyUI:** es llegeixen deu claus (`base-200` fons, `base-100` targetes, `base-content` text,
  `base-300` línies, `primary`, `primary-content`, `accent`, `success`, `warning`, `error`), `color-scheme` i `name`; la
  resta va a `ignored` (`unknown_key` o `unreadable_value`). Els colors `oklch(…)` es converteixen exactament a hex
  (retallats a sRGB, sense alfa). Sense `color-scheme`, un fons amb luminància < 0,2 fa la base fosca. També s'accepta
  el JSON d'un mapa d'un sol tema (`{ "<nom>": { … } }`). Text de com a molt 20 kB; sense nom, «Tema importat».
- **Errors amb detall:** `invalid_theme` porta `path` i `issues` (claus de més com a `unknown_key`); `theme_contrast`
  porta `checks` i `failed` (una línia per a l'MCP). `theme_not_found` és 404 a les rutes de temes i 400 com a
  preferència o per defecte.
- **Nom:** de 1 a 60 caràcters sense caràcters de control.
- **Per defecte, a General:** el desplegable del tema per defecte és a Configuració › General, no en una secció Aparença
  d'administració.
- **«Nou tema»** comença amb la base (clara o fosca) del tema que la persona veu.
- **Editor:** l'informe es demana 300 ms després de l'últim canvi i només compta l'última resposta; mentre se
  n'espera una, «Desa» espera la comprovació pendent en lloc de desar a cegues. Un `409 stale` en editar ho diu i torna
  a carregar el tema.
- **Triar amb les fletxes:** es pinta a l'instant i es desa 400 ms després de l'última fletxa (Enter o sortir de la
  pàgina, de seguida); els desaments van en cadena i mana l'últim. Un tema propi es desa de seguida perquè el seu CSS
  el dona el servidor.
- **Auditoria:** `theme.create`, `theme.update`, `theme.share`, `theme.unshare`, `theme.archive`, `theme.restore`; el
  per defecte, dins de `settings.update`. Canviar la pròpia preferència no s'audita.

## Colors v2 (v0.36.1)

- Rols derivats per a tots els temes a `app/assets/css/main.css` (vores, selecció, elevació, barra, «ara», vel). Els
  foscos els calculen amb `color-mix` a partir del primari i la base; un tema propi fosc els rep en hex des de
  `server/services/themes/css.ts` (`darkRoles`), amb la selecció rebaixada fins que el text hi arriba a 4,5:1.
- Dracula: tons, «tard», línia i focus nous a `shared/utils/theme-presets.ts`; `main.css` els repeteix i
  `tests/themes-presets.test.ts` comprova que coincideixen.
- Decisions a [docs/decisions.md](../../docs/decisions.md#colors-i-moviment-camí-ràpid-v0361-en-revisió).
