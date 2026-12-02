# Changelog — v0.27.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **construïda, sense publicar** (2026-12-02).

## [0.27.0] — sense publicar

### Added

- Despeses, només amb la marca de comptabilitat ([brief](../features/accounting-expenses.md),
  [spec](../specs/accounting-expenses.md)):
  - **Configuració:** 16 categories inicials editables amb el percentatge deduïble de l'impost («Atencions a clients»
    al 0 %); proveïdors amb dades fiscals, categoria i retenció per defecte i avís de NIF repetit; tipus de retenció per
    societat (admin); període tancat per societat amb motiu.
  - **Despesa:** justificant tipificat, una o més línies d'impost (normal, inversió del subjecte passiu, exempta, no
    subjecta), part deduïble segons el justificant i la categoria, retenció, moneda original amb canvi, font i dia
    (sense canvi, incompleta), totals del servidor en cèntims i vista prèvia; número de registre per societat
    (`D-{YYYY}-{N:4}`); duplicats bloquejats o avisats; arxivar i restaurar.
  - **Pagament:** marcar pagada (dia, mètode, compte, import carregat) i desfer-ho; estat pendent, pagada o vençuda i
    avís de despesa vençuda.
  - **Justificants:** diversos per despesa amb l'origen, desats byte a byte amb el SHA-256; retirar-los els desvincula.
    Des de la fitxa i del formulari curt (càmera al mòbil), per API amb un token i per enllaç de pujada d'un sol ús.
  - **Projecte:** una despesa amb projecte n'és el cost directe, mantingut per la despesa i amb el bloqueig del mes;
    selector de projectes de comptabilitat (`GET /accounting/projects`).
  - **Recurrents:** plantilla amb periodicitat, avís previ i, el dia, una despesa «per confirmar» que es confirma amb
    l'import real.
  - **Exportacions:** llibre de factures rebudes i retencions per trimestre en CSV i JSON; resum per categoria amb el
    total anual d'atencions.
  - **Agents i assistent:** totes les rutes per API i MCP, directes per als agents amb la marca; les seves despeses
    neixen per revisar i una persona les revisa; `createExpense` i `listExpenses` al nucli de l'assistent; recorregut de
    la foto a la despesa amb `createExpenseUploadLink`.
  - **UI:** pestanyes Despeses, Proveïdors i Recurrents; Categories, Retencions i Període tancat a Configuració; «Nova
    despesa» a la paleta; alta ràpida al mòbil; filtres (pagament, per revisar, per confirmar, sense justificant,
    projecte), «Exporta» i «Per categoria».
  - Avisos `expense_payable_overdue`, `expense_recurring_due` i `expense_to_confirm` (push per defecte) i
    `expense_recurring_failed`; dues tasques noves al planificador.
  - Migració 0048 (`expense_categories`, `suppliers`, `withholding_types`, `expenses`, `expense_tax_lines`,
    `recurring_expenses`; columnes a `legal_entities`, `direct_costs` i `files`).

### Changed

- Un cost directe que ve d'una despesa no es pot editar ni retirar des del projecte (`409 managed_by_expense`) i diu
  «Ve d'una despesa»; `DirectCost` porta `expenseId`.
- Els enllaços de pujada d'un sol ús (`/u/<token>`) serveixen també per al justificant d'una despesa; la lectura
  multipart és compartida (`server/services/multipart.ts`).
- Cada societat nova rep també la sèrie `expense`; Configuració › Sèries la mostra com a «Despeses (llibre de rebudes)».
- `i18n/locales/ca.json`: sense claus repetides (`assistant.close`, `errors.lost_reason_required`); el text que es
  mostrava no canvia.
