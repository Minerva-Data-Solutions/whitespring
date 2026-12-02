# 02 — Generació de PDF al servidor

> Recerca per al pla `accounting`, tiquet 02. Data: 2026-12-01. Fonts primàries: registre npm, PyPI, Docker Hub i GHCR (versions, dates, llicència declarada, mides), API de releases de GitHub, fitxers `LICENSE`, `NOTICE` i `CHANGELOG` dels repositoris, documentació oficial i, on la documentació calla, el codi font de la versió etiquetada. **No s'ha instal·lat ni executat cap eina**: aquí no hi ha cap mesura pròpia (rendiment, mides descomprimides, validació amb veraPDF, PDF byte a byte). El que no s'ha pogut comprovar en una font primària porta **UNVERIFIED**. Prince, wkhtmltopdf, Apache FOP, LaTeX i ReportLab no s'han revisat. Els requisits legals del document són feina del tiquet 01, no d'aquest.

## Resum

- **Tres famílies.** (a) Biblioteca JS dins del procés de Node: pdfmake, PDFKit, pdf-lib, @react-pdf/renderer, pdfme. (b) Binari a la imatge cridat com a subprocés: Typst. (c) Motor HTML: WeasyPrint (Python), Chromium (Puppeteer/Playwright) i Gotenberg (contenidor amb Chromium).
- **Llicències: cap GPL/AGPL al bundle en cap opció, però amb tres matisos.** pdfmake arrossega `sax` ≥ 1.4.2, que és **BlueOak-1.0.0** (permissiva, però fora de la llista MIT/BSD/Apache/ISC). Gotenberg 9 és MIT però incrusta `litho`, que és AGPL-3.0 i que el seu propietari distribueix sota MIT dins de Gotenberg: només com a contenidor a part. El binari de Typst és Apache-2.0, però porta incrustats tipus de lletra amb altres llicències, entre ells **un fitxer (NewCM10-Regular) sota GPL-3.0-or-later amb excepcions de font i de distribució**: no entra al bundle de Whitespring i es pot desactivar, però és dins del binari.
- **Taula de diverses pàgines amb capçalera repetida:** pdfmake (`headerRows`), PDFKit (`headerRows`, **només des de la 0.21.0, 2026-11-19**), Typst (`table.header`, repeteix per defecte) i pdfme (salts automàtics; repetició de capçalera UNVERIFIED). pdf-lib no té maquetació i @react-pdf/renderer no té component de taula. Als motors HTML és el `<thead>` (UNVERIFIED en font primària).
- **PDF etiquetat (accessible):** Typst l'escriu **per defecte** i pot exigir PDF/UA-1. PDFKit té l'API, però cal marcar el contingut a mà. Puppeteer té `tagged` (experimental, `true` per defecte); Playwright, `false`. WeasyPrint té `pdf_tags` (`false` per defecte). **pdfmake no etiqueta res**: accepta `tagged: true`, però el seu codi no crea cap estructura.
- **PDF/A-3 amb XML adjunt (camí cap a Factur-X):** Typst (`--pdf-standard a-3b` + `pdf.attach` amb `relationship` i `mime-type`), PDFKit i pdfmake (`subset: 'PDF/A-3b'` + `file`/`files`), WeasyPrint (exemple Factur-X a la documentació) i Gotenberg 9 (etapa `remediate` amb perfil `Factur-X` i ruta de validació). Chromium sol no fa ni PDF/A ni adjunts.
- **Tipus de lletra:** `@fontsource-variable/dm-sans` només porta WOFF2 partits per subconjunt (`latin`, `latin-ext`). Per al PDF cal el TTF de DM Sans (OFL-1.1, `google/fonts`). Typst 0.15 admet fonts variables i ajusta `wght` i `opsz` sol. @react-pdf diu que no les admet. A pdfmake, UNVERIFIED.
- **Seguretat:** pdfmake tracta les cadenes d'`image`, fonts i adjunts com a **URL o camí local i, per defecte, ho permet tot** (CVE-2026-26801, resolt amb `setUrlAccessPolicy`). Typst encapsula l'accés a fitxers dins del `--root` i no descarrega res tret dels paquets `@preview`. Els motors HTML carreguen recursos per URL i demanen llistes d'accés.
- **Pes:** biblioteca JS, uns quants MB; binari de Typst, 17 MB comprimit; Chromium, 132–208 MB comprimit; imatge de Gotenberg, 464–643 MB comprimida.

## Taula comparativa

| Opció | Versió (data) | Llicència | Runtime | Pes | Taula multipàgina | Etiquetat / PDF/UA | PDF/A | XML adjunt | Plantilla |
|---|---|---|---|---|---|---|---|---|---|
| **pdfmake** | 0.3.15 (2026-11-20) | MIT; dep. `sax` BlueOak-1.0.0 | JS pur, Node ≥ 20.19 | 11,97 MB desempaquetat (+ pdfkit) | `headerRows`, `dontBreakRows`, `keepWithHeaderRows` | No (només el flag) | `subset` PDF/A-1/2/3 (nivell b realista) | `files` → `doc.file()` | Objecte JSON (codi) |
| **PDFKit** | 0.21.0 (2026-11-20 a npm) | MIT | JS pur | 4,83 MB desempaquetat | `doc.table()` (0.17) + `headerRows` (0.21) | Sí, manual (`subset: 'PDF/UA'`) | 1b/1a/2b/2a/3b/3a | `doc.file()` amb `relationship` | Codi imperatiu |
| **pdf-lib** | 1.17.1 (2021-11-06) | MIT | JS pur | 19,46 MB desempaquetat | Sense maquetació | No | No | `attach()` amb `afRelationship` | Codi, coordenades |
| **@react-pdf/renderer** | 4.9.2 (2026-11-26) | MIT | JS + React 16.8–19 | 0,32 MB + 7 paquets `@react-pdf/*` + React | Sense taula; `fixed`, `wrap` | UNVERIFIED | UNVERIFIED | UNVERIFIED | JSX |
| **Typst CLI** | 0.15.1 (2026-07-17) | Apache-2.0; fonts incrustades GUST, DejaVu i una GPL-3.0+ amb excepcions | Binari Rust (subprocés) | 17,46 MB `tar.xz` x86_64-musl; 16,22 MB aarch64 | `table.header` / `table.footer` (repeteixen) | Sí, per defecte; `ua-1` | `a-1b`…`a-4e` | `pdf.attach` (`relationship`, `mime-type`) | Marcatge `.typ` |
| **WeasyPrint** | 70.0 (2026-09-08) | BSD-3-Clause; Pango (sistema), Pyphen (GPL/LGPL/MPL) | Python ≥ 3.10 + Pango ≥ 1.44 | Imatge pròpia; mida UNVERIFIED | `<thead>` (UNVERIFIED) | `pdf_tags`; `pdf/ua-1`, `pdf/ua-2` | `pdf/a-1b`…`4`, «no garantit» | `Attachment(relationship=…)` + XMP | HTML + CSS |
| **Chromium** (Puppeteer / Playwright) | Puppeteer 25.19.0 (2026-11-25); Playwright 1.65.1 (2026-11-13); Chrome 158.0.8127.88 | Apache-2.0 (controladors); Chromium BSD + tercers | Navegador | `chrome-headless-shell` 132 MB zip; `chrome` 208 MB zip | `<thead>` (UNVERIFIED) | `tagged` (experimental) | No | No | HTML + CSS |
| **Gotenberg** | 9.11.0 (2026-11-30) | MIT; incrusta `litho` (AGPL-3.0, relicenciat) | Contenidor (Go + Chromium) | 643 MB comprimit; `-chromium` 464 MB | Com Chromium | Etapa `remediate` | `remediate` (p. ex. `PDF/A-2b`) | `remediate` perfil `Factur-X` + `validate` | HTML + CSS per HTTP |
| **pdfme** | 6.2.8 (2026-10-21) | MIT | JS pur (sobre un fork de pdf-lib) | generador 0,07 MB + `schemas` 1,39 MB; dissenyador 22,6 MB | Taula amb salts automàtics | UNVERIFIED | UNVERIFIED | UNVERIFIED | JSON amb posicions + dissenyador visual |

## 1. Llicències i dependències

- **pdfmake 0.3.15**: MIT (`LICENSE`: «2014-2015 bpampuch, 2016-2026 liborm85»). Dependències: `pdfkit ^0.21.0`, `xmldoc ^2.0.3`, `linebreak ^2.0.0`, `@noble/hashes ^2.4.0`, `@pdfmake/svg-to-pdfkit ~0.2.0`, totes MIT. **`xmldoc 2.0.3` demana `sax ^1.4.3`, i `sax` és BlueOak-1.0.0 des de la 1.4.2 (2025-11-03); abans era ISC.** El paquet porta Roboto 3.016 (`fonts/Roboto/*.ttf`, sense fitxer de llicència propi al paquet: llicència de Roboto UNVERIFIED); al servidor no cal fer-la servir.
- **PDFKit 0.21.0**: MIT. Dependències: `fontkit ^3.0.0`, `fflate`, `png-js`, `linebreak`, `@noble/hashes`, `@noble/ciphers`, totes MIT; les de `fontkit` (`dfa`, `brotli`, `restructure`, `unicode-trie`, `unicode-properties`), també.
- **pdf-lib 1.17.1**: MIT. Dependències: `pako` (MIT AND Zlib), `tslib` (0BSD), `@pdf-lib/standard-fonts`, `@pdf-lib/upng`.
- **@react-pdf/renderer 4.9.2**: MIT. Fixa `pdfkit 0.21.0` i exigeix `react` com a *peer*. L'arbre complet de `@react-pdf/*` no s'ha revisat llicència per llicència (UNVERIFIED). Equivalent per a Vue: `@ceereals/vue-pdf` 0.3.1 (2026-03-24, MIT), fet sobre els paquets interns de `@react-pdf` i amb `patch-package` com a dependència. `vue-pdf` (4.3.0, 2021) és un visor, no un generador.
- **Typst 0.15.1**: Apache-2.0 (GitHub i etiqueta de la imatge oficial). El binari incrusta, via `typst-assets` (segons el seu `NOTICE`): Libertinus Serif (OFL-1.1), New Computer Modern (GUST Font License, tret de **NewCM10-Regular, que és GPL-3.0-or-later amb «Font Exception» i «Distribution Exception»**), DejaVu Sans Mono (llicència DejaVu), fonts Foxit (BSD-3-Clause) i perfils ICC (CC0-1.0). L'excepció de distribució diu que, si el programa que distribueix la font sense modificar-la té una llicència compatible amb la GPLv3, la font no fa que el programa quedi cobert per la GPL; l'excepció de font diu el mateix dels documents que la incrusten. És un binari a part, com el CLI de Codex, i `--ignore-embedded-fonts` fa que aquestes fonts no es facin servir, però continuen dins del fitxer. Per no distribuir-les caldria compilar Typst sense la *feature* `embedded-fonts` (existeix a `typst-cli/Cargo.toml`; compilar-lo és UNVERIFIED). Si això encaixa amb la regla «res de GPL al bundle; GPL només en un contenidor a part» és una lectura que ha de fer el propietari.
- **WeasyPrint 70.0**: BSD-3-Clause (`pyproject.toml`). Dependències Python: `pydyf`, `tinyhtml5`, `tinycss2`, `cssselect2` (llicència no declarada a PyPI: UNVERIFIED), `Pyphen` (GPL-2.0-or-later OR LGPL-2.1-or-later OR MPL-1.1), `Pillow` (MIT-CMU), `fonttools` (MIT), `cffi` (MIT-0). Necessita Pango i HarfBuzz del sistema (llicències de Pango i HarfBuzz UNVERIFIED aquí). No hi ha imatge Docker oficial: la documentació remet a imatges d'un tercer.
- **Puppeteer 25.19.0** i **Playwright 1.65.1**: Apache-2.0. Chromium: `LICENSE` de tipus BSD de «The Chromium Authors», amb components de tercers que no s'han revisat (UNVERIFIED).
- **Gotenberg 9.11.0**: MIT. El README de `litho` diu que és AGPL-3.0 i que «Gotenberg embeds litho and ships it under the MIT License, as its copyright owner allows». Fora de Gotenberg, `litho` és AGPL.
- **Biblioteques d'ajuda per a Factur-X a npm**: `@e-invoice-eu/core` 3.4.4 (WTFPL), `@stackforge-eu/factur-x` 1.5.0 (EUPL-1.2) i `node-zugferd` 0.1.1-beta.1 (MIT, beta de 2025-08). Les dues primeres queden fora de la llista de llicències.

## 2. Manteniment

- **pdfmake**: 16 versions 0.3.x durant el 2026 (0.3.0 l'1 de gener; 0.3.15 el 20 de novembre). Molt actiu, però amb canvis incompatibles a la 0.3.0 i una correcció de seguretat a la 0.3.6 (CVE-2026-26801). El darrer canvi de la branca principal és del 2026-11-28.
- **PDFKit**: 0.18.0 → 0.21.0 durant el 2026; la 0.20.0 (2026-08-23) porta sis canvis marcats `[BREAKING CHANGE]`. `fontkit` 3.0.0 és del 2026-11-11.
- **pdf-lib**: darrera versió el 2021-11-06 i darrer *push* el 2024-07-17. De fet, sense manteniment. Forks vius: `@cantoo/pdf-lib` 2.11.1 (2026-09-15, MIT) i `@pdfme/pdf-lib`.
- **@react-pdf/renderer**: actiu (4.9.2 el 2026-11-26).
- **Typst**: 0.15.0 el 2026-06-15 i 0.15.1 el 2026-07-17; la branca principal té activitat d'avui. És **pre-1.0 i trenca entre versions menors**: la 0.15.0 elimina `pdf.embed` (ara `pdf.attach`), `path` i `pattern`, i avisa de desplaçaments silenciosos de maquetació. La plantilla ha d'anar lligada a una versió exacta del binari.
- **WeasyPrint**: 70.0 el 2026-09-08, actiu. **Gotenberg**: sis versions entre el 22 i el 30 de novembre de 2026; la sèrie 9 és nova i `litho` es declara «pre-1.0».
- **pdfme**: 6.2.8 el 2026-10-21, actiu.

## 3. Pes i runtime

- **JS pur** (pdfmake, PDFKit, pdf-lib, @react-pdf, pdfme): s'executen dins del procés de Node, sense binaris. Les mides de la taula són les del paquet desempaquetat a npm, que inclou compilacions per a navegador; el que acaba a `.output` de Nitro és menys, però no s'ha mesurat (UNVERIFIED). PDFKit 0.21.0 corregeix un error que feia fallar el build de Node quan un *bundler* l'incrustava (`Cannot find module '#standard-fonts/Helvetica'`); que pdfmake 0.3.15 es deixi empaquetar per Nitro sense tocar res és UNVERIFIED.
- **Typst**: un sol binari. Hi ha builds `x86_64-unknown-linux-musl` (17,46 MB `tar.xz`) i `aarch64-unknown-linux-musl` (16,22 MB), i una imatge oficial `ghcr.io/typst/typst:0.15.1` amb el binari a `/bin/typst`. La mida descomprimida i que el binari musl funcioni sobre `node:26.13.0-trixie-slim` sense res més són UNVERIFIED (no s'ha baixat).
- **WeasyPrint**: intèrpret de Python, Pango, HarfBuzz i fontconfig. Voldria un contenidor propi, que hauríem de construir i mantenir nosaltres.
- **Chromium**: Puppeteer 25 demana Node ≥ 22.12 i baixa Chrome for Testing (`chrome-linux64.zip`, 208 MB; `chrome-headless-shell-linux64.zip`, 132 MB), a més de les biblioteques del sistema. `@playwright/test` 1.65.0 ja és al repositori, però només com a dependència de proves.
- **Gotenberg**: imatge `gotenberg/gotenberg:9.11.0`, 643 MB comprimida (amd64); `9.11.0-chromium`, 464 MB. La documentació demana un mínim de 512 Mi de memòria. Seria un servei més al Compose.

## 4. Maquetació: taula, capçalera, peu i pàgines

- **pdfmake**: `headerRows: 1` repeteix la capçalera a cada pàgina; `dontBreakRows` manté cada fila sencera; `keepWithHeaderRows` evita una capçalera orfe. La 0.3.15 afegeix `unbreakableOverflow: 'error'` per fallar si un bloc no hi cap. La capçalera i el peu de pàgina són funcions `(currentPage, pageCount, pageSize)`. Porta un node `qr` propi.
- **PDFKit**: `doc.table()` existeix des de la 0.17.0 (2025-04-12) i `headerRows` des de la 0.21.0, fa dotze dies. El peu amb «pàgina X de Y», els totals que no es poden partir i el flux de blocs s'han de programar a mà.
- **pdf-lib**: només dibuixa text, imatges i camins en coordenades. No hi ha flux, ni salts de pàgina, ni taules.
- **@react-pdf/renderer**: `fixed` repeteix un element a totes les pàgines i `wrap={false}` impedeix partir-lo. La documentació no descriu cap component de taula: s'ha de construir amb `View`.
- **Typst**: `table.header(repeat: true)` i `table.footer(repeat: true)` per defecte; la documentació recomana fer-los servir sempre perquè també porten les metadades d'accessibilitat de la taula. Peu de pàgina i numeració, amb les funcions de pàgina i els comptadors del llenguatge.
- **Motors HTML**: CSS de mitjans paginats. La documentació de WeasyPrint avisa que «Tables are known to be slow, especially when they are rendered on multiple pages». A Chromium, la capçalera i el peu d'impressió són plantilles HTML a part: «Script tags inside templates are not evaluated» i «Page styles are not visible inside templates» (Playwright), amb les classes `pageNumber` i `totalPages`.
- **pdfme**: la taula insereix salts de pàgina automàtics només si el `basePdf` és una pàgina en blanc definida per mides. Les imatges de les cel·les només poden ser PNG o JPEG.

## 5. Tipus de lletra, logotip i Unicode

- **DM Sans**: el paquet del repositori (`@fontsource-variable/dm-sans` 5.3.0, OFL-1.1) només conté WOFF2 variables partits en `latin` i `latin-ext`. A `google/fonts` hi ha `ofl/dmsans/DMSans[opsz,wght].ttf` (240 KB) i la cursiva (285 KB), i a `googlefonts/dm-fonts` hi ha instàncies estàtiques (`DMSans-Regular.ttf`, 78 KB). Cal afegir aquests TTF al repositori amb el seu `OFL.txt`.
- **PDFKit / pdfmake**: `fontkit` llegeix TTF, OTF, WOFF, WOFF2, TTC i dfont, i n'incrusta un subconjunt. `fontkit` 3.0.0 afegeix «Encode subsets of fonts with set variations», i PDFKit 0.20.0 accepta una instància `Font` de fontkit ja preparada. A pdfmake, les fonts es declaren per família amb quatre estils (`normal`, `bold`, `italics`, `bolditalics`) com a camins o, des de la 0.3.14, com a `Buffer`. Que pdfmake triï una instància d'una font variable és **UNVERIFIED**: el camí segur són TTF estàtics.
- **@react-pdf/renderer**: només TTF i WOFF, i la seva documentació diu que les fonts variables OpenType no funcionen bé i que cal registrar cada pes com a font estàtica.
- **Typst**: llegeix TTF i OTF (no WOFF2; UNVERIFIED en font primària, però la documentació de la 0.15 només parla de fitxers de font i de `--font-path`). La 0.15.0 admet fonts variables: els eixos `ital`, `slnt`, `wght`, `wdth` i `opsz` es fixen sols a partir del pes, l'estil i la mida del text. Amb `--ignore-system-fonts`, `--ignore-embedded-fonts` i `--font-path` només existeixen les fonts que hi posem.
- **Logotip**: Typst admet PNG, JPG, GIF, SVG, WebP i PDF, des de camí o bytes, amb paràmetre `alt`. pdfmake admet JPEG i PNG (els formats de PDFKit), i SVG amb el node `svg` (cadena de text, via `@pdfmake/svg-to-pdfkit`; no accepta un camí de fitxer). PDFKit sol només JPEG i PNG, més camins SVG solts. WeasyPrint dibuixa l'SVG com a vector. Un SVG és contingut actiu en potència (referències externes, `<use>` niats): pdfmake 0.3.12–0.3.14 va corregir SVG que se saltaven `setLocalAccessPolicy` i desbordaments per `<use>` niats.
- **Unicode**: català, castellà i anglès són Latin-1 més «€», coberts pel subconjunt `latin` de DM Sans. Totes les opcions treballen en Unicode amb una font incrustada. Les 14 fonts estàndard de PDF no serveixen: no s'incrusten i PDF/A les prohibeix (documentació de PDFKit).

## 6. Accessibilitat, PDF/A i factura electrònica

- **Typst**: «By default, Typst will always write Tagged PDF». `--pdf-standard` accepta versions 1.4–2.0, perfils PDF/A `a-1b`…`a-4e` i `ua-1`, i des de la 0.15 diversos estàndards compatibles alhora (per exemple PDF/UA-1 i PDF/A-2a); si el document no pot complir-los, la compilació falla. `pdf.attach(path, data, relationship: "source" | "data" | "alternative" | "supplement", mime-type:, description:)`: la relació només s'escriu amb PDF/A-3, i la documentació posa ZUGFeRD/Factur-X com a exemple. Que el resultat validi com a Factur-X és **UNVERIFIED**: Factur-X demana, a més, metadades XMP amb un esquema d'extensió propi, i la documentació de Typst no diu com afegir-les.
- **PDFKit**: `subset: 'PDF/A-1b' … 'PDF/A-3a'` i `'PDF/UA'`, `tagged: true`, `lang`, `displayTitle`, i una API d'estructura (elements, contingut marcat, artefactes, `type` de cel·la a les taules). L'accessibilitat és una llista de tasques manual, que inclou escriure els espais finals de cada fragment. `doc.file(src, { type, description, relationship, hidden })` i `appendXML()` per a l'XMP. La 0.15.2 va corregir la conformitat PDF/A-3 dels adjunts, i la branca principal porta una correcció de PDF/UA encara no publicada.
- **pdfmake**: `subset` amb els mateixos valors, `tagged`, `displayTitle`, `language`, i `files: { nom: { src, name, description } }`. Al codi de la 0.3.15, `Printer.js` passa l'objecte sencer a `pdfKitDoc.file(file.src, file)`, de manera que `relationship` i `type` haurien d'arribar a PDFKit tot i no estar documentats (**UNVERIFIED** sense prova). **A `src/` no hi ha cap crida a l'API d'estructura de PDFKit**: `tagged: true` només activa la marca. Conclusió pròpia: amb pdfmake no hi ha PDF/UA ni PDF/A de nivell «a»; PDF/A-3b sí que és plausible (validació UNVERIFIED). pdfmake no exposa `appendXML`.
- **pdf-lib**: `attach()` amb `afRelationship` i `mimeType`, però no declara PDF/A ni etiqueta. Serviria per postprocessar un PDF, no per generar-lo.
- **WeasyPrint**: `--pdf-variant` (`pdf/a-1b`…, `pdf/ua-1`, `pdf/ua-2`), `--pdf-tags`, `--xmp-metadata` i adjunts amb relació. La documentació porta un exemple complet de Factur-X (XML adjunt amb `relationship="Data"`, RDF com a XMP, `pdf/a-3b`) i avisa: «Even if WeasyPrint tries to generate valid documents, the result is not guaranteed».
- **Chromium**: `tagged` i `outline` a `page.pdf()`. Les opcions de Puppeteer 25.19.0 no inclouen ni PDF/A ni adjunts.
- **Gotenberg 9**: és l'única opció que **genera i valida**. `stages=[{"op":"remediate","profile":"Factur-X","xml":"invoice.xml","level":"EN 16931"}]` a la ruta d'HTML retorna un PDF/A-3 amb `factur-x.xml`, i `/forms/pdf/validate` el comprova. La capçalera `Gotenberg-Remediation-Residual: 0` indica conformitat.
- **XML sense PDF**: UBL, Facturae o un CII solt són fitxers XML que es generen i s'exporten a part; no depenen del motor de PDF.

## 7. Plantilla i ajustos de l'operador

- **Codi** (pdfmake, PDFKit, pdf-lib, @react-pdf): la plantilla és TypeScript dins del bundle. L'operador només pot canviar el que el servei exposi com a configuració (logotip, color, textos del peu, dades bancàries). A pdfmake la definició és un objecte JSON, fàcil de provar sense obrir cap PDF. @react-pdf afegiria React a una aplicació Vue només per a això.
- **Marcatge Typst**: un fitxer `.typ` de text, llegible, amb paràmetres. Les dades entren per `sys.inputs` (`--input clau=valor`, sempre cadenes) o per un fitxer JSON dins del `--root`. Un operador podria muntar la seva pròpia plantilla en un volum sense fer un *fork*; és codi de l'operador, però tancat al `--root` i sense xarxa.
- **HTML + CSS** (WeasyPrint, Chromium, Gotenberg): és el format que més gent sap tocar, i també el de més risc: qualsevol text sense escapar és HTML.
- **pdfme**: plantilla JSON amb camps posicionats sobre un `basePdf` i un dissenyador visual (`@pdfme/ui`, fet amb React i antd). És l'únic amb edició visual per a no programadors, però el model és de posicions fixes i el dissenyador pesa 22,6 MB.

## 8. Rendiment i determinisme

- **Rendiment**: cap xifra d'aquest document és mesurada (**UNVERIFIED** per a totes les opcions). Dades de font primària: WeasyPrint es declara lent («often slower than other web engines»), sobretot amb taules de diverses pàgines; Gotenberg i Chromium arrenquen un navegador; pdfmake i PDFKit maqueten de manera síncrona dins del procés de Node, i per tant ocupen el bucle d'esdeveniments mentre dura; Typst és un procés a part que es pot limitar en temps i matar.
- **Determinisme**: Typst té `--creation-timestamp` i `SOURCE_DATE_EPOCH`, i la 0.15.0 corregeix que el fus horari local afectés les dates fixades. PDFKit posa `CreationDate: new Date()` i calcula l'identificador del fitxer amb un hash de `info`: fixant `info.creationDate` (pdfmake) o `info.CreationDate` (PDFKit), l'identificador queda fix. WeasyPrint té `--pdf-identifier`. Que dues execucions donin els mateixos bytes és UNVERIFIED en tots els casos.

## 9. Seguretat

- **pdfmake**: des de la 0.3.0 baixa fonts, imatges i adjunts per `http(s)://` també a Node, i llegeix camins locals. `setUrlAccessPolicy()` (0.3.6, «addresses a potential server vulnerability CVE-2026-26801») i `setLocalAccessPolicy()` (0.3.8) són opcionals: sense elles, el codi només escriu un avís («No URL access policy defined…») i ho permet. Cal denegar totes les URL, limitar els camins al directori de fonts i passar el logotip com a `Buffer`, mai com a cadena que vingui d'un usuari.
- **PDFKit i pdf-lib**: no baixen res. Llegeixen el camí que se'ls passa.
- **Typst**: «For security and reproducibility reasons, Typst encapsulates file access»: un camí fora del `--root` és un error. L'única xarxa és la descàrrega de paquets `@preview` (opció `--cert` «when making network requests»), que no es produeix si la plantilla no n'importa cap. Les dades entren com a cadenes o JSON i no s'avaluen com a marcatge si la plantilla no fa `eval`. La 0.15.0 limita la profunditat de l'analitzador per evitar desbordaments de pila. Un bucle infinit a la plantilla s'ha de tallar amb un límit de temps.
- **WeasyPrint**: la seva documentació enumera els riscos amb HTML no fiable: lectura de `file://`, peticions sense fi, bucles infinits, valors enormes i fuites d'informació del sistema. Recomana un `URLFetcher` propi i un contenidor amb límits.
- **Chromium / Gotenberg**: Gotenberg, tal com ve, «asks for no credentials and reaches any address its network reaches». Cal autenticació, llistes d'accés de sortida i desactivar JavaScript (`CHROMIUM_DISABLE_JAVASCRIPT`), i mantenir el servei fora de la xarxa pública.
- **Per a qualsevol opció**: el logotip ha de ser un fitxer pujat i validat pel contingut, no la `logo_url` externa d'avui; generar el PDF no ha de fer mai cap petició de xarxa.

## Proposta INICIAL per a Whitespring

**Recomanada: Typst CLI 0.15.1, com a binari fixat a la imatge i cridat com a subprocés** (el mateix patró que el CLI de Codex). Motius:

- És l'única opció lleugera que compleix sola els criteris del tiquet: **PDF etiquetat per defecte**, PDF/UA-1 i PDF/A-3 exigits en compilar, i `pdf.attach` amb relació i tipus MIME per a un XML futur. La regla `ponlytail` diu que la simplicitat no pot anar contra l'accessibilitat, i pdfmake no pot etiquetar.
- Apache-2.0 (amb el matís de les fonts incrustades, més avall), 17 MB comprimit, sense contenidor nou ni navegador.
- DM Sans variable funciona directament des de la 0.15, amb `opsz` automàtic, i la capçalera de la taula es repeteix per defecte.
- És segura per construcció: accés a fitxers tancat al `--root`, sense xarxa, i el procés es pot limitar i matar sense bloquejar Node.
- La plantilla és un fitxer de text que es pot revisar i, més endavant, substituir sense *fork*.

Com encaixaria (INICIAL):

- `server/services/pdf/` construeix un JSON amb el document ja calculat (imports com a cadenes decimals, textos i18n resolts) i crida `typst compile` amb `--root`, `--font-path`, `--ignore-system-fonts`, `--ignore-embedded-fonts`, `--pdf-standard`, `--creation-timestamp` i sortida per `stdout`. El binari no calcula res.
- La plantilla, el JSON i el logotip han de ser dins del `--root`: un directori temporal per petició, que s'esborra en acabar.
- Límit de temps, límit de concurrència i cap paquet `@preview`. Els textos d'usuari entren sempre com a cadenes, mai amb `eval`.
- A la imatge: `COPY --from=ghcr.io/typst/typst:0.15.1 /bin/typst` o descàrrega del `tar.xz` amb *checksum*, amb `ARG TYPST_VERSION`. Fora de la imatge, una variable `TYPST_BIN`, i un error `pdf_unavailable` clar si el binari no hi és.
- Un codi QR, si el tiquet 01 el demana, es genera a Node com a SVG i es passa com a imatge.

**Cal elevar-ho al propietari**, per dos motius:

- És una dependència obligatòria nova per a una funció central (el PDF de la factura), i afegeix una fila a la taula d'stack d'AGENTS.md. A diferència de Codex, no és opcional, i les proves i el desenvolupament local necessiten el binari.
- El binari oficial porta dins un tipus de lletra GPL-3.0-or-later amb excepcions (secció 1). Whitespring no el fa servir ni l'enllaça, però el distribuiria dins de la seva imatge. Sortides: acceptar-ho com a binari a part, compilar Typst sense `embedded-fonts`, o triar la segona opció.

**Abans de confirmar-ho, una prova curta ha de respondre el que aquí és UNVERIFIED**: temps per a una factura d'una i de deu pàgines; validació amb veraPDF de PDF/A-3b i PDF/UA-1; mateixos bytes en dues execucions; DM Sans variable amb accents i «€»; el binari musl sobre `node:26.13.0-trixie-slim` en amd64 i arm64.

**Segona opció: pdfmake 0.3.15** (JS pur, dins del procés). És el camí més simple d'operar: cap binari, proves sobre l'objecte de definició, `headerRows`, peu amb pàgina X de Y, SVG, QR i PDF/A-3b amb adjunts. Queda segona per quatre motius:

- No genera PDF etiquetat, i no hi ha manera d'afegir-lo sense baixar a PDFKit.
- Per defecte baixa URL i llegeix fitxers locals: cal configurar les dues polítiques i no oblidar-les mai.
- Arrossega `sax` amb llicència BlueOak-1.0.0, que demana una excepció del propietari. Forçar `sax` 1.4.1 (la darrera ISC) amb `overrides` queda fora del rang `^1.4.3` que demana `xmldoc` (UNVERIFIED que funcioni).
- És una 0.x amb setze versions en onze mesos.

Si el propietari no vol un binari per a una funció central, pdfmake és la tria; i si a més cal PDF etiquetat, llavors PDFKit 0.21.0 directament, amb més codi de maquetació.

**Descartades**:

- **Gotenberg 9** és la millor per a Factur-X validat, però afegeix 464–643 MB, un navegador i una superfície HTML. Queda com a FUTUR: contenidor opcional a part, com ClamAV, el dia que la factura electrònica sigui obligatòria.
- **Puppeteer / Playwright**: el mateix pes, sense PDF/A ni adjunts.
- **WeasyPrint**: un altre runtime, sense imatge oficial, i lent amb taules llargues segons la seva pròpia documentació.
- **@react-pdf/renderer**: React dins d'una aplicació Vue, sense taula ni fonts variables.
- **pdf-lib**: sense manteniment des del 2021 i sense maquetació.
- **pdfme**: model de posicions fixes, i el dissenyador és React + antd.

## Fonts

- pdfmake: [npm](https://registry.npmjs.org/pdfmake) · [LICENSE](https://github.com/bpampuch/pdfmake/blob/master/LICENSE) · [CHANGELOG](https://github.com/bpampuch/pdfmake/blob/master/CHANGELOG.md) · [taules](https://pdfmake.github.io/docs/0.3/document-definition-object/tables/) · [PDF/A](https://pdfmake.github.io/docs/0.3/document-definition-object/pdfa/) · [adjunts](https://pdfmake.github.io/docs/0.3/document-definition-object/attachments/) · [SVG](https://pdfmake.github.io/docs/0.3/document-definition-object/svgs/) · [capçaleres i peus](https://pdfmake.github.io/docs/0.3/document-definition-object/headers-footers/) · [mètodes de servidor i polítiques d'accés](https://pdfmake.github.io/docs/0.3/getting-started/server-side/methods/) · codi 0.3.15: [`src/Printer.js`](https://cdn.jsdelivr.net/npm/pdfmake@0.3.15/src/Printer.js), [`src/base.js`](https://cdn.jsdelivr.net/npm/pdfmake@0.3.15/src/base.js), [`src/URLResolver.js`](https://cdn.jsdelivr.net/npm/pdfmake@0.3.15/src/URLResolver.js), [`src/PDFDocument.js`](https://cdn.jsdelivr.net/npm/pdfmake@0.3.15/src/PDFDocument.js)
- `sax` i `xmldoc`: [sax a npm](https://registry.npmjs.org/sax) · [xmldoc a npm](https://registry.npmjs.org/xmldoc)
- PDFKit: [npm](https://registry.npmjs.org/pdfkit) · [LICENSE](https://github.com/foliojs/pdfkit/blob/master/LICENSE) · [CHANGELOG](https://github.com/foliojs/pdfkit/blob/master/CHANGELOG.md) · documentació 0.21.0: [getting_started (PDF/A)](https://github.com/foliojs/pdfkit/blob/v0.21.0/docs/getting_started.md), [accessibility](https://github.com/foliojs/pdfkit/blob/v0.21.0/docs/accessibility.md), [table](https://github.com/foliojs/pdfkit/blob/v0.21.0/docs/table.md), [attachments](https://github.com/foliojs/pdfkit/blob/v0.21.0/docs/attachments.md), [text (fonts)](https://github.com/foliojs/pdfkit/blob/v0.21.0/docs/text.md), [images](https://github.com/foliojs/pdfkit/blob/v0.21.0/docs/images.md) · [`lib/security.js`](https://github.com/foliojs/pdfkit/blob/v0.21.0/lib/security.js) · [`lib/mixins/metadata.js`](https://github.com/foliojs/pdfkit/blob/v0.21.0/lib/mixins/metadata.js)
- fontkit: [npm](https://registry.npmjs.org/fontkit) · [release v3.0.0](https://github.com/foliojs/fontkit/releases/tag/v3.0.0) · [README](https://github.com/foliojs/fontkit/blob/v3.0.0/README.md)
- pdf-lib: [npm](https://registry.npmjs.org/pdf-lib) · [repositori](https://github.com/Hopding/pdf-lib) · [README 1.17.1](https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/README.md) · [`FileEmbedder.d.ts`](https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/cjs/core/embedders/FileEmbedder.d.ts) · [@cantoo/pdf-lib](https://registry.npmjs.org/@cantoo%2fpdf-lib)
- @react-pdf/renderer: [npm](https://registry.npmjs.org/@react-pdf%2frenderer) · [LICENSE](https://github.com/diegomura/react-pdf/blob/master/LICENSE) · [fonts](https://react-pdf.org/fonts) · [page wrapping](https://react-pdf.org/docs/v4/advanced/page-wrapping) · [components](https://react-pdf.org/components) · [@ceereals/vue-pdf](https://registry.npmjs.org/@ceereals%2fvue-pdf)
- Typst: [release v0.15.1](https://github.com/typst/typst/releases/tag/v0.15.1) · [changelog 0.15.0](https://typst.app/docs/changelog/0.15.0/) · [changelog 0.15.1](https://typst.app/docs/changelog/0.15.1/) · [PDF](https://typst.app/docs/reference/pdf/) · [`pdf.attach`](https://typst.app/docs/reference/pdf/attach/) · [`table`](https://typst.app/docs/reference/model/table/) · [`path` i arrel del projecte](https://typst.app/docs/reference/foundations/path/) · [`sys.inputs`](https://typst.app/docs/reference/foundations/sys/) · [`image`](https://typst.app/docs/reference/visualize/image/) · [paquets](https://typst.app/docs/reference/scripting/) · [arguments del CLI](https://github.com/typst/typst/blob/v0.15.1/crates/typst-cli/src/args.rs) · [Dockerfile](https://github.com/typst/typst/blob/v0.15.1/Dockerfile) · [NOTICE de typst-assets](https://github.com/typst/typst-assets/blob/main/NOTICE)
- WeasyPrint: [PyPI](https://pypi.org/project/weasyprint/) · [`pyproject.toml`](https://github.com/Kozea/WeasyPrint/blob/main/pyproject.toml) · [first steps (instal·lació i seguretat)](https://doc.courtbouillon.org/weasyprint/stable/first_steps.html) · [common use cases (PDF/A, Factur-X, rendiment)](https://doc.courtbouillon.org/weasyprint/stable/common_use_cases.html) · [API](https://doc.courtbouillon.org/weasyprint/stable/api_reference.html)
- Chromium: [PDFOptions de Puppeteer](https://pptr.dev/api/puppeteer.pdfoptions) · [puppeteer a npm](https://registry.npmjs.org/puppeteer) · [`page.pdf` de Playwright](https://playwright.dev/docs/api/class-page#page-pdf) · [playwright a npm](https://registry.npmjs.org/playwright) · [Chrome for Testing](https://googlechromelabs.github.io/chrome-for-testing/last-known-good-versions-with-downloads.json) · [LICENSE de Chromium](https://chromium.googlesource.com/chromium/src/+/main/LICENSE)
- Gotenberg: [releases](https://github.com/gotenberg/gotenberg/releases) · [README](https://github.com/gotenberg/gotenberg/blob/main/README.md) · [litho (llicència)](https://github.com/gotenberg/litho) · [etiquetes a Docker Hub](https://hub.docker.com/r/gotenberg/gotenberg/tags) · [instal·lació](https://gotenberg.dev/docs/getting-started/installation) · [factura electrònica](https://gotenberg.dev/docs/cookbook/e-invoice) · [seguretat](https://gotenberg.dev/docs/operate/secure)
- pdfme: [@pdfme/generator](https://registry.npmjs.org/@pdfme%2fgenerator) · [@pdfme/ui](https://registry.npmjs.org/@pdfme%2fui) · [getting started](https://pdfme.com/docs/getting-started) · [taules](https://pdfme.com/docs/tables)
- Factur-X a npm: [@e-invoice-eu/core](https://registry.npmjs.org/@e-invoice-eu%2fcore) · [@stackforge-eu/factur-x](https://registry.npmjs.org/@stackforge-eu%2ffactur-x) · [node-zugferd](https://registry.npmjs.org/node-zugferd)
- DM Sans: [`ofl/dmsans` a google/fonts](https://github.com/google/fonts/tree/main/ofl/dmsans) · [googlefonts/dm-fonts](https://github.com/googlefonts/dm-fonts) · `node_modules/@fontsource-variable/dm-sans/metadata.json` (repositori)
