# Deployment

Whitespring runs as three Compose services from one `compose.yaml`:

| Service | Image | Role |
|---|---|---|
| `db` | `postgres:18.6-trixie` | Business data. Never published to the host or the internet. Volume `db_data` → `/var/lib/postgresql` (PG 18 layout). |
| `migrate` | Whitespring image | One-shot: applies pending versioned migrations, then exits 0. Never seeds, never drops. |
| `app` | Whitespring image | Nuxt/Nitro server on port 3000 (Node 26, non-root user `node`). Files volume `app_files` → `/data/files`. Starts only after `migrate` succeeds. |

The same file works with plain `docker compose up` and as a Dokploy **Docker Compose** resource. It contains no
Traefik labels, no `dokploy-network`, no `container_name` and no published DB port.

## Configuration

| Variable | Required | Purpose |
|---|---|---|
| `APP_URL` | yes | Public origin users open, e.g. `https://ops.example.com`. Used for cookies (`Secure` when https), CSRF origin checks and invitation / feed links. |
| `BETTER_AUTH_SECRET` | yes | 32+ random characters (`openssl rand -base64 32`). Rotating it signs everyone out. |
| `POSTGRES_PASSWORD` | yes | Database password. |
| `POSTGRES_DB`, `POSTGRES_USER` | no | Default `whitespring`. |
| `WHITESPRING_IMAGE` | with `compose.image.yaml` | Prebuilt image (pin a digest). Only used with the image override; plain `compose.yaml` always builds. |
| `NUXT_PUBLIC_GITHUB_REPO` | no | `owner/name` of a source repository linked from the public landing. Empty hides the button. |
| `NUXT_PUBLIC_DESKTOP_APP_URL` | no | Download page of the Mac app (`whitespring-mac`), e.g. `https://github.com/<owner>/whitespring-mac/releases/latest`. Shown in Settings → API access and on the landing; empty hides it. The app signs in with OAuth only when `MCP_OAUTH=on`; otherwise it asks for a personal token. |
| `LANDING` | no | What `/` shows on `APP_URL`: `on` (default) the public landing, `off` the app (Today, or the sign-in page). |
| `LANDING_HOSTS` | no | Comma-separated host names of this server that are *not* the installation: there `/` shows Whitespring's own landing (no sign-in, nothing to install) and every other path is redirected to `APP_URL` with the same path and query (301; 308 for writes). For moving an installation to a new address, see *Moving to a new address*. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | no | Outgoing email for invitations, password resets, notices and (v0.26.0) invoices and quotes with their PDF attached (any SMTP server). Without `SMTP_HOST` nothing is sent: invitation and reset links are shared by hand, and Settings → Integrations says so. Mail goes through a database outbox with retries; failures never block the action. |
| `WHITESPRING_SCHEDULER` | no | Set to `off` to disable the in-process schedule (long-session alerts every 5 minutes, due-soon digest from 07:00 local time, automation rules and webhook deliveries every 5 seconds, and from v0.27.0 recurring expenses and expense notices). On by default; safe with several replicas (idempotent). With it off, no automation rule runs. |
| `API_RATE_READ_PER_MINUTE`, `API_RATE_WRITE_PER_MINUTE` | no | Per-token API limits (default 600 / 120). Browser sessions are not counted. |
| `ENCRYPTION_KEY` | no | 32 random bytes in base64 (`openssl rand -base64 32`). Encrypts secrets at rest: webhook signing secrets and headers (and calendar credentials when `CALENDAR_ENCRYPTION_KEY` is not set). Without it (and without `CALENDAR_ENCRYPTION_KEY`) signed webhooks are off. One key is enough for everything. Keep it with your secrets, not in the database backup. |
| `CALENDAR_ENCRYPTION_KEY` | no | 32 random bytes in base64 (`openssl rand -base64 32`). Turns on real calendars: it encrypts each person's calendar credentials at rest. Webhooks use it too when `ENCRYPTION_KEY` is not set. Keep it with your secrets (not in the database backup); losing or rotating it only means people reconnect. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | no | Your own Google Cloud OAuth client (web application) for Google Calendar; authorised redirect URI `APP_URL/calendar/google/callback`. Without them only iCloud/CalDAV is offered. See *Optional real calendars*. |
| `AI_API_KEY` | no | Turns on the assistant chat's provider (OpenAI-compatible Chat Completions). Without it (and without Codex) there is no assistant; Settings → Integrations says so. The admin still has to switch it on. |
| `AI_BASE_URL` | no | Provider URL, default `https://api.openai.com/v1` (Azure, OpenRouter, Mistral, a self-hosted model…). HTTPS to public addresses only, unless `AI_ALLOW_PRIVATE_ADDRESS=on`. |
| `AI_MODEL` | with a non-OpenAI URL | Model name; default `gpt-6.2-sol` with OpenAI's URL. |
| `AI_ALLOW_PRIVATE_ADDRESS` | no | `on` lets the assistant reach a model on a private address or over plain `http` (a model inside your network). |
| `AI_PRICE_INPUT`, `AI_PRICE_OUTPUT`, `AI_PRICE_CURRENCY` | no | Price per million input / output tokens (decimal) and its currency (default `USD`), to estimate cost and apply money limits. Without them cost is unknown and limits count tokens. |
| `CODEX_ENABLED` | no | `on` lets each person connect their own ChatGPT for the assistant (the image ships the Codex CLI, pinned). Needs `ENCRYPTION_KEY` (credentials are stored encrypted). Read OpenAI's terms first: app-server authentication is not permitted for commercial or hosted services. |
| `TYPST_BIN` | no | Typst CLI used for invoice and quote PDFs. The image ships Typst 0.15.1 (pinned, checksum verified) at `/usr/local/bin/typst` and sets this; outside the image, default `typst` on the `PATH`. Without it the app runs, but issuing invoices, sending quotes and downloading PDFs answer `503 pdf_unavailable` (nothing is issued), and Settings → Integrations and the invoice page say so. |
| `PDF_ASSETS_DIR` | no | Directory with the PDF template (`invoice.typ`), its labels (`i18n/`) and fonts (`fonts/`). The image copies `server/pdf` to `/app/pdf` and sets this; outside the image, default `server/pdf` under the working directory. |
| `PDF_TIMEOUT_MS` | no | Time limit for one PDF rendering, in milliseconds (default `20000`); the Typst process is killed after it. At most two renderings run at once. |
| `MCP_OAUTH` | no | `on` enables the OAuth authorization server for MCP clients (Claude, Codex). Off by default: discovery answers 404 and only `ws_…` tokens work. See below. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | no | Key pair for push notifications to the team (`whitespring-vapid` prints one). Without both, push is off: nothing is queued or sent and Settings → Integrations says so. See *Optional push notifications*. |
| `VAPID_SUBJECT` | no | Contact the push services see: `mailto:ops@example.com` or an `https://` address. Default `APP_URL`. |
| `PWA_WORKER` | no | Where browsers register the service worker (the app's own «Sense connexió» page): `all` everywhere, `push` only on devices with push on (default), `off` nowhere (and no push). An unknown value counts as `push`. |

Secrets live only in `.env` / Dokploy environment, never in the image, the browser bundle or logs.
External telemetry is off (Nuxt and Better Auth). No outbound service is required; the only outbound requests are the
ones you configure (CalDAV/Google calendars, OAuth client documents, webhook destinations, the assistant's model,
push services when VAPID keys are set), always HTTPS to public addresses, checked when connecting. Typst runs locally
and makes no connection.

## First install

```bash
cp .env.example .env    # fill in the three required values
docker compose up -d --wait
docker compose exec app whitespring-bootstrap
```

`bootstrap` prints a link valid for one hour that creates the **first administrator**. It refuses to run once an
administrator exists. If the link expired: `whitespring-bootstrap --replace`. There is no default password.

Without SMTP, invitation and password-reset links are shown once to whoever creates them (the admin, or the person managing
a client's access) and shared by hand. With SMTP they are emailed, and client users also get a short email when an update or
a deliverable version is published for them.

## Dokploy

1. Create a project → **Compose** service → source: this repository, compose path `./compose.yaml`.
2. **Environment**: set `APP_URL`, `BETTER_AUTH_SECRET`, `POSTGRES_PASSWORD`. Dokploy writes them to `.env` next to the
   compose file; `compose.yaml` reads them with `${VAR}`.
3. **Advanced → Isolated Deployments: on.** Decide the *isolated volumes* option **before the first deploy and never
   change it**: it renames volumes, and a renamed volume looks like an empty database.
4. **Domains**: add the domain on service `app`, port `3000`, HTTPS with Let's Encrypt. Dokploy injects the Traefik
   labels at deploy time. Point the DNS A record at the server first.
5. Deploy. Then open the Dokploy terminal on the `app` container and run `whitespring-bootstrap`.
6. Health: `GET /health` (process alive) and `GET /ready` (database reachable and all bundled migrations applied;
   503 otherwise, no details).

Dokploy builds the image on the server (`up -d --build`). To run a CI-built image instead, set `WHITESPRING_IMAGE` (a digest)
and a custom command `compose -p <appName> -f compose.yaml -f compose.image.yaml up -d --remove-orphans`: the override
removes `build`, so the host cannot silently rebuild from the checkout.

Not verified yet against a real Dokploy server: whether Dokploy encrypts stored environment variables (treat Dokploy
access as access to the secrets), and the exact behaviour of the volume-backup “turn off container” option.

## Optional antivirus (ClamAV)

Every upload is checked by content (type allow-list, no office macros). On top of that, uploads can be scanned by
ClamAV before they are stored. It is optional and off by default:

1. Start the `clamav` service of the `antivirus` profile: `docker compose --profile antivirus up -d` (in Dokploy, add
   `--profile antivirus` to the compose command). Image `clamav/clamav-debian:1.4.6_base` (LTS, amd64 and arm64).
2. Set `CLAMD_HOST=clamav` on `app` (optional: `CLAMD_PORT`, default 3310; `CLAMD_TIMEOUT_MS`, default 30000) and redeploy.

Needs about **3–4 GiB of RAM** and outgoing internet for the daily signature updates (freshclam); the first start
downloads the signatures (a few minutes, volume `clamav_db`). The service sets `CLAMD_CONF_StreamMaxLength=52M` so that
50 MB uploads fit (clamd's default is 25M). The port is not published: clamd has no authentication.

With `CLAMD_HOST` set the policy is **fail-closed**: if clamd does not answer in time, the upload is refused
(`scan_unavailable`) and nothing is stored; an infected file is refused (`file_infected`) and audited. Settings →
Integrations shows whether the antivirus is configured. ClamAV is GPL-2.0 and runs as its own program in its own
container; Whitespring only streams bytes to it over the internal network.

## Optional real calendars (Google Calendar, iCloud / CalDAV)

Off by default. Each person connects their own calendar under Settings → Calendar: Whitespring reads their busy time
(intervals only, never titles), publishes their planned blocks to a calendar of its own called "Whitespring", and
follows moves and deletions made there. Due dates and time entries never change.

1. **Encryption key (required for any calendar).** `openssl rand -base64 32` → `CALENDAR_ENCRYPTION_KEY` on `app`. It
   encrypts each person's refresh token or app password (AES-256-GCM). Keep it with your other secrets, **not** with
   the database backup: a database copy alone does not reveal any credential. Losing or changing the key only means
   people reconnect their calendar; no Whitespring data is lost.
2. **iCloud / CalDAV** works as soon as the key is set. People use an **app-specific password**
   (appleid.apple.com → Sign-In and Security → App-Specific Passwords; needs two-factor authentication), never their
   Apple ID password. Changing the Apple ID password revokes app passwords: the person reconnects. Other CalDAV servers
   (Fastmail, Nextcloud…) work with their https address. Servers inside your network are refused on purpose.
3. **Google Calendar** needs an OAuth client of your own:
   - Google Cloud console → create a project → *APIs & Services* → enable **Google Calendar API**.
   - *OAuth consent screen*: app name, support email; scopes `…/auth/calendar.app.created` and
     `…/auth/calendar.freebusy` (Whitespring only creates and writes its own calendar, and reads free/busy).
   - *Credentials* → *Create credentials* → *OAuth client ID* → *Web application*; authorised redirect URI
     `https://<your APP_URL>/calendar/google/callback`.
   - Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on `app` and redeploy.
   - **Publishing status matters.** In *Testing*, refresh tokens expire after 7 days (people must reconnect every
     week). *In production* without Google's verification, people see an "unverified app" warning and at most 100
     users can connect. A Google Workspace organisation can set the app to *Internal* (no warning, no limit, only
     its own users). Verification by Google is the operator's decision and process.
4. **Instant updates from Google** need a public HTTPS `APP_URL` (Google calls `APP_URL/calendar/google/notify`).
   Without it, or if a notice is lost, Whitespring still checks Google every 15 minutes; CalDAV every 5 minutes. The
   sync worker runs in the app (`WHITESPRING_SCHEDULER=off` stops it).

Outbound connections: only to the calendar providers people connect (and to Google's OAuth endpoints). Nothing is
contacted for people without a calendar.

## Optional OAuth for MCP clients

Off by default. With `MCP_OAUTH=on`, Whitespring publishes the OAuth metadata MCP clients look for
(`/.well-known/oauth-protected-resource/mcp`, `/.well-known/oauth-authorization-server`) and runs a minimal
authorization server at `/oauth/*`:

- Public clients identified by their metadata document (CIMD): `client_id` is an HTTPS URL that Whitespring fetches
  (5 s, 64 KB, no redirects, never to private or loopback addresses; cached 24 h). This is the only outbound request
  the app makes, and only while OAuth is on. No dynamic client registration.
- Authorization code with PKCE S256, `resource` = `APP_URL/mcp` (or `APP_URL/api/v1`, v0.32.0), `iss` in the response. Access tokens last 1 hour;
  refresh tokens 30 days, rotated, and reusing one revokes the whole connection.
- The person signs in, sees the client, where the browser returns and the access (read only by default), and approves.
  The token acts as that person. Outward actions (what the client sees, amounts) become proposals the person confirms in
  the web app. Connections are listed and disconnected in Settings → API.

- The Whitespring Mac app (v0.32.0) uses the same server: every install serves its client document at
  `APP_URL/oauth/clients/mac` and resolves it without a network request; the app returns through its private scheme
  `app.whitespring.desktop:`. It needs `MCP_OAUTH=on`; without it the app asks for a personal token instead.
  Set `NUXT_PUBLIC_DESKTOP_APP_URL` to link its download from Settings and the landing.

Claude Code and Codex work with any install reachable from the computer running them (the callback is local).
**claude.ai and Claude Desktop need a public HTTPS install**: their servers call the authorization and MCP endpoints
from the internet. Turning `MCP_OAUTH` off stops every OAuth token at the next request; `ws_…` tokens keep working.

## Optional signed webhooks (automations)

Automation rules (Project → Automatitzacions, Settings → Automatitzacions) work without any configuration. To let them
send events out — to n8n, Zapier, Make or your own server — set `ENCRYPTION_KEY` (or reuse `CALENDAR_ENCRYPTION_KEY`):
Settings → Integrations then shows webhooks as on, and admins add destinations in Settings → Webhooks.

- **Destination:** a public `https://` URL (no internal or loopback addresses, no redirects). Each destination gets a
  signing secret `whsec_…`, shown once. *Rotate secret* shows a new one; the old one keeps signing for 7 days so the
  receiver can switch without losing messages.
- **Message:** `POST` with `content-type: application/json` and the [Standard Webhooks](https://www.standardwebhooks.com/)
  headers `webhook-id` (stable across retries: use it to drop duplicates), `webhook-timestamp` (Unix seconds) and
  `webhook-signature` (`v1,<base64>`, two of them during a rotation). The body is
  `{ "type", "timestamp", "data" }` where `data` is the event (ids, titles, statuses, dates; never client-written text,
  internal comments or amounts) plus the rule that sent it.
- **Delivery:** any `2xx` is success; anything else (including `3xx` and a 15 s timeout) is retried with exponential
  backoff for about 3 days (at most 10 attempts), honouring `Retry-After`. `410 Gone`, or 3 days of failures, disables
  the destination and tells the admins. The log keeps attempts, status codes and times for 90 days, never response bodies.

**Verifying on the receiver.** Compute `HMAC-SHA256(key, "<webhook-id>.<webhook-timestamp>.<raw body>")` where `key`
is the base64-decoded part of the secret after `whsec_`, encode it in base64 and compare (constant time) with any
`v1,` signature in the header; reject timestamps more than 5 minutes away. The official Standard Webhooks libraries
(JavaScript, Python, Go, …) do exactly this with the `whsec_` secret.

- **n8n:** a *Webhook* node with *Header Auth* using the destination's optional secret header (e.g. `X-Api-Key` or
  `Authorization`) is the simplest check; to verify the signature too, add a *Crypto* node (HMAC-SHA256, base64) over
  `{{$json.headers["webhook-id"]}}.{{$json.headers["webhook-timestamp"]}}.` plus the raw body (enable *Raw Body*).
- **Zapier:** *Webhooks by Zapier → Catch Raw Hook* receives headers and body; Zapier cannot check an HMAC by itself, so
  treat the hook URL as a secret and, if needed, verify in a *Code by Zapier* step.
- **Make:** a *Custom webhook* with *API key authentication* (header `x-make-apikey`): set that as the destination's
  secret header. Enable *Get request headers* to read the signature.

**Key:** keep `ENCRYPTION_KEY` with your secrets. If it is lost or changed, existing destinations can no longer sign:
rotate each secret (or recreate the destination). Nothing else is affected.

## Optional push notifications

The installed app can notify the team's people on their devices (Settings → Avisos, per device and per kind of
notice). It is standard Web Push: no account with Apple, Google, Mozilla or Microsoft, no new dependency.

1. Generate a key pair once: `docker compose exec app whitespring-vapid` (from a checkout: `bun run vapid`). It prints
   `VAPID_PUBLIC_KEY=…` and `VAPID_PRIVATE_KEY=…` and stores nothing.
2. Put both in the environment (`.env` or Dokploy), optionally `VAPID_SUBJECT`, and redeploy. Settings → Integrations
   shows push as on; a half-set or mismatched pair shows as invalid and sends nothing.
3. Each person turns notifications on from the device they want them on (Settings → Avisos → «Activa les
   notificacions en aquest dispositiu»). On an iPhone or iPad the app must be installed to the Home Screen first; the
   screen says so and shows the steps.

- **What leaves the server:** one HTTPS `POST` per notice and device to the browser maker's push service, only to
  `fcm.googleapis.com`, `jmt17.google.com`, `updates.push.services.mozilla.com`, `*.push.apple.com` and
  `*.notify.windows.com`. Make sure outbound HTTPS to those hosts is allowed. The body is encrypted end to end; the
  service sees which installation sends (`VAPID_SUBJECT`), to which device, when and how big.
- **What a notice says:** the bell's headline (the resource's name, never its content) and the address to open.
- **Keep the pair:** treat `VAPID_PRIVATE_KEY` as a secret and keep it with your other keys. Changing the pair
  invalidates every subscription: each device subscribes again with the new key by itself the next time its person
  opens the app there (no new permission question), and receives nothing until then.
- **Sessions:** a device receives while the browser session that turned it on is alive. Signing out removes it (the
  person turns notifications on again after signing in), and a session unused for 7 days expires: push stops until
  the person opens the app and signs in again, and then comes back by itself.
- **`WHITESPRING_SCHEDULER=off`** also stops the push queue.
- **`PWA_WORKER`:** push needs the service worker, so `off` disables push too: the settings screen says so and offers
  no way to turn it on (the server itself does not refuse a registration). The default `push` registers the worker
  only on devices with notifications on; `all` registers it everywhere, which also gives every device the «Sense
  connexió» page when the app is opened without network. Choose `all` after measuring the cost on a real phone
  (procedure in [verification.md](verification.md)).

## Compression

The app compresses everything it answers: static files since v0.23.2 (copies written at build time) and rendered pages
and API answers since v0.46.0 (brotli or gzip by `Accept-Encoding`, from 1 kB). Nothing to set up. A `compress`
middleware at the reverse proxy is not needed; one already there leaves encoded answers alone. Requests a page of another
site makes are answered uncompressed, so the size of an answer tells that site nothing.

## Upgrading to v0.49.0 (things done well)

Nothing manual: `migrate` applies migrations 0073–0075 before `app` starts. They only add tables and two columns
with defaults. No new environment variable, dependency or image change.

- **HTTPS is needed for private notes.** Browsers only encrypt on `https` (or `localhost`); elsewhere the app says so and
  saves none.
- **Resetting someone's password does not open their private notes.** They need their recovery code or their old
  password. Nobody, the operator included, can recover notes without one of them.
- **Backups** hold the notes encrypted, and the cards people send each other as ordinary text.

## Upgrading to v0.48.0 (client portal)

Nothing manual: `migrate` applies migrations 0064–0072 before `app` starts. They only add: new tables and nullable
columns, and they fill in the new columns from what is already there. What clients already see stays visible, and a
portal that is on stays on. No new environment variable, dependency or image change.

- **Recommended:** Configuració → «Correu d'ajuda per als clients» (`supportEmail`). It is what a client sees on a
  finished project without a contact person. Empty by default: nothing is shown.
- **Existing projects** whose portal was switched off but had something published count as «paused», not «never opened».
- **The client of a project with a portal is fixed** from now on (409 `portal_in_use`).
- **Agents and MCP:** publishing, withdrawing, reminding, opening and pausing go through proposals as before; discarding
  a draft now needs `revision`.
- **Going back** to v0.47.0 has not been tested. The migrations only add, so it should start on the migrated database; versions that are a web address have no file to download
  there, and what was published together shows as separate items.

## Upgrading to v0.46.0 (faster)

Rebuild the image; nothing else. No migration, no new variable, no new dependency. If you had enabled compression at the
reverse proxy you may remove it.

## Upgrading to v0.34.0 (themes)

Nothing manual: `migrate` applies migration 0054 before `app` starts. It is additive: it adds the `themes` table, a
nullable `user.theme` (everyone starts with the installation's theme) and `instance_settings.default_theme` (`'auto'`,
which follows the system between Whitespring light and dark, as before). No existing data is otherwise changed. No new
environment variable, dependency, public route or image change.

- **Nothing changes on screen** until someone picks a theme: everyone keeps «Automàtic» with the installation's brand
  colour. The brand colour now drives only Whitespring light (and «Automàtic» on a light system); Dracula, Nord and
  Solarized keep their own primary.
- **The client portal is unchanged:** always Whitespring automatic with the brand colour.
- **The login page** shows the installation's default theme when it is a preset; when it is a shared theme of the team,
  `GET /settings/public` says `defaultTheme: null` and the page follows the system.
- **MCP:** a new `Themes` group (not in the default set; ask for it with `?toolsets=Themes`) with seven tools: list,
  read, create, import, edit, archive and restore themes.
- **Licences:** the Dracula, Nord and Solarized palettes are MIT; `NOTICE` credits them.

## Upgrading to v0.30.0 (project health)

Nothing manual: `migrate` applies migration 0053 before `app` starts. It is additive: it adds three
tables (`project_health`, `project_health_changes`, `project_health_acks`), `instance_settings.health_thresholds` (the
default thresholds) and `tasks.status_changed_at` (existing tasks get their `updated_at`, the best known instant of
their last status change) and `instance_settings.version` (1). No existing data is otherwise changed. No new
environment variable, dependency, public route or image change.

- **The scheduler starts evaluating** in the same process: each project in draft, active or on hold at most once an
  hour, up to 200 projects per tick, the least recently evaluated first. Opening a project's health or the portfolio
  also evaluates it.
- **Nothing is notified on the first evaluation:** a project's first reading is recorded as its starting point (a change
  from `null`), with no notice, push or `project.health_worsened` event, so projects already at risk when you upgrade
  do not flood their owners. Notices and events start with the next worsening.
- **Notices:** a new kind, `project_health`, to the project's owner (at most once a day per project), on by default for
  push. People can turn it off in their notification preferences.
- **Settings:** `PATCH /settings` accepts an optional `version`; clients that do not send it keep working. Thresholds
  are in Settings → «Salut dels projectes» (admin); `healthThresholds: null` restores the defaults.
- **MCP:** three new read tools in the `Projects` group (portfolio, a project's health, its changes), plus
  acknowledging and withdrawing a signal for a person's own token (never for agents or OAuth assistants).

## Upgrading to v0.25.0 (installable app and push)

Nothing manual: `migrate` applies migration 0046 before `app` starts. It only adds: three nullable columns on
`instance_settings` (short app name, app icon), a nullable `notification_preferences.push`, and the tables
`push_subscriptions` and `push_outbox`. No existing data changes and no new dependency.

- **Installable app:** works at once with the neutral Whitespring icon. An admin can upload the company's square icon
  and a short name under Settings → General. The icon files live in the files volume (`FILES_DIR/app-icon/`), so they
  are part of the files backup; after a restore without them the app falls back to the neutral icon.
- **New optional variables:** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (push; see *Optional push
  notifications*) and `PWA_WORKER` (default `push`). Without any of them nothing changes: no service worker is
  registered, no request leaves the server, and the app says «Sense connexió» with a strip when the network drops.
- **HTTPS:** installing the app and push need the site served over HTTPS (any real deployment already is).
- **Image:** a new `whitespring-vapid` command next to `whitespring-bootstrap`.

## Upgrading to v0.26.0 (accounting: quotes and invoices)

Rebuild the image: it now carries the [Typst](https://github.com/typst/typst) CLI 0.15.1 (Apache-2.0), downloaded in
a throwaway build stage for `TARGETARCH` (`amd64` or `arm64`, static musl build), checked against a pinned SHA-256 and
copied alone to `/usr/local/bin/typst`; the PDF template, its labels and the DM Sans fonts (SIL OFL 1.1) are copied
from `server/pdf` to `/app/pdf`. The image sets `TYPST_BIN` and `PDF_ASSETS_DIR`; nothing to add in Compose or Dokploy.
System fonts are never used, so the image needs no font packages. To change the Typst version, update `TYPST_VERSION`
and both checksums in the `Dockerfile` (`gh release view v<version> --repo typst/typst --json assets`).

`migrate` applies migration 0047 before `app` starts. It adds the accounting tables (`bank_accounts`,
`tax_rates`, `tax_exemptions`, `number_series`, `catalog_items`, `invoices`, `invoice_lines`, `invoice_payments`,
`quotes`, `quote_lines`, `quote_revisions`, `quote_milestones`, `share_links`, `upload_links`) and nullable or defaulted
columns to `legal_entities`, `client_accounts`, `internal_memberships`, `invitations`, `month_closes` and
`email_outbox`; existing admins get the accounting flag, and each existing issuing company gets its three numbering
series (invoice, credit note, quote, next number 1). No tax rate, reason or catalogue item is seeded. No existing data
changes otherwise.

Before the first invoice, an admin fills in Comptabilitat → Configuració (Accounting → Settings): the company's fiscal data, logo, bank account, tax
rate, «no tax» reason and the next number of each series (e.g. 400 to continue a previous numbering). Optional: SMTP to
email PDFs (without it, invoices can still be marked as sent and shared by signed link), and the assistant's provider
for «Proposa línies» (suggested quote lines). New public routes `/d/<token>` and `/u/<token>` (see *Domain and TLS*). A new notice
kind, `invoice_overdue`, is sent by the in-process scheduler from 08:00 local time the day after an invoice falls due.

## Upgrading to v0.29.0 (accounting: home, treasury and navigation)

Nothing manual: `migrate` applies migration 0050 before `app` starts. It is additive. `bank_accounts` gets `kind`
(`bank` by default), `opening_balance` (0 by default) and `opening_date`, its `iban` becomes nullable (a cash or card
account needs none; a bank still does, now through a `CHECK`), and two more `CHECK`s (known kind, only a bank can be the
default account). A new table, `treasury_movements`, holds manual transfers and adjustments. One data statement runs
once at the end: every existing account's `opening_date` becomes the day it was created, in the instance time zone. So
existing accounts are banks with opening balance 0 on the day they were created; invoices, quotes, payments and expenses
are not touched.

No new environment variable, no new public route, no new scheduler job or notice. One new dependency, Unovis 1.8.1
(`@unovis/ts`, `@unovis/vue`, Apache-2.0, licences in `NOTICE`), used only in the browser for the charts of the
accounting home: its code is loaded in a separate chunk by the pages that draw a chart and never runs on the server.
Balances and the home are computed when read, so there is nothing to backfill. Rebuild the image as usual.

What to check after the upgrade (with a person who has the accounting flag):

- The menu has a «Comptabilitat» group with Inici, Vendes, Despeses and Configuració; old `/accounting?tab=…` links
  (bookmarks, earlier notices) land on the page that now has the tab.
- Inici (`/accounting`) shows the year so far by accrual and by cash, and Configuració → Comptes lists every account as a
  bank with opening balance 0.
- Optional: for each existing account, set the real opening balance and its date in Configuració → Comptes (an admin
  with the flag), and add cash or card accounts if the company uses them. Until then, a balance is just the payments and
  paid expenses recorded against the account since it was created.
- MCP clients with the `Accounting` group get eight more tools (the home, an account, its movements and their export,
  creating and deleting a transfer or an adjustment, and the invoice and payment registers); `listBankAccounts` now
  returns each account's kind and balance.

## Upgrading to v0.28.1 (the installation's own address and the product's landing)

Nothing to migrate. Two optional variables: `LANDING=off` opens the app at `/`, and `LANDING_HOSTS` lists other host
names of the same server that show Whitespring's landing and redirect everything else to `APP_URL` (see *Moving to a
new address*). Without them `/` keeps showing the landing, as before. The landing's pictures are new real captures of
the app (WebP).

## Upgrading to v0.28.0 (accounting: assets and depreciation)

Nothing manual: `migrate` applies migration 0049 before `app` starts. It adds three tables (`asset_categories`,
`assets`, `asset_revisions`) and two columns to `legal_entities`: `asset_proration` (`daily` by default, so every
existing company gets it) and `asset_suggest_threshold` (nullable: no suggestion until someone sets it). The `CHECK`
constraint of `number_series.kind` now also accepts `asset`. Two data statements run once: the six initial asset
categories (generic and editable, no year ranges: IT equipment 48 months, software 60, furniture 72, installations 96,
vehicles 72, other 60) and an `asset` inventory series (`A-{N:4}`, never restarting) for each existing issuing company
(`ON CONFLICT DO NOTHING`). No existing row changes otherwise: expenses, invoices and their numbering stay as they were.

No new environment variable, no new dependency, no new public route and no new scheduler job or notice. Depreciation
schedules are computed when read and never stored, so there is nothing to backfill. Rebuild the image as usual.

What to check after the upgrade (with a person who has the accounting flag):

- Comptabilitat → Actius (Accounting → Assets) opens, and Configuració → Sèries lists «Actius (número d'inventari)» for
  every company.
- Configuració → Categories d'actiu shows the six categories; adjust lives or add ranges to suit the company.
- Under each company, «Amortització»: an admin with the flag picks the proration (by days or whole months) and, if
  wanted, the expense amount from which converting an expense into an asset is suggested. Choose the proration before
  the first assets fall into a closed period: once the company's closed period covers an asset's depreciation, the
  proration can no longer change (`409 period_closed`).
- The expense summary («Per categoria») now shows the converted part of an expense under «Inversions» instead of its
  cost, plus «Amortització del període»; before any asset exists both are empty and nothing else moves.
- MCP clients with the `Accounting` group get 19 more tools (asset settings and file upload/download stay in the app).
  An MCP tool error now also carries the error's scalar details (for example `available`), not only its code.

## Upgrading to v0.27.0 (accounting: expenses)

Nothing manual: `migrate` applies migration 0048 before `app` starts. It adds the expense tables (`expense_categories`,
`suppliers`, `withholding_types`, `expenses`, `expense_tax_lines`, `recurring_expenses`) and nullable columns:
`legal_entities.expenses_closed_until`, `direct_costs.expense_id`, `files.origin`, `files.detached_at` and
`files.detached_by`; the `CHECK` constraints of `number_series.kind` and `upload_links.owner_type` now also accept
`expense`. Two data statements run once: the 16 initial expense categories (generic and editable; «Atencions a clients»
at 0 % deductible, the rest at 100 %) and an `expense` register series (`D-{YYYY}-{N:4}`, restarting every year) for
each existing issuing company. No withholding type is seeded. No existing data changes otherwise.

No new environment variable, no new dependency and no new public route (an expense's receipt upload link uses the
existing `/u/<token>`). Rebuild the image as usual.

The in-process scheduler (`WHITESPRING_SCHEDULER`, on by default) runs two new jobs after the overdue invoices, both
from 08:00 local time and idempotent across replicas: overdue expenses to pay (notice `expense_payable_overdue`, once per
expense) and recurring expenses (notice `expense_recurring_due` some days before, then the expense «to confirm» on the
day, `expense_to_confirm`, once per renewal; a renewal that cannot be made, `expense_recurring_failed`). With the
scheduler off, no recurring expense is created and no expense notice is sent. The first three are pushed by default
when push is configured.

Before the first expense, an admin with the accounting flag may add the company's withholding types under Comptabilitat
→ Configuració (Accounting → Settings) and review the categories; registering expenses needs nothing else.

## Upgrading to v0.23.2

Rebuild the image; nothing else. The build now writes gzip and brotli copies of the static files (`/_nuxt/**`,
`public/`) and the server picks one by `Accept-Encoding`, at no runtime cost. Rendered pages and API responses are
compressed by the app since v0.46.0. No migration, no new variable.

## Upgrading to v0.23.1

Rebuild the image; nothing else. The runtime image now installs `ca-certificates` when it includes the Codex CLI: the
CLI trusts the system's CA store, which `node:*-slim` lacks, so every Codex turn failed with «workspace routing
discovery failed». No migration, no new variable.

## Upgrading to v0.23.0 (project templates)

Nothing manual: `migrate` applies migration 0045 before `app` starts. It adds four tables (`project_templates` and its
milestones, tasks and automations) and a nullable `projects.template_id`; no existing data changes. No new environment
variable and no new dependency. Dates move to working days using the company schedule and holidays already set under
Settings → Time; without a company schedule only holidays are skipped.

## Upgrading to v0.22.0

Nothing manual: `migrate` applies migrations 0043 and 0044 before `app` starts (a column for the tools a thread found,
a column marking pasted transcripts, and two tables for the changes taken from them; no existing data changes). No new
environment variable and no new dependency. Pasting a transcript uses the same provider as the assistant
(`AI_*`, Structured Outputs) or, on a person's own ChatGPT, the Codex CLI with `--output-schema`.

`compose.yaml` now passes the optional variables to `app` (`ENCRYPTION_KEY`, `CALENDAR_ENCRYPTION_KEY`, `GOOGLE_CLIENT_*`,
`MCP_OAUTH`, `AI_*`, `CODEX_ENABLED`). Before v0.22.0 they reached only Compose's interpolation, not the container, so
setting them in Dokploy had no effect: set them again if you had tried. An empty value counts as not set.

## Upgrading to v0.21.0

Nothing manual: `migrate` applies migrations 0041 and 0042 before `app` starts. It adds six tables (`assistant_*`) and three
nullable columns (`user.assistant_notice_at`, `api_tokens.assistant_thread_id` / `assistant_via`,
`proposals.via_assistant_thread_id`); no existing data changes. The assistant is off until you set a provider
(`AI_API_KEY`, and `AI_BASE_URL` / `AI_MODEL` for anything other than OpenAI) and an admin switches it on in Settings →
Integrations, accepting the data notice: what the assistant reads is sent to that provider. The image now carries the
Codex CLI (`@openai/codex`, pinned; build with `--build-arg CODEX_VERSION=` to leave it out); it only runs with
`CODEX_ENABLED=on` and `ENCRYPTION_KEY`. No new service in Compose.

## Upgrading to v0.19.0

Nothing manual: `migrate` applies migration 0040 before `app` starts. It adds three tables (`work_schedules`,
`holidays`, `absences`); no existing data changes. There is no new environment variable and no new dependency. New
routes: `/api/v1/capacity`, `/api/v1/capacity/{userId}`, `/api/v1/work-schedules`, `/api/v1/holidays` and
`/api/v1/absences`. Until the company's weekly schedule is set (Settings → Time), everyone's capacity reads as
unknown. A new notice kind, `capacity_overload`, is sent by the in-process scheduler.

## Upgrading to v0.18.0

Nothing manual: `migrate` applies migration 0039 before `app` starts. It adds the `hour_bank_terms` table,
`projects.hour_bank_end_month` and `month_close_lines.bank`; no existing data changes. There is no new environment
variable and no new dependency. `contractType` gains the value `hour_bank` (additive). New routes:
`GET`/`PATCH /api/v1/projects/{id}/hour-bank` and `POST /api/v1/projects/{id}/hour-bank/terms`. A new notice kind,
`hour_bank_threshold`, is sent by the in-process scheduler.

## Upgrading to v0.17.0

Nothing manual: `migrate` applies migration 0038 before `app` starts. It adds `rebillable` to direct costs (`false` for
existing ones) and three new tables for the month close (`month_closes`, `month_close_lines`,
`month_close_fixed_amounts`); no existing data changes. There is no new environment variable and no new dependency.
New routes under `/api/v1/month-closes` and `/api/v1/exports/month-closes/{id}/…`, and
`PATCH /api/v1/projects/{id}/direct-costs/{costId}`. Once a month is closed for a client, writes to its sessions,
costs and prices answer `409 period_locked` until someone with the finance permission reopens it. Two new notice
kinds (`month_close_due`, `month_close_review`) are sent by the in-process scheduler from 08:00 on the first working
day of each month.

## Upgrading to v0.16.0

Nothing manual: there is no migration, no new environment variable and no new dependency. New route:
`POST /api/v1/projects/{id}/move` (with `preview: true` it only reports). `PATCH /api/v1/projects/{id}` with `areaId`
now follows the same rules: it can answer `409 move_blocked`, `403 area_not_member`, and agents get
`403 approval_required`. A new notice kind, `project_moved`, appears in each person's notice settings.

## Upgrading to v0.15.0

Nothing manual: there is no migration, no new environment variable, no new dependency and no new route.
`GET /api/v1/tasks` accepts an optional `dueFrom` (inclusive), next to `dueBefore`; without it the answer is as
before.

## Upgrading to v0.14.0

Nothing manual: `migrate` applies migration 0037 before `app` starts. It adds `workday_start` to the installation
settings (`09:00` by default) and an optional `workday_start` to each user; no existing data changes. There is no new
environment variable and no new dependency. New routes: `POST /api/v1/time-entries/batch` and
`PATCH /api/v1/me/preferences`.

## Upgrading to v0.13.0

Nothing manual: there is no migration, no new environment variable and no new dependency. The release adds one
read-only route, `GET /api/v1/task-board`.

## Upgrading to v0.12.0

Nothing manual: `migrate` applies migrations 0035 and 0036 before `app` starts.

- **0035** adds `description_format` to tasks and projects. Existing rows become `plain`, so they render exactly as
  before; no text is rewritten.
- **0036** adds the description request and suggestion tables.

There is no new environment variable. The new browser dependency is `@milkdown/kit` 7.23.0 (MIT), loaded only when a
description editor opens.

## Upgrading to v0.11.0

Nothing manual: `migrate` applies migrations 0031 (quick list), 0032 (repeating items), 0033 (goals, plus a nullable
`goal_id` on tasks and quick-list items) and 0034 (quick-list item → task link, closed period summaries) before `app`
starts; existing data does not change. No new environment variable. Goal notices run in the same in-process scheduler
as the others (`WHITESPRING_SCHEDULER=off` turns it off).

## Upgrading to v0.10.0

Nothing manual: `migrate` applies migrations 0027 (pipeline stage and sales fields), 0028 (client activities), 0029
(next steps) and 0030 (planned projects) before `app` starts. 0027 places each existing client on a stage from its
projects (an active or on-hold project → active; else a draft → talking; else any project → on hold; none → prospect)
and picks the person who owns its most recent open project as sales owner; nothing else changes. No new environment variable.

## Upgrading to v0.9.0

Nothing manual: `migrate` applies migrations 0025 (automation rules, events, runs, marks) and 0026 (webhook
destinations and deliveries) before `app` starts; existing data does not change. Rules are created disabled and nothing
runs until someone enables one. Webhooks stay off until you set `ENCRYPTION_KEY` (or `CALENDAR_ENCRYPTION_KEY`).

## Upgrading to v0.8.0

Nothing manual: `migrate` applies migration 0023 (calendar connections, links, busy time, sync queue) before `app`
starts; existing data does not change. Real calendars stay off until you set `CALENDAR_ENCRYPTION_KEY` (and, for
Google, your OAuth client): see *Optional real calendars*. The ICS export and subscription keep working as before.

## Upgrading to v0.7.0

Nothing manual: `migrate` applies migrations 0020–0022 (proposals, conversations, OAuth) before `app` starts; existing
data does not change. Existing agents get as responsible person whoever issued their first token (change it in
Settings → API → Agents). Agents can no longer publish or touch amounts directly: they get `403 approval_required` and
propose it instead. OAuth stays off until you set `MCP_OAUTH=on`.

## Upgrading to v0.6.0

Nothing manual: `migrate` applies migrations 0016–0019 (version decisions, client requests, upload safety, client
documents) before `app` starts; existing data does not change. New and optional: the `antivirus` profile (see above)
and the default client file quota in Settings → General (1 GB per client account). Client uploads land in the same
`app_files` volume, so they are covered by its backup; `clamav_db` only holds signatures and needs no backup.

## Upgrading to v0.5.0

Nothing manual: the one-shot `migrate` service applies migrations 0011–0015 (email outbox and password resets,
notifications, hourly projects, CSV import keys, terms text) before `app` starts; no existing data changes. After the
upgrade, optionally: set the `SMTP_*` variables, write the terms of use and privacy text in Settings → General (shown at
`/legal`), and import existing clients, projects and tasks from Settings → Import (CSV template provided).

## Domain and TLS

Whitespring itself speaks plain HTTP on port 3000; TLS terminates at the proxy in front of it. Pick **one** proxy:

| Setup | Proxy | TLS |
|---|---|---|
| Dokploy (recommended) | Dokploy's Traefik — nothing to add | Domain on service `app`, port 3000, HTTPS, Let's Encrypt |
| Plain Docker host | `compose.caddy.yaml` + `Caddyfile` (optional) | Caddy obtains and renews certificates automatically |
| Anything else | Your proxy → `app:3000` | Forward `X-Forwarded-For` and `X-Forwarded-Proto` |

Whatever the proxy: set `APP_URL=https://<domain>` (cookies become `Secure`, CSRF checks use this origin) and redeploy.

Request bodies: deliverable versions and the public upload page `/u/<token>` (v0.26.0) accept files up to **50 MB**, streamed to the files volume. Traefik and Caddy do not
limit body size by default; nginx does (1 MB), so set `client_max_body_size 51m;` there. Sign-in rate limits are per client
IP, read from `X-Forwarded-For`: make sure the proxy sets it, or every visitor shares one bucket.

Public routes (v0.26.0): `/d/<token>` (a signed link to an invoice or quote PDF) and `/u/<token>` (a one-time upload
page) are served by `app` without a session, under `APP_URL`; route them to `app:3000` like everything else (no extra
proxy rule). Their per-IP limits (30 and 20 requests a minute) are kept in memory, like the invitation and feed limits:
they hold for a single `app` replica; with several replicas each one counts on its own. Both answer `no-store`,
`X-Robots-Tag: noindex` and `Referrer-Policy: no-referrer`; do not cache them at the proxy.

### Checklist for a new domain (e.g. `whitespring.app`)

1. DNS: `A` record (and `AAAA` if the server has IPv6) for the domain → the server's public IP.
2. Firewall: ports **80 and 443** reachable from the internet (Let's Encrypt HTTP-01 uses 80; users use 443).
   If the server only accepts Cloudflare, proxy the record through Cloudflare (orange cloud) and set SSL mode
   **Full (strict)**: Traefik/Caddy still obtain a real certificate because Cloudflare forwards the challenge on 80.
3. Dokploy: Domains → `app`, port 3000, HTTPS on, certificate `letsencrypt`; `APP_URL=https://<domain>`; deploy.
4. Check: `https://<domain>/health` → 200, then `/ready` → 200.

If Traefik is installed on the server **after** the first deploy (Dokploy server setup), redeploy the service once: Dokploy
attaches Traefik to the isolated network only at deploy time. Symptom: valid certificate, but HTTPS requests hang.

`.app` is on the browsers' HSTS preload list: it only works over HTTPS, so the certificate must be valid from day one.

### Moving to a new address

Changing `APP_URL` moves the whole installation; nothing is stored with the old address (links are built when they
are sent). To keep what was already given out working, keep the old domain pointing at the same service and list it in
`LANDING_HOSTS`: its `/` shows the landing and every other path (portal, `/d/` and `/u/` links, `/feeds/` calendars,
`/mcp`) is redirected to the new address.

1. DNS for the new domain → the server (see the checklist above).
2. Dokploy → Domains → add the new domain to `app` (port 3000, HTTPS, Let's Encrypt). Keep the old one.
3. Environment: `APP_URL=https://<new domain>`, `LANDING_HOSTS=<old domain>` and, if `/` should open the app,
   `LANDING=off`. Deploy.
4. Check: `https://<new domain>/health` and `/ready` → 200; `https://<old domain>/today` → 301 to the new address.

What people redo, because browsers keep these per address: sign in again; reinstall the installed app (Dock, Home
Screen) and turn push on again on each device (Settings → Notices; a device left on the old address stops being
refreshed and goes with its session); point MCP clients and agents at `https://<new domain>/mcp` (a client that does
not follow the redirect stops at the old one) and authorise them again when asked: a token already issued keeps
working, but renewing it names the old address and is refused. API tokens (`ws_…`) keep working. A Google Calendar connection, if any, needs
the new redirect URI `https://<new domain>/calendar/google/callback` in the Google Cloud client.

### Without Dokploy: Caddy

```bash
# .env: DOMAIN=whitespring.example.com and APP_URL=https://whitespring.example.com
docker compose -f compose.yaml -f compose.caddy.yaml up -d --wait
```

Caddy listens on 80/443 (HTTP→HTTPS 308 redirect, HSTS), proxies to `app:3000`, and keeps certificates in the
`caddy_data` volume. Verified locally on 2026-11-09 with `DOMAIN=localhost` (internal CA).

## Deploys, failed migrations and rollback

Every deploy is `docker compose up -d`: `migrate` runs again (a no-op when nothing is pending), then `app` is recreated.
There is **a short outage on each deploy** (no rolling update for Compose).

**Verified behaviour (2026-11-09):** if `migrate` fails during a deploy that changes `app`, Compose removes the old
`app` container and leaves the new one in `Created`. **The app is down** until a deploy succeeds. Migrations run in one
transaction, so a failed migration leaves the schema as it was. To recover:

1. Read the error: `docker compose logs migrate`.
2. Either fix and redeploy, or roll back to the previous image/commit and redeploy (its `migrate` is a no-op), which
   brings `app` back.

Migration policy: expand/contract only (add columns/tables first, remove in a later release), so the previous image
can run against the new schema during rollback.

## Backups

Back up the database **and** the files volume in the same window.

**Database (Dokploy):** Backups → add a *Compose* backup for service `db`, database `whitespring`, an S3 destination,
a schedule and retention. Dokploy runs `pg_dump -Fc` inside the container.

**Database (plain Compose):**

```bash
docker compose exec -T db pg_dump -Fc -U whitespring whitespring > whitespring-$(date +%F).dump
```

**Encryption keys:** if real calendars or webhooks are on, keep `CALENDAR_ENCRYPTION_KEY` / `ENCRYPTION_KEY` with your
secrets (not in the dump). A restore with the same keys keeps calendars connected and webhook secrets valid; with other
keys people reconnect their calendars and admins rotate webhook secrets.

**Push keys:** keep `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` with your secrets too. A restore with the same pair keeps
push working for sessions that are still alive; with another pair each device subscribes again by itself the next
time the app is opened on it.

**Files:** Dokploy *Volume Backups* on `app_files` (named volume), or:

```bash
docker run --rm -v <project>_app_files:/v -v "$PWD":/b debian:trixie-slim tar czf /b/files-$(date +%F).tgz -C /v .
```

## Restore into a clean installation

Verified locally on 2026-11-09 for v0.1.0 (data, files, migration journal and bootstrap state survived) and again for
v0.3.0 (OR-10: economics, client portal, published deliverable files, client access and comments identical after restore):

```bash
docker compose -p <new> up -d --wait db
docker compose -p <new> exec -T db pg_restore -U whitespring -d whitespring --no-owner --clean --if-exists < backup.dump
docker volume create <new>_app_files
docker run --rm -v <new>_app_files:/v -v "$PWD":/b debian:trixie-slim sh -c 'tar xzf /b/files.tgz -C /v && chown -R 1000:1000 /v'
docker compose -p <new> up -d --wait            # migrate is a no-op, app starts
```

Dokploy database backups are `pg_dump -Fc` files compressed with gzip: restore them with
`gunzip -c backup.sql.gz | docker compose -p <new> exec -T db pg_restore -U whitespring -d whitespring --no-owner --clean --if-exists`
(verified with a real v0.3.0 backup on 2026-11-09; API tokens keep working after a restore, sessions need the same secret).

Use the same `BETTER_AUTH_SECRET` to keep sessions valid (otherwise everyone signs in again; no data is lost).
Test a restore on a fresh environment **before** putting client data in an installation.

## Upgrades

1. Back up (above).
2. Read the release notes in `product/<version>/changelog.md`.
3. Deploy the new image/commit. `migrate` applies new migrations; `app` waits for it.
4. Check `/ready`. If it fails, follow *failed migrations and rollback*.

## Data retention

Projects are archived (status `archived`), people are deactivated, areas are archived; history is kept. Files clients
upload are kept while the client account exists, also when the project is archived or the client withdraws them
(archived, not deleted); they count towards that client's quota. Deactivating a
person closes their sessions and keeps their time entries and personal area intact. Hard deletion of a whole installation
is `docker compose down -v` and is irreversible.
