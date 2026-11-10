# 05 · Auditoria d'accessibilitat automatitzada (A19)

Recerca del 2026-11-10 per al tiquet [05-auditoria-d-accessibilitat](../decisions/05-auditoria-d-accessibilitat.md). Criteri A19 (§21 del [macro prompt](../../../source/macro-prompt-v0.1.md)): *el recorregut essencial és utilitzable en mòbil i amb teclat; no depèn exclusivament d'arrossegar blocs*. Avui [`docs/verification.md`](../../../../docs/verification.md) el marca **Parcial** perquè no hi ha auditoria automatitzada.

Tot el que no s'ha pogut comprovar porta la marca **UNVERIFIED**.

## Fonts

- Registre npm (`registry.npmjs.org/<paquet>`, consultat el 2026-11-10): versions, llicències, dates de publicació, dependències, `engines`.
- axe-core 4.14.0: [README](https://unpkg.com/axe-core@4.14.0/README.md), [LICENSE](https://unpkg.com/axe-core@4.14.0/LICENSE), [`doc/rule-descriptions.md`](https://github.com/dequelabs/axe-core/blob/v4.14.0/doc/rule-descriptions.md), [`doc/API.md`](https://github.com/dequelabs/axe-core/blob/v4.14.0/doc/API.md).
- @axe-core/playwright 4.14.0: [README](https://unpkg.com/@axe-core/playwright@4.14.0/README.md).
- Playwright: [intro (requisits del sistema)](https://github.com/microsoft/playwright/blob/main/docs/src/intro-js.md), [accessibility testing](https://github.com/microsoft/playwright/blob/main/docs/src/accessibility-testing-js.md), [emulation](https://github.com/microsoft/playwright/blob/main/docs/src/emulation.md), [auth](https://github.com/microsoft/playwright/blob/main/docs/src/auth.md), [webServer](https://github.com/microsoft/playwright/blob/main/docs/src/test-webserver-js.md), [browsers](https://github.com/microsoft/playwright/blob/main/docs/src/browsers.md), [`browsers.json` de playwright-core 1.65.0](https://unpkg.com/playwright-core@1.65.0/browsers.json). Els docs són de la branca `main`, no etiquetats a 1.65.0.
- Vitest: [browser mode](https://github.com/vitest-dev/vitest/blob/main/docs/guide/browser/index.md).
- Codi del repo: `app/pages/*`, `app/assets/css/main.css`, `nuxt.config.ts`, `tests/helpers.ts`, `scripts/demo-seed.ts`, `compose.test.yaml`, `package.json`.

## Punt de partida al repo

- **Proves:** vitest 5.1.0 en entorn `node` sobre Postgres real (`compose.test.yaml`, 127.0.0.1:54329). `tests/helpers.ts` té `resetDb()` (fa `truncate` de totes les taules) i `makeUser()`, que crea usuaris **sense contrasenya**. No hi ha proves de navegador ni dependència de navegador.
- **Pàgines:** `today`, `projects/index`, `projects/[id]` (pestanyes `tasks`, `board`, `milestones`, `updates`, `deliverables`, `summary`, `finance` si té permís, `details`), `tasks`, `planning`, `time`, `settings`, `clients/index`, `clients/[id]`, `finance`, `portal/index`, `portal/projects/[id]`, `login`, `invite/[token]`, i `index` (landing).
- **Tema:** DaisyUI 5 amb `themes: false` i dos temes propis, `whitespring` i `whitespring-dark`. El tema fosc s'activa amb `@media (prefers-color-scheme: dark)` quan `<html>` no porta `data-theme` (`main.css:87-124`). L'app no posa `data-theme` enlloc, així que **emular `colorScheme` cobreix tots dos temes**. El color primari ve de `--brand` (configurable). L'auditoria valida el color per defecte, no cada color que pugui triar una instal·lació.
- **Alternativa a l'arrossegament (`planning.vue`):** el botó "Nou bloc" obre un `<dialog class="modal">` amb data, hora i durada. Cada bloc és un `<button>` amb `aria-label` complet, i Retorn obre el diàleg d'edició (`@keydown.enter`). La nansa per redimensionar és `aria-hidden`.
- **Candidats ja visibles (no verificats amb axe):** el `<dialog>` de `time.vue:136` no té nom accessible (`aria-dialog-name` és una regla *best-practice*, Serious). A `projects/[id].vue:140` les pestanyes tenen `role="tab"` però no gestionen fletxes (patró ARIA de pestanyes). Axe no ho detecta i cal una prova de teclat o acceptar-ho com a INICIAL. El `<head>` ja porta `lang="ca"` i un viewport que no bloqueja el zoom (`nuxt.config.ts:22`).

## Troballes

### 1. Eines

- **axe-core 4.14.0** (2026-10-05, **MPL-2.0**, sense dependències, `engines.node >=4`). És el motor de regles: WCAG 2.0/2.1/2.2 A i AA, AAA i *best practices*. Cada violació porta `impact` (`minor` | `moderate` | `serious` | `critical`) (API.md). Segons el seu README, *"on average 57% of WCAG issues"* es detecten automàticament. La resta queda com a `incomplete` per revisar a mà. Amb JSDOM el suport és limitat i `color-contrast` no funciona, així que **cal un navegador real**.
- **@axe-core/playwright 4.14.0** (2026-10-15, **MPL-2.0**, dep. `axe-core ~4.14.0`, peer `playwright-core >=1.0.0`, `engines.node >=22.12.0`). Injecta axe a tots els frames i ofereix `AxeBuilder` amb `withTags`, `include`, `exclude`, `disableRules` i `options`. La versió segueix el major.minor d'axe-core i no fa servir SemVer (README). Repo `dequelabs/axe-core-npm`, amb prereleases 4.14.1 fins al 2026-11-06: manteniment actiu.
- **@playwright/test 1.65.0** (2026-11-05, **Apache-2.0**, `engines.node >=20`). Requisits oficials: *Node.js latest 22.x, 24.x o 26.x*, macOS 14+, Debian 12/13, Ubuntu 22.04/24.04/26.04 (intro-js). Porta Chromium 158 / Firefox 159 / WebKit 27.2 (`browsers.json`). Inclou `webServer`, projectes amb dependències (*setup project* per a l'autenticació amb `storageState`), emulació de viewport/dispositiu i `colorScheme: 'light' | 'dark'`.
- **pa11y 10.0.0** (2026-08-28) i **pa11y-ci 5.0.0**: **LGPL-3.0-only**. Fan servir Puppeteer `^25.9.0` i encara `axe-core ~4.13.0`, és a dir, van una versió menor endarrerits. Són bons per escanejar una llista d'URL, però per autenticar-se i preparar estats (diàleg obert, pestanya concreta) cal fer `actions` amb text i no dona cap prova de teclat. La llicència és copyleft (no és GPL, però la regla del repo només llista llicències permissives).
- **Vitest browser mode** (`@vitest/browser` i `@vitest/browser-playwright` 5.1.0, MIT, peer `playwright *`): executa els tests **dins d'un iframe** de la UI de Vitest (docs, "Your tests will run inside an iframe"). Està pensat per a proves de components, no per navegar per l'app Nuxt servida amb SSR, sessió i rutes. Muntar pàgines Nuxt aïllades demanaria `@nuxt/test-utils` i mocks de l'API, que és just el contrari del que es vol provar. **vitest-axe 0.1.0** està abandonat (2022-10-21).

### 2. Llicència MPL-2.0 (axe-core, @axe-core/playwright)

- MPL-2.0 és un copyleft **feble i per fitxer**. L'obligació (aportar el codi font sota MPL) només s'activa si es **distribueixen** fitxers coberts, i només afecta aquests fitxers. Si es modifiquen, també les modificacions. La MPL permet combinar-los en una "Larger Work" amb una altra llicència (§3.3), i és compatible amb Apache-2.0 en aquest sentit. *Interpretació jurídica no revisada per un advocat: **UNVERIFIED**.*
- Aquí seria una **`devDependency` que només fan servir les proves**. No entra a `.output/` ni a la imatge Docker, perquè `nuxt build` només empaqueta el que importa el codi de l'app (**UNVERIFIED** fins que es comprovi a la imatge amb `grep -r axe .output`). Si no es distribueix, no hi ha cap obligació.
- `AGENTS.md` demana "llicències compatibles (MIT, BSD, Apache-2.0, ISC, OFL …)" i prohibeix GPL/AGPL **al bundle**. MPL-2.0 no hi és a la llista, però tampoc està prohibida i no va al bundle. **Cal que el propietari ho confirmi explícitament** i anotar-ho a `docs/decisions.md`. Totes les alternatives serioses (pa11y, @axe-core/cli, Lighthouse) també es basen en axe-core, així que no hi ha cap motor equivalent amb llicència permissiva.

### 3. Compatibilitat de runtime i descàrregues

- **Node 26:** Playwright 1.65 el declara suportat (intro-js). @axe-core/playwright demana `>=22.12.0`. Localment hi ha Node 25.6.1, que no és cap de les línies oficials (22/24/26): **UNVERIFIED** amb Node 25.
- **Bun:** Playwright només documenta npm, yarn i pnpm. Es pot instal·lar amb `bun add -d` (queda a `bun.lock`), però el runner `playwright test` s'ha d'executar **amb Node**. `bunx playwright test` respecta el *shebang* `node` si no es passa `--bun` (**UNVERIFIED** amb Bun i Playwright 1.65). Encaixa amb la política del repo: Bun per instal·lar i compilar, Node per executar.
- **Navegadors:** `playwright install chromium` baixa un binari de la CDN de Playwright. Passa una vegada per màquina o per memòria cau de CI, no en temps d'execució. En CI: `--with-deps --only-shell` (només *headless shell*, docs `browsers.md`), memòria cau de `~/.cache/ms-playwright`, o la imatge oficial `mcr.microsoft.com/playwright:v1.65.0-<distro>` (tag exacte, **UNVERIFIED** el nom de la distro). Les proves no criden cap servei extern.
- **Xarxa en temps de prova:** la landing (`index.vue`) demana `/api/v1/public/github`, que surt cap a GitHub. Sense xarxa, aquesta crida ha de fallar sense trencar res. Convé deixar la landing fora de la matriu o bloquejar aquesta petició amb `page.route`.

### 4. Què verifica axe i què no

| Aspecte (WCAG) | axe-core 4.14 | Cal afegir |
|---|---|---|
| Noms accessibles, rols, ARIA vàlid, `lang`, etiquetes de formulari, encapçalaments | Sí (regles A/AA i *best-practice*) | — |
| Contrast de color 1.4.3 (`color-contrast`, Serious) | Sí, calculat sobre el CSS renderitzat, en el tema emulat. Si hi ha degradats, imatges o elements superposats el resultat va a `incomplete` (la graella de `planning` té `repeating-linear-gradient`). El suport de colors `oklch()` de DaisyUI 5 és **UNVERIFIED** | Revisar `incomplete` per a `color-contrast`. Executar la matriu en `light` i `dark` |
| Mida de les zones tàctils 2.5.8 (`target-size`, etiqueta `wcag22aa`) | Sí, si s'inclou `wcag22aa` | — |
| Zoom (`meta-viewport`) | Sí | — |
| Teclat 2.1.1 | **Només en part**: `scrollable-region-focusable`, `nested-interactive`, `frame-focusable-content`, `tabindex>0`. **No** prova que es pugui fer cada acció amb teclat | Recorregut amb teclat programat |
| Ordre del focus 2.4.3 | No (`focus-order-semantics` és experimental i només mira el rol) | Seqüència de Tab esperada |
| Focus visible 2.4.7 | **No hi ha cap regla** | Comprovar `outline`/`box-shadow` de `document.activeElement` després de Tab |
| Diàlegs: focus a dins, Esc, retorn del focus | No (`aria-dialog-name` només comprova el nom) | Prova programada. `showModal()` fa *inert* la resta del document, i el retorn del focus en tancar és el que diu l'HTML (**UNVERIFIED** per navegador) |
| Alternativa a l'arrossegament 2.5.7 | No | Crear i moure un bloc només amb teclat |
| Mòbil 375 px sense scroll horitzontal 1.4.10 | No | `scrollWidth <= clientWidth` al viewport de 375 px |
| `prefers-color-scheme` | Axe no l'emula, l'emula Playwright (`colorScheme`) | Matriu light/dark |

La documentació de Playwright recomana combinar l'automatització amb una revisió manual (p. ex. Accessibility Insights) (accessibility-testing-js).

## Comparativa

| Opció | Versions (2026-11-10) | Llicència | Manteniment | Node 26 / Bun | Navegador | Autenticació i estats | Proves de teclat | Encaix |
|---|---|---|---|---|---|---|---|---|
| **A. `@playwright/test` + `@axe-core/playwright`** | 1.65.0 / 4.14.0 (axe-core 4.14.0) | Apache-2.0 / MPL-2.0 | Microsoft i Deque, publicacions d'aquest mes | Node 26 oficial. Instal·lació amb Bun, execució amb Node | Chromium (o els tres motors) baixat una vegada | *Setup project* + `storageState`, `webServer` amb `node .output/server/index.mjs` | Sí: `keyboard.press`, `toBeFocused`, `evaluate` | **Alt.** Mateixa eina per a l'auditoria i per al recorregut |
| B. pa11y-ci | 5.0.0 (pa11y 10.0.0, axe 4.13) | LGPL-3.0-only | Actiu (2026-10) | `^22.13 \|\| >=24` | Chromium via Puppeteer 25 | `actions` amb text, limitades | No | Baix. Llicència copyleft, axe endarrerit, sense teclat |
| C. Vitest browser mode + axe-core | 5.1.0 + 4.14.0 | MIT + MPL-2.0 | Actiu | Mateix runner que ara | Playwright igualment | Tests dins d'un iframe. No serveix pàgines Nuxt reals amb sessió | Sí, però només sobre components | Baix per a A19. Útil en el futur per a components aïllats |
| D. axe-core manual (extensió o DevTools) | — | MPL-2.0 | — | — | Navegador local | Manual | Manual | No és repetible: no compleix el tiquet |

## Recomanació

**Opció A: `@playwright/test@1.65.0` + `@axe-core/playwright@4.14.0`** com a `devDependencies` exactes (sense `^`), amb un suite separat a `e2e/` que **no** forma part de `bun run test` (vitest). Ordre nou: `bun run test:a11y` → `bun run build && playwright test`. Abans d'afegir la dependència, **cal elevar al propietari la llicència MPL-2.0** (dev/test, fora del bundle).

### Com s'executa

1. **BD:** el mateix contenidor de `compose.test.yaml`, però amb una **base de dades pròpia** (`whitespring_e2e`, creada al `globalSetup` de Playwright). Així el `resetDb()` de vitest no hi interfereix. El `globalSetup` aplica les migracions, crea un admin, un membre i un usuari de client, i hi posa dades fictícies amb la lògica de `scripts/demo-seed.ts` (serveis, no SQL).
2. **Credencials de prova:** `makeUser()` no posa contrasenya. Opció recomanada: el `globalSetup` crea invitacions pels serveis i el *setup project* les accepta per `/api/v1/invitations/accept` amb una contrasenya generada en aquell moment. Així també es prova la pàgina `invite/[token]`. Les credencials es guarden en un fitxer de proves ignorat per git (`e2e/.auth/`), mai al xat ni al repo. Cada rol desa el seu `storageState` (cookie de sessió de better-auth).
3. **Servidor:** `webServer: { command: 'node .output/server/index.mjs', url: 'http://127.0.0.1:3100/api/v1/settings/public', env: { PORT, DATABASE_URL, APP_URL, BETTER_AUTH_SECRET, FILES_DIR }, reuseExistingServer: !process.env.CI }`. Es fa servir el build de producció i no `nuxt dev`, per evitar l'overlay de Vite i diferències de dev.
4. **Matriu (projectes de Playwright):** `desktop` (1280×800) i `mobile` (375×812, `hasTouch`) × `light` i `dark` (`colorScheme`). Són 4 projectes, tots amb Chromium. WebKit es pot afegir més endavant.
5. **Pàgines i estats:** `login`, `invite/[token]` (sense sessió) · `today` · `projects` · `projects/[id]` amb cada pestanya (incloent-hi `finance` com a admin) · `tasks` · `planning` (graella i diàleg "Nou bloc" obert) · `time` (diàleg obert) · `clients`, `clients/[id]` · `finance` · `settings` · `portal` i `portal/projects/[id]` (usuari de client). Unes 18 vistes × 4 projectes ≈ 72 escanejos. Es fan amb una sola instància de servidor. Temps estimat de pocs minuts (**UNVERIFIED**).
6. **Resultats:** `testInfo.attach` amb el JSON d'axe (violacions i `incomplete`) per a cada escaneig. L'informe HTML de Playwright queda com a artefacte local o de CI. No s'envia res a cap servei.

### Llindar per declarar A19 "Complert"

Tot el que segueix s'ha d'haver **executat i en verd** i quedar registrat a `docs/verification.md`:

1. **Axe:** `withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'])` a totes les vistes i estats de la matriu (desktop/mòbil × light/dark): **zero violacions `serious` o `critical`**. També s'escaneja `best-practice` i ha de tenir zero `serious`/`critical` a `aria-dialog-name`, `tabindex` i `landmark-*`. Les `moderate` i `minor` s'admeten només si consten en una llista (`e2e/a11y-known.ts`: regla, selector, motiu, tiquet), i la prova falla si n'apareix cap de nova. No es fa servir cap `disableRules` ni `exclude` global sense una entrada en aquesta llista.
2. **`incomplete` de `color-contrast`:** revisats a mà una vegada i anotats (amb captura) a `docs/verification.md`.
3. **Recorregut amb teclat (desktop, light):** des de `login`, iniciar sessió, anar a `today`, arrencar i aturar el temporitzador d'una tasca, obrir un projecte i canviar de pestanya, **crear un bloc planificat i moure'l a una altra hora només amb teclat** (sense cap event de punter), i registrar una entrada de temps manual. A cada pas, el focus és visible (estil de focus no nul) i els diàlegs reben el focus en obrir-se, es tanquen amb Esc i el retornen al botó que els ha obert.
4. **Mòbil 375 px:** el mateix recorregut essencial (sense arrossegament) amb `hasTouch`, i cap vista de la matriu amb scroll horitzontal de pàgina (`documentElement.scrollWidth <= clientWidth`). Les taules amples poden tenir scroll dins del seu contenidor.
5. **Fora de l'abast d'A19 (s'anota, no bloqueja):** la navegació amb fletxes a les pestanyes (`role="tab"`), el contrast amb colors de marca personalitzats i la prova amb lector de pantalla. Queden com a INICIAL/FUTUR.

## Patró mínim (només aquí, no és codi del repo)

```ts
// playwright.config.ts
import { defineConfig, devices } from '@playwright/test'
const env = { PORT: '3100', APP_URL: 'http://127.0.0.1:3100', DATABASE_URL: 'postgres://whitespring:whitespring@127.0.0.1:54329/whitespring_e2e', BETTER_AUTH_SECRET: 'e2e-secret-e2e-secret-e2e-secret-0123' }
const matrix = [
  { name: 'desktop-light', use: { viewport: { width: 1280, height: 800 }, colorScheme: 'light' as const } },
  { name: 'desktop-dark', use: { viewport: { width: 1280, height: 800 }, colorScheme: 'dark' as const } },
  { name: 'mobile-light', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 }, colorScheme: 'light' as const } },
  { name: 'mobile-dark', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 }, colorScheme: 'dark' as const } },
]
export default defineConfig({
  testDir: 'e2e', globalSetup: './e2e/global-setup.ts', use: { baseURL: env.APP_URL },
  webServer: { command: 'node .output/server/index.mjs', url: `${env.APP_URL}/api/v1/settings/public`, env, reuseExistingServer: !process.env.CI },
  projects: [{ name: 'setup', testMatch: /auth\.setup\.ts/ }, ...matrix.map(p => ({ ...p, dependencies: ['setup'] }))],
})

// e2e/a11y.ts: fixture compartida
import { test as base, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { known } from './a11y-known'
export const test = base.extend<{ audit: (label: string) => Promise<void> }>({
  audit: async ({ page }, use, info) => {
    await use(async (label) => {
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
      await info.attach(`axe-${label}`, { body: JSON.stringify(r, null, 2), contentType: 'application/json' })
      const blocking = r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')
      const unknown = r.violations.filter(v => !blocking.includes(v) && !known.has(v.id))
      expect(blocking.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' | ')}`)).toEqual([])
      expect(unknown.map(v => v.id)).toEqual([])
      const hScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
      expect(hScroll, 'horizontal page scroll').toBe(false)
    })
  },
})

// e2e/pages.spec.ts: una comprovació de pàgina
import { test } from './a11y'
test.use({ storageState: 'e2e/.auth/admin.json' })
test('planning: grid and new-block dialog', async ({ page, audit }) => {
  await page.goto('/planning')
  await page.getByRole('button', { name: /nou bloc/i }).waitFor()
  await audit('planning')
  await page.getByRole('button', { name: /nou bloc/i }).click()
  await page.getByRole('dialog').waitFor()
  await audit('planning-dialog')
})

// e2e/keyboard.spec.ts: una comprovació de teclat (sense punter)
import { test, expect } from '@playwright/test'
test.use({ storageState: 'e2e/.auth/admin.json', viewport: { width: 1280, height: 800 } })
const focusVisible = (page) => page.evaluate(() => {
  const s = getComputedStyle(document.activeElement!)
  return s.outlineStyle !== 'none' && s.outlineWidth !== '0px' || s.boxShadow !== 'none'
})
test('create and move a planned block with the keyboard only', async ({ page }) => {
  await page.goto('/planning')
  const trigger = page.getByRole('button', { name: /nou bloc/i })
  await trigger.focus(); expect(await focusVisible(page)).toBe(true)
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator(':focus')).toHaveCount(1)          // focus inside the dialog
  // TaskSelect: Tab to it and pick the first option by keyboard (exact keys depend on the component)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Tab'); await page.keyboard.type('2026-11-11')  // date
  await page.keyboard.press('Tab'); await page.keyboard.type('0900')        // time
  await page.keyboard.press('Tab'); await page.keyboard.press('Control+A'); await page.keyboard.type('60')
  await page.keyboard.press('Enter')                                       // submit
  const block = page.locator('[data-block]', { hasText: '09:00' }).first()
  await expect(block).toBeVisible()
  await block.focus(); await page.keyboard.press('Enter')                  // edit form (Enter on a block)
  await expect(dialog).toBeVisible()
  await dialog.getByLabel(/inici/i).fill('11:00')                          // fill() is keyboard-equivalent input
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-block]', { hasText: '11:00' })).toHaveCount(1)
  await block.focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  // HTML restores focus to the opener on close (UNVERIFIED per browser)
})
```

Notes del patró: els selectors per nom accessible (`getByRole`, `getByLabel`) fan servir els textos catalans d'i18n. Si un selector no troba res, sovint és una troballa d'accessibilitat. Els passos de `TaskSelect` i el format de `type="date"`/`type="time"` depenen del component i del navegador (**UNVERIFIED**). S'han d'ajustar quan s'implementi.

## Riscos

- La llicència MPL-2.0 requereix la confirmació del propietari (l'axe és el motor de facto, i les alternatives també el porten a dins).
- Node 25 local no està a la llista oficial de Playwright. S'ha de fixar Node 24 o 26 per a `test:a11y` (CI i local).
- La primera execució segurament trobarà violacions (`time.vue` sense nom de diàleg, contrast als temes). El tiquet d'implementació ha de preveure corregir-les i no amagar-les amb `disableRules`.
- Cal baixar un navegador una vegada (CDN de Playwright o imatge oficial). En CI sense xarxa cal la memòria cau o la imatge.
