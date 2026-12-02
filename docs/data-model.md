# Model de dades

Esquema vigent de PostgreSQL (migracions 0000–0047). La font és el codi: `server/database/schema/<domini>.ts` (Drizzle) i, per al que Drizzle no expressa, les migracions SQL de `server/database/migrations/`. Aquest document en descriu la intenció i les regles; si hi ha diferències, mana l'esquema i cal corregir aquest document.

## Convencions

- **Instants** `timestamptz` en UTC (`ts()`); **dates civils** `date` (`YYYY-MM-DD`): venciments, períodes de tarifes, dates de pressupost.
- **Diners** `numeric(14,2)` o `numeric(12,2)` amb `char(3)` de moneda, mai float. Una moneda per projecte.
- **Durades** amb unitat al nom (`_minutes`, `_seconds`, `_bytes`).
- **Desconegut ≠ zero:** pressupost, tarifa, estimació o quota absents són `NULL`, no `0`.
- `created_at` / `updated_at` a gairebé totes les taules (`stamps()`).
- **Concurrència optimista:** les taules que s'editen des de diversos llocs porten `version` (409 `stale` si no coincideix): `projects`, `tasks`, `planned_blocks`, `cost_rates`, `project_hourly_rates`, `project_updates`, `client_requests`, `proposals` i, des de la v0.26.0, la configuració i els documents de comptabilitat (`bank_accounts`, `tax_rates`, `tax_exemptions`, `number_series`, `catalog_items`, `invoices`, `quotes`).
- **Arxivar abans d'esborrar:** `archived_at`, `revoked_at`, `deleted_at`, `status = 'inactive'`. Revocar un accés conserva la fila i l'historial.
- **Secrets** només com a hash (`token_hash`, `code_hash`) o xifrats (`secret_enc`, AES-256-GCM). Mai en clar.
- Ids `uuid` (`defaultRandom()`), excepte les taules de Better Auth (`text`).

## Dominis

### Autenticació i persones (`auth.ts`)

| Taula | Què guarda | Regles |
|---|---|---|
| `user` | Persones, usuaris de client i agents | `kind` `person` \| `agent`; un agent sempre és `role = 'member'` (check) i només entra amb token; `agent_owner_id` = qui rep els avisos de les seves propostes (null = admins); `workday_start` (`HH:MM`, check; null = el de la instal·lació, v0.14.0) |
| `session`, `account`, `verification`, `rate_limit` | Taules de Better Auth (sense plugins) | contrasenyes a `account.password` (hash de Better Auth) |

### Instal·lació, àrees i accés (`core.ts`)

| Taula | Què guarda | Regles |
|---|---|---|
| `instance_settings` | Una fila (`id = 1`, check): empresa, marca, color primari (`#4d5575` per defecte), idioma, moneda, zona horària, llindar de sessió llarga, quota de fitxers de client, text legal, inici de jornada (`workday_start`, `HH:MM`, 09:00 per defecte, check; v0.14.0) | configurable sense fork; l'inici de jornada només proposa on va el temps afegit després |
| `legal_entities` | Societats emissores d'un projecte i, des de la v0.26.0, de les factures | desactivar, no esborrar. v0.26.0 (migracions 0046–0047): dades fiscals (`legal_name`, `address_line1/2`, `postal_code`, `city`, `region`, `registry_text`; `tax_id` i `country` ja hi eren) i plantilla (`logo_file_id` → `files`, `accent_color` `#rrggbb` (check), `footer_text`, `default_notes`, `default_due_days` 0–365, 30 per defecte); `default_tax_rate_id` i `foreign_exemption_id` (l'impost i el motiu proposats, de la mateixa societat; nul = res) |
| `internal_memberships` | Permisos extra d'una persona interna: `can_view_finance`, `can_publish`, `can_edit_others_time` i `can_manage_accounting` (v0.26.0; la migració 0046 la dona als admins existents) | detall a [permissions.md](permissions.md) |
| `work_areas` / `work_area_members` | Àrees d'empresa (`business`) i personals (`personal`) | una àrea personal per persona (índex únic parcial); la personal és invisible per a tothom excepte el propietari |
| `invitations` | Enllaços d'un sol ús (hash) per a l'equip o per a un client | com a màxim una invitació de bootstrap pendent; `scope = 'client'` ⇔ `role = 'client'` ⇔ compte de client (check); `can_manage_accounting` (v0.26.0): la marca que rep en acceptar-la |
| `password_resets` | Enllaços de restabliment d'1 h (hash) | d'un sol ús |
| `api_tokens` | Tokens personals, d'agent i d'accés OAuth (`ws_…`, hash + prefix) | `read` \| `write`; mai s'esborren (`revoked_at`); `grant_id` per als d'OAuth |
| `api_rate_windows` | Comptadors per token i minut | límits de peticions (v0.4.0) |
| `email_outbox` | Correus pendents, enviats o fallits | s'escriu a la mateixa transacció que l'acció; reintents amb espera. v0.26.0 (migració 0052): `cc`, `to` amb diverses adreces separades per comes, i un adjunt (`attachment_file_id` → `files` + `attachment_name`, tots dos o cap): el worker el llegeix del disc en enviar i, si ja no hi és, la fila falla (`attachment_missing`) sense enviar-se |
| `notifications` / `notification_preferences` | Avisos dins l'app (i per correu) per persona | `dedupe_key` els fa idempotents; tipus d'equip i de client separats |
| `audit_events` | Qui (persona o token), quina acció, sobre què i quins canvis | append-only per convenció; accés, temps aliè, pressupostos, publicacions, propostes |

#### App instal·lable i push (v0.25.0, migració 0046)

Migració additiva: només afegeix columnes nul·lables i dues taules.

| Taula o columna | Què guarda | Regles |
|---|---|---|
| `instance_settings.app_short_name` | Nom curt sota la icona de l'app instal·lada | nul = el nom de marca; fins a 12 caràcters (validat a l'API) |
| `instance_settings.app_icon_hash`, `app_icon_updated_at` | Resum del contingut de la icona pujada i quan | nul = la marca neutra de Whitespring. Els quatre PNG són al volum de fitxers (`FILES_DIR/app-icon/{hash}-{512\|192\|180\|maskable}.png`); el hash no surt a `GET /settings` |
| `notification_preferences.push` | Push per tipus d'avís | nul = el valor per defecte del tipus (`PUSH_DEFAULT_KINDS`: activat per als nou que demanen acció, apagat per a la resta). La fila es crea amb `email = true` si no existia |
| `push_subscriptions` | Un navegador o app instal·lada d'una persona amb el push activat: `endpoint` (únic), `p256dh`, `auth`, etiqueta («Safari · iPhone»), `last_success_at`, `last_error` (un codi) | `user_id` i `session_id` amb esborrat en cascada: el dispositiu marxa amb la sessió o amb el compte. **L'`endpoint` i les claus són una credencial**: mai a respostes, logs, auditoria ni exportacions. Un per sessió i fins a 10 per persona (al servei) |
| `push_outbox` | Push pendents, enviats o fallits: avís, dispositiu, `status`, `attempts`, `next_attempt_at`, `expires_at`, `last_error`, `sent_at` | `notification_id` i `subscription_id` amb cascada. S'escriu a la mateixa transacció que l'avís; el treballador les reclama amb `SKIP LOCKED`. `status`: `pending` · `sent` · `failed` (també «ja llegit», «caducat» i «tipus desactivat»); `gone` existeix a l'enumeració però no es desa mai, perquè un `404`/`410` esborra el dispositiu i la fila marxa amb ell |

### Clients, projectes i tasques (`work.ts`)

| Taula | Què guarda | Regles |
|---|---|---|
| `client_accounts` / `client_contacts` | Clients i contactes | `active` \| `inactive`; quota de fitxers pròpia opcional; v0.10.0: etapa del pipeline (`prospect`…`lost`, check; Perdut ⇒ motiu), instant d'entrada a l'etapa, responsable comercial (persona), origen, web i `version` (migració 0027, que col·loca els clients existents segons els seus projectes); v0.26.0 (migració 0046): dades fiscals (`address_line1/2`, `postal_code`, `city`, `region`, `country` ISO de 2 lletres, `is_business` —cert per defecte—, `billing_email`, `due_days` 0–365, nul = el de la societat), internes, mai al portal |
| `client_activities` | Seguiment del client (v0.10.0): reunió, trucada, nota o correu enganxat | Markdown; `occurred_at`; assistents com a llistes d'ids (`user_ids` persones, `contact_ids` contactes del client); sentit només per a correus (check); autor; arxivada amb qui (check de parella), mai esborrada; `version` (migració 0028) |
| `client_next_steps` | Propers passos amb un client (v0.10.0) | títol; persona responsable (mai un agent); `due_date` + `due_time` opcional `HH:MM` (check) al fus de la instal·lació; `open` · `done` · `cancelled` (check: tancat ⇔ `done_at`); nota com a entrada de `client_activities`, tasca creada (`ON DELETE SET NULL`), motiu de cancel·lació; `version` (migració 0029) |
| `planned_projects` | Projectes plantejats a un client (v0.10.0) | `idea` · `sent` · `won` · `lost` (checks: guanyat ⇔ `project_id`, perdut ⇒ motiu); `estimated_amount numeric(14,2)` (≥ 0, nul = desconegut) + moneda ISO; minuts i data prevista; data d'enviament; arxivat; `version` (migració 0030) |
| `quick_items` | Llista ràpida privada (v0.11.0) | propietari (persona); títol (1–300) i nota Markdown; `day` (null = sense dia) i `planned_on` (primer dia previst); `position` (ordre manual de la persona); `open` · `done` · `missed` (repetició substituïda; check: fet ⇔ `done_on` ⇔ `done_at`); enllaços opcionals a client i projecte (`set null`); `series_id` + `occurrence_on` (únics: una sola oberta per sèrie i una per dia); `version`; s'esborra de debò (migracions 0031, 0032) |
| `quick_series` | Elements que es repeteixen (v0.11.0) | propietari; títol, nota i enllaços que copia cada repetició; `rule` jsonb (`daily` · `weekdays` · `weekly` · `monthly` · `quarterly` · `yearly`, cada N, dies de la setmana o dia del mes / `last`); `starts_on` (àncora de «cada N»), `last_on` (última repetició creada); aturada; `version` (migració 0032) |
| `goals` | Objectius setmanals o mensuals (v0.11.0) | `company` · `personal`; responsable o propietari (persona); `week` (comença en dilluns) · `month` (el dia 1); mesura `counter` (amb `target` > 0) · `items` · `binary` (`done_at`); `count` ≥ 0; `reached_at` (primera vegada que arriba a la meta); `open` · `closed` amb resultat `achieved` · `partial` · `missed` · `dropped` i nota (check: tancat ⇔ resultat ⇔ `closed_at`); «per tancar» es deriva; `carried_from_id`; `repeats` i `repeat_root_id` (únic per període); arxivat; `version`. També `tasks.goal_id` i `quick_items.goal_id` (`set null`) (migració 0033) |
| `summary_dismissals` | Resums de període tancats a Avui (v0.11.0) | persona, període i inici (clau primària); res més. També `quick_items.task_id` (la tasca en què s'ha convertit, `set null`) (migració 0034) |
| `projects` | Projecte dins d'una àrea, amb client i societat opcionals | estat intern (`draft`…`archived`) independent de l'estat per al client; `fixed_price` \| `hourly` amb increment de facturació 1/6/15/30 min (check); seguiment publicat (`published_*`) separat de l'esborrany. `description_format` com a `tasks` (v0.12.0) |

| `budget_revisions` | Pressupost inicial i revisions (import i/o minuts) | numerades per projecte, mai sobreescrites |
| `project_members` | Membres d'un projecte | |
| `milestones` | Fites | `shared_with_client` és una publicació (permís i auditoria) |
| `tasks` | Tasques i subtasques | fita i pare del mateix projecte (FK compostes; la de fita amb `SET NULL (milestone_id)` a la migració 0001). `description_format` (`plain` · `markdown`, v0.12.0): com es pinta la descripció; les d'abans de la v0.12.0 són `plain`, i el que s'escriu és `markdown` |
| `external_refs` | Enllaços a Notion, Akaunting o altres | només URL, cap integració |
| `import_keys` | Clau externa de cada fila importada per CSV | reimportar no duplica ni actualitza |

### Plantilles de projecte (`templates.ts`, v0.23.0, migració 0045)

| Taula | Què guarda | Regles |
|---|---|---|
| `project_templates` | Una plantilla | nom, descripció Markdown, creador; `shared_at` + `shared_by` (null = privada), `archived_at`; moneda opcional, contracte (`fixed_price` · `hourly` · `hour_bank`) i increment 1/6/15/30 (check); `budget_minutes`, `hour_bank_minutes`; imports `numeric(14,2)` opcionals (`agreed_amount`, `hourly_amount`, `hour_bank_fee`; tots ≥ 0, nul = sense import); `roles text[]`; `version` |
| `project_template_milestones` | Fites | `key` únic per plantilla, títol, `offset_days` (dies des de l'inici; nul = sense data), ordre |
| `project_template_tasks` | Tasques i subtasques | `key` únic per plantilla, `parent_key` (un nivell) i `milestone_key` per clau, títol, descripció, prioritat, estimació en minuts, `due_offset_days`, rol, ordre |
| `project_template_automations` | Regles de projecte | nom, `rule` jsonb (activador, condicions, accions; les persones s'escriuen `role:<rol>`), ordre. Es creen en pausa en crear el projecte |

Les tres taules filles s'esborren amb la plantilla (`cascade`), però una plantilla no s'esborra mai: s'arxiva. Desar-la
substitueix les files filles senceres dins d'una transacció. `projects.template_id`: de quina plantilla ve un projecte,
només informació (sense FK ni sincronització).

### Planificació i temps (`time.ts`)

| Taula | Què guarda | Regles |
|---|---|---|
| `planned_blocks` | Blocs planificats d'una persona sobre una tasca | `ends_at > starts_at`; un bloc no és una sessió ni un venciment |
| `time_entries` | Sessions reals (temporitzador o manuals) | **una sessió oberta per persona** (índex únic parcial), **sense solapaments** (`EXCLUDE USING gist`, migració 0001), sense intervals negatius; `duration_seconds` generat; `needs_review` per a sessions llargues. El temps afegit de cop (v0.14.0) és `source = 'manual'` com l'entrada manual |
| `idempotency_keys` | Resposta desada per (persona, `Idempotency-Key`) | les ordres amb efectes es poden repetir sense duplicar |
| `calendar_feeds` | Feed ICS de subscripció (hash del token) | un feed actiu per persona |

### Capacitat (`capacity.ts`, v0.19.0, migració 0040)

| Taula | Què guarda | Regles |
|---|---|---|
| `work_schedules` | Jornada setmanal des d'una data: minuts per dia, de dilluns a diumenge; `user_id` nul = la de l'empresa | 7 valors de 0 a 1440 (comprovat a la BD); una fila per persona (o l'empresa) i data; la d'un dia és la més recent ≤ dia, si no la de l'empresa, si no desconeguda |
| `holidays` | Festius de l'empresa | una data, un festiu |
| `absences` | «No disponible» d'una persona, de dies sencers o uns minuts al dia | `ends_on ≥ starts_on`; sense tipus ni aprovació; la nota només la llegeix la persona |

### Economia (`finance.ts`)

| Taula | Què guarda | Regles |
|---|---|---|
| `cost_rates` | Cost intern per hora, general (`user_id` null) o per persona, per períodes | períodes sense solapament (`EXCLUDE`, migració 0004); un canvi obre un període nou, mai recalcula l'històric |
| `project_hourly_rates` | Preu per hora d'un projecte `hourly`, per períodes | sense solapament (`EXCLUDE`, migració 0013) |
| `direct_costs` | Costos directes d'un projecte | en la moneda del projecte; retirar = `deleted_at`, fora de les sumes però conservat; `rebillable` (v0.17.0): es passa al client i entra al tancament del seu mes |
| `month_closes` (v0.17.0, migració 0038) | Un mes tancat per a un client × societat emissora × moneda: total, qui i quan, els instants que cobria i el fus amb què es va tancar (`starts_at`, `ends_at`, `timezone`), i «enviat» amb la referència externa opcional | un per grup i mes (`UNIQUE NULLS NOT DISTINCT`); un esborrany no té fila; reobrir esborra la fila (l'auditoria en guarda els totals). `invoice_id` (v0.26.0, migració 0054): la factura més recent feta des del tancament, en qualsevol estat (`ON DELETE SET NULL`); emetre-la marca el tancament «enviat» amb el número com a `external_ref` |
| `month_close_lines` | Les línies congelades d'un tancament: hores a un preu, l'import del mes de preu tancat, un cost repercutible, la quota d'una bossa d'hores amb el seu saldo (`bank`, v0.18.0) | s'esborren amb el tancament; mentre existeixen, les sessions, els costos i els preus del mes no es poden canviar (`409 period_locked`) |
| `hour_bank_terms` (v0.18.0, migració 0039) | Condicions d'una bossa d'hores des d'un mes: minuts inclosos i quota | una fila per projecte i mes; les d'un mes són la fila amb el `valid_from` més gran ≤ mes; la vigència acaba a `projects.hour_bank_end_month`; un mes tancat no es pot tocar |
| `month_close_fixed_amounts` | Què factura un projecte de preu tancat un mes, amb el motiu | un per projecte i mes; ≥ 0; només mentre el mes és esborrany |

### Comptabilitat (`accounting.ts`, v0.26.0, migració 0047)

Registre de gestió de pressupostos i factures per societat emissora. Res fiscal ve sembrat: la migració 0047 només crea
les tres sèries de cada societat existent (una societat nova les rep en crear-se). Imports `numeric(16,2)` (preus
`numeric(12,2)`, quantitats `numeric(12,3)`, percentatges `numeric(6,3)`), calculats pel servidor en cèntims.

| Taula | Què guarda | Regles |
|---|---|---|
| `bank_accounts` | Comptes bancaris d'una societat: nom, titular, banc, IBAN normalitzat, BIC, moneda | un sol compte per defecte actiu per societat (índex únic parcial; per defecte ⇒ actiu, check); s'arxiva (`active`), mai s'esborra; `version`. A la fase 3 seran els comptes de tresoreria |
| `tax_rates` | Impostos d'una societat: nom, `percent` (0–100, check), vigència opcional pels dos costats | 0 % és un tipus real, diferent de «sense impost»; s'arxiven; `version` |
| `tax_exemptions` | Motius de «sense impost»: codi, etiqueta i text legal | codi únic per societat; s'arxiven; `version` |
| `number_series` | Una sèrie per societat i tipus (`invoice`, `credit_note`, `quote`): patró, `next_number` (≥ 1), `reset_yearly`, `last_year`, `issued_count` | única per societat i tipus; emetre la bloqueja (`FOR UPDATE`) i la mou dins la mateixa transacció; amb `issued_count > 0`, `next_number` només puja (servei, amb motiu i auditat) |
| `catalog_items` | Articles comuns a la instal·lació: nom, descripció, unitat (`hour`, `day`, `month`, `unit`), preu i moneda | `unit_price` nul = sense preu (mai 0), ≥ 0; s'arxiven; `version` |
| `invoices` | Factures i rectificatives (`kind` `invoice` \| `credit_note`): societat, client, estat (`draft` → `issued` → `cancelled`), moneda, dates d'emissió, d'operació i de venciment, descompte global, notes, segona llengua (`es` \| `en`), compte bancari, totals desats, número, qui i quan l'ha emès, `issuer_snapshot` i `client_snapshot` (jsonb), rectificada i motiu, `pdf_file_id`, `sent_at` / `sent_to` / `sent_via` (`email` \| `manual`), vincles a `quote_id`, `quote_milestone_id` i `month_close_id` | vegeu les restriccions de sota; `version` |
| `invoice_lines` | Línies: posició, article opcional, descripció, quantitat amb signe, unitat, preu ≥ 0, descompte de línia (0–100), un impost (`tax_rate_id` + còpia `tax_percent`) o un motiu (`tax_exemption_id`), `base` i `tax` calculats | posició única per factura; com a molt un dels dos (check); `tax_percent` ⇔ tipus (check); s'esborren amb l'esborrany |
| `invoice_payments` | Cobraments d'una factura emesa: data, import, mètode (`transfer`, `card`, `cash`, `direct_debit`, `other`), compte opcional, nota | import > 0 (check); mai més del pendent (servei, amb la fila de la factura bloquejada); no s'editen: s'esborren (auditat) i se'n registra un altre |
| `quotes` | Pressupostos: societat, client, plantejat i projecte opcionals, número, `revision` (≥ 1), estat (`draft` → `sent` → `accepted` \| `rejected`), validesa, mateixos camps de document que la factura, PDF de la revisió enviada, enviament, `decided_at` i motiu de rebuig | número únic per societat; un no esborrany sempre té número, data, enviament i total (check); decidit ⇔ `decided_at` (check); «caducat» es deriva; `version` |
| `quote_lines` | Línies del pressupost | mateixes columnes i regles que `invoice_lines` |
| `quote_revisions` | Fotografia jsonb de cada revisió anterior (línies, totals, enviament i PDF) | única per pressupost i revisió; només lectura |
| `quote_milestones` | Pla de facturació: posició, nom, percentatge (0–100] o import (> 0), data prevista | exactament un dels dos (check); tot percentatges o tot imports i la suma, al servei. La factura d'una fita hi apunta (`invoices.quote_milestone_id`, `SET NULL`) |
| `share_links` | Enllaços signats al PDF d'una factura o d'un pressupost (`resource_type`, `resource_id`): hash del token, caducitat, revocat (qui i quan), creador, usos i darrer ús | `token_hash` únic; caducitat posterior a la creació; revocat ⇔ `revoked_by` (check); mai s'esborren |
| `upload_links` | Enllaços de pujada d'un sol ús al document d'un plantejat (`owner_type = 'planned_project'`): hash del token, caducitat (30 min), `used_at`, creador | `token_hash` únic; la pujada el reclama amb un `UPDATE` atòmic i l'allibera si falla; mai s'esborren |

Restriccions de `invoices` (totes expressades a l'esquema, sense migració a mà):

- **Numeració:** `UNIQUE (legal_entity_id, kind, number)` quan hi ha número; número ⇔ no esborrany (`invoices_number_issued`).
- **Emesa = congelada:** una no esborrany té data d'emissió, qui i quan, les dues fotografies i el total
  (`invoices_issued_frozen`); el PDF i l'enviament mai en un esborrany. El servei rebutja qualsevol edició o esborrat
  d'una emesa (`409 invoice_locked`); només hi afegeix cobraments, enviaments, enllaços i rectificatives.
- **Rectificativa ⇔ original:** `kind = 'credit_note'` ⇔ `rectifies_invoice_id` i, llavors, motiu obligatori
  (`invoices_credit_note`); només una factura (no una rectificativa) pot quedar `cancelled`.
- **Desconegut ≠ zero:** `tax_total` i `total` són nuls (tots dos alhora, check) mentre una línia no té impost ni motiu;
  la base sí que es coneix. L'estat de cobrament (`paidTotal`, `pendingTotal`, `unpaid` · `partial` · `paid`, `overdue`)
  es deriva en llegir i mai es desa.

### Portal de client (`portal.ts`)

| Taula | Què guarda | Regles |
|---|---|---|
| `client_access` / `client_project_access` | Accés d'un usuari de client al seu compte: tots els projectes amb portal o una llista | un compte per usuari; revocar conserva la fila |
| `project_updates` | Novetats per al client | `draft` → `published` → `withdrawn`; publicat = autor i data (check), text immutable |
| `deliverables` / `deliverable_versions` | Entregables i versions numerades | versió publicada immutable; arxivar, no esborrar |
| `files` | Metadades de fitxers (bytes al volum privat amb clau generada) | sha256, mida, `scan_status` (`clean` \| `not_scanned`); mai servits estàticament; els infectats no es guarden. `owner_type`: `deliverable_version`, `client_document` i, des de la v0.26.0, `legal_entity_logo`, `invoice_pdf`, `quote_pdf` (sortida pròpia, sense antivirus) i `planned_project` (document de la proposta) |
| `comments` | Comentaris d'entregables i sol·licituds | audiències `internal` i `client` separades; **append-only** (trigger, migració 0009) |
| `version_decisions` | Aprovació o petició de canvis del client sobre una versió | append-only (trigger, migració 0016); petició de canvis amb comentari obligatori |
| `client_requests` / `client_request_tasks` | Preguntes, canvis i incidències del client, i les tasques internes que en surten | `new` → `in_progress` → `resolved` \| `discarded` (descartar amb motiu); el client no veu les tasques |
| `client_documents` / `client_document_tasks` | Fitxers que porta el client | neixen pendents de revisar; arxivar els treu del portal i els conserva |

### Agents (`agents.ts`)

| Taula | Què guarda | Regles |
|---|---|---|
| `proposals` / `proposal_edits` | Operacions de `/api/v1` que un agent no pot executar sol (publicar, imports), pendents d'aprovació | estats `pending` → `executing` → `approved` \| `rejected` \| `failed` \| `expired`; rebutjar demana comentari; les edicions prèvies són append-only (trigger, migració 0020) |
| `agent_threads` / `agent_thread_participants` / `agent_messages` | Converses entre persones i agents, opcionalment sobre un projecte, tasca o sol·licitud | només els participants les veuen; missatges append-only (trigger, migració 0021) amb `seq` global per a la safata dels agents |
| `description_requests` | Peticions a un agent des de l'editor (v0.12.0, migració 0036) | tasca o projecte, agent, persona, conversa i missatge; `answered_at` quan arriba el suggeriment |
| `description_suggestions` | Descripcions suggerides per agents (v0.12.0) | tasca o projecte, autor, `base_version` / `base_matched` / `base_description` (per saber si és `stale`), cos Markdown, estat `open` · `accepted` · `rejected` · `replaced`, `expires_at` (7 dies; «caducat» es calcula); un sol obert per recurs i autor (índex únic parcial) |
| `oauth_grants` / `oauth_codes` / `oauth_refresh_tokens` | Servidor OAuth mínim per a l'MCP (`MCP_OAUTH=on`) | consentiment per persona i client (CIMD); codis PKCE d'un sol ús; refresh rotatiu per família (un reús revoca el grant) |

### Assistent (`assistant.ts`, v0.21.0, migració 0041)

| Taula | Què guarda | Regles |
|---|---|---|
| `assistant_settings` | Interruptor, Codex, límits mensuals (instal·lació i persona) i retenció | una sola fila (`id = 1`); sense fila = apagat; límits `numeric(14,6)` en la moneda de `AI_PRICE_CURRENCY` (o tokens sense preus); acceptació de l'avís amb qui i quan |
| `assistant_threads` | Fils d'una persona: títol, via (`api` · `codex`), context de pàgina, grups d'eines carregats, arxivat | privats; `version`; la retenció esborra els inactius; desactivar una persona els arxiva |
| `assistant_messages` | Missatges en ordre (`seq`): persona, assistent i línies d'eina (operació, estat, recurs, el que el model va veure) | esborrats amb el fil; `idempotency_key` única per fil |
| `assistant_actions` | El que espera la persona: crides destructives o propostes (`proposal_id`) | `pending` → `confirmed` · `rejected` · `expired` · `failed`; caduquen als 7 dies |
| `assistant_usage` | Torns, tokens i cost per persona i mes | mai text; `cost` nul = desconegut (sense preus), mai 0 |
| `assistant_codex_credentials` | La credencial de ChatGPT d'una persona per a Codex | xifrada amb `ENCRYPTION_KEY`; una per persona |

Migracions 0043–0044 (v0.22.0): `assistant_threads.extra_tools` (eines trobades amb `searchTools`), `assistant_messages.kind`
(`text` · `transcript`) i dues taules: `assistant_change_sets` (llista de canvis d'una transcripció: `open` → `applied` ·
`partial`, `version`) i `assistant_change_items` (tipus, el que s'ha extret i la persona pot editar, la frase, el grup,
el registre o els candidats, el valor actual, si està marcat i com ha acabat).

Migració 0042: `assistant_threads.turn_until` (un torn per fil), `assistant_usage.unpriced_tokens_in/out` (tokens sense
preu, separats del cost conegut, que ja no és nul) i l'estat `executing` de les accions.

També: `user.assistant_notice_at` (avís acceptat), `api_tokens.assistant_thread_id` / `assistant_via` (token de torn) i
`proposals.via_assistant_thread_id` (proposta feta per l'assistent de la persona).

### Automatitzacions (`automations.ts`, v0.9.0, migració 0025)

| Taula | Què guarda | Regles |
|---|---|---|
| `automation_rules` | Regles: àmbit (`project` amb `project_id` o `installation`, check), creador, estat, disparador, condicions i accions (jsonb validat contra el catàleg) | neixen `disabled`; `paused` sempre amb motiu (check); `version`; arxivar en lloc d'esborrar |
| `automation_events` | Bústia d'esdeveniments, escrita a la mateixa transacció que el canvi | només camps del catàleg (mai descripcions ni imports); `processed_at` quan s'han aparellat amb regles |
| `automation_runs` | Una execució per regla i esdeveniment | **únic (`rule_id`, `event_id`)**; `steps` amb el resultat de cada acció; una execució interrompuda no es repeteix (`interrupted`) |
| `automation_marks` | Marques perquè programades, venciments i llindars no es repeteixin | clau primària (`rule_id`, `key`); les de programades i venciments es netegen als 90 dies, les del llindar mai |
| `webhook_destinations` | Destinacions de webhook (migració 0026) | secret de signatura i valor de la capçalera opcional només xifrats; secret anterior vàlid 7 dies després d'una rotació; `disabled_reason` `gone` \| `failing` \| `manual`; capçalera ⇔ valor (check) |
| `webhook_deliveries` | Cua d'enviaments | el cos exacte (només camps del catàleg) perquè cada reintent signi els mateixos bytes; mai la resposta del receptor; fins a 10 intents |

### Calendari real (`calendar.ts`)

| Taula | Què guarda | Regles |
|---|---|---|
| `calendar_connections` | Connexió de cada persona a Google o CalDAV | una per persona; credencial només xifrada (`CALENDAR_ENCRYPTION_KEY`); estat `ok` \| `syncing` \| `reauth` \| `error` |
| `calendar_event_links` | Bloc ↔ esdeveniment al calendari «Whitespring» | `published_version` evita l'eco |
| `calendar_busy` | Intervals ocupats llegits dels calendaris | **cap text**: ni títol ni assistents; `tentative` |
| `calendar_jobs` | Cua de sincronització sobre PostgreSQL | `SKIP LOCKED`, reintents amb espera; mai bloqueja una acció de l'usuari |

## Restriccions fora de Drizzle

| Migració | Restricció |
|---|---|
| 0001 | `time_entries_no_overlap` (`EXCLUDE USING gist`); FK composta de fita amb `SET NULL (milestone_id)` |
| 0004 | `cost_rates_no_overlap` |
| 0009 | `comments` append-only |
| 0013 | `project_hourly_rates_no_overlap` |
| 0016 | `version_decisions` append-only |
| 0020 | `proposal_edits` append-only |
| 0021 | `agent_messages` append-only |
| 0022 | FK `api_tokens.grant_id` → `oauth_grants` |
| 0024 | color primari per defecte `#4d5575` |
| 0046 | (dades) la marca de comptabilitat als admins existents |
| 0047 | (dades) les tres sèries de numeració de cada societat existent |

## Migracions

- `bun run db:generate` genera una migració des de l'esquema; les restriccions que Drizzle no expressa van a una migració `--custom`.
- El servei one-shot `migrate` les aplica abans d'arrencar l'app. Una arrencada mai esborra, migra destructivament ni re-seedeja dades.
- Les proves buiden totes les taules i per això mai fan servir `DATABASE_URL` (vegeu `tests/env.ts`).
