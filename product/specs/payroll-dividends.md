# Nòmines i dividends — spec

## Version & scope

**v0.41.0** · brief [features/payroll-dividends.md](../features/payroll-dividends.md).

**Dins:** R1–R10 del brief. Empleats, socis, nòmines i distribucions per societat; percentatges de CASS per defecte;
impacte a tresoreria, a l'Inici i al resum de despeses; API, MCP, UI (`/accounting/people`) i proves.
**Fora (FUTUR):** calcular l'IRPF o la nòmina sencera, presentar o liquidar la CASS i l'IRPF des de Whitespring
(avui: un ajust de tresoreria quan es paguen), que una persona vegi les seves nòmines, rebuts en PDF, nòmines en una
altra moneda, dividends acordats i encara no pagats, imports pendents de nòmines a «Per pagar» de l'Inici, i migrar els
dos moviments que Minerva té avui com a despesa i com a ajust.

## Decisions locked

Encàrrec del 2026-12-15 (xat): totes les decisions les pren l'agent, amb criteri comptable andorrà. Totes són
**INICIAL** i estan indexades a [docs/decisions.md](../../docs/decisions.md#nòmines-i-dividends-v0410).

1. **Versió v0.41.0**, branca `feat/v0.41.0-payroll-dividends` (l'encàrrec deia v0.37.0; la v0.37–v0.40 ja s'havien publicat).
2. **Quatre taules noves per societat** (`employees`, `partners`, `payrolls`, `distributions`) a
   `server/database/schema/payroll.ts`, i dues columnes a `legal_entities` (percentatges de CASS). Una nòmina o un
   dividend no és una despesa: no reutilitza `expenses` (que porta IGI, proveïdor, número de registre i llibre).
3. **Permisos:** tot passa per `requireAccounting` (`403 accounting_forbidden`). Registrar, editar i pagar és directe
   també per als agents amb la marca (no mou diners, anota el que ja ha passat, com els moviments de tresoreria): cap
   `approval`. Esborrar una nòmina o un dividend i arxivar un empleat o un soci porten `confirm: 'destructive'`.
   Canviar els percentatges per defecte: `requireAccountingAdmin`, `adminOnly` i `personOnly`.
4. **CASS per defecte 6,5 % (treballador) i 15,5 % (empresa)**: branca general + branca jubilació del règim general
   (Llei 17/2008 de la seguretat social; cal confirmar-ho amb la gestoria). Són dades de la societat
   (`payroll_worker_cass_percent`, `payroll_employer_cass_percent`), no constants; cada nòmina en desa la còpia.
5. **Base de la CASS** per defecte el brut, editable (topalls o conceptes exempts els diu la nòmina). Cada import de
   CASS = base × percentatge arrodonit al cèntim (mig cèntim amunt) si no s'envia; si s'envia, mana l'import enviat
   (la nòmina de la gestoria pot arrodonir diferent).
6. **IRPF:** un import retingut (per defecte 0), mai calculat: la retenció a compte sobre el treball depèn de la
   situació de cada persona i la fixa la gestoria. **Altres deduccions:** un import (per defecte 0) amb un concepte
   obligatori si no és 0 (bestretes, embargaments).
7. **Net = brut − CASS treballador − IRPF − altres**, calculat al servidor i amb una restricció a la BD. Si el cos porta
   `net` i no quadra: `400 net_mismatch`; si surt negatiu: `400 negative_net`.
8. **Meritació per mes** (`period` = dia 1 del mes). Tipus `ordinary` | `extra` | `settlement`. Una sola nòmina
   ordinària per empleat i mes (`409 duplicate_payroll` amb `payrollId`).
9. **Pagament:** opcional (nòmina pendent); pagada ⇔ data + compte. Compte actiu de la mateixa societat i en la seva
   moneda, de qualsevol tipus (`400 invalid_account`). La data de pagament mai al futur (`400 paid_on_future`). Treu el
   **net** del compte. La CASS i l'IRPF retinguts surten més tard, quan es liquiden: avui s'anoten com un ajust de
   tresoreria.
10. **Cost per a l'empresa = brut + CASS empresa** (`employer_cost`, calculat). A l'Inici, en meritació suma a
    despeses pel mes de la nòmina; en caixa, el net pagat per data de pagament. `figures.personnel` en diu la part i
    `expensesByCategory` hi afegeix una línia «Personal» (`kind: 'personnel'`, sense categoria). Al resum de despeses
    (`GET /expenses/summary`), un bloc `personnel` a part de `categories` i `totals`. Mai al llibre de despeses, al de
    retencions ni a cap import d'IGI.
11. **Dividends sempre pagats** (data + compte o targeta, qualsevol compte actiu de la societat en la seva moneda).
    Tipus `dividend` | `interim_dividend` | `other`; exercici (`fiscalYear`) opcional; retenció opcional (per defecte 0:
    els dividends d'una societat andorrana a un resident no en porten); net = brut − retenció, mai negatiu. Mou −net de
    la tresoreria.
12. **Dividends fora de resultats:** mai a `income`, `expenses`, `result`, categories ni IGI, en cap base. L'Inici en
    dona la xifra del període a part (`figures.distributions`), com les transferències, que tampoc són resultat.
13. **Període tancat** (`expenses_closed_until`): una nòmina amb el darrer dia del seu mes dins el període tancat no es
    crea, ni se'n canvien els imports, el mes o l'empleat, ni s'esborra (`409 period_closed`); el pagament sí que es
    pot anotar (com a les despeses). Un dividend amb la data dins el període tancat no es crea, ni s'edita, ni s'esborra.
14. **Edició amb `version`** (`409 stale`), esborrat auditat. L'auditoria diu qui, què i quan (empleat o soci, mes,
    data, compte), **mai imports ni dades personals** (NIA, document, CASS, IBAN).
15. **Socis:** el percentatge és opcional; la suma dels socis actius d'una societat no passa del 100 %
    (`400 shares_exceed_total`). Un empleat o un soci arxivat no rep nòmines ni dividends nous
    (`400 invalid_employee` / `400 invalid_partner`), però conserva els que té.
16. **Persona de l'equip:** `userId` opcional, una persona interna (no un client ni un agent; `400 invalid_user`).
    Només és un vincle: no dona cap accés.
17. **UI:** entrada nova «Personal i socis» al menú de comptabilitat (`/accounting/people`) amb pestanyes Nòmines ·
    Dividends · Empleats · Socis. Formularis en línia (com Proveïdors); el càlcul es demana al servidor mentre s'escriu
    (`POST /accounting/payroll-preview`, `POST /accounting/distribution-preview`). Els percentatges per defecte són a
    Configuració de comptabilitat.

## User stories & flows

1. **Nòmina:** Personal i socis › Nòmines › «Nova nòmina» → empleat, mes, tipus, brut → el formulari mostra CASS
   treballador i empresa, net i cost (del servidor) → IRPF i altres si cal → «Pagada» amb data i compte → Desa. La
   llista mostra el mes, l'empleat, brut, net, cost i l'estat (pagada el … des de … / pendent), amb totals.
2. **Dividend:** Personal i socis › Dividends › «Nou dividend» → soci, tipus, data, brut, retenció, compte o targeta →
   Desa. El compte en baixa el net; l'Inici el mostra a «Distribucions a socis».
3. **Agent:** `listEmployees` → `createPayroll` (sense `net` o amb `net` per comprovar) → `listPayrolls` amb els totals.

## Architecture touchpoints

- `server/services/accounting/payroll.ts` (càlcul pur, empleats, nòmines, configuració) i
  `server/services/accounting/distributions.ts` (socis, distribucions).
- `treasury.ts`: dues fonts noves a `moves` (`payroll`, `distribution`) i a `accountHasMovements`.
- `dashboard.ts`: font `personnel` (meritació i caixa), `distributions` a part, línia «Personal», `nothingYet`.
- `expense-exports.ts`: bloc `personnel` al resum.
- Contractes a `server/contracts/routes.ts` i `responses.ts`; rutes a `server/api/v1/{employees,partners,payrolls,distributions}`.
- UI: `app/pages/accounting/people.vue`, `AccountingPayrolls.vue`, `AccountingEmployees.vue`,
  `AccountingDistributions.vue`, `AccountingPartners.vue`, `AccountingPayrollSettings.vue`.

## API

| Operació | Ruta | Notes |
|---|---|---|
| `listEmployees` / `createEmployee` | `GET/POST /legal-entities/{id}/employees` | `active` filtra; POST amb `Idempotency-Key` |
| `updateEmployee` | `PATCH /employees/{id}` | `version`; `active: false` arxiva (confirmat) |
| `listPartners` / `createPartner` | `GET/POST /legal-entities/{id}/partners` | `400 shares_exceed_total` |
| `updatePartner` | `PATCH /partners/{id}` | ídem |
| `getPayrollSettings` / `setPayrollSettings` | `GET/PUT /legal-entities/{id}/payroll-settings` | PUT: admin en persona |
| `previewPayroll` | `POST /accounting/payroll-preview` | no desa res |
| `listPayrolls` | `GET /payrolls` | `legalEntityId`, `employeeId`, `from`/`to` (YYYY-MM), `paid`, `limit` → `{ items, totals }` |
| `createPayroll` / `getPayroll` / `updatePayroll` / `deletePayroll` | `/payrolls`, `/payrolls/{id}` | DELETE confirmat |
| `previewDistribution` | `POST /accounting/distribution-preview` | no desa res |
| `listDistributions` | `GET /distributions` | `legalEntityId`, `partnerId`, `from`/`to` (dies), `limit` → `{ items, totals }` |
| `createDistribution` / `getDistribution` / `updateDistribution` / `deleteDistribution` | `/distributions`, `/distributions/{id}` | DELETE confirmat |

Errors nous: `net_mismatch`, `negative_net`, `duplicate_payroll`, `invalid_employee`, `invalid_partner`,
`shares_exceed_total`, `paid_on_future`, `concept_required`. Reutilitzats: `invalid_account`, `invalid_user`,
`period_closed`, `stale`, `not_found`, `accounting_forbidden`.

Canvis compatibles a respostes existents: `AccountMovement.type` i `document.kind` guanyen `payroll` i `distribution`;
`AccountingDashboard.figures` guanya `personnel` i `distributions`; `expensesByCategory[]` guanya `kind` i `category`
pot ser `null` (línia de personal); `ExpenseSummary` guanya `personnel`; `LegalEntity` guanya els dos percentatges.

## Schema

Migració additiva `0060_payroll_dividends` (cap dada existent es toca):

- `legal_entities.payroll_worker_cass_percent numeric(6,3) default 6.5`, `payroll_employer_cass_percent numeric(6,3) default 15.5` (0–100).
- `employees(id, legal_entity_id, name, nia, id_document, cass_number, iban, email, started_on, ended_on, user_id, notes, active, version, stamps)`.
- `partners(id, legal_entity_id, name, tax_id, share_percent numeric(7,4) null, email, user_id, notes, active, version, stamps)`.
- `payrolls(id, legal_entity_id, employee_id, period date, kind, gross, cass_base, worker_cass_percent, worker_cass, employer_cass_percent, employer_cass, irpf_withholding, other_deductions, other_deductions_concept, net, paid_on, bank_account_id, notes, created_by, version, stamps)`;
  checks: imports ≥ 0, `net = gross − worker_cass − irpf_withholding − other_deductions`, `period` dia 1, pagada ⇔ data i compte;
  índex únic `(employee_id, period) where kind = 'ordinary'`.
- `distributions(id, legal_entity_id, partner_id, kind, fiscal_year, paid_on, gross, withholding, net, bank_account_id, notes, created_by, version, stamps)`;
  check `net = gross − withholding`, `net ≥ 0`, `gross > 0`.

## Behaviors

Per ordre de risc:

1. Sense la marca, cap ruta respon (403), ni per a agents ni per a admins sense la marca.
2. Net = brut − CASS treballador − IRPF − altres; `net` que no quadra → 400; negatiu → 400; percentatges per defecte de
   la societat; base per defecte el brut; imports enviats manen.
3. Una nòmina pagada treu el net del compte (saldo i moviments, tipus `payroll`); una pendent no; despagar-la el torna.
4. Un dividend treu el net del compte o la targeta (tipus `distribution`); esborrar-lo el torna.
5. Inici: meritació suma brut + CASS empresa del mes; caixa suma el net pagat; línia «Personal»; dividends a
   `distributions` i mai a despeses ni resultat.
6. Resum de despeses: bloc `personnel`; `categories`, `totals`, llibre de despeses i retencions no canvien (fora de l'IGI).
7. Període tancat: crear, editar imports i esborrar → 409; pagar una nòmina d'un mes tancat sí.
8. Compte d'una altra societat, arxivat o en una altra moneda → `400 invalid_account`; empleat o soci arxivat o d'una
   altra societat → 400.
9. Una sola ordinària per empleat i mes (409); extres i liquidacions sí.
10. Socis: suma dels actius ≤ 100 %.
11. Agents: directes per MCP amb la marca; DELETE queda pendent de confirmar a l'assistent; auditoria com l'agent i
    sense imports ni dades personals.
12. Edició concurrent → 409 `stale`; reintent amb la mateixa `Idempotency-Key` → un sol registre.

## Build tickets

### OR-1 — Model i càlcul

- **Goal:** taules, migració i el càlcul de la nòmina i del dividend.
- **Deps:** none
- **Done means:** la migració s'aplica sobre la BD de proves i el càlcul pur té proves (arrodoniment, base, imports enviats).
- **Checklist:** schema `payroll.ts` + columnes a `legal_entities` · migració 0060 · `payrollAmounts`/`distributionNet` · proves.

### OR-2 — Serveis i API

- **Goal:** empleats, socis, configuració, nòmines i dividends per `/api/v1` i MCP.
- **Deps:** OR-1
- **Done means:** totes les rutes tenen contracte, respostes validades a `contracts.test.ts` i proves de permisos,
  període tancat, duplicats i auditoria.
- **Checklist:** serveis · contractes i respostes · handlers · route-runner · llistes tancades (assistent) · proves.

### OR-3 — Tresoreria, Inici i resum

- **Goal:** que els registres moguin comptes i informes com diuen les decisions 9–12.
- **Deps:** OR-2
- **Done means:** proves de saldo i moviments, Inici en les dues bases i resum de despeses passen, i IGI i llibres no canvien.
- **Checklist:** `moves` · `accountHasMovements` · Inici · resum · proves.

### OR-4 — UI

- **Goal:** pàgina Personal i socis, configuració dels percentatges, moviments nous al compte i a l'Inici.
- **Deps:** OR-3
- **Done means:** els dos fluxos es poden fer amb ratolí i teclat a escriptori i mòbil, en català, sense violacions d'axe.
- **Checklist:** pàgina i components · menú · i18n · compte i Inici · e2e escriptori i mòbil · axe.

### OR-5 — Tancament de versió

- **Goal:** versió, changelog, docs, verificació i captures.
- **Deps:** OR-4
- **Done means:** `package.json` a 0.41.0, docs al dia, `typecheck`, `test`, `check:docs` i e2e verds, captures a la PR.
