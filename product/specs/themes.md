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
