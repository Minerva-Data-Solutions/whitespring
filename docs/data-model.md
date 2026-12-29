# Model de dades

Esquema vigent de PostgreSQL (migracions 0000–0075). La font és el codi: `server/database/schema/<domini>.ts` (Drizzle) i, per al que Drizzle no expressa, les migracions SQL de `server/database/migrations/`. Aquest document en descriu la intenció i les regles; si hi ha diferències, mana l'esquema i cal corregir aquest document.

## Convencions

- **Instants** `timestamptz` en UTC (`ts()`); **dates civils** `date` (`YYYY-MM-DD`): venciments, períodes de tarifes, dates de pressupost.
- **Diners** `numeric(14,2)` o `numeric(12,2)` amb `char(3)` de moneda, mai float. Una moneda per projecte.
- **Durades** amb unitat al nom (`_minutes`, `_seconds`, `_bytes`).
- **Desconegut ≠ zero:** pressupost, tarifa, estimació o quota absents són `NULL`, no `0`.
- `created_at` / `updated_at` a gairebé totes les taules (`stamps()`).
- **Concurrència optimista:** les taules que s'editen des de diversos llocs porten `version` (409 `stale` si no coincideix): `projects`, `tasks`, `planned_blocks`, `cost_rates`, `project_hourly_rates`, `project_updates`, `client_requests`, `proposals` i, des de la v0.26.0, la configuració i els documents de comptabilitat (`bank_accounts`, `tax_rates`, `tax_exemptions`, `number_series`, `catalog_items`, `invoices`, `quotes`) i, des de la v0.27.0, les despeses (`expense_categories`, `suppliers`, `withholding_types`, `expenses`, `recurring_expenses`) i, des de la v0.28.0, els actius (`asset_categories`, `assets`) i, des de la v0.34.0, els temes (`themes`).
- **Arxivar abans d'esborrar:** `archived_at`, `revoked_at`, `deleted_at`, `status = 'inactive'`. Revocar un accés conserva la fila i l'historial.
- **Secrets** només com a hash (`token_hash`, `code_hash`) o xifrats (`secret_enc`, AES-256-GCM). Mai en clar.
- Ids `uuid` (`defaultRandom()`), excepte les taules de Better Auth (`text`).

## Dominis

### Autenticació i persones (`auth.ts`)

| Taula | Què guarda | Regles |
|---|---|---|
| `user` | Persones, usuaris de client i agents | `kind` `person` \| `agent`; un agent sempre és `role = 'member'` (check) i només entra amb token; `agent_owner_id` = qui rep els avisos de les seves propostes (null = admins); `workday_start` (`HH:MM`, check; null = el de la instal·lació, v0.14.0); `single_key_shortcuts` (boolean, per defecte `true`, v0.33.0, migració 0052): la preferència «Dreceres d'una tecla»; `theme` (text nul, v0.34.0, migració 0054): el tema triat, un id predeterminat o l'uuid d'un tema com a text (nul = el de la instal·lació); `show_work_tree` (boolean, per defecte `true`, v0.42.0, migració 0061): si «L'arbre de la feina» surt a Avui; `tree_species` (text, per defecte `oak`, check amb les cinc espècies) i `share_work_tree` (boolean, per defecte `true`), v0.44.0, migració 0062: quin arbre és i si l'equip el veu; `show_well_done` (boolean, per defecte `true`) i `well_done_week_closed` (data), v0.49.0, migració 0074: si «Coses ben fetes» surt a Avui i el dilluns de l'últim repàs tancat |
| `session`, `account`, `verification`, `rate_limit` | Taules de Better Auth (sense plugins) | contrasenyes a `account.password` (hash de Better Auth) |

### Instal·lació, àrees i accés (`core.ts`)

| Taula | Què guarda | Regles |
|---|---|---|
| `instance_settings` | Una fila (`id = 1`, check): empresa, marca, color primari (`#4d5575` per defecte), idioma, moneda, zona horària, llindar de sessió llarga, quota de fitxers de client, text legal, inici de jornada (`workday_start`, `HH:MM`, 09:00 per defecte, check; v0.14.0); `support_email` (v0.48.0, migració 0067, nul per defecte): el correu que veu el client d'un projecte acabat sense persona de contacte; `health_thresholds` (jsonb, v0.30.0, migració 0053: els sis llindars de la salut dels projectes, amb els valors per defecte; una clau que falta pren el seu valor per defecte); `version` (v0.30.0, migració 0053, 1 per defecte: puja a cada `PATCH /settings`); `default_theme` (text not null, `'auto'` per defecte, v0.34.0, migració 0054): el tema de qui no n'ha triat cap, un id predeterminat o l'uuid d'un tema compartit | configurable sense fork; l'inici de jornada només proposa on va el temps afegit després; un `PATCH /settings` amb una `version` antiga és 409 `stale` (sense `version`, com abans) |
| `legal_entities` | Societats emissores d'un projecte i, des de la v0.26.0, de les factures | desactivar, no esborrar. v0.26.0 (migracions 0046–0047): dades fiscals (`legal_name`, `address_line1/2`, `postal_code`, `city`, `region`, `registry_text`; `tax_id` i `country` ja hi eren) i plantilla (`logo_file_id` → `files`, `accent_color` `#rrggbb` (check), `footer_text`, `default_notes`, `default_due_days` 0–365, 30 per defecte); `default_tax_rate_id` i `foreign_exemption_id` (l'impost i el motiu proposats, de la mateixa societat; nul = res). v0.27.0 (migració 0048): `expenses_closed_until` (date, nul = obert), el període tancat de les despeses (des de la v0.28.0, també de l'amortització). v0.28.0 (migració 0049): `asset_proration` (`daily` \| `whole_month`, per defecte `daily`, check) i `asset_suggest_threshold` (`numeric(14,2)`, nul = sense suggeriment, > 0, check) |
| `internal_memberships` | Permisos extra d'una persona interna: `can_view_finance`, `can_publish`, `can_edit_others_time` i `can_manage_accounting` (v0.26.0; la migració 0046 la dona als admins existents) | detall a [permissions.md](permissions.md) |
| `work_areas` / `work_area_members` | Àrees d'empresa (`business`) i personals (`personal`) | una àrea personal per persona (índex únic parcial); la personal és invisible per a tothom excepte el propietari |
| `invitations` | Enllaços d'un sol ús (hash) per a l'equip o per a un client | com a màxim una invitació de bootstrap pendent; `scope = 'client'` ⇔ `role = 'client'` ⇔ compte de client (check); `can_manage_accounting` (v0.26.0): la marca que rep en acceptar-la |
| `password_resets` | Enllaços de restabliment d'1 h (hash) | d'un sol ús |
| `api_tokens` | Tokens personals, d'agent i d'accés OAuth (`ws_…`, hash + prefix) | `read` \| `write`; mai s'esborren (`revoked_at`); `grant_id` per als d'OAuth |
| `api_rate_windows` | Comptadors per token i minut | límits de peticions (v0.4.0) |
| `email_outbox` | Correus pendents, enviats o fallits | s'escriu a la mateixa transacció que l'acció; reintents amb espera. v0.26.0 (migració 0047): `cc`, `to` amb diverses adreces separades per comes, i un adjunt (`attachment_file_id` → `files` + `attachment_name`, tots dos o cap): el worker el llegeix del disc en enviar i, si ja no hi és, la fila falla (`attachment_missing`) sense enviar-se. v0.48.0: els correus del portal desen a qui van (`reader_id`) i de quin projecte són (`project_id`); si en enviar aquella persona ja no el veu, la fila queda `dropped`. El correu d'una invitació de client desa quina és (`invitation_id`): si la invitació s'ha usat, revocat o ha caducat, queda `dropped` |
| `notifications` / `notification_preferences` | Avisos dins l'app (i per correu) per persona | `dedupe_key` els fa idempotents; tipus d'equip i de client separats; `actor_id` = qui ho va fer (v0.45.0), nul si ho va fer la instal·lació sola (un venciment, una regla) o si no consta. v0.48.0: els avisos de client porten `project_id` i només es llisten i es compten mentre la persona veu el projecte |
| `audit_events` | Qui (persona o token), quina acció, sobre què i quins canvis | append-only per convenció; accés, temps aliè, pressupostos, publicacions, propostes; des de la v0.33.0 també crear i canviar tasques (`task.create`, `task.update`, només els noms dels camps, mai els valors), que alimenta «Recents» de ⌘K |

#### App instal·lable i push (v0.25.0, migració 0046)

Migració additiva: només afegeix columnes nul·lables i dues taules.

| Taula o columna | Què guarda | Regles |
|---|---|---|
| `instance_settings.app_short_name` | Nom curt sota la icona de l'app instal·lada | nul = el nom de marca; fins a 12 caràcters (validat a l'API) |
| `instance_settings.app_icon_hash`, `app_icon_updated_at` | Resum del contingut de la icona pujada i quan | nul = la marca neutra de Whitespring. Els quatre PNG són al volum de fitxers (`FILES_DIR/app-icon/{hash}-{512\|192\|180\|maskable}.png`); el hash no surt a `GET /settings` |
| `notification_preferences.push` | Push per tipus d'avís | nul = el valor per defecte del tipus (`PUSH_DEFAULT_KINDS`: activat per als que demanen acció, apagat per a la resta). La fila es crea amb `email = true` si no existia |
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

| `budget_revisions` | Pressupost inicial i revisions (import i/o minuts). `hourly_amount` (v0.38.0, migració 0058, `numeric(12,2)`, nul·la): per hores, el preu per hora amb què es va fer la revisió (així dues revisions del mateix dia conserven cadascuna el seu); la migració omple una sola vegada les revisions dels projectes per hores amb el preu del projecte en la seva data; nul = sense preu (mai s'hi posa un preu posterior), o un altre contracte (en una bossa d'hores el Seguiment mostra el preu del projecte en la data de la revisió) | numerades per projecte, mai sobreescrites |
| `project_members` | Membres d'un projecte | |
| `milestones` | Fites | `shared_with_client` és una publicació (permís i auditoria) |
| `tasks` | Tasques i subtasques | fita i pare del mateix projecte (FK compostes; la de fita amb `SET NULL (milestone_id)` a la migració 0001). `description_format` (`plain` · `markdown`, v0.12.0): com es pinta la descripció; les d'abans de la v0.12.0 són `plain`, i el que s'escriu és `markdown`. `status_changed_at` (v0.30.0, migració 0053, `timestamptz not null`): quan va canviar l'estat per última vegada (el servei de tasques el posa només si l'estat canvia de debò); les existents van rebre `updated_at`. `reviewer_id` (v0.38.0, migració 0058, nul·la, FK → `user`, índex `tasks_reviewer_idx`): el revisor opcional, una persona o un agent interns (ho comprova el servei) |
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

**Plantilles de servei (v0.37.0, migracions 0056–0057):** `project_templates.quote_lines` (jsonb, línies de
pressupost; només amb la marca de comptabilitat); `project_template_milestones.tone` (un dels sis tons, check);
`project_template_tasks.after_key`, `lag_min_days`, `lag_max_days` (≥ 0, màxim ≥ mínim), `parallel`, `payment_key`;
taula `project_template_payments` (`key`, etiqueta, `percent numeric(6,3)` > 0, `moment` `on_win` · `phase_end` ·
`project_end` · `date`, `milestone_key`, `offset_days`, ordre; esborrat amb la plantilla).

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

### Salut dels projectes (`health.ts`, v0.30.0, migració 0053)

Migracions additives: tres taules noves i columnes amb valor per defecte (`tasks.status_changed_at`,
`instance_settings.health_thresholds` i `instance_settings.version`). Només es desa la **lectura d'equip** (mai senyals
d'economia); la de cada persona es calcula en llegir.

Des de la v0.38.0 l'enum de senyals del codi (`HEALTH_SIGNALS`; a la BD és text sense check, la migració 0058 no el toca) inclou `hours_budget`;
`budget_ahead`, `cost_incomplete` i `hour_bank_exhausted` ja no es generen, però es mantenen a l'enum perquè l'historial
(`project_health_changes`) i els reconeixements antics els poden portar.

| Taula | Què guarda | Regles |
|---|---|---|
| `project_health` | La darrera lectura d'equip d'un projecte: `level` (`on_track` · `at_risk` · `off_track` · `not_evaluable`, check), `signals` (jsonb: codi, nivell i elements `tipus:id` de cada senyal que compta), `since` (quan va canviar el nivell), `evaluated_at`, `version` | clau primària `project_id` (cascada); s'escriu amb `version`, de manera que diverses rèpliques registren (i avisen) un canvi un sol cop |
| `project_health_changes` | Cada canvi de nivell: `from` (nul = primera lectura), `to`, `signals`, `at` | índex per projecte i data; només canvis, sense tendència; la primera lectura no avisa i el resum setmanal la deixa fora |
| `project_health_acks` | Reconeixements d'un senyal: `signal`, `reason` (la nota; nul·la des de la v0.38.0, migració 0056), `until` (date), `level_at` i `items_at` (el moment del reconeixement), `created_by`, `ended_at`, `ended_by`, `end_reason` (`expired` · `worsened` · `withdrawn`) | un d'actiu per projecte i senyal (índex únic parcial `where ended_at is null`); `ended_at` ⇔ `end_reason` (check); mai s'esborren |

### Temes (`themes.ts`, v0.34.0, migració 0054)

Migració additiva: una taula nova i dues columnes (`user.theme` nul·la i `instance_settings.default_theme` amb `'auto'`
per defecte); cap dada existent canvia. Els sis predeterminats (`auto`, `whitespring-light`, `whitespring-dark`,
`dracula`, `nord`, `solarized-light`) no són a la BD: viuen al codi (`shared/utils/theme-presets.ts` i
`app/assets/css/main.css`).

| Taula | Què guarda | Regles |
|---|---|---|
| `themes` | Temes propis: `name` (text pla, 1–60 caràcters sense caràcters de control, validat al servei), `base` (`light` · `dark`, check `themes_base`), `colors` (jsonb: només les claus de la llista tancada —`background`, `surface`, `text`, `line`, `primary`, `primaryText`, `accent`, `success`, `warning`, `error`, `focus` i els sis `tone*`— amb hex `#rrggbb` en minúscules; les que falten es prenen de la base), `owner_id` → `user`, `shared` (false per defecte), `archived_at`, `version` | índex `themes_owner`; mai s'esborren (arxivar); `version` per a les edicions (409 `stale`) |

`user.theme` i `instance_settings.default_theme` són text, sense FK: els comprova el servei
(`server/services/themes/preference.ts`). Un tema arxivat o que ja no és compartit deixa d'aplicar-se en llegir (la
persona veu el de la instal·lació, i la instal·lació `auto`), i arxivar-lo o deixar de compartir-lo també posa a nul
les tries que l'apuntaven i torna la instal·lació a `auto` si era el seu (vegeu [permissions](permissions.md#temes-v0340)).

### Economia (`finance.ts`)

| Taula | Què guarda | Regles |
|---|---|---|
| `cost_rates` | Cost intern per hora, general (`user_id` null) o per persona, per períodes | períodes sense solapament (`EXCLUDE`, migració 0004); un canvi obre un període nou, mai recalcula l'històric |
| `project_hourly_rates` | Preu per hora d'un projecte `hourly`, per períodes | sense solapament (`EXCLUDE`, migració 0013). `inherited_from` (v0.38.0, migració 0058, `company` \| `client`, nul·la): d'on va sortir el primer preu quan el projecte es va crear sense preu propi; nul = posat a mà (també quan després es canvia des de «Canvia el pressupost») |
| `hourly_prices` (v0.38.0, migració 0058) | Preu per hora que hereten els projectes nous: el de l'empresa (`client_id` nul) i, opcional, un per client (`client_id` → `client_accounts`); `hourly_amount numeric(12,2)`, `currency` (la de la instal·lació en desar), `valid_from` (date), `version` (puja quan es substitueix el preu del mateix dia; la versió d'un àmbit és la suma de les seves files i serveix per a `409 stale`), `created_by` | únic (`client_id`, `valid_from`) amb `NULLS NOT DISTINCT` (un preu per àmbit i dia: el mateix dia es substitueix); `hourly_amount` ≥ 0 o nul, i nul només en una fila de client (= torna al de l'empresa) (checks `hourly_prices_positive`, `hourly_prices_company_amount`); el preu d'una data és la fila amb el `valid_from` més gran ≤ data, i si és d'una altra moneda (la de la instal·lació ha canviat) compta com a cap preu (mai es converteix ni es reetiqueta); mai s'aplica a un projecte existent |
| `direct_costs` | Costos directes d'un projecte | en la moneda del projecte; retirar = `deleted_at`, fora de les sumes però conservat; `rebillable` (v0.17.0): es passa al client i entra al tancament del seu mes; `expense_id` (v0.27.0, migració 0048, FK a `expenses`): el cost ve d'una despesa i només el toca el servei de despeses (`409 managed_by_expense` des del projecte); com a màxim una fila viva per despesa (índex únic parcial `direct_costs_expense`: `expense_id` no nul i `deleted_at` nul) |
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
| `bank_accounts` | Comptes d'una societat: nom, titular, banc, IBAN normalitzat, BIC, moneda. Des de la v0.29.0 (migració 0050), comptes de tresoreria: `kind` (`bank` \| `cash` \| `card`, per defecte `bank`), `iban` nullable, `opening_balance` (`numeric(16,2)`, amb signe, per defecte 0) i `opening_date` (date) | un sol compte per defecte actiu per societat (índex únic parcial; per defecte ⇒ actiu, check); s'arxiva (`active`), mai s'esborra; `version`. v0.29.0: tipus conegut (`bank_accounts_kind`), banc ⇒ IBAN (`bank_accounts_iban`) i només un banc pot ser el compte per defecte (`bank_accounts_default_bank`); la moneda no canvia si el compte té algun moviment (servei, `409 currency_in_use`). Vegeu «Tresoreria» |
| `tax_rates` | Impostos d'una societat: nom, `percent` (0–100, check), vigència opcional pels dos costats | 0 % és un tipus real, diferent de «sense impost»; s'arxiven; `version` |
| `tax_exemptions` | Motius de «sense impost»: codi, etiqueta i text legal | codi únic per societat; s'arxiven; `version` |
| `number_series` | Una sèrie per societat i tipus (`invoice`, `credit_note`, `quote` i, des de la v0.27.0, `expense`: el número de registre de les despeses; des de la v0.28.0, `asset`: el número d'inventari, `A-{N:4}` sense reinici anual): patró, `next_number` (≥ 1), `reset_yearly`, `last_year`, `issued_count` | única per societat i tipus; emetre la bloqueja (`FOR UPDATE`) i la mou dins la mateixa transacció; amb `issued_count > 0`, `next_number` només puja (servei, amb motiu i auditat) |
| `catalog_items` | Articles comuns a la instal·lació: nom, descripció, unitat (`hour`, `day`, `month`, `unit`), preu i moneda | `unit_price` nul = sense preu (mai 0), ≥ 0; s'arxiven; `version` |
| `invoices` | Factures i rectificatives (`kind` `invoice` \| `credit_note`): societat, client, estat (`draft` → `issued` → `cancelled`), moneda, dates d'emissió, d'operació i de venciment, descompte global, notes, segona llengua (`es` \| `en`), compte bancari, totals desats, número, qui i quan l'ha emès, `issuer_snapshot` i `client_snapshot` (jsonb), rectificada i motiu, `pdf_file_id`, `sent_at` / `sent_to` / `sent_via` (`email` \| `manual`), vincles a `quote_id`, `quote_milestone_id` i `month_close_id` | vegeu les restriccions de sota; `version` |
| `invoice_lines` | Línies: posició, article opcional, descripció, quantitat amb signe, unitat, preu ≥ 0, descompte de línia (0–100), un impost (`tax_rate_id` + còpia `tax_percent`) o un motiu (`tax_exemption_id`), `base` i `tax` calculats | posició única per factura; com a molt un dels dos (check); `tax_percent` ⇔ tipus (check); s'esborren amb l'esborrany |
| `invoice_payments` | Cobraments d'una factura emesa: data, import, mètode (`transfer`, `card`, `cash`, `direct_debit`, `other`), compte opcional, nota | import > 0 (check); mai més del pendent (servei, amb la fila de la factura bloquejada); no s'editen: s'esborren (auditat) i se'n registra un altre |
| `quotes` | Pressupostos: societat, client, plantejat i projecte opcionals, número, `revision` (≥ 1), estat (`draft` → `sent` → `accepted` \| `rejected`), validesa, mateixos camps de document que la factura, PDF de la revisió enviada, enviament, `decided_at` i motiu de rebuig | número únic per societat; un no esborrany sempre té número, data, enviament i total (check); decidit ⇔ `decided_at` (check); «caducat» es deriva; `version` |
| `quote_lines` | Línies del pressupost | mateixes columnes i regles que `invoice_lines` |
| `quote_revisions` | Fotografia jsonb de cada revisió anterior (línies, totals, enviament i PDF) | única per pressupost i revisió; només lectura |
| `quote_milestones` | Pla de facturació: posició, nom, percentatge (0–100] o import (> 0), data prevista | exactament un dels dos (check); tot percentatges o tot imports i la suma, al servei. La factura d'una fita hi apunta (`invoices.quote_milestone_id`, `SET NULL`) |
| `share_links` | Enllaços signats al PDF d'una factura o d'un pressupost (`resource_type`, `resource_id`): hash del token, caducitat, revocat (qui i quan), creador, usos i darrer ús | `token_hash` únic; caducitat posterior a la creació; revocat ⇔ `revoked_by` (check); mai s'esborren |
| `upload_links` | Enllaços de pujada d'un sol ús al document d'un plantejat (`owner_type = 'planned_project'`) o, des de la v0.27.0, al justificant d'una despesa (`expense`; el `CHECK` de la migració 0048 admet tots dos): hash del token, caducitat (30 min), `used_at`, creador | `token_hash` únic; la pujada el reclama amb un `UPDATE` atòmic i l'allibera si falla; mai s'esborren |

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

### Factures recurrents (`recurring-invoices.ts`, v0.39.0, migració 0059)

- `recurring_invoices` guarda client, societat, moneda, concepte, import net, impost o exempció, calendari civil,
  límit, índex de període, propera data, extra puntual, estat i versió. L’autorització guarda persona, mode,
  percentatge i destinatari si escau. La referència de societat impedeix reetiquetar imports canviant la moneda.
- `recurring_invoice_periods` conserva dates de servei i emissió prevista, base de la quota, omissió i document.
  Únics per contracte i índex, i per factura. En esborrar un esborrany es conserva el període amb l’enllaç a null.
  La factura és la font de l’import final, l’estat, el número i l’enviament.
- L’execució bloqueja el contracte. Els punts de desament separen preparació, emissió i cua de correu dins la
  mateixa transacció. El planificador processa com a màxim 24 quotes pendents per contracte a cada passada.

### Despeses (`accounting.ts`, v0.27.0, migració 0048)

Despeses rebudes per societat, només amb la marca de comptabilitat. Imports `numeric(16,2)`, percentatges d'impost i de
retenció `numeric(6,3)`, percentatges deduïbles `numeric(5,2)` (0–100), canvi `numeric(18,8)`; tot calculat pel servidor
en cèntims (`server/services/accounting/expense-totals.ts`). La migració 0048 només sembra les 16 categories i la sèrie
`expense` de cada societat (una societat nova la rep en crear-se); cap tipus de retenció.

| Taula | Què guarda | Regles |
|---|---|---|
| `expense_categories` | Categories comunes a la instal·lació: nom, `tax_deductible_percent` (per defecte 100), `kind` (`general` \| `entertainment`), `position` | percentatge 0–100 i `kind` (checks); s'arxiven (`active`), mai s'esborren; cap nom únic; `version` |
| `suppliers` | Proveïdors: nom, raó social, NIF, país (char 2), adreça, correu, telèfon, `default_category_id`, `default_withholding_type_id`, notes | índex per nom i per NIF normalitzat (sense separadors, majúscules), no únic: un NIF repetit és un avís del servei; s'arxiven; `version` |
| `withholding_types` | Retencions d'una societat: nom, `kind` (`professional` \| `rent` \| `non_resident` \| `other`), `percent` | percentatge 0–100 i `kind` (checks); res sembrat; s'arxiven; `version` |
| `expenses` | Despeses: societat, `register_number`, proveïdor (opcional), categoria, concepte, `document_kind` (`full` \| `simplified_qualified` \| `simplified` \| `ticket` \| `none`), número i dates del document i de l'operació, notes; moneda del document, `exchange_rate`, `rate_source` (`ecb` \| `central_bank` \| `customs` \| `bank` \| `manual`), `rate_date`; `document_total` (moneda original) i els totals a la moneda de la societat (`base_total`, `tax_total`, `self_assessed_tax`, `deductible_tax`, `non_deductible_tax`, `withholding_amount`, `total`, `payable`, `cost`); retenció (`withholding_type_id`, `withholding_percent` (còpia), `withholding_base`); `status` (`to_confirm` \| `recorded`), `needs_review` + `reviewed_by`/`reviewed_at`, `archived_at`/`archived_by`/`archive_reason`; pagament (`due_date`, `paid_on`, `payment_method`, `bank_account_id`, `charged_amount`); `project_id`, `rebillable`, `direct_cost_id`, `recurring_expense_id`, `renewal_date` (la renovació per a la qual la va crear el planificador; no canvia mai ni ve de l'entrada), `created_by` | vegeu les restriccions de sota; `version` |
| `expense_tax_lines` | Línies d'impost (1..N, moneda del document): posició, `base`, `tax_rate_id` (amb la còpia a `percent`) o `percent` lliure, `tax`, `regime` (`normal` \| `reverse_charge` \| `exempt` \| `not_subject`), `deductible_percent`, `deductible` | posició única per despesa; percentatges 0–100; un tipus porta el seu `percent`; exempta i no subjecta sense impost ni tipus (checks); es substitueixen senceres en editar; s'esborren amb la despesa (`cascade`) |
| `recurring_expenses` | Plantilles de despeses recurrents: societat, proveïdor, categoria, concepte, `document_kind`, moneda, `lines` (jsonb: base, règim i tipus o percentatge), retenció, `estimated_total`, `period_unit` (`month` \| `quarter` \| `year`), `every` (1–24), `anchor_day` (1–31: el dia que s'ha triat, perquè el 31 torni després d'un mes curt), `next_on`, `notice_days` (0–30, 3 per defecte), projecte, `rebillable`, `created_by` | checks de periodicitat, dies i tipus de justificant; `rebillable` ⇒ projecte (check); índex de `next_on` de les actives; s'arxiven (`active`); `version` |

Restriccions de `expenses` (totes a l'esquema, sense migració a mà):

- **Número de registre:** `register_number` ⇔ `status = 'recorded'` (`expenses_register_recorded`); únic per societat
  quan n'hi ha (`expenses_register_number`). S'assigna amb la sèrie `expense` bloquejada (`FOR UPDATE`) i arxivar no
  l'allibera.
- **Duplicats:** índex únic parcial `(legal_entity_id, supplier_id, lower(document_number))` amb proveïdor i número i
  sense arxivar (`expenses_duplicate`); el servei respon abans `409 duplicate_expense` i l'índex és la xarxa.
- **Recurrents:** únic `(recurring_expense_id, renewal_date)` (`expenses_recurring_date`): una sola despesa per renovació. Per `renewal_date` i no per `issue_date`, que es pot editar: moure la data d'una despesa sobre la renovació següent no la fa saltar.
- **Desconegut ≠ zero:** els nou totals de la societat són tots nuls o tots coneguts (`expenses_totals_known`): nuls en
  una despesa incompleta (una altra moneda sense canvi).
- **Pagada ⇔ `paid_on` amb mètode** (`expenses_paid`); sense pagar, ni compte ni import carregat; mètodes com els
  cobraments (`expenses_payment_method`).
- **Coherència:** retenció = tipus + percentatge + base, o cap (`expenses_withholding`); revisada ⇔ qui i quan; arxivada
  ⇔ qui, quan i motiu; canvi > 0 i font de la llista.
- `overdue` i `hasReceipt` es deriven en llegir i mai es desen.

### Actius (`accounting.ts`, v0.28.0, migració 0049)

Actius i amortitzacions per societat, només amb la marca de comptabilitat. Imports `numeric(14,2)`, a la moneda de la
societat (`legal_entities.currency`); el quadre d'amortització **mai es desa**: el calcula
`server/services/accounting/asset-schedule.ts` (funcions pures, cèntims `BigInt`, fraccions racionals) cada cop que es
llegeix una fitxa, la llista, el resum de despeses o una exportació. Estat (`active`, `fully_depreciated`, `disposed`,
`archived`), acumulat, valor net i quota del mes es deriven en llegir. La migració 0049 afegeix, al final i escrites a
mà, dues sentències de dades: les sis categories inicials i la sèrie `asset` de cada societat existent
(`ON CONFLICT DO NOTHING`; una societat nova la rep en crear-se).

| Taula | Què guarda | Regles |
|---|---|---|
| `asset_categories` | Categories comunes a la instal·lació: nom, `kind` (`tangible` \| `intangible`), `default_life_months`, `min_years` i `max_years` opcionals, `position` | `kind`, vida 1–1200 i anys 1–100 amb mínim ≤ màxim (checks; `400 invalid_year_range` abans); s'arxiven (`active`), mai s'esborren; `version`. Sembrades: Equips informàtics (48), Programari (intangible, 60), Mobiliari (72), Instal·lacions (96), Vehicles (72), Altres (60), sense rangs |
| `assets` | Actius: societat, `inventory_number`, nom, categoria, `expense_id` (opcional: la despesa d'on surt), `acquired_on`, `in_service_on`, `cost`, `residual_value` (per defecte 0), `life_months` (els valors inicials; les revisions els canvien cap endavant), `opening_accumulated` + `opening_as_of` (actiu d'abans), `assigned_user_id`, `serial_number`, `location`, `notes`, `investment_good`, `regularization_until`; baixa (`disposed_on`, `disposal_kind`, `disposal_proceeds`, `disposal_invoice_id` → `invoices`, `disposal_notes`, `disposed_by`); `archived_at`/`archived_by`/`archive_reason`, `created_by` | vegeu les restriccions de sota; índexs per categoria, despesa, persona i `(created_at, id)` (cursor); `version` |
| `asset_revisions` | Revisions de vida útil o residual: `asset_id`, `effective_month` (dia 1 d'un mes), `life_months` (vida total nova, des de l'inici), `residual_value`, `reason`, `created_by`, `created_at` | única per `(asset_id, effective_month)`; dia 1, vida 1–1200 i residual ≥ 0 (checks); posterior a l'inici (o al mes d'`opening_as_of`) i a l'última, i anterior a la baixa, al servei (`400 invalid_revision`); no s'editen ni s'esborren |

Restriccions de `assets` (totes a l'esquema, sense migració a mà):

- **Número d'inventari:** únic per societat (`assets_inventory_number`). S'assigna en crear l'actiu amb la sèrie `asset`
  bloquejada (`FOR UPDATE`) a la mateixa transacció; arxivar no l'allibera.
- **Imports:** `cost` > 0 (`assets_cost`); 0 ≤ residual < cost (`assets_residual`); vida 1–1200 (`assets_life`).
- **Actiu d'abans:** `opening_accumulated` i `opening_as_of` tots dos o cap; l'acumulat entre 0 i cost − residual i la
  data ≥ `in_service_on` (`assets_opening`). Que sigui l'últim dia d'un mes ho comprova el servei (`400 invalid_opening`).
- **Baixa:** `disposed_on` ⇔ `disposal_kind` ⇔ `disposed_by`; sense baixa, ni import, ni factura, ni notes
  (`assets_disposal`); tipus `sale` \| `scrap` \| `loss` \| `donation` (`assets_disposal_kind`); import ≥ 0
  (`assets_disposal_proceeds`).
- **Arxivat** ⇔ qui i quan, i llavors motiu (`assets_archived`).
- **Des d'una despesa:** la suma del `cost` dels actius no arxivats d'una despesa no passa del `cost` de la despesa;
  ho garanteix el servei amb la fila de la despesa `FOR UPDATE` (`409 asset_cost_exceeds_expense`), no la BD.
- FK a `legal_entities`, `asset_categories`, `expenses`, `invoices` i `user` (persona, qui la va donar de baixa,
  arxivar i crear), totes sense `cascade`.

### Tresoreria (`accounting.ts`, v0.29.0, migració 0050)

Els comptes de tresoreria són els `bank_accounts` (sense reanomenar la taula ni les rutes `/bank-accounts`). El saldo i
els moviments d'un compte **mai es desen**: `server/services/accounting/treasury.ts` els llegeix en una consulta
(`UNION ALL`) de les seves fonts —cobraments (`invoice_payments.bank_account_id`, +), despeses `recorded` no arxivades
pagades des del compte (`expenses.bank_account_id`, −`charged_amount` si n'hi ha, si no −`payable`), transferències (−
a l'origen, + al destí) i ajustos (amb signe)— i suma en PostgreSQL (`numeric`) i en cèntims `BigInt`. Saldo a un dia =
`opening_balance` + els moviments des d'`opening_date` fins aquell dia; el que és d'abans (`beforeOpening`) o d'una
altra moneda (`currencyMismatch`) no compta i es compta. L'inici de comptabilitat (`dashboard.ts`) tampoc no desa res.

| Taula | Què guarda | Regles |
|---|---|---|
| `treasury_movements` | Moviments manuals: `legal_entity_id`, `kind` (`transfer` \| `adjustment`), `account_id` (el compte d'un ajust o l'origen d'una transferència), `to_account_id` (el destí, només transferència), `moved_on` (date), `amount` (`numeric(16,2)`), `concept`, `created_by`, `created_at` | tipus conegut (`treasury_movements_kind`); forma (`treasury_movements_shape`): transferència ⇔ `to_account_id` no nul i diferent d'`account_id` i import > 0; ajust ⇔ `to_account_id` nul, import ≠ 0 (amb signe) i concepte. Comptes actius de la mateixa societat i moneda i data mai futura, al servei (`400 invalid_account`, `400 moved_on_future`). Sense `version` ni edició: s'esborren (auditat) i es tornen a crear. Índexs `(account_id, moved_on)`, `(to_account_id, moved_on)` i `(legal_entity_id, moved_on)`. FK a `legal_entities`, `bank_accounts` (tots dos) i `user`, sense `cascade` |

La migració 0050 és additiva: afegeix les columnes amb valor per defecte (`opening_date` amb `DEFAULT current_date`
perquè l'`ADD COLUMN … NOT NULL` passi amb files existents; el servei sempre la posa), treu el `NOT NULL` d'`iban` i
afegeix els tres `CHECK`. Al final, una sentència escrita a mà posa l'`opening_date` dels comptes existents al dia del
seu `created_at` a la zona horària de la instància (`instance_settings.timezone`; `UTC` si no n'hi ha): bancs amb saldo
inicial 0 el dia que es van crear.

### Nòmines i dividends (`payroll.ts`, v0.41.0, migració 0060)

Spec: [payroll-dividends](../product/specs/payroll-dividends.md). Quatre taules per societat i dues columnes a
`legal_entities` (`payroll_worker_cass_percent` i `payroll_employer_cass_percent`, `numeric(6,3)`, per defecte 6,5 i
15,5, entre 0 i 100). Diners en `numeric(16,2)`, comptes en cèntims `BigInt`. Una nòmina o un dividend no és una
despesa: no passen per `expenses`, ni pels llibres d'IGI ni de retencions. La tresoreria (`treasury.ts`) llegeix el net
pagat de totes dues com a moviment del compte (`payroll`, `distribution`).

| Taula | Què guarda | Regles |
|---|---|---|
| `employees` | `legal_entity_id`, `name`, `nia`, `id_document`, `cass_number`, `iban`, `email`, `started_on`, `ended_on`, `user_id` (persona interna, opcional), `notes`, `active`, `version` | `ended_on ≥ started_on`; s'arxiva, mai s'esborra; `user_id` amb `ON DELETE SET NULL` |
| `partners` | `legal_entity_id`, `name`, `tax_id`, `share_percent` (`numeric(7,4)`, opcional), `email`, `user_id`, `notes`, `active`, `version` | participació entre 0 (exclòs) i 100; els actius d'una societat sumen com a molt 100 (al servei, amb un `pg_advisory_xact_lock` per societat) |
| `payrolls` | `legal_entity_id`, `employee_id`, `period` (dia 1 del mes), `kind` (`ordinary` \| `extra` \| `settlement`), `gross`, `cass_base`, `worker_cass_percent`, `worker_cass`, `employer_cass_percent`, `employer_cass`, `irpf_withholding`, `other_deductions`, `other_deductions_concept`, `net`, `paid_on`, `bank_account_id`, `notes`, `created_by`, `version` | imports ≥ 0; `net = gross − worker_cass − irpf_withholding − other_deductions` (`CHECK`); pagada ⇔ `paid_on` i `bank_account_id`; una sola ordinària per empleat i mes (índex únic parcial); cost per a l'empresa = `gross + employer_cass`, calculat |
| `distributions` | `legal_entity_id`, `partner_id`, `kind` (`dividend` \| `interim_dividend` \| `other`), `fiscal_year`, `paid_on`, `gross` (> 0), `withholding`, `net`, `bank_account_id`, `notes`, `created_by`, `version` | `net = gross − withholding` i ≥ 0; sempre pagat (data i compte obligatoris) |

La migració 0060 és additiva (taules noves i dues columnes amb valor per defecte). Els dos moviments reals que ara són
una despesa («Sous i salaris») i un ajust de tresoreria no es migren: ho fa una persona a mà.

### Coses ben fetes (`well-done.ts`)

| Taula | Què guarda | Regles |
|---|---|---|
| `well_done_cards` | v0.49.0: una carta, per a una persona, sobre un projecte o totes dues coses | destinatari o projecte (check), i autor diferent del destinatari (check); `taken_at` = la primera vegada que algú se la va quedar: des de llavors el text ja no canvia; es retira (`withdrawn_at`) o es descarta (`discarded_at`), mai s'esborra |
| `well_done_hangs` | Qui té una carta: amb `shared`, penjada a la vista; sense, guardada | una fila per carta i persona; sense fila i amb destinatari, és pendent; `shown_on` = l'últim dia que va ser la carta del dia; `updated_at` (`placedAt` a l'API) = quan s'ha posat on és |
| `private_vaults` | La clau de les notes d'una persona, tancada amb la contrasenya (`by_password`) i amb el codi (`by_recovery`) | una per persona; `version` contra canvis alhora; `updated_at` canvia també amb cada nota, i esborrar-la (que s'endú les notes) demana el que hi havia a la pantalla |
| `private_notes` | El text xifrat (AES-256-GCM) d'una nota | l'`id` el tria el navegador i va dins les dades autenticades: un text copiat a una altra fila no s'obre. `vault_id` impedeix desar-hi res amb una clau vella |

Les migracions 0073, 0074 i 0075 només hi afegeixen coses.

### Portal de client (`portal.ts`)

| Taula | Què guarda | Regles |
|---|---|---|
| `client_access` / `client_project_access` | Accés d'un usuari de client al seu compte: tots els projectes amb portal o una llista | un compte per usuari; revocar conserva la fila |
| `project_updates` | Novetats per al client | `draft` → `published` → `withdrawn`; publicat = autor i data (check), text immutable |
| `deliverables` / `deliverable_versions` | Entregables i versions numerades: cada versió és un fitxer **o** una adreça web (v0.48.0) | versió publicada immutable (només se'n pot canviar la data de resposta); arxivar, no esborrar |
| `files` | Metadades de fitxers (bytes al volum privat amb clau generada) | sha256, mida, `scan_status` (`clean` \| `not_scanned`); mai servits estàticament; els infectats no es guarden. `owner_type`: `deliverable_version`, `client_document` i, des de la v0.26.0, `legal_entity_logo`, `invoice_pdf`, `quote_pdf` (sortida pròpia, sense antivirus), `planned_project` (document de la proposta) i, des de la v0.27.0, `expense` (justificant) i, des de la v0.28.0, `asset` (fitxers d'un actiu, sense `origin`; la columna no té `CHECK`, el tipus és a Drizzle). v0.27.0 (migració 0048): `origin` (`photo` \| `scan` \| `electronic_original`, check; nul a la resta de fitxers) i `detached_at` + `detached_by` (tots dos o cap, check): un justificant retirat es desvincula i es conserva |
| `comments` | Comentaris d'entregables i sol·licituds | audiències `internal` i `client` separades; **append-only** (trigger, migració 0009) |
| `version_decisions` | Aprovació o petició de canvis del client sobre una versió | append-only (trigger, migració 0016); petició de canvis amb comentari obligatori |
| `client_requests` / `client_request_tasks` | Preguntes, canvis i incidències del client, i les tasques internes que en surten | `new` → `in_progress` → `resolved` \| `discarded` (descartar amb motiu); el client no veu les tasques. v0.48.0: `follows_id` és la sol·licitud resolta o descartada que continua (mateix projecte), si el client hi ha tornat |
| `client_documents` / `client_document_tasks` | Fitxers que porta el client | neixen pendents de revisar; arxivar els treu del portal i els conserva. v0.48.0: `ask_answer_id` si el fitxer és d'una resposta a una petició (nul = enviat solt) |
| `client_asks` | v0.48.0: el que l'equip demana al client (`files`, `photos`, `text`, `answer`), amb la data per quan es vol i l'últim recordatori | `draft` → `published` → `withdrawn`; publicada = autor i data (check); publicada, només se'n pot canviar la data |
| `client_ask_answers` | v0.48.0: la resposta d'una persona del client: el text, o el grup de fitxers que hi pengen | sense `submitted_at` no l'ha enviada i l'equip no la veu enlloc; com a molt una d'enviada i no retirada per petició, i una d'oberta per petició i persona (índexs únics parcials); un cop mirada (`reviewed_at`) no es pot retirar |
| `portal_publications` / `portal_publication_items` | v0.48.0: cada acte de publicar, qui ho podia veure llavors (`reader_ids`), quan se'ls va entregar (`notified_at`, nul = pendent: portal en pausa o sense ningú) i, per element (`info`, `update`, `version`, `milestone`, `contact`, `ask`, `link`), què deia i què substituïa (`snapshot`) | **append-only** (trigger, migració 0064): no s'esborra res i només es pot omplir `notified_at` |
| `project_links` | v0.48.0: enllaços fixos del portal d'un projecte (títol, adreça `http(s)`, ordre) | `draft` → `published` → `withdrawn`; publicat = autor i data (check); editar-ne un de publicat en crea el substitut en esborrany (`replaces_id`, com a molt un: índex únic parcial), i publicar-lo retira l'anterior en la mateixa transacció |
| `comment_deliveries` | v0.48.0: a qui podia arribar una resposta de l'equip i quan es va lliurar | una fila per cada resposta a un fil «client»; sense destinataris (portal en pausa, o el client no veu on s'ha escrit) queda amb `reader_ids` buit i `delivered_at` nul: desada i sense lliurar |
| `client_thread_handled` | v0.48.0: fins a quin moment l'equip dona per tancat el que ha escrit el client en una sol·licitud o en el fil d'un fitxer, sense respondre («No cal resposta»), i qui ho ha dit | una fila per fil; el moment només avança (una crida vella o repetida no canvia ni el moment ni qui ho ha dit); un missatge posterior del client torna a ser torn de l'equip |

v0.48.0 (migració 0064) afegeix a `projects` l'obertura del portal (`portal_opened_at`/`_by`; obert i després apagat = en pausa), la persona de contacte en esborrany i publicada (`client_contact_id`, `published_contact_id`) i qui ha canviat per últim cop els esborranys de «Com va» i contacte (`client_info_by`, `client_info_revision`, que fa de revisió en publicar); i a `milestones` el canvi preparat i no publicat (`share_draft`, `share_draft_by`).

La migració 0065 (additiva) afegeix a `deliverable_versions` l'adreça (`url`), si es demana al client que l'aprovi (`approval_requested`, per defecte sí), la data de resposta (`due_date`, només si s'aprova: check), la revisió de l'esborrany (`revision`, que puja a cada edició i es comprova en editar i publicar) i l'últim recordatori (`last_reminded_at`/`_by`). Les versions d'abans queden com a fitxer per aprovar, sense data.

La migració 0066 (additiva) crea `client_asks` i `client_ask_answers` i afegeix `client_documents.ask_answer_id`. Les respostes que no s'envien s'esborren 24 hores després de l'últim canvi, amb els fitxers (tasca programada del servidor); els bytes d'aquestes respostes compten per a la quota del client però no surten al total que veu l'equip. Un recordatori surt com a molt un cop al dia per element: la fila es bloqueja i es compara el dia civil de la instal·lació.

La migració 0067 (additiva) crea `project_links` i afegeix `instance_settings.support_email`. «Sense entregar» tampoc és una taula nova: són les publicacions amb `notified_at` nul i les respostes amb `delivered_at` nul, i surten juntes en un sol avís i un sol correu per persona quan es reobre el portal, quan algú accepta una invitació o quan un accés passa a incloure el projecte (`server/services/portal/deliveries.ts`); el que mentrestant s'ha retirat o substituït no hi surt. «De qui és el torn» no es desa: es calcula de les versions publicades que demanen aprovació, les seves decisions i les peticions publicades sense resposta enviada (`server/services/portal/turns.ts`). El número de la versió «que es prepara» és el de l'esborrany més nou posterior al que veu el client o, sense cap, el que agafaria la versió següent (les retirades compten).

La migració 0068 (additiva) afegeix `client_requests.follows_id`. Els missatges sense llegir del client no tenen taula pròpia: són els seus avisos `request_reply` sense llegir de cada conversa.

La migració 0070 (additiva) afegeix `email_outbox.reader_id` i `project_id`, i `notifications.project_id`, i els omple als avisos de client que ja hi havia: així un avís o un correu es torna a comprovar amb l'accés d'ara.

La migració 0071 (additiva) afegeix a `projects` qui ha triat la persona de contacte en esborrany (`client_contact_by`) i quina publicació té el client en pantalla per a «Com va» i per al contacte (`published_info_publication_id`, `published_contact_publication_id`), que és la que es retira. Canviar o descartar aquests esborranys també puja `projects.version`.

La migració 0072 (additiva) afegeix `email_outbox.invitation_id`. Els correus d'invitació que ja hi fossin pendents no en tenen i surten com abans.

La migració 0069 (additiva) crea `client_thread_handled`. El torn de l'equip tampoc es desa: es calcula dels fils, les peticions de canvis, les respostes enviades i els documents sense mirar.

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

### De l'oferta al projecte (v0.37.0, migracions 0056–0057)

| Taula / columna | Què guarda | Regles |
|---|---|---|
| `planned_projects.template_id` | El servei de l'oferta | FK a `project_templates` |
| `projects.needs_preparation` | «Prepara el projecte» pendent | `boolean`, per defecte `false` |
| `milestones.tone` | To de la fase | un dels sis tons o nul (= per posició), check |
| `tasks.after_task_id`, `lag_min_days`, `lag_max_days`, `parallel`, `payment_id` | La cadena i l'espera | FK composta `(after_task_id, project_id)` → `tasks` amb `ON DELETE SET NULL (after_task_id)`; checks `tasks_lag` (≥ 0, màxim amb mínim i ≥ mínim) i `tasks_after_self`; `payment_id` → `project_payments` `SET NULL` |
| `project_payments` | El pla de cobrament del projecte | ordre, etiqueta, `percent numeric(6,3)`, moment, fase (`milestone_id` `SET NULL`), data prevista, `status` `pending` · `ready`, `ready_at`, `quote_milestone_id` → `quote_milestones` `SET NULL`; esborrat amb el projecte |

### Clients redissenyats (v0.38.0, sense migració)

Cap taula ni columna nova. El seguiment de la fitxa (`GET /clients/{id}/feed`) barreja `client_activities` amb les
entrades d'`audit_events` del client (`client.stage`, `next_step.done`, `next_step.cancel`, `next_step.convert`,
`planned_project.status`); «Desfés» n'afegeix una amb `undoOf` (l'id de l'entrada desfeta) i, per a un pas,
`next_step.reopen`. `next_step.done` desa a `next` l'id del pas creat amb ell, per poder-lo cancel·lar en desfer.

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
| 0048 | (dades) les 16 categories de despesa inicials (editables; «Atencions a clients» `entertainment` al 0 %, la resta `general` al 100 %) i la sèrie `expense` (`D-{YYYY}-{N:4}`, reinici anual) de cada societat existent |
| 0049 | (dades) les sis categories d'actiu inicials (editables, sense rangs) i la sèrie `asset` (`A-{N:4}`, sense reinici) de cada societat existent |
| 0050 | (dades) l'`opening_date` dels comptes existents = el dia del seu `created_at` a la zona horària de la instància |
| 0064 | `portal_publications` i `portal_publication_items` append-only; (dades) `portal_opened_at` als projectes amb portal encès o amb alguna cosa publicada, i `portal_published` sense correu per a qui tenia apagats els dos correus de publicació |
| 0070 | (dades) el projecte dels avisos de client que ja hi havia |
| 0071 | (dades) la publicació de «Com va» que el client veu ara, a cada projecte que en té |

### Cerca sense accents (v0.33.0, migració 0051)

La migració `--custom` 0051 instal·la l'extensió `unaccent` (contrib, a la imatge oficial de PostgreSQL; si no hi és, la migració s'atura amb un missatge clar) i la funció `public.immutable_unaccent(text)`. `GET /search` compara noms i títols amb `immutable_unaccent(…)`. Des de la v0.36.6, la migració `--custom` 0055 instal·la `pg_trgm` (contrib; si no hi és, s'atura amb un missatge clar) i índexs GIN de trigrames sobre `immutable_unaccent(tasks.title)`, `immutable_unaccent(projects.name)` i `immutable_unaccent(client_accounts.name)` (`*_trgm`), que serveixen tant `ilike '%…%'` com l'operador de similitud `<%`.

## Migracions

- `bun run db:generate` genera una migració des de l'esquema; les restriccions que Drizzle no expressa van a una migració `--custom`.
- El servei one-shot `migrate` les aplica abans d'arrencar l'app. Una arrencada mai esborra, migra destructivament ni re-seedeja dades.
- Les proves buiden totes les taules i per això mai fan servir `DATABASE_URL` (vegeu `tests/env.ts`).
