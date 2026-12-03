# Comptabilitat: pressupostos, factures, despeses i tresoreria

## Destination

Brief + spec slim del mòdul **`accounting`**, sense decisions obertes i partit en versions: des d'un client i la seva
proposta es genera un pressupost i una factura amb línies, impostos, numeració i PDF, s'envia i se'n registren els
cobraments; es registren despeses (proveïdors, tiquets, subscripcions, actius, nòmines) amb categories; i un panell de
tresoreria ho resumeix. Només per a l'administrador i per a qui tingui el permís de comptabilitat. Tot el camí funciona
per API, per MCP i des de l'assistent (crear un pressupost o una factura des d'un document de proposta, registrar un
tiquet des d'una foto).

## Notes

- Demanat pel propietari (xat, 2026-12-01), **prioritat 1**. Slug del mapa `accounting`. Quatre fases, una feature i
  una versió cadascuna (ordre CONFIRMAT, 2026-12-01; números INICIALS):
  1. `accounting-invoicing`, **v0.26.0**: permís, dades fiscals, impostos, sèries, catàleg, pressupostos, factures,
     PDF, cobraments i enviament.
  2. `accounting-expenses`, **v0.27.0**: proveïdors, despeses, categories, recurrents, retencions, avisos i llibre de
     rebudes.
  3. `accounting-treasury`: comptes, moviments, panell amb gràfics i exportacions.
  4. `accounting-assets-payroll`: actius, amortitzacions i nòmines. El propietari demana els actius abans (xat,
     2026-12-03): `accounting-assets` a la v0.28.0 (CONFIRMAT) i les nòmines més endavant ([detall](./decisions/18-detall-de-la-fase-d-actius.md)).
- **Límit aixecat** (CONFIRMAT, 2026-12-01): Whitespring passa a ser el registre de gestió (emet factures amb número i
  impostos, registra cobraments i despeses). Continuen fora la partida doble, els llibres oficials, la presentació
  d'impostos i el càlcul de nòmines. Reflectit a AGENTS.md, `docs/decisions.md` i `docs/roadmap.md`.
- Contracte de la fase 1 (fase B, 2026-12-01): [brief](../../features/accounting-invoicing.md) ·
  [spec](../../specs/accounting-invoicing.md) · [v0.26.0](../../v0.26.0/overview.md). De la fase 2 (fase B,
  2026-12-02): [brief](../../features/accounting-expenses.md) · [spec](../../specs/accounting-expenses.md) ·
  [v0.27.0](../../v0.27.0/overview.md). Dels actius (fase B, 2026-12-03): [brief](../../features/accounting-assets.md) ·
  [spec](../../specs/accounting-assets.md) · [v0.28.0](../../v0.28.0/overview.md). Les fases 3–4 tenen brief
  ([tresoreria](../../features/accounting-treasury.md),
  [actius i nòmines](../../features/accounting-assets-payroll.md)); l'spec de cada una s'escriu quan comença. De la
  tresoreria (fase B, 2026-12-03): [brief](../../features/accounting-treasury.md) ·
  [spec](../../specs/accounting-treasury.md) · [v0.29.0](../../v0.29.0/overview.md).
- Fase 2 publicada (2026-12-02). Respecte a l'spec: els projectes d'una àrea d'empresa només per a
  membres només s'ofereixen i s'accepten a qui els veu (l'spec deia que n'hi havia prou amb la marca); una renovació
  recurrent dins el període tancat no es crea i avisa (`expense_recurring_failed`, avís nou). Detall a cada «Fet» de
  l'[spec](../../specs/accounting-expenses.md#build-tickets).
- Fase 4a (actius) publicada (2026-12-03): v0.28.0, OR-1–OR-11. Respecte a l'spec: el registre de l'any
  també porta els actius comprats o posats en ús dins l'any; convertir una despesa datada dins el període tancat es
  refusa (el seu cost passaria a inversions); pujar el cost d'un actiu o restaurar-lo també ha de cabre a la despesa; els
  errors de les eines MCP porten els detalls escalars. Detall a cada «Fet» de l'[spec](../../specs/accounting-assets.md#build-tickets).
- Fase 3 (tresoreria i inici) construïda, sense publicar (2026-12-03): v0.29.0, OR-1–OR-9. Respecte a l'spec: a
  meritació una factura anul·lada sí que compta (la seva rectificativa sencera ja la resta; l'spec la deixava fora i
  l'hauria restada dues vegades); a caixa compten els cobraments de factures anul·lades i els ajustos de qualsevol data,
  i amb una altra moneda, els ajustos negatius dels seus comptes; les monedes de l'inici inclouen les dels comptes
  actius; només un banc pot ser el compte per defecte (`CHECK` nou); la moneda d'un compte amb moviments no es pot
  canviar (`409 currency_in_use`, guarda nova); un moviment mai és futur (`400 moved_on_future`) i un d'esborrat
  inexistent és `404 not_found` (no `movement_not_found`); per defecte la fitxa d'un compte mostra els últims 90 dies;
  `opening_date` dels comptes existents a la zona de la instància (no `created_at::date`); el CSV ja no neutralitza un
  número negatiu; a l'assistent «banc» és un compte bancari; per MCP un agent esborra un moviment directament (la
  confirmació és de l'assistent intern). Detall a cada «Fet» de l'[spec](../../specs/accounting-treasury.md#build-tickets).
- Base (v0.23.1):
  - `client_accounts` amb `legal_name`, `tax_id`, `email`, `locale`; **sense adreça postal, país ni correu de
    facturació**. `client_contacts` a part.
  - `legal_entities` (societat emissora): `name`, `tax_id`, `country`, `currency`, `active`; **sense adreça, logotip ni
    comptes bancaris**. Enllaçada des de `projects.legal_entity_id` i `month_closes`.
  - `instance_settings`: marca, `logo_url` (URL externa, no es puja cap fitxer), color, moneda per defecte, zona horària.
  - `planned_projects` (el «projecte plantejat» del pipeline) és avui la proposta: nom, descripció Markdown, import
    estimat, moneda, estats idea → enviat → guanyat/perdut; guanyar-lo crea el projecte amb el pressupost inicial.
    **Sense línies ni document.**
  - Tancament del mes (`month_closes`, `month_close_lines`): net per client × societat × moneda × mes, esborrany →
    tancat → enviat, amb `external_ref` de text lliure cap a la factura feta fora. `direct_costs` per projecte amb
    marca «repercutible».
  - Diners: `numeric` com a string decimal, aritmètica en cèntims `BigInt` (`shared/utils/money.ts`); una moneda per
    projecte, totals per moneda, sense conversió.
  - Permisos: rols `admin` | `member` | `client` i marques a `internal_memberships` (`canViewFinance`, `canPublish`,
    `canEditOthersTime`); l'economia es protegeix amb `requireFinance`. Els agents són `member` i el que toca imports
    ho proposen (`approval: 'finance'`).
  - Fitxers: disc privat, 50 MB, tipus per contingut, ClamAV opcional; `files.owner_type` només
    `deliverable_version` | `client_document`. **L'MCP no pot pujar fitxers** (les rutes multipart no són eines) i **no
    hi ha enllaços de descàrrega signats**.
  - Correu: bústia de sortida amb `nodemailer`, text pla, **sense adjunts**; sense SMTP no s'envia res.
  - Avisos: dins l'app i per correu; **sense Web Push, service worker ni manifest**. Planificador en procés
    (`server/plugins/scheduler.ts`, cada 5 min, amb `dedupeKey`).
  - Assistent: client de Chat Completions propi i Codex opcional; **sense visió** (el contingut és text). `extract()`
    amb Structured Outputs ja existeix (transcripcions → conjunt de canvis que la persona revisa).
  - **Cap generació de PDF i cap biblioteca de gràfics** al repositori.
- Invariants: diners en decimal exacte; desconegut ≠ zero; permisos al servidor; tot per API i agents; el client no veu
  res sense una decisió explícita; cap integració fictícia; dependències amb llicència compatible (MIT, BSD, Apache-2.0,
  ISC), res de GPL/AGPL al bundle; arxivar abans d'esborrar; auditoria.
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.

## Decisions so far

- [Requisits legals de factures i pressupostos a Andorra](./decisions/01-requisits-legals-de-factures-i-pressupostos-a-andorra.md) ([asset](./assets/01-requisits-legals-de-factures-i-pressupostos-a-andorra.md)) — recerca: Decret 296/2024; factura completa amb NRT i domicili de tots dos; IGI 4,5 % (0 % ≠ sense IGI amb precepte); numeració consecutiva per sèrie i sèrie pròpia de rectificatives; emesa = immutable, es corregeix rectificant; 6 anys de conservació; clients empresa de fora, sense IGI (art. 43); documents en català; 12 punts per confirmar amb el gestor.
- [Generació de PDF al servidor](./decisions/02-generacio-de-pdf-al-servidor.md) ([asset](./assets/02-generacio-de-pdf-al-servidor.md)) — recerca: es recomana Typst CLI 0.15.1 (Apache-2.0) com a binari a la imatge (PDF etiquetat, PDF/A-3, adjunt XML futur, accés limitat a `--root`); segona opció pdfmake 0.3.15 (MIT, sense PDF etiquetat); l'elecció és PENDENT del propietari (binari obligatori, un tipus de lletra GPL amb excepció dins del binari de Typst, `sax` BlueOak a pdfmake).
- [Biblioteca de gràfics](./decisions/03-biblioteca-de-grafics.md) ([asset](./assets/03-biblioteca-de-grafics.md)) — recerca: ApexCharts va deixar MIT el 2025-07-09 i avui prohibeix redistribuir-lo dins d'un producte sense llicència OEM: descartat; es recomana Unovis 1.8.1 (Apache-2.0, SVG, variables CSS; cal comprovar que `elkjs` no entra al bundle) i, de segona, Chart.js 4.6.2 + vue-chartjs (MIT); l'elecció és PENDENT del propietari.
- [La comptabilitat lleugera en eines comparables](./decisions/04-la-comptabilitat-lleugera-en-eines-comparables.md) ([asset](./assets/04-la-comptabilitat-lleugera-en-eines-comparables.md)) — recerca: estat del document i estat de cobrament són eixos separats i «vençuda» es deriva; esborrany lliure, emesa bloquejada, número en emetre; abonament enllaçat amb sèrie pròpia; pressupost → factura com a còpia enllaçada (total, percentatge o bestreta); despesa i factura de proveïdor en una sola entitat; OCR sempre revisat; proposta de tretze entitats sense partida doble.
- [Fitxers, foto i avisos per a agents i mòbil](./decisions/05-fitxers-foto-i-avisos-per-a-agents-i-mobil.md) ([asset](./assets/05-fitxers-foto-i-avisos-per-a-agents-i-mobil.md)) — recerca: MCP no porta fitxers i un connector personalitzat de Claude no en rep; l'agent extern llegeix la foto i Whitespring torna un enllaç de pujada d'un sol ús; foto → despesa en un pas només a l'assistent intern (cal visió); PDF amb enllaç autenticat (el signat, PENDENT); Web Push viable però `web-push` és MPL-2.0; correu amb adjunt per referència al fitxer.

- [Abast i fases](./decisions/06-abast-i-fases.md) — registre de gestió sí; partida doble, llibres oficials, presentació d'impostos i càlcul de nòmines, fora; Akaunting es deixa i la numeració continua a la 400; quatre fases; sense OCR ni visió dins l'app (CONFIRMAT 2026-12-01).
- [Fiscalitat: impostos, numeració i llengua](./decisions/07-fiscalitat-impostos-numeracio-i-llengua.md) — tot penja de la societat emissora i res d'un país va al codi; un impost per línia i «sense impost» amb motiu; l'impost de la societat només per a clients del seu país; una moneda per document; sèries amb patró, número en emetre, primera factura `F-2026-0400`; català amb segona llengua opcional.
- [Pressupost, proposta i facturació parcial](./decisions/08-pressupost-proposta-i-facturacio-parcial.md) — `quotes` amb línies i revisions, vinculat al projecte plantejat (que continua sent la proposta); acceptar pot guanyar el plantejat; pla de facturació amb fites; el tancament del mes genera l'esborrany de factura; res al portal.
- [Factura, cobraments, PDF i enviament](./decisions/09-factura-cobraments-pdf-i-enviament.md) — esborrany → emesa → anul·lada i estat de cobrament derivat; cobraments parcials; descompte per línia i global, unitats seleccionables; rectificativa enllaçada; PDF A4 amb Typst i plantilla configurable; correu amb adjunt i enllaç signat que caduca.
- [Agents i IA](./decisions/10-agents-i-ia.md) — l'agent extern genera les línies per MCP i la UI té «Proposa línies» si hi ha model; esborranys i despeses, directes; emetre, enviar, cobrar, anul·lar i enllaços, amb aprovació; les fotos les llegeix l'agent extern; comprovant per enllaç de pujada d'un sol ús.
- [Despeses, proveïdors, subscripcions i avisos](./decisions/11-despeses-proveidors-subscripcions-i-avisos.md) — una sola entitat de despesa amb categories editables, justificant i impost suportat; només qui té la marca; amb projecte alimenta el cost directe; subscripcions que generen despeses per confirmar; push real amb codi propi.
- [Actius, amortitzacions i nòmines](./decisions/12-actius-amortitzacions-i-nomines.md) — amortització lineal i informativa amb categories configurables; nòmines només registrades, amb permís propi; proposen una tarifa de cost que la persona confirma.
- [Tresoreria, gràfics i exportacions](./decisions/13-tresoreria-grafics-i-exportacions.md) — comptes manuals amb moviments derivats; panell com el d'Akaunting, per meritació i per caixa; Unovis, si no Chart.js, si no SVG propi amb D3; registres en CSV i JSON.
- [Permisos de comptabilitat](./decisions/14-permisos-de-comptabilitat.md) — marques `canManageAccounting` i `canViewPayroll`; `canViewFinance` no hi dona accés; el comptable és un membre amb la marca; agents, un per un; client, res.
- [Despeses rebudes a Espanya i Andorra](./decisions/15-despeses-rebudes-a-espanya-i-andorra.md) ([asset](./assets/15-despeses-rebudes-a-espanya-i-andorra.md)) — recerca: impost deduïble només amb completa o simplificada qualificada; 1..N línies d'impost amb inversió del subjecte passiu; retencions rebudes (IRPF a Espanya, IRNR andorrà a pagaments a l'estranger); moneda original + base en EUR + carregat en EUR; llibre de rebudes exportable; foto = còpia de treball; 8 punts per al gestor.
- [Detall de la fase de despeses](./decisions/16-detall-de-la-fase-de-despeses.md) — v0.27.0; 1..N línies d'impost amb règim i % deduïble; deduïble segons el justificant; retencions rebudes configurables; moneda original + base a la moneda de la societat; proveïdors propis; duplicats bloquejats; les dels agents «per revisar»; pagament sense parcials; 16 categories; diversos justificants amb origen; cost directe automàtic; recurrents amb despesa per confirmar i avís; llibre de rebudes exportable; període tancat per societat (CONFIRMAT 2026-12-02).
- [Actius i amortitzacions a Andorra i Espanya](./decisions/17-actius-i-amortitzacions-a-andorra-i-espanya.md) ([asset](./assets/17-actius-i-amortitzacions-a-andorra-i-espanya.md)) — recerca: lineal, element per element, cost − residual, des de la posada en funcionament; taules com a rangs (Andorra anys mín.–màx., amb una taula del PGC 2025 que no coincideix; Espanya coeficient i període màxims); prorrata sense regla (configuració); petit valor només a Espanya (300 €); al cost, l'impost no recuperable; la regularització de l'IVA no es calcula; crear l'actiu des de la despesa és l'habitual; 11 punts per al gestor.
- [Biblioteca de gràfics i inici d'Akaunting](./decisions/19-biblioteca-de-grafics-i-inici-d-akaunting.md) ([build](./assets/19-biblioteca-de-grafics-al-build.md) · [Akaunting](./assets/19-la-pagina-d-inici-d-akaunting.md)) — recerca: Unovis 1.8.1 compleix la regla (res d'`elkjs` ni mapes al client; només de client, un connector per treure el worker de MapLibre); l'inici d'Akaunting: per cobrar i pagar amb antiguitat, flux de caixa (caixa), pèrdues i guanys (meritació), despeses per categoria, saldos.
- [Detall de la fase de tresoreria i inici](./decisions/20-detall-de-la-fase-de-tresoreria-i-inici.md) — v0.29.0; grup «Comptabilitat» al menú (Inici, Vendes, Despeses, Configuració); inici com Akaunting per meritació i per caixa, per moneda, amb enllaços a les llistes; comptes de tresoreria (banc, caixa, targeta) amb saldo inicial, transferències i ajustos; registres de factures i cobraments; agents directes (INICIAL per encàrrec del propietari, 2026-12-03).
- [Detall de la fase d'actius](./decisions/18-detall-de-la-fase-d-actius.md) — v0.28.0; des d'una despesa (diversos actius, límit del cost, mai amb projecte) o a mà; categories compartides amb rang i avís; inici a la posada en funcionament; quadre mensual per dies o mes sencer, exacte al cèntim; revisions cap endavant; baixa amb resultat; actius anteriors amb acumulat; període tancat; registre i quadre exportables; agents directes; cap avís (CONFIRMAT 2026-12-03).

## Not yet specified

- **Històric d'Akaunting:** el propietari el mirarà i el carregarà un agent per API. Cal una via per entrar factures ja
  emeses amb el número i les dates originals, fora de la sèrie viva. Es tiqueta quan el propietari ho demani.
- **Punts per confirmar amb el gestor** (llista a l'[asset 01](./assets/01-requisits-legals-de-factures-i-pressupostos-a-andorra.md)):
  reinici anual de la numeració, document bilingüe, redacció de la menció de no tributació, justificants vàlids. Cap
  bloqueja la fase 1: són configuració.
- **Comprovacions tècniques de la fase 1:** el binari de Typst a la imatge actual. (La de la fase 3, `elkjs` fora del
  bundle, és feta: [recerca 19](./decisions/19-biblioteca-de-grafics-i-inici-d-akaunting.md).)
- **Detall de les fases 3–4:** l'spec de cada una s'escriu quan comença, a partir dels tiquets 10–14.
- **Punts per al gestor de les despeses** (llista a l'[asset 15](./assets/15-despeses-rebudes-a-espanya-i-andorra.md)):
  sobretot l'IRNR andorrà de les subscripcions de fora. No bloquegen la fase 2: són configuració.

## Out of scope

- Partida doble, pla comptable, llibres oficials, presentació d'impostos, balanç i tancament comptable
  ([abast](./decisions/06-abast-i-fases.md)).
- Càlcul de nòmines ([actius i nòmines](./decisions/12-actius-amortitzacions-i-nomines.md)).
- OCR i visió dins de Whitespring, també a l'assistent ([agents i IA](./decisions/10-agents-i-ia.md)).
- Pressupostos i factures al portal del client, i acceptar un pressupost en línia.
- Factures recurrents, retencions i impostos compostos, conversió de moneda, crèdit de client.
- Factura electrònica estructurada i signatura electrònica.
- Connexió bancària i importació d'extractes.
- ApexCharts (llicència) i la biblioteca `web-push` (MPL-2.0).
