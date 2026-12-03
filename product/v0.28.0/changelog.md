# Changelog — v0.28.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **construïda, sense publicar** (2026-12-03).

## [0.28.0] — sense publicar

### Added

- Actius i amortitzacions, només amb la marca de comptabilitat ([brief](../features/accounting-assets.md),
  [spec](../specs/accounting-assets.md)):
  - **Configuració:** sis categories d'actiu inicials editables (material o intangible, vida per defecte en mesos i rang
    opcional en anys) per a qualsevol persona o agent amb la marca; a cada societat, l'«Amortització» (primer mes per dies
    o sencer, i llindar per suggerir convertir una despesa en actiu), que només canvia un admin; sèrie d'inventari
    `A-{N:4}` per a cada societat, també per a les noves.
  - **Quadre:** càlcul lineal mensual al servidor, exacte al cèntim (acumulat objectiu arrodonit), amb inici a mig mes,
    revisions de vida i residual, actius que ja eren en ús i baixa a mig mes; vista prèvia sense desar
    (`POST /accounting/asset-preview`) amb avís de vida fora del rang de la categoria.
  - **Actius:** taules `assets` i `asset_revisions` (amb les columnes de baixa i d'origen des del principi); registrar un
    actiu nou o un que ja era en ús (amortització anterior fins a final d'un mes) amb el número d'inventari següent de la
    societat, consecutiu encara que se'n registrin dos alhora; fitxa amb el quadre calculat en llegir-la, l'estat
    (en amortització, amortitzat, donat de baixa, arxivat), l'acumulat i el valor net d'avui i la persona que el té;
    llista amb filtres, cursor i totals dels actius en ús per moneda; editar amb `version` (els camps fiscals no canvien
    en un actiu donat de baixa); arxivar un error amb motiu i restaurar-lo (`GET|POST /assets`, `GET|PATCH /assets/{id}`,
    `POST /assets/{id}/archive|restore`). Pestanya «Actius» a Comptabilitat, fitxa amb la vista prèvia del quadre mentre
    s'escriu i «Nou actiu» a la paleta d'ordres.
  - **Des d'una despesa:** `POST /expenses/{id}/assets` converteix una despesa registrada, activa, completa i sense
    projecte en 1–20 actius (adquirits el dia del document i enllaçats amb la despesa) en una transacció i amb
    `Idempotency-Key`; els actius d'una despesa mai sumen més que el seu cost, ni amb dues conversions alhora
    (`409 asset_cost_exceeds_expense` amb `available`). Fitxa de despesa amb «Actius» (enllaços, «Converteix en actiu» i
    l'avís quan supera el llindar de la societat) i el diàleg `ConvertToAssetsDialog` (cost repartit a parts iguals).
  - **Revisions i baixa:** `POST /assets/{id}/revisions` canvia la vida útil i/o el residual des d'un mes (posterior a
    l'inici o al mes de l'amortització anterior i a l'última revisió; `400 invalid_revision`), amb motiu i avís de rang,
    sense tocar el que ja s'ha amortitzat. `POST /assets/{id}/disposal` dona de baixa (venda, rebuig, pèrdua o donació;
    import i factura emesa de la mateixa societat opcionals, `400 invalid_invoice`; data des de l'inici i no d'abans del
    mes de l'última revisió, `400 invalid_disposal_date`) i en calcula el resultat; `DELETE /assets/{id}/disposal` la
    desfà (`409 already_disposed` / `not_disposed`). Totes dues porten `confirm: 'destructive'` i `Idempotency-Key` a les
    altes; auditoria `asset.revise`, `asset.dispose`, `asset.undispose`. A la fitxa: «Revisa la vida útil»
    (`ReviseAssetDialog`), «Dona de baixa» (`DisposeAssetDialog`, factura triada amb `SearchPicker`), la llista de
    revisions i la targeta «Baixa» amb el resultat en paraules i «Desfés la baixa».
  - **Període tancat:** el període tancat de la societat (`expenses_closed_until`) també protegeix l'amortització: crear
    (també des d'una despesa), arxivar, restaurar o canviar un camp fiscal d'un actiu que comença a amortitzar a
    Whitespring en el període (abans o després del canvi), una revisió des d'un mes que hi toca i una baixa (o desfer-la)
    amb data dins el període responen `409 period_closed`; també canviar la prorrata d'una societat amb actius que hi
    amortitzen. Els camps no fiscals sempre canvien. Les escriptures d'actius llegeixen la data amb la fila de la
    societat `FOR SHARE` i tancar la pren `FOR UPDATE`: no es creuen. `Asset` porta `periodClosedUntil`; la fitxa ho diu
    i no ofereix el que fallaria. Convertir una despesa datada dins el període també respon `409 period_closed`, encara
    que els actius comencin després (el seu cost passaria dels costos del període a les inversions).
  - **Fitxers:** `POST|GET /assets/{id}/files` i `GET|DELETE /asset-files/{id}` (la garantia, una foto del número de
    sèrie) amb la mateixa política de tipus, mida i antivirus que els justificants, sense origen; retirar desvincula i
    mai esborra del disc (`confirm: 'destructive'`); un actiu arxivat no n'accepta ni en perd (`409 asset_archived`);
    el període tancat no hi aplica. Auditoria `asset.file_add|file_detach` amb l'id del fitxer. La fitxa té «Fitxers» i
    enllaça els justificants de compra de la despesa.
  - **Exportacions:** `GET /assets/register?legalEntityId&year` (un actiu per fila: acumulat a l'inici, amortització de
    l'any, acumulat i valor net a final d'any o a la baixa, baixa i resultat, bé d'inversió, despesa i proveïdor;
    quadra amb el quadre i amb el resum de despeses; el desconegut d'un actiu anterior surt buit i marcat `unknown`) i
    `GET /assets/schedule?legalEntityId&from&to` (una fila per actiu i mes; com a molt 120 mesos,
    `400 invalid_month_range`). CSV per defecte (`asset-register-<any>.csv`, `asset-schedule-<de>-<a>.csv`) i JSON amb
    `format=json`; eines MCP en JSON. Una sola lectura REPEATABLE READ. «Exporta» a la llista d'actius.
  - **Agents i assistent:** un agent amb la marca gestiona actius per MCP sense cap proposta (convertir una despesa,
    revisar, donar de baixa, exportar en JSON); la configuració d'amortització i els fitxers queden a l'app. Les
    instruccions del servidor MCP expliquen el recorregut d'actius. L'assistent troba les eines d'actius amb frases en
    català i anglès («registra un actiu», «converteix la despesa en actiu», «dona de baixa el portàtil», «quadre
    d'amortització», «registre d'actius», «revisa la vida útil», «capitalize expense») i deixa pendents la baixa i
    arxivar fins que la persona les confirma; el nucli no canvia.
  - **Accessibilitat (A19):** `e2e/accounting-assets.spec.ts` (projectes `accounting-assets` 1280×900 i
    `accounting-assets-mobile` 375×812): convertir una despesa en tres actius, revisar la vida útil, donar de baixa amb
    factura i desfer-la, filtres i «Exporta» de la llista i «Nou actiu» des de la paleta, només amb el teclat. 13 vistes
    noves a `e2e/a11y.spec.ts` × 4, sense errors d'axe ni scroll horitzontal; dades fictícies d'actius a `e2e/seed.ts`.
  - Migració 0049 (`asset_categories`, `assets`, `asset_revisions`; `legal_entities.asset_proration` i
    `asset_suggest_threshold`; `number_series.kind` + `asset`) amb les sis categories i la sèrie `asset` de cada societat
    com a dades.

### Changed

- Revisió UI/UX del nasty judge (ronda 1, 2026-12-03; UI 6 → 7, UX 5 → 6): «Exporta» dins la pantalla al mòbil (també a Despeses), quadre que cap a 375 px i després de la fitxa, «Quota d'un mes sencer» i «Primer mes del quadre», avisos de període tancat per estat, valor net a la baixa, peu fix al diàleg de conversió, fórmula del resultat a la baixa, amortització anterior al principi del quadre, confirmació en canviar la prorrata, textos més clars; la pestanya triada es mostra al mòbil (`v-more`, compartit).
- Revisió UI/UX del nasty judge (ronda 2, 2026-12-03): `POST /assets/{id}/disposal` i `POST /assets/{id}/revisions` accepten `preview: true` (compatible) i responen l'actiu que en resultaria sense escriure res (ni fila, ni auditoria, ni clau d'idempotència; la revisió no demana motiu); l'assistent no reté una previsualització (`confirmIf`). Els diàlegs «Dona de baixa» i «Revisa la vida útil» ho fan servir mentre s'escriu: resultat de la baixa (benefici o pèrdua en paraules) i «Què canvia» (quota d'aquell mes i últim mes, ara i després). Una venda demana l'import obtingut (0 val). Quadre a tota l'amplada a l'escriptori, «no genera cap més quota» als amortitzats i donats de baixa, «Valor net» visible a la llista al mòbil, abast de les exportacions abans de totes dues, «Cost sense inversions», botons «Registra l'actiu» i «Crea {n} actius», textos de període tancat més curts, prorrata aplicada dita sota la quota, «Amortització de l'any» i «Resum de l'any» al quadre, període de l'amortització al resum per categoria. Codex: UI 7 → 8, UX 6,5 → 7,5. Corregit: la taula per categoria desapareixia si hi havia inversions, i «Carrega'n més» es quedava desactivat si un filtre canviava mentre carregava.
- Revisió del nasty judge (ronda 3, 2026-12-03): el diàleg «Revisa la vida útil» parteix de la vida i el residual en vigor el mes de la revisió (l'última revisió, encara que sigui futura, o els inicials; abans, els d'avui) i envia sempre tots dos, de manera que es pot tornar a un valor anterior; el servidor només audita com a canviat el que difereix del que hi havia en vigor. El consum de vida a la data d'obertura es calcula d'un cop i les fraccions es simplifiquen (d'una data del 1900 a una del 9999 trigava segons). Les dates d'un actiu (adquisició, inici d'ús, obertura, baixa, mes de revisió) han d'estar entre 1900-01-01 i 2199-12-31: si no, `400 validation_error`.
- `Expense` porta `assets`, `capitalizedCost` i `assetSuggested`; la llista de despeses filtra per `capitalized`. Una
  despesa amb actius no s'imputa a un projecte ni s'arxiva (`409 expense_has_assets`) i el seu cost no baixa del que
  ja són actius (`409 asset_cost_exceeds_expense`); pujar el cost d'un actiu o restaurar-ne un d'arxivat també ha de
  cabre a la despesa.
- `GET /expenses/summary`: el `cost` de les categories, del total i de les atencions treu la part convertida en actius,
  que surt a `investments`; `depreciation` suma l'amortització dels actius de la societat als mesos del període per
  categoria d'actiu (amb `unknownCount`). «Per categoria» ho mostra («Inversions» i «Amortització del període»).
- `SearchPicker` també tria persones de l'equip (`/users`), filtrades al navegador, i factures emeses (`/invoices`, amb
  filtres extra com la societat).
- El missatge de `period_closed` parla de despeses i d'actius; `invalid_revision` es descriu de manera general.
- El servei de justificants (`expense-files.ts`) es generalitza a `owned-files.ts` (fitxers d'un registre de
  comptabilitat: justificants de despesa i fitxers d'actiu); el comportament dels justificants no canvia.
  `ReceiptList` també mostra els fitxers d'un actiu (`assetId`).
- Un error d'una eina MCP porta també els detalls escalars de l'error (p. ex. `available`, `month`), no només el codi;
  els registres i llistes (`current` de `stale`) continuen fora.
- El quadre d'amortització de la fitxa d'actiu diu només el nom del mes (l'any és el del grup) i cada any desplaça dins
  la seva pròpia regió amb nom si no hi cap (375 px amb imports grans).
- El botó de les categories d'actiu diu «Afegeix una categoria d'actiu» (abans, igual que el de les de despesa a la
  mateixa pàgina).
- Revisió del nasty judge (ronda 1): la moneda d'una societat amb actius (arxivats inclosos) no canvia
  (`409 currency_in_use`); arxivar, restaurar o canviar el cost d'un actiu fet d'una despesa datada dins el període
  tancat respon `409 period_closed`; un cost nou per sota d'un residual revisat respon `400 invalid_residual`;
  `POST /accounting/asset-preview` accepta `assetId` i aplica les revisions i la baixa de l'actiu (`400 invalid_asset`),
  i el formulari d'edició l'envia.
- Els avisos (toasts) apareixen amb només un canvi de mida, sense fos des de transparent (el text a mig fos no tenia
  prou contrast); amb moviment reduït, apareixen sense animació.

### Notes

- Sense variables d'entorn, dependències, rutes públiques, tasques del planificador ni avisos nous. El quadre no es
  desa: no hi ha res a omplir després de la migració (vegeu «Upgrading to v0.28.0» a
  [deployment](../../docs/deployment.md)).
- Fora d'aquesta versió (spec «Fora»): altres mètodes d'amortització, deteriorament, revaloració, càlcul de la
  regularització de l'impost dels béns d'inversió, lliure amortització automàtica, assentaments, llibre oficial de béns
  d'inversió, imputar un actiu a un projecte i avisos d'actius. Les nòmines i la tresoreria vénen després.
- Respecte a l'spec (decisions INICIALS, detall a cada «Fet»): el registre de l'any també porta els actius comprats o
  posats en ús dins l'any; convertir una despesa datada dins el període tancat es refusa; pujar el cost d'un actiu o
  restaurar-lo també ha de cabre a la despesa; codis nous no previstos: `invalid_year_range`, `invalid_residual`,
  `asset_cost_required`, `invalid_disposal_date`, `invalid_month_range`.
- Docs: `product-spec`, `data-model` (migració 0049), `permissions` («Actius»), `integrations` («Actius» i errors de les
  eines MCP), `deployment` («Upgrading to v0.28.0»), `verification`, `decisions`, `roadmap` i AGENTS.md.
- E2E de la versió: una sola fallada, anterior i aliena (`project-move-mobile`, temps de la Mia que se solapa amb el del
  seed segons l'hora; la mateixa que a la v0.27.0).
