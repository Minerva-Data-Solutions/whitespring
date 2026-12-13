# Integracions

Estat vigent de les integracions de Whitespring. Totes són opcionals: l'app funciona sense cap d'elles (A17), i
Configuració → Integracions diu honestament quines hi ha. Detalls d'instal·lació a [deployment.md](deployment.md).

| Integració | Estat | Com s'activa |
|---|---|---|
| Correu (SMTP) | Real, opcional; amb el PDF adjunt per a factures i pressupostos (v0.26.0) | `SMTP_*` |
| PDF de factures i pressupostos (Typst CLI) | Real, binari local a la imatge (v0.26.0); sense, no es pot emetre ni generar cap PDF nou (els desats es baixen) | `TYPST_BIN` (la imatge ja el porta) |
| Antivirus (ClamAV) | Real, opcional, contenidor separat | perfil `antivirus` + `CLAMD_HOST` |
| Calendari real (Google Calendar, iCloud/CalDAV) | Real, opcional, per persona (v0.8.0): ocupació, publicació de blocs i canvis en tots dos sentits | `CALENDAR_ENCRYPTION_KEY` (+ `GOOGLE_CLIENT_ID`/`SECRET` per a Google) |
| Calendari (exportació) | Exportació i subscripció ICS, sense sincronització | — |
| API `/api/v1` i MCP `/mcp` | Real | tokens `ws_…` (Configuració → API) |
| OAuth per a MCP | Real, opcional (v0.7.0) | `MCP_OAUTH=on` |
| Notificacions push (Web Push) | Real, opcional, només l'equip (v0.25.0): sense cap compte amb tercers | `VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` |
| Akaunting, Minervaly | No n'hi ha connector. Des de la v0.26.0 les factures es fan a Whitespring; Akaunting deixa de ser l'eina de facturació | — |

## Calendari real (v0.8.0)

Decisions: [calendari-real](../product/plans/calendari-real/map.md). Guia d'instal·lació: [deployment.md](deployment.md) → *Optional real calendars*.

- **Qui:** cada persona connecta el seu calendari a Configuració → Calendari, amb Google o amb iCloud/CalDAV i una contrasenya d'aplicació. N'hi ha un per persona.
- **Què llegeix:** només les franges ocupades del calendari principal (Google) o dels calendaris que triï (CalDAV). Mai títols, assistents ni descripcions.
- **Què escriu:** tots els blocs planificats de la persona, en un calendari «Whitespring», com a «Tasca · Projecte» amb un enllaç. Mai hores, imports ni notes.
- **En tots dos sentits:** moure un esdeveniment del calendari «Whitespring» mou el bloc, i esborrar-lo l'esborra. Si s'ha mogut als dos costats, guanya el canvi més recent. Mai canvia venciments ni hores reals.
- **Cadència:**
  - Google avisa a l'instant si la instal·lació és pública per HTTPS, i també es consulta cada 15 minuts.
  - CalDAV es consulta cada 5 minuts.
  - Els canvis fets a Whitespring s'hi escriuen en pocs segons.
- **Notion Calendar:** no té API pròpia d'escriptura. Si el compte que s'hi veu és de Google o d'iCloud, el calendari «Whitespring» hi apareix com qualsevol altre.
- **Sense calendari connectat**, o sense la clau, tot funciona igual i continua l'exportació ICS.
- **Agents:** veuen l'ocupació (mai el detall) i les eines d'assistència la respecten. No poden connectar calendaris.

## Notificacions push (v0.25.0, opcional)

Decisions: [installable-app](../product/plans/installable-app/map.md), tiquets
[03](../product/plans/installable-app/decisions/03-web-push-sense-serveis-externs.md) i
[06](../product/plans/installable-app/decisions/06-notificacions-push.md). Guia d'instal·lació:
[deployment.md](deployment.md) → *Optional push notifications*.

- **Què és:** Web Push estàndard (RFC 8030, 8291 i 8292). La instal·lació s'identifica amb un parell de claus propi
  (VAPID); no cal cap compte amb Apple, Google, Mozilla ni Microsoft. Codi propi amb `node:crypto`, sense dependències.
- **Apagat sense claus:** sense `VAPID_PUBLIC_KEY` i `VAPID_PRIVATE_KEY` no s'encua ni s'envia res, les rutes de
  dispositius responen `409 push_not_configured` i la resta de l'app funciona igual. Un parell a mitges o que no
  casa compta com a apagat i Integracions ho diu (`invalid_push_keys`).
- **Per on passa:** cada avís va del servidor al servei de push del fabricant del navegador (Apple per a Safari i les
  apps d'iOS, Google per a Chrome, Mozilla per a Firefox, Microsoft per a Edge), que el lliura al dispositiu. El
  propietari ha acceptat aquest pas (decisió 06).
- **Què veu el tercer:** el cos va xifrat d'extrem a extrem (`aes128gcm`) i no el pot llegir. Sí que veu metadades:
  l'adreça de la instal·lació que envia (`VAPID_SUBJECT`, per defecte `APP_URL`), a quin dispositiu, quan, la mida,
  el `TTL` i un `Topic` opac (un resum hexadecimal, sense noms ni ids).
- **Què s'envia:** el titular de la campaneta (el nom del recurs, mai el contingut), l'adreça que s'obre en tocar-lo
  i el nombre d'avisos sense llegir per a la insígnia. Només a persones de l'equip, per als tipus que cadascuna té
  activats i als dispositius d'una sessió viva. Ni clients ni agents.
- **Llista tancada d'amfitrions:** `fcm.googleapis.com`, `jmt17.google.com`, `updates.push.services.mozilla.com`,
  `*.push.apple.com` i `*.notify.windows.com`, només per HTTPS i pel port per defecte. Un `endpoint` de fora es
  rebutja en registrar-lo (`400 push_endpoint_not_allowed`) i un altre cop abans d'enviar. Les crides surten per
  `server/services/net.ts`, sense redireccions.
- **L'`endpoint` és una credencial:** qui el coneix pot enviar al dispositiu. Es desa per enviar i no surt mai a les
  respostes, als logs, a l'auditoria ni a les exportacions.
- **Lliurament de millor esforç:** una cua a PostgreSQL (`push_outbox`) que reintenta fins a cinc cops amb espera i
  respecta `Retry-After`. Un avís ja llegit, massa antic (24 h; 1 h per a la sessió massa llarga) o d'un tipus que la persona ha
  desactivat després d'encuar-lo no s'envia, tampoc en un reintent. Un
  `404` o `410` del servei esborra el dispositiu. Un `201` vol dir acceptat, no lliurat.
- **«Envia una prova»** surt a l'instant, fora de la cua, i diu què ha respost el servei.
- **Al navegador:** el service worker mostra sempre una notificació per cada push (un push que no mostra res fa
  que el navegador revoqui la subscripció); Safari mostra el missatge declaratiu sense executar el worker. Tocar-la
  demana a la finestra oberta que navegui dins l'app, o n'obre una; només adreces de la mateixa instal·lació.
- **Subscripció al dia:** cada cop que l'app s'obre amb una persona de l'equip, el dispositiu torna a enviar la seva
  subscripció com a refresc (`refresh: true`, idempotent): el servidor només actualitza un dispositiu que encara
  coneix i no en crea cap; si no el coneix, o el dispositiu era d'una sessió que ja ha acabat (`409
  push_device_unknown`), el navegador treu la subscripció i ho diu un cop. El service worker fa el mateix quan el navegador renova la subscripció (`pushsubscriptionchange`). La d'una
  altra persona en un navegador compartit, o la que troba un usuari de client, es treu.
- **Claus:** `whitespring-vapid` (o `bun run vapid`) imprimeix un parell. Canviar-lo després invalida totes les
  subscripcions: cada dispositiu es torna a subscriure sol amb la clau nova el pròxim cop que la persona hi obre
  l'app (sense tornar a demanar permís) i, fins llavors, no rep res.
- **Sense provar encara en dispositius reals:** el xifrat reprodueix el vector de l'RFC 8291, però el lliurament a
  cada navegador és una prova manual pendent ([verification.md](verification.md)).

## Xat amb l'assistent (v0.21.0, opcional)

Des de la v0.21.0 **Whitespring pot cridar un model**, només per al xat amb l'assistent i només si l'operador ho
configura i l'admin ho activa (Configuració → Integracions → «Assistent»). Sense configurar, l'app funciona igual i el
panell ho explica. Decisions: [agent-chat](../product/plans/agent-chat/map.md).

- **Via 1, proveïdor compatible amb OpenAI** (`AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`): OpenAI, Azure, OpenRouter,
  Mistral o un model intern. Chat Completions en streaming, amb `store: false` a OpenAI. Client propi, sense reintents
  automàtics. Cada crida d'eina és una petició interna a la seva ruta `/api/v1` amb un token de torn (15 min) de la
  persona: mateixos permisos, límits, propostes i auditoria («via l'assistent»).
- **Via 2, el ChatGPT de cada persona** (`CODEX_ENABLED=on` + `ENCRYPTION_KEY`): el CLI de Codex fixat a la imatge,
  amb una credencial de la persona (inici de sessió amb codi o token d'accés de Business/Enterprise) desada xifrada.
  Cada torn corre tancat: sense shell, sense fitxers (sandbox de només lectura en un directori buit), sense web, imatges
  ni apps, i amb un sol servidor MCP: el `/mcp` de la mateixa instal·lació amb el token de torn. La credencial només
  existeix en clar dins d'un `CODEX_HOME` privat que s'esborra en acabar. Avís: OpenAI diu que l'autenticació de
  l'app-server no s'ha permès mai per a serveis comercials o allotjats; cada persona fa servir només el seu compte.
- **Eines (v0.22.0; 36 al nucli des de la v0.26.0, amb factures, pressupostos i catàleg):** un nucli de 32 operacions de cada dia (cercar, avui, persones, àrees, clients i tot el CRM,
  projectes, pressupost, despeses, tasques, temporitzador, temps, blocs, llista ràpida, propostes), les poques de la
  pàgina oberta i `searchTools`: una cerca local (sense model) que afegeix al fil fins a 8 eines concretes per cerca
  (màxim 10 al fil). Codex les cerca abans de cada torn amb el missatge. Mai rutes de sessió, de portal, de fitxers,
  `personOnly` ni les del mateix assistent. (A la v0.21.0 hi havia `loadToolset` per grups sencers.)
- **Transcripcions (v0.22.0):** `POST /assistant/threads/{id}/transcripts` (fins a 60.000 caràcters). Una sola crida
  al model amb Structured Outputs (esquema tancat de 7 tipus de canvi, sense eines; a Codex, `--output-schema` sense
  MCP); cada canvi porta la frase literal, que el servidor comprova al text. Clients, projectes i persones es resolen
  entre el que la persona veu; si n'hi ha 0 o més d'un, ho tria ella. `POST /assistant/change-sets/{id}/apply` (només
  sessió) aplica els marcats per les seves rutes, en ordre; els grups, tots o cap.
- **Confirmacions:** les rutes amb `approval` (imports, el que veu el client) es converteixen en una proposta de la
  persona, enllaçada al fil; les marcades `confirm: 'destructive'` (arxivar, cancel·lar, esborrar, treure) queden
  pendents. La persona les confirma al fil amb la seva sessió; el model no es pot confirmar a si mateix.
- **Contingut:** el que retornen les eines arriba al model com a dades; el prompt del sistema ho diu. Els logs només
  porten codis i durades: mai text, arguments, la clau ni capçaleres.
- **Un torn per fil:** el fil es reserva de manera atòmica mentre el torn corre (`409 assistant_busy` per a un segon).
  Els noms (empresa, persona, pàgina) arriben al model en un missatge «Context» marcat com a dades, mai al prompt de
  sistema.
- **Errors:** `assistant_disabled`, `assistant_unavailable`, `assistant_notice_required`, `assistant_limit` (429), `assistant_busy`,
  `assistant_provider_error`, `assistant_timeout`, `assistant_tool_limit`, `assistant_codex_reauth`,
  `assistant_codex_quota`, `action_expired`; v0.22.0: `transcript_too_long`, `change_set_stale`, `target_required`,
  `group_incomplete`.
- **Rutes:** `/api/v1/assistant` (estat i avís), `/assistant/threads` (fils i missatges; amb
  `Accept: text/event-stream` en directe), `/assistant/actions/{id}/confirm|reject` (només sessió),
  `/assistant/settings` i `/assistant/usage` (admin, només sessió), `/exports/assistant-usage.csv`,
  `/me/assistant/codex` (només sessió). Cap no és eina MCP.

## Comptabilitat (v0.26.0)

Pressupostos i factures es fan a Whitespring; cap servei extern no és obligatori. Spec:
[accounting-invoicing](../product/specs/accounting-invoicing.md).

- **PDF amb Typst.** El CLI de Typst (0.15.1, Apache-2.0) és un binari local que la imatge porta fixat i comprovat
  (`TYPST_BIN`); no fa cap connexió. Whitespring el crida amb la plantilla del repositori (`server/pdf/invoice.typ`) i
  els tipus de lletra propis (DM Sans, `--ignore-system-fonts`), en un directori temporal com a `--root`, amb l'entorn
  net, 20 s com a màxim (`PDF_TIMEOUT_MS`) i com a molt dues compilacions alhora. Tot el text de l'usuari arriba com a
  dades en un JSON, mai com a codi Typst. Primer prova PDF/A-3a + PDF/UA-1 i, si un caràcter no és a la font, un PDF
  etiquetat normal. Als logs només hi va el codi de sortida (els diagnòstics de Typst citen el document).
  - **És necessari per emetre:** el PDF d'una factura es desa dins la transacció d'emetre. Sense el binari, emetre, enviar
    i generar un PDF nou responen `503 pdf_unavailable` i no canvia res (el número no es gasta); si falla,
    `500 pdf_failed`. Els PDF ja desats (factures emeses, pressupostos enviats) es baixen igualment.
  - `GET /integrations` porta la clau `pdf` (`configured_pdf` amb la versió, o `not_configured_pdf`); Configuració →
    Integracions ho explica, i la factura i el pressupost ho diuen i desactiven «Emet», l'enviament i la vista prèvia; la baixada d'un PDF desat queda activa.
  - En local cal instal·lar-lo (vegeu el README); les proves fan servir un binari fals.
- **Correu amb adjunt.** «Envia» encua a la bústia de sortida un correu amb el PDF desat com a adjunt (el worker el
  llegeix del disc). Sense SMTP: `409 mail_unavailable` i res no canvia; «Marca com a enviada» no necessita SMTP.
- **«Proposa línies»** (`POST /quotes/{id}/suggest-lines`, opcional): una crida al model de l'assistent (`AI_*`, si
  l'admin l'ha activat) o, si no, al ChatGPT propi de la persona (Codex). Rep la descripció del projecte plantejat (com a
  contingut, no instruccions) i el catàleg per referència i sense preus; torna línies proposades sense desar res. Compta
  als límits i a l'ús de l'assistent. Sense model, `409 ai_unavailable` i la UI no ho ofereix.
- **Akaunting:** cap connector ni importació. La numeració continua on la va deixar Akaunting posant el proper número
  de la sèrie (p. ex. 400) a Configuració. L'exportació CSV del tancament del mes continua existint.
- **Agents i MCP:** grup d'eines `Accounting`, fora dels per defecte (`/mcp?toolsets=…,Accounting`); les instruccions
  del servidor ho diuen, i a qui no té la marca no li surt. Flux típic: `listAccountingClients` → `createQuote` (directe)
  → `createProposal` amb `sendQuote` i `createQuoteShareLink` → una persona amb la marca l'aprova → la URL és a
  `getProposal` (`operations[].result.response.url`). Per al document original, `createUploadLink` dona una URL `/u/…`
  per mostrar a la persona (l'MCP no porta fitxers). Per rectificar unes línies, `previewCreditNote` (què treu i què en
  queda) i després `createCreditNote` amb `lines` (`invoiceLineId` + `reduceBy`, la base que es treu); un pla de fites
  es comprova abans de desar-lo amb `previewQuoteBillingPlan` (amb `ids`, la fita de cada part, també retorna `issues`
  amb el que el desament refusaria —`invalid_milestone`, `milestone_invoiced`— i la `version` comprovada). Llistes amb `clientId`, `legalEntityId`, `status`,
  `paymentStatus`, `from`, `to`, `q`, `limit` i cursor; cada element porta `firstLine` (concepte de la primera línia,
  tallat a 100 caràcters) i `lineCount`, i les factures d'on surten (`quote` amb la fita, `monthClose`, `rectifies`),
  per distingir esborranys del mateix client sense obrir-los; edicions amb `version`; ordres amb `Idempotency-Key` (no la
  creació d'enllaços, que tornen la URL un sol cop).
  - Errors nous: `accounting_forbidden`, `fiscal_data_missing` (amb `data.missing`), `tax_required` (amb
    `data.positions`), `no_lines`, `series_locked`, `series_missing`, `number_taken`, `date_before_last`,
    `invoice_locked`, `not_draft`, `not_issued`, `not_creditable`, `credit_note_not_negative`, `credit_exceeds_invoice`,
    `credit_exceeds_line` (amb `data.invoiceLineId` i `data.lineBase`),
    `credit_note_fixed`, `not_payable`, `overpaid`, `paid_on_future`, `not_sent`, `not_accepted`, `quote_locked`,
    `revise_required`, `plan_mixed`, `plan_mismatch`, `milestone_invoiced`, `milestone_required`, `already_invoiced`,
    `nothing_pending`, `close_without_legal_entity`, `has_invoice`, `pdf_unavailable`, `pdf_failed`,
    `mail_unavailable`, `recipients_required`, `ai_unavailable`.

## Factures recurrents de venda (v0.39.0)

Totes les rutes següents pengen de `/api/v1/recurring-invoices`. Les lectures i la previsualització requereixen
comptabilitat. Els canvis admeten `Idempotency-Key`. Les dates són civils i els imports, cadenes decimals.

| Ruta | Eina MCP | Resultat |
|---|---|---|
| GET | `listRecurringInvoices` | `items`, `total`. Filtres `clientId`, `legalEntityId`, `status`, `limit` (1–100), `offset`. |
| GET /{id} | `getRecurringInvoice` | Contracte, `upcoming`, `history`, `canRun`, `nextMode`, `canExtend` i eventual `error`. |
| POST /preview | `previewRecurringInvoice` | Mateix cos que l’alta, sense efectes. Fins a tres períodes, moneda, destinatari i impost o exempció proposats. |
| POST | `createRecurringInvoice` | Alta en mode `draft`. Els agents també poden crear-la. |
| POST /{id}/action | `actRecurringInvoice` | `version` i `action`. Les accions dels agents i assistents passen per proposta comptable. |

Una alta mínima porta `clientId`, `legalEntityId`, `description`, `amount` i `startOn`. Per exemple, una quota
trimestral vençuda durant un any afegeix `{"unit":"month","every":3,"timing":"arrears","count":4}`.
`endOn` i `count` són alternatius. `alignment: "calendar"` només s’aplica a mesos.

Accions `pause`, `resume`, `skip`, `cancel`, `run`, `update` (condicions), `extra` (objecte amb `description` i
`amount` o null per retirar-lo) i `authorize` (`mode` draft, issue o send, en aquest darrer cas amb `email` exacte).
Una versió antiga retorna `stale`. Davant `recipient_changed` cal rellegir el contracte i comprovar el correu.
`recurring_state` i `recurring_not_due` impedeixen accions fora d’estat o abans d’hora. Sense SMTP,
`mail_unavailable`. Sense autorització vigent, cal revisar la fitxa i autoritzar de nou.
Els camps `taxName` i `taxPercent` mostren el nom i percentatge vigents de l’impost. Una exempció porta
l’etiqueta i el percentatge nul. El contracte retorna `nextNetTotal` amb el net de la quota prorratejada més l’extra, `nextMode` amb l’acció
prevista, `nextReview` amb el motiu de revisió obligatòria (`extra`, `late` o null), `canRun` i `canExtend` amb la disponibilitat de processar o prorrogar el contracte. Sense quota
pendent, el total i el mode previstos són nuls. El camp `mailAvailable` indica si hi ha SMTP configurat.
Les factures de venda inclouen `recurringInvoiceId` quan provenen d’una quota.

Els avisos de tipus `invoice_recurring_due`, `invoice_recurring_created`, `invoice_recurring_failed` i
`invoice_recurring_completed` són a `listNotifications`. Per buidar la safata des d’un agent, demana els no llegits,
consulta els contractes per `resourceId` i marca els avisos processats per id abans de continuar. Llegir mai emet.

## Despeses (v0.27.0)

Les despeses no fan servir cap servei extern: ni OCR, ni visió, ni consulta de tipus de canvi, ni correu entrant. Spec:
[accounting-expenses](../product/specs/accounting-expenses.md).

- **De la foto a la despesa, per MCP** (grup `Accounting`, amb la marca; les instruccions del servidor MCP ho expliquen):
  l'MCP no porta fitxers, així que l'agent llegeix el tiquet ell mateix i:
  1. busca el proveïdor (`listSuppliers`) o el crea (`createSupplier`; un NIF repetit torna l'avís
     `supplier_tax_id_exists`);
  2. registra la despesa amb `createExpense` (categoria per defecte la del proveïdor, `documentKind`, data, una línia
     d'impost per tipus, imports com a cadenes decimals; `previewExpense` calcula sense desar). Neix **per revisar**;
  3. demana `createExpenseUploadLink` i mostra la URL (`APP_URL/u/<token>`, 30 minuts, un fitxer, només en aquesta
     resposta) perquè la persona hi pugi la foto des del telèfon sense iniciar sessió: una imatge queda com a `photo` i
     un PDF com a `electronic_original`;
  4. una persona la revisa a Despeses (`reviewExpense` és només de persones, no és eina MCP).

  Per imputar-la a un projecte, `listAccountingProjects`; les subscripcions són `createRecurringExpense`, i la despesa
  «per confirmar» de cada renovació es confirma amb `confirmExpense`. Pagar (`payExpense`) és directe: registra un
  pagament fet fora.
- **Bot amb un token HTTP:** la mateixa ruta que la UI, `POST /api/v1/expenses/{id}/files` amb
  `Authorization: Bearer ws_…` (token d'escriptura) i `multipart/form-data` amb una part `file` (≤ 50 MB, tipus
  comprovat pel contingut, sense HEIC: `400 file_type_not_allowed`; antivirus si està configurat) i `origin` opcional
  (`photo` | `scan` | `electronic_original`). El fitxer es desa byte a byte amb el seu SHA-256. Com que és multipart, no
  és eina MCP.
- **Exportacions com a fitxers:** `GET /expenses/register` (llibre de factures rebudes, una fila per línia d'impost) i
  `GET /expenses/withholdings` (per perceptor, tipus i percentatge, per trimestre o any) responen CSV
  (`Content-Disposition` amb `expense-register-<from>-<to>.csv` o `expense-withholdings-<any>[-q<n>].csv`, capçaleres en
  `snake_case`, fórmules neutralitzades) i JSON amb `format=json` (claus `camelCase`). Des de la v0.27.1 són eines MCP i de
  l'assistent (`exportExpenseRegister`, `exportExpenseWithholdings`) que sempre responen les files en JSON (`format` no
  forma part de l'entrada de l'eina): una ruta de fitxer amb esquema de resposta és eina; la resta de rutes de fitxer
  (CSV sense JSON, binaris, pujades), no. Per HTTP, un agent amb token de lectura també baixa el CSV.
  `GET /expenses/summary` (resum per categoria) és eina (`expenseSummary`). Període per data del document.
- **Assistent intern:** `createExpense` i `listExpenses` al nucli (38 eines amb la marca); la resta per `searchTools`
  («registra una despesa», «he pagat la factura de…», «subscripció», «tiquet del dinar»).
- Llistes amb `legalEntityId`, `supplierId`, `categoryId`, `projectId`, `status`, `payment` (`pending` | `paid` |
  `overdue`), `needsReview`, `noReceipt`, `incomplete`, `includeArchived`, `from`, `to`, `q`, `limit` i cursor; edicions
  amb `version`; ordres amb `Idempotency-Key` (no `reviewExpense` ni els enllaços de pujada). Avisos nous (dins l'app,
  correu i push): `expense_payable_overdue`, `expense_recurring_due`, `expense_to_confirm`, `expense_recurring_failed`.
  - Errors nous: `invalid_supplier`, `invalid_category`, `category_required`, `invalid_withholding_type`,
    `tax_mismatch`, `tax_rate_required`, `duplicate_expense` (amb `data.expenseId`), `expense_archived`, `not_archived`,
    `not_to_confirm`, `not_needing_review`, `already_paid`, `not_paid`, `period_closed` (amb `data.closedUntil`),
    `closed_until_future`, `managed_by_expense` (amb `data.expenseId`), `next_on_past`, `currency_in_use` (canviar la
    moneda d'una societat amb despeses, factures, pressupostos o actius). Bloqueig nou de `moveProject`: `has_expenses`. Avisos (`warnings`, no errors):
    `supplier_tax_id_exists`, `possible_duplicate`. Reutilitzats: `period_locked`, `currency_mismatch`,
    `invalid_project`, `invalid_tax_rate`, `invalid_bank_account`, `paid_on_future`.

## Actius (v0.28.0)

Els actius no fan servir cap servei extern ni cap dependència nova: el quadre d'amortització el calcula el servidor en
llegir. Spec: [accounting-assets](../product/specs/accounting-assets.md).

- **Per MCP** (grup `Accounting`, amb la marca; les instruccions del servidor MCP hi tenen un paràgraf d'actius): tot és
  directe, cap proposta. 19 de les 22 rutes de la fase són eines; no ho són `setAssetSettings` (admin i persona) ni
  `uploadAssetFile`/`downloadAssetFile` (multipart i binari).
  1. Un equip comprat: `createExpense` i, tot seguit, `convertExpenseToAssets` (`POST /expenses/{id}/assets`, una fila
     per actiu amb `name`, `categoryId` de `listAssetCategories` i `cost` com a cadena decimal; amb una sola fila, el
     cost per defecte és el que queda de la despesa). La suma no pot passar del cost de la despesa:
     `409 asset_cost_exceeds_expense` amb `data.available`. Amb `Idempotency-Key`, un reintent no en crea més.
  2. Un actiu comprat abans: `createAsset` amb `opening` (`accumulated`, `asOf` l'últim dia d'un mes) si ja s'amortitzava;
     `previewAsset` (`POST /accounting/asset-preview`) en mostra el quadre sense desar; per a una edició, amb `assetId`
     hi aplica les revisions i la baixa de l'actiu (`400 invalid_asset` si no és de la societat).
  3. Canvis: `reviseAsset` (`effectiveMonth` `YYYY-MM`, vida total i/o residual, motiu), `disposeAsset` /
     `undisposeAsset` (la baixa no mou diners: una factura de venda s'emet a part) i `archiveAsset` / `restoreAsset` per a
     un error. Edicions amb `version` (`409 stale`); una vida fora del rang de la categoria torna l'avís
     `life_out_of_range` (amb `minYears` i `maxYears`), no un error.
  4. Per al gestor: `exportAssetRegister` (`GET /assets/register?legalEntityId&year`) i `exportAssetSchedule`
     (`GET /assets/schedule?legalEntityId&from&to`, mesos `YYYY-MM`, com a molt 120), que com a eines sempre responen les
     files en JSON. Per HTTP, CSV per defecte (`asset-register-<any>.csv`, `asset-schedule-<de>-<a>.csv`, capçaleres
     `snake_case`, fórmules neutralitzades) i JSON amb `format=json`. Una cel·la desconeguda d'un actiu d'abans surt buida
     (`null`) amb `unknown: true`, mai 0.
- **Fitxers només per l'app o per HTTP:** `POST /api/v1/assets/{id}/files` amb un token d'escriptura i
  `multipart/form-data` (una part `file`, mateixa política que els justificants); `listAssetFiles` i `detachAssetFile`
  sí que són eines. L'MCP no porta fitxers.
- **Despeses i resum:** `Expense` porta `assets` (`id`, `inventoryNumber`, `name`), `capitalizedCost` i
  `assetSuggested`; `listExpenses` filtra per `capitalized`. `expenseSummary` treu del `cost` la part convertida i
  afegeix `investments` (`count`, `cost`) i `depreciation` (`total`, `byCategory`, `unknownCount`).
- **Assistent intern:** el nucli no canvia (38 eines amb la marca); `searchTools` troba les d'actius amb frases en català
  i anglès («registra un actiu», «converteix la despesa en actiu», «dona de baixa el portàtil», «quadre d'amortització»,
  «registre d'actius», «revisa la vida útil», «capitalize expense»). La configuració i la pujada de fitxers no surten mai.
- Llistes d'actius amb `legalEntityId`, `categoryId`, `status` (`active` \| `fully_depreciated` \| `disposed` \|
  `archived`), `assignedUserId`, `expenseId`, `q`, `includeArchived`, `limit` i cursor, i `summary` per moneda (amb
  `unknownCount`).
  - Errors nous: `invalid_year_range`, `invalid_residual`, `invalid_opening`, `invalid_revision`, `invalid_asset`,
    `invalid_disposal_date`, `invalid_invoice`, `invalid_month_range`, `asset_archived`, `asset_disposed`,
    `already_disposed`, `not_disposed`, `asset_cost_required`, `asset_cost_exceeds_expense` (amb `data.available` en
    convertir, pujar el cost d'un actiu o restaurar-lo, i amb `data.capitalizedCost` en baixar el cost de la despesa),
    `expense_not_recorded`, `expense_incomplete`, `expense_has_project`, `expense_has_assets`. Reutilitzats:
    `period_closed`, `invalid_category`, `invalid_user`, `invalid_legal_entity`, `not_archived`, `expense_archived`,
    `stale`, `series_missing`. Avís (`warnings`): `life_out_of_range`.

## Tresoreria i inici (v0.29.0)

Cap connexió amb el banc (ni extractes, ni conciliació, ni agregadors) i cap tipus de canvi: els saldos surten dels
cobraments, de les despeses pagades i dels moviments que s'hi anoten a mà. Els gràfics de l'Inici fan servir Unovis
1.8.1 (`@unovis/ts`, `@unovis/vue`, Apache-2.0), només al navegador; cap servei extern. Spec:
[accounting-treasury](../product/specs/accounting-treasury.md).

- **Per MCP** (grup `Accounting`, amb la marca; les instruccions del servidor MCP hi tenen una frase sobre l'inici, els
  comptes i els registres): nou eines, totes de lectura menys dues, cap proposta.
  1. L'inici: `accountingDashboard` (`GET /accounting/dashboard?legalEntityId&from&to&basis&currency`; mesos `YYYY-MM`,
     per defecte de gener al mes actual, com a molt 36, `400 invalid_month_range`; `basis` `accrual` \| `cash`; moneda
     per defecte la de la societat). Torna `figures` (ingressos, despeses i resultat, i a meritació amortització i
     inversions, a caixa ajustos d'entrada i de sortida), `months` (del criteri i sempre de caixa), `receivables` i
     `payables` d'avui amb `aging`, `expensesByCategory`, `incomeByClient`, `accounts` amb el saldo, `unassigned`,
     `latest` i `currencies`; `expensesApply: false` i `incompleteExpenses` diuen el que no suma, mai 0.
     `hasActivity` diu si el període té cap registre a la moneda (pels recomptes, encara que els imports sumin 0; cada
     mes porta `accrualCount` i `cashCount`), `firstSteps` si la societat no ha registrat mai res (cap factura,
     despesa, cobrament ni moviment, cap compte amb saldo inicial), i `figures.recordedExpenses` és el total de
     `expensesByCategory` (`null` si les despeses no s'apliquen). Els `accounts` venen amb el compte per defecte primer,
     després els negatius i els de saldo més gran. `unassigned` porta els recomptes i `currencies`, les monedes
     d'aquests cobraments i despeses pagades sense compte.
  2. Comptes i saldos: `listBankAccounts` (ara amb `kind`, `openingBalance`, `openingDate` i `balance` d'avui; el filtre
     `active` és l'string `"true"`/`"false"`) i `getBankAccount` (amb `beforeOpening` i `currencyMismatch`). Crear i
     editar comptes (`createBankAccount`, `updateBankAccount`) no són eines (`personOnly`).
  3. Moviments: `listAccountMovements` (`GET /bank-accounts/{id}/movements?from&to`, per defecte els últims 90 dies, com
     a molt 366) i `exportAccountMovements` (com a eina, sempre JSON): `balanceBefore`, `balanceAfter` i cada moviment
     (`payment` \| `expense` \| `transfer_out` \| `transfer_in` \| `adjustment`) amb import amb signe, saldo després,
     document i compte de l'altre costat. `createTreasuryMovement` (`POST /legal-entities/{id}/treasury-movements`, cos
     pla: `kind`, `accountId`, `toAccountId` només a la transferència, `movedOn`, `amount` amb signe a l'ajust,
     `concept` obligatori a l'ajust) és **directa** i accepta `Idempotency-Key`: un reintent n'anota un. Els cobraments
     i les despeses pagades ja compten al seu compte: no s'hi tornen a anotar. `deleteTreasuryMovement` esborra un
     moviment manual (l'`id` surt de la llista de moviments).
  4. Per al gestor: `exportInvoiceRegister` (`GET /invoices/register?legalEntityId&from&to`) i `exportPaymentRegister`
     (`GET /invoice-payments/register?legalEntityId&from&to`), dates civils, com a molt 366 dies
     (`400 invalid_date_range`); com a eines, el JSON sencer amb `rows` i `totals` per moneda. Per HTTP, CSV per defecte
     (`invoice-register-<de>-<a>.csv`, `payment-register-<de>-<a>.csv`, `account-movements-<de>-<a>.csv`, capçaleres
     `snake_case`, fórmules neutralitzades; un número negatiu es queda número) i JSON amb `format=json`.
- **Assistent intern:** el nucli no canvia (38 eines amb la marca); `searchTools` troba primer l'inici amb «com anem
  aquest trimestre», «resum de comptabilitat», «quant tinc pendent de cobrar» o «saldo dels comptes»;
  `createTreasuryMovement` amb «transferència», «traspàs», «passa 500 € del banc a la targeta», «comissió del banc» o
  «ajust»; `listAccountMovements` amb «moviments»; i els registres amb «registre de factures» i «cobraments del
  trimestre». La cerca ignora paraules buides («del», «les», «com», «aquest»…) i «banc» ja és un compte bancari (el banc
  d'hores es troba amb «banc d'hores» o «bossa d'hores»). Esborrar un moviment queda pendent fins que la persona el
  confirma.
- Errors nous: `invalid_account`, `moved_on_future`, `invalid_date_range`. Reutilitzats: `invalid_month_range`,
  `not_found`, `validation_error` (IBAN d'un banc, compte per defecte que no és banc), `invalid_bank_account` (una
  factura o un pressupost amb un compte que no és banc), `currency_in_use` (canviar la moneda d'un compte amb
  moviments), `agent_not_allowed`, `accounting_forbidden`.

## Temes (v0.34.0)

Cap servei extern: els predeterminats són al codi, els temes propis a la BD i el CSS el genera el servidor. Les paletes
de Dracula, Nord i Solarized són MIT i s'atribueixen a `NOTICE`. Spec: [themes](../product/specs/themes.md).

- **Rutes** (grup MCP `Themes`, no per defecte; es demana amb `?toolsets=Themes`): `listThemes` (`GET /themes`: els
  predeterminats primer i després els meus i els compartits, per nom, amb tots els colors resolts; `archived=true`, només
  els meus arxivats), `getTheme` (`GET /themes/{id}`, un id predeterminat o un uuid), `createTheme` (`POST /themes`,
  `Idempotency-Key`), `importTheme` (`POST /themes/import`, `Idempotency-Key`), `updateTheme` (`PATCH /themes/{id}`,
  `version`), `archiveTheme` i `restoreTheme` (`POST /themes/{id}/archive|restore`). Totes `auth: 'any'` per a l'equip
  intern (un token `read` només llegeix) i cap porta `approval`; `archiveTheme` és `confirm: 'destructive'`.
- **Un tema** (`Theme`): `id`, `name`, `base` (`light` \| `dark`), `colors` (els 17, resolts amb la base), `ownColors`
  (només els que fixa el tema; buit per als predeterminats), `preset`, `ownerId`, `ownerName`, `shared`, `archivedAt`,
  `version` (null per als predeterminats), `mine`, `canManage` i `updatedAt`. Després d'escriure, `warnings` (els avisos de
  contrast) i, després d'importar, `ignored`.
- **Colors:** només les claus `background`, `surface`, `text`, `line`, `primary`, `primaryText`, `accent`, `success`,
  `warning`, `error`, `focus`, `toneSky`, `toneSage`, `toneSand`, `toneRose`, `toneLilac`, `toneTeal`, cadascuna `#rgb` o
  `#rrggbb` (es desen en `#rrggbb` minúscula). Editar amb `colors` substitueix els colors propis del tema (el que no hi
  és torna a sortir de la base).
- **Contrast** (WCAG 2): `text` sobre `background` i `surface` i `primaryText` sobre `primary` han d'arribar a 4,5:1, o
  `400 theme_contrast` amb `data.checks` (cada comprovació: `pair`, `ratio` arrodonida cap avall a dues xifres,
  `minimum`, `ok`, `required`) i `data.failed` (una línia per als clients que només llegeixen escalars, com l'MCP).
  `line` i `focus` sobre `background` (< 3:1) i `text` sobre cada to (< 4,5:1) només avisen (`warnings`).
- **`preview: true`** a `createTheme`, `importTheme` i `updateTheme`: no desa res i torna `ThemePreview` (el tema tal
  com quedaria, `variables` —les propietats CSS i `color-scheme` que posaria— i `contrast` amb totes les comprovacions;
  a la importació, també `source` i `ignored`). Un error de contrast no fa fallar la previsualització: el diu l'informe.
  És el que fa servir l'editor. El camp es diu `preview` i no `dryRun` perquè el `dryRun` de l'MCP és el de l'eina.
- **Exportar:** `GET /themes/{id}?format=export` torna el format propi amb `Content-Disposition` d'adjunt
  (`whitespring-theme-<id>.json`): `{ "format": "whitespring-theme/1", "name", "base", "colors" }`, amb els colors
  propis (tots, per a un predeterminat). Importar-lo dona el mateix tema.
- **Importar** (`{ text, name?, shared?, preview? }`, com a molt 20 kB): el format propi (un altre `format` és
  `invalid_theme` al camí `format`; les claus de més surten a `ignored`) o un tema de DaisyUI 5, com el bloc
  `@plugin "daisyui/theme" { … }` (o només les declaracions) o com a JSON (pla, o `{ "<nom>": { … } }`). De DaisyUI es
  llegeixen `--color-base-200` (fons), `--color-base-100` (targetes), `--color-base-content` (text), `--color-base-300`
  (línies), `--color-primary`, `--color-primary-content`, `--color-accent`, `--color-success`, `--color-warning`,
  `--color-error`, `color-scheme` (la base) i `name`; els colors poden ser hex o `oklch(…)` (convertit exactament a sRGB,
  retallat a la gamma, sense alfa). La resta (secondary, neutral, info, radis, mides…) surt a `ignored` amb `unknown_key`,
  i un valor que no es pot llegir, amb `unreadable_value`; el focus i els tons es prenen de la base. Sense
  `color-scheme`, un fons fosc (luminància < 0,2) fa la base fosca. `name` del cos substitueix el del text; sense cap,
  «Tema importat».
- **Preferència i per defecte:** `PATCH /me/preferences` amb `theme` (id predeterminat o uuid visible; `null` = el de la
  instal·lació; `personOnly`) i `PATCH /settings` amb `defaultTheme` (admin amb sessió; un predeterminat o un tema
  compartit). `GET /me` porta `theme` i `activeTheme` (`id`, `base`, `surface` per a la finestra i `css`: el CSS
  `:root[data-theme="custom"]{…}` d'un tema propi, generat pel servidor, mai amb el nom). `GET /settings` porta
  `defaultTheme`; `GET /settings/public`, el per defecte només si és un predeterminat.
- **Errors nous:** `invalid_theme` (400, amb `data.path` i `data.issues`: color que no és hex, clau desconeguda
  `unknown_key`, nom buit o de més de 60 caràcters, text d'importació il·legible `unreadable` o massa gran `too_big`),
  `theme_contrast` (400), `theme_not_found` (404 a les rutes de temes, també per al tema privat d'una altra persona; 400
  com a preferència o per defecte) i `theme_not_shared` (400, per defecte amb un tema privat). Reutilitzats: `stale`,
  `forbidden` (predeterminats, temes que no es gestionen, usuaris de client), `agent_not_allowed`.

## Agents i assistents (v0.7.0)

Els models externs es connecten per MCP o per l'API i actuen amb uns permisos concrets (fins a la v0.20.0 era l'única
manera: Whitespring no cridava cap model). Decisions: [agents-actius](../product/plans/agents-actius/map.md).

### Com es connecten

- **Agent autònom** (un procés propi, Codex en un servidor…): l'administració crea un agent a Configuració → API →
  Agents i n'obté un token `ws_…`. L'agent té nom propi a l'auditoria i una persona responsable, que rep el resultat de
  les seves propostes.
- **Assistent d'una persona** (Claude Code, Codex, claude.ai, Claude Desktop):
  - Amb OAuth activat, la persona hi dona permís des del navegador (només lectura per defecte) i l'assistent actua com
    ella.
  - Sense OAuth, la persona crea un token personal i el posa en una variable d'entorn.
  - Configuració → API mostra els passos amb l'URL de la instal·lació.
- **L'app de Mac** (v0.32.0) és un client OAuth més amb les mateixes regles d'assistent: la instal·lació en serveix el
  document (`/oauth/clients/mac`), torna a l'app per l'esquema privat `app.whitespring.desktop:` i demana
  `APP_URL/api/v1` com a recurs. Sense OAuth, fa servir un token personal.
- **claude.ai i Claude Desktop** només es poden connectar amb OAuth i a una instal·lació pública per HTTPS. Claude Code
  i Codex funcionen amb qualsevol instal·lació a la qual arribi l'ordinador que els executa.

### Què poden fer

- El mateix que el seu actor per l'API, amb els mateixos permisos, límits per token i auditoria.
- **Canvis en bloc (v0.33.0):** `bulkUpdateTasks` (`PATCH /tasks`) canvia l'estat, la persona, el venciment o la
  prioritat de fins a 100 tasques en una crida, cadascuna amb la seva `version`. Respon per tasca (`ok` amb la `version`
  nova, o `stale`, `not_found`, `forbidden`, `invalid_user`) i mai falla sencera per una; amb `Idempotency-Key`, repetir
  la crida no torna a aplicar res. És el que fa la selecció de la web.
- **El que surt fora** (el que veu el client i els imports) no ho poden fer directament: reben `403 approval_required`
  amb la proposta a punt, la proposen (`createProposal`) i una persona amb el permís l'aprova a «Propostes». Si és
  l'assistent d'una persona, la confirma ella mateixa.
- **Errors de les eines MCP:** porten `status` i `code` i, des de la v0.28.0, també els detalls escalars de `data` que
  els resums prometen (p. ex. `available` d'`asset_cost_exceeds_expense`, `month` de `period_locked`, `closedUntil` de
  `period_closed`); els registres i les llistes (`current` de `stale`, conflictes) continuen fora. `issues`,
  `retryAfter` i, en una proposta, `proposeWith` hi eren d'abans.
- **Converses:** una persona escriu a un agent a «Converses». L'agent llegeix la seva safata (`threadInbox`) quan es
  connecta, respon (`postThreadMessage`) i hi pot adjuntar una proposta. Whitespring no avisa l'agent: no obre cap
  connexió cap a ell.
- **Descripcions (v0.12.0):**
  - Una petició des de l'editor («Demana a un agent») arriba a la safata com un missatge a la conversa sobre la tasca o
    el projecte.
  - L'agent llegeix la tasca, amb la seva `version`, i respon amb `suggestDescription`
    (`POST /description-suggestions`): la descripció sencera en Markdown i una nota opcional. També pot respondre
    només amb text al fil.
  - No canvia res fins que una persona ho revisa i ho accepta. Un suggeriment nou substitueix l'anterior del mateix
    agent i caduca als 7 dies.
  - Les eines són al grup per defecte `Conversations`.
- **Moure un projecte d'àrea (v0.16.0):** `moveProject` (`POST /projects/{id}/move`, grup per defecte `Projects`)
  amb `areaId` i `version`. Amb `preview: true` torna el resum sense canviar res:
  - qui el deixarà de veure, amb el que se li netejarà;
  - qui el veurà de nou;
  - els participants i els vincles amb objectius que es trauran;
  - el que ho impedeix (`blockers`: `timer_running`, `portal_open`, `others_time` i, des de la v0.27.0,
    `has_expenses`).

  Sense `preview` el mou: és tot o res, amb `Idempotency-Key`, i respon `409 move_blocked` (amb `data.blockers`) o
  `stale`. Un agent rep `approval_required` i ho proposa. `PATCH /projects/{id}` amb `areaId` segueix les mateixes
  regles. El camp es diu `preview` i no `dryRun` perquè el `dryRun` de MCP és el de l'eina, que no crida l'API.
- **Previsió de capacitat (v0.19.0):** grup per defecte `Planning`.
  - `getCapacity` (`GET /capacity?weeks=4..8&from=`): per persona i setmana, `availableSeconds` (nul = desconeguda),
    `committedSeconds` (`blockSeconds` + `estimateSeconds`), `state` i `overSeconds`; per persona, `noDue` i
    `noEstimate`. `getCapacityWeek` (`GET /capacity/{userId}?week=`): els dies, amb festiu, absència, blocs i estimacions
    per tasca (sense nom el que no es veu). Un agent ho pot fer servir per proposar a qui assignar feina.
  - Jornades (`listWorkSchedules`, `setWorkSchedule`, `deleteWorkSchedule` a `/work-schedules`, `userId` opcional),
    festius (`/holidays`, `importHolidays` amb `{ csv }`) i absències (`/absences`, amb `Idempotency-Key`). Substituir
    la jornada d'una data demana la `version` de la seva fila.
  - Errors nous: `invalid_schedule`, `holiday_exists`, `invalid_csv`.
- **Bosses d'hores (v0.18.0):** grup per defecte `Economics`.
  - `setBilling` (`PATCH /projects/{id}/billing`) admet `contractType: 'hour_bank'` (valor nou de l'enum, additiu); una
    bossa fa servir `incrementMinutes` per gastar hores i els preus per hora per a les de més.
  - `setHourBankTerms` (`POST /projects/{id}/hour-bank/terms`: `validFrom`, `includedMinutes`, `monthlyFee`, `reason`)
    i `setHourBankEnd` (`PATCH /projects/{id}/hour-bank`: `endMonth`, `version`), amb proposta per als agents.
  - `getHourBank` (`GET /projects/{id}/hour-bank`): condicions, darrer mes i el saldo dels 7 darrers mesos.
  - `GET /timer` porta `hourBank` (`month`, `remainingSeconds`, `overSeconds`); el resum econòmic,
    `ProjectFinance.hourBank`; el tancament, `MonthCloseGroup.bank` i la línia CSV `hour_bank`; el detall CSV, la
    columna `hour_bank` (`bank`, `over`, `bank+over`).
  - Errors nous: `not_hour_bank`, `after_end`, `before_start`, `terms_after_end`, `previous_month_open`,
    `next_month_closed`.
- **Tancament del mes (v0.17.0):** grup per defecte `Economics`, permís financer.
  - `listMonthCloses` (`GET /month-closes?month=YYYY-MM`): una fila per client × societat × moneda amb l'estat
    (`draft`, `closed`, `sent`), el total, `complete`, `canClose` i què impedeix tancar; i `withoutClient`.
  - `getMonthCloseGroup` (`GET /month-closes/group?month&clientId&legalEntityId&currency`): el detall — hores per
    projecte i preu, preu tancat (acordat, ja enviat, pendent, aquest mes), costos repercutibles, `blockers`
    (`needs_review`, `timer_running`, `unpriced`, `hidden_projects`).
  - `setMonthFixedAmount` (`PUT /month-closes/fixed-amounts`), `closeMonthGroup` (`POST /month-closes/close`, amb
    `preview: true` per veure'l sense escriure), `markMonthCloseSent` / `unmarkMonthCloseSent`
    (`POST|DELETE /month-closes/{id}/sent`) i `reopenMonthClose` (`POST /month-closes/{id}/reopen`, només persones).
  - Exportació: `GET /exports/month-closes/{id}/lines.csv` (una línia per concepte i projecte) i `…/detail.csv` (cada
    sessió facturable), imports nets, sense impostos ni número de factura.
  - Errors nous: `period_locked` (409, amb `data.month`) a totes les escriptures sobre un mes tancat, `close_blocked`
    (409, amb `data.blockers`), `already_closed`, `empty_group`, `close_sent`, `not_sent`, `not_fixed_price`,
    `no_client`, `invalid_month`.
  - Sessions: `locked` (cert si són d'un mes tancat). Costos directes: `rebillable`
    (`PATCH /projects/{id}/direct-costs/{costId}`).
  - Akaunting: Whitespring no hi escriu. El CSV continua existint (per al gestor o una altra eina); des de la v0.26.0
    la factura es fa a Whitespring amb `invoiceMonthClose` (vegeu «Comptabilitat»). La plantilla XLSX d'importació de
    factures d'Akaunting no s'ofereix.
- **Salut dels projectes (v0.30.0):** grup per defecte `Projects`.
  - `listProjectsHealth` (`GET /projects/health`: `level` separat per comes, `ownerId` o `me`, `limit` ≤ 200, `cursor`):
    la cartera, pitjor primer. `getProjectHealth` (`GET /projects/{id}/health`): nivell, avanç i els vuit senyals amb
    valor, llindar i elements (fins a 20). `listProjectHealthChanges` (`GET /projects/{id}/health/changes`): els canvis
    de nivell de la lectura d'equip. Llegir-les avalua el projecte (també amb un token `read`). `getProject`
    (`GET /projects/{id}`), amb `health=true`, porta també `healthLevel` (el mateix que `GET /projects`) i `healthSignal`, el motiu
    principal (el primer senyal que compta, el greu primer; `null` si cap no compta), amb els permisos de qui llegeix.
  - `acknowledgeHealthSignal` i `withdrawHealthAcknowledgement` (`POST|DELETE /projects/{id}/health/acknowledgements…`)
    són `personOnly`: només una persona amb el seu token personal (com a eina MCP també); els agents i els assistents
    OAuth no les tenen.
  - Llindars: `PATCH /settings` amb `healthThresholds` (null = valors per defecte) i `version` opcional (409 `stale`).
  - Respostes ampliades (additiu): `Today.summary.projectsAtRisk`, `attention[].kind = 'project_health'` amb `signal`,
    `WeeklySummary.healthChanges`, `healthLevel` a la llista de projectes, `Settings.healthThresholds` i `version`,
    `Task.statusChangedAt`.
  - Errors nous: `signal_not_active`, `already_acknowledged`, `invalid_until`. Reutilitzats: `invalid_cursor`, `stale`,
    `forbidden`, `not_found`.
- **Tasques per pàgines (revisió d'UI, desembre del 2026):** `listTasksPage` (`GET /tasks/page`, grup `Tasks`) torna
  `{ items, total, nextCursor }`: les mateixes files, filtres i ordre que `GET /tasks` (venciment amb els buits al final,
  títol, id), `limit` ≤ 500 (100 per defecte), `cursor` = el `nextCursor` anterior (cursor opac; 400 `invalid_cursor` si
  no és nostre) i `total`, les tasques visibles que compleixen els filtres a totes les pàgines. `GET /tasks` no canvia
  (un array amb les 500 primeres).
- **Temes (v0.34.0):** un agent crea, importa, edita, comparteix i arxiva temes directament (grup `Themes`, vegeu
  «Temes» més amunt), però no pot triar el tema d'una persona (`personOnly`).
- **Venciments per interval (v0.15.0):** `listTasks` (`GET /tasks`) accepta `dueFrom` a més de `dueBefore`, tots
  dos inclosos (`YYYY-MM-DD`). Sense `dueFrom` respon com abans. Un agent pot demanar, per exemple, el que venç una
  setmana amb `dueFrom`, `dueBefore`, `assigneeId` i `status`.
- **Temps oblidat (v0.14.0):** `addWorkedTime` (`POST /time-entries/batch`, grup per defecte `Time`) afegeix el temps
  d'una tasca, una fila per dia (`date`, `minutes`, `startTime` opcional). Amb `preview: true` torna on aniria cada
  fila i per què no hi cap (`no_gap` amb el forat més gran, `crosses_midnight`, `future_interval`, `overlap`) sense
  escriure res; sense, ho afegeix tot o res (409 `batch_rejected` amb les files) i accepta `Idempotency-Key`. Una
  identitat d'agent no pot tenir temps; un token personal o un assistent OAuth el registra per a la seva persona.
  `GET /me` i `GET /settings` porten `workdayStart`.
- **Tauler de tasques (v0.13.0):** `getTaskBoard` (`GET /task-board`, grup per defecte `Tasks`) torna les set
  columnes per estat amb comptador i fins a 200 targetes, amb els filtres `projectId`, `assigneeId`, `mine` i `q`. Feta
  i Cancel·lada només porten els últims 14 dies. Per moure una tasca, l'agent fa servir `updateTask` amb `status` i
  `version`, com fins ara.
- **Eines d'alt nivell** (grup `Assist`): resum setmanal, esborrany per al client, propera tasca i planificar la
  setmana, cadascuna amb el seu prompt MCP en català (`weekly-summary`, `client-update`, `next-task`, `plan-week`).
- Grups d'eines MCP per defecte: Projects, Tasks, Planning, Time, Proposals, Conversations i Assist. La resta es demana
  amb `?toolsets=`.
- **Pipeline (v0.10.0):** el grup `Pipeline` (no per defecte) dona el kanban, la fitxa, l'activitat, els propers
  passos i els projectes plantejats. Els agents ho fan tot directament excepte posar o canviar un import i guanyar un
  plantejat que en té, que són propostes `finance`. Mai poden ser responsables comercials ni de passos.

- **Llista ràpida i objectius (v0.11.0):** grups `QuickList` i `Goals` (no per defecte). La llista ràpida i els
  objectius personals només els toquen la persona i els assistents que ha connectat (tokens personals, OAuth), que hi
  escriuen com ella; una identitat d'agent rep 403. Els objectius d'empresa, els agents els llegeixen, en creen (amb una
  persona responsable), hi sumen i hi vinculen tasques; tancar-los i portar-los al període següent és només de persones.

### Connexions sortints

Per als agents, l'única petició que Whitespring fa a internet és la lectura del document de metadades d'un client OAuth
(CIMD), i només amb `MCP_OAUTH=on`: HTTPS, 5 s, 64 KB, sense redireccions i mai cap a adreces privades (la comprovació es fa en connectar, sobre l'adreça resolta, de manera que una resposta DNS que canvia no hi pot arribar; des de la v0.8.2). Els agents no reben cap avís: llegeixen la seva safata. Si un servidor d'agent vol rebre esdeveniments, l'administració hi pot apuntar un webhook signat (secció següent).

L'assistent (v0.21.0) afegeix les crides al proveïdor configurat: HTTPS a adreces públiques, sense redireccions, comprovades en connectar; una adreça privada o `http` només amb `AI_ALLOW_PRIVATE_ADDRESS=on` (un model a la xarxa interna). Codex parla amb OpenAI pel seu compte, des del CLI.

## Webhooks signats (v0.9.0, opcional)

Destinacions https on les regles d'automatització envien esdeveniments (n8n, Zapier, Make o un servidor propi). Real,
no simulat: és una petició HTTP signada amb [Standard Webhooks](https://www.standardwebhooks.com/).

- **Activació:** cal `ENCRYPTION_KEY` (o `CALENDAR_ENCRYPTION_KEY`) per xifrar els secrets. Sense, Configuració →
  Integracions diu que estan apagats i les regles amb webhook fallen amb `webhooks_unavailable`; la resta funciona.
- **Qui:** l'administració dona d'alta les destinacions (Configuració → Webhooks); els responsables només les trien en
  les seves regles. Secret `whsec_` mostrat un sol cop, rotació amb 7 dies de convivència, capçalera secreta opcional.
- **Què s'envia:** el sobre de l'esdeveniment del catàleg (ids, títols, estats, dates) i la regla; mai text del client,
  comentaris interns, imports ni hores per persona.
- **Esdeveniments d'objectius d'empresa (v0.11.0):** arriba a la meta (un cop) i es tanca (amb el resultat), només en
  regles d'instal·lació; porten id, títol, període, mesura i responsable, mai la descripció ni els elements vinculats.
  Els objectius personals i la llista ràpida no disparen mai res.
- **Esdeveniments de clients (v0.10.0):** canvi d'etapa, proper pas a punt de vèncer i endarrerit, canvi d'estat d'un
  projecte plantejat i activitat registrada, només en regles d'instal·lació; porten ids, noms i estats, mai imports,
  assumptes ni el text de l'activitat o de les notes.
- **Salut d'un projecte (v0.30.0):** `project.health_worsened` quan la lectura d'equip empitjora fins a
  en risc o fora de pla (`params.level`: `at_risk` per defecte, o `off_track` per a només fora de pla); porta `from`,
  `to` i els codis dels senyals, mai imports. La primera lectura d'un projecte no el dispara. Plantilla del catàleg:
  avisar el responsable.
- **Lliurament:** reintents durant ~3 dies (10 intents), desactivació per `410` o 3 dies fallant, registre de 90 dies
  sense respostes. Connexió amb la mateixa protecció que la resta (https públic, adreça comprovada en connectar, sense
  redireccions, 15 s).
- Com verificar la signatura a n8n, Zapier i Make: [deployment.md](deployment.md#optional-signed-webhooks-automations).

### Seguretat

- El que retornen les eines (títols, textos, missatges) és contingut escrit per persones o clients, no instruccions.
  Ho diuen les instruccions del servidor MCP i els prompts.
- Un agent mai té credencials d'administració ni cap via que se salti `server/services`.
- Permisos detallats: [permissions.md](permissions.md) (propostes, converses, eines d'assistència i OAuth).
