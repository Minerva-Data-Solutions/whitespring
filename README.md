<img src="public/icons/whitespring.svg" width="96" height="96" alt="The Whitespring logo: a white spring on a lilac tile">

# Whitespring

Self-hosted operations app for service companies: clients, projects, tasks, weekly planning, a server-side timer,
hours against budget, calendar exports and optional two-way sync with each person's Google Calendar or iCloud/CalDAV. One installation per operating company. Self-hosted with Docker Compose.

> Status: **v0.34.0 (released 2026-12-07)** — themes: each person picks how the app looks (Automatic, Whitespring light or dark, Dracula, Nord, Solarized light) and the admin picks the installation's default; anyone can make their own theme with colour pickers or by pasting JSON (own format or a DaisyUI 5 theme), private or shared with the team, with a live preview and the contrast checked by the server; all through `/api/v1/themes` and MCP. v0.32.0: a native Mac menu bar app ([whitespring-mac](https://github.com/Minerva-Data-Solutions/whitespring-mac)): the running timer, the suggested task and a global shortcut to the quick list; every installation accepts it through its OAuth server. v0.30.0: project health: every open project says whether it is on track, at risk, off track or not evaluable and why (eight signals with explicit rules: budget ahead of progress, overdue milestones, due date, inactivity, unanswered client requests, blocked tasks, hour bank used up, incomplete costs), in a «Portfolio» tab under Projects, a card on the project summary, Today and the weekly summary; the owner or an admin can acknowledge a signal with a reason and a date, the owner is notified when it worsens, rules can trigger on `project.health_worsened`, thresholds are in Settings, and everything is in the API and MCP. v0.33.0: everything by keyboard (letters and ⌘K act on the current task, bulk changes, undo with ⌘Z, `?`). v0.31.1: Settings shows the Whitespring version the installation runs (also `appVersion` in `GET /api/v1/settings`). v0.31.0: Today is the day at a glance: «Now» (the timer, the block or meeting on, or a suggestion, with the day's hours), what needs attention, the day on a timeline where blocks move and resize by keyboard, pointer or a dialog that says what they would clash with (a started block moves only its rest; undo with ⌘Z), today's tasks, the week and, for admins, the team today; all from `GET /api/v1/today`. v0.29.0: accounting has its own menu group (Inici, Vendes, Despeses, Configuració) and a home page like Akaunting's, computed by the server by accrual or by cash: income, expenses and result, cash flow, what is pending to collect and to pay with ageing, expenses by category, income by client and the balance of each treasury account (bank, cash or card, with transfers and adjustments), every figure linking to the list behind it; plus sales registers for the tax adviser. v0.28.1: the installation can live at its own address while the product's site shows Whitespring's landing and forwards everything else (`LANDING`, `LANDING_HOSTS`); a new landing with real captures. v0.25.1: Today's links open exactly the set they announce, drafts survive conflicts on Projects, and focus is never hidden under the fixed bars. v0.25.0: the app can be installed from the browser on Mac, Windows, iPhone, iPad and Android (its own window, icon and name per installation), says «Sense connexió» when the network drops, and can send optional push notifications to the team with the installation's own keys (no vendor account); see [docs/deployment.md](docs/deployment.md) → *Upgrading to v0.25.0*. v0.24.0 (same day): the assistant opens as a quick bar (⌘J) and a large centred dialog, and Today and Projects were reviewed (what needs attention first, project pages in sections, unsaved-changes warnings). v0.23.2: static files are served compressed (brotli or gzip). v0.23.1: the assistant through each person's own ChatGPT (Codex) works in the production image (it lacked the system CA certificates). v0.23.0 brought project templates: save a project as a template (milestones, tasks and subtasks with days from the start, roles instead of people, budget and contract —amounts only with the finance permission— and its rules) or build one from scratch, share it with the team, and start new projects from it with a start date, a person for each role and a preview of the dates (moved to working days); also when a planned project is won, keeping its budget. v0.22.0 brought the assistant reaching everything (the CRM is in its core and it finds any other tool by searching) and turns a pasted meeting transcript or notes into a list of changes to review — meeting summary, stage, next steps, planned projects, tasks — each with the sentence behind it, applied only when ticked. v0.21.0 brought the assistant chat: a panel on any page (and an «Assistant» page with the history) where a person asks in plain language («create the Web Acme project with a budget of 4,500 €», «we spent 300 € on licences in project X») and the assistant does it in Whitespring as them, through the same API routes, permissions and audit; amounts, what the client sees and archive/cancel/delete actions wait on a card in the thread until the person confirms. Optional: an OpenAI-compatible provider set by the operator (`AI_*`) or each person's own ChatGPT through the Codex CLI; the admin turns it on for the internal team with monthly limits and sees usage without content. Without a provider nothing changes. v0.19.0 brought a capacity forecast: a weekly schedule per weekday (company-wide and per person, with an effective date), a company holiday calendar (by hand or CSV) and «unavailable» absences with a note only their person reads; a «Capacity» view under Planning shows, per person and week (4–8 weeks), the hours available against the hours committed (planned blocks plus the rest of each assigned task's estimate, spread up to its due date), marked free, full or overloaded, with a day-by-day detail and a notice when a week becomes overloaded. Not attendance tracking. v0.18.0 brought hour banks: a project contract with hours included each month for a fixed fee, terms by month, unused hours carried over one month (spent first), hours over the bank billed at the project's hourly price, the balance on the project, the timer and Economics, notices at 80 % and 100 % to the project owner, and the fee and overage entered by themselves in the month close. v0.17.0 brought a month close under Economics: per client, issuing company and currency, what should be invoiced each month (billable hours rounded and valued at the price of their day, the month's amount of fixed-price projects, rebillable costs), closed so it cannot change (sessions, costs and prices of that month are locked until reopened with a reason), marked sent with the accounting software's reference, and exported as CSV; Whitespring never issues invoices. v0.16.0 brought a project can move to another area from its page («Move to another area…»): the server first says who will stop seeing it and what of theirs is cleaned up (open tasks unassigned, future blocks and their rules), who will see it again, and what stops the move (a running timer; into a personal area, an open portal or other people's hours); hours stay, everything is audited, and agents propose it. v0.15.0 brought a nicer planning calendar: week and day views at 60 px per hour that open at the workday start, with a line for now, the sessions really worked beside the blocks and the tasks due each day above them; blocks are created by dragging over empty slots, with a click, by holding on a phone, or from the keyboard with a slot cursor, through a small «New block» dialog that searches tasks or creates one. v0.14.0 brought forgotten time added at once: on a task or on Time, the hours worked are split over days, each row placed by the server right after that day's last session or in the first free gap from the workday start, previewed, and saved all or nothing as manual sessions; each person can set their own workday start. v0.13.0 brought tasks on a board by status, in each project and on Tasks: cards move by dragging or with a «Move…» menu, closed columns stay folded, a minimap scrolls a wide board, and phones show one column at a time with status tabs. v0.12.0 brought task and project descriptions written in a Notion-like block editor (a «/» menu, Markdown shortcuts, blocks moved with the keyboard or by dragging; stored as Markdown), every task opens in a side sheet with its own URL, and «Ask an agent» sends a request to a company agent's conversation and lets a person review its suggested description change by change before anything is saved. v0.11.0 brought a private quick list on Today (small things by day that carry over to today, wait for a decision after 5 days, repeat, and can become project tasks) and weekly or monthly goals, of the company or personal, measured by a counter, by the items and tasks linked to them or as done / not done, closed by hand, carried or repeated, with a summary of each period. v0.10.0 brought a light CRM: every client on a kanban by stage (prospect, talking, proposal sent, active, on hold, lost), a sales record with meetings, calls, notes and pasted emails, next steps with notices on Today, and planned projects that become real projects with their budget when won (amounts only with the finance permission; agents propose them). v0.9.0 brought automations: rules «when X happens, do Y» per project or installation (task, client portal, due-date, hours-threshold, proposal and scheduled triggers; notify, task, agent-message and signed-webhook actions), run as their creator, never chained, with a dry run, a log and automatic pauses; agents propose them. Plus a UI/UX revision (soft-brutalist theme, attention menu, Settings in sections). v0.8.2 pinned outbound connections to the checked address; v0.8.1 brought a calm neo-brutalist look on the default palette (hard borders and shadows, icon navigation, mobile tab bar, a new Today page). v0.8.0 brought real calendars: each person can connect Google Calendar or iCloud/CalDAV; Whitespring reads their busy time (intervals only), publishes their planned blocks to a calendar of its own and follows moves and deletions made there. Off by default (`CALENDAR_ENCRYPTION_KEY`); not yet tried against real Google or iCloud accounts. On top of v0.7 active agents (proposals with approval, conversations, OAuth for MCP, curated tools), the v0.6 client portal, v0.5 daily use, the MCP server, API tokens and agents, operating economics and the published follow-up of earlier releases. Before v0.21.0 Whitespring never called a model; it now does only for the optional assistant chat.
> Licence: [Apache-2.0](LICENSE) (see [NOTICE](NOTICE)).

## Quick start (Docker Compose)

```bash
cp .env.example .env            # fill APP_URL, BETTER_AUTH_SECRET, POSTGRES_PASSWORD
cp compose.override.example.yaml compose.override.yaml   # local only: exposes 127.0.0.1:3000
docker compose up -d --wait
docker compose exec app whitespring-bootstrap          # prints a one-hour link to create the first admin
```

Open the printed link, create the administrator, sign in, then invite people from **Configuració → Persones**.
There are no default credentials and no public sign-up.

Production (Dokploy, TLS, backups, upgrades, recovery): [docs/deployment.md](docs/deployment.md).
Without Dokploy, `compose.caddy.yaml` adds Caddy with automatic HTTPS (set `DOMAIN` and `APP_URL=https://…`).

## API and agents

Everything the web UI does goes through `/api/v1`, so scripts, integrations and AI agents can do it too, with the same
permissions and audit trail.

1. **Settings → API → Create a token** (read-only or read-write, 30–365 days). The secret is shown once.
2. Call the API with it:

   ```bash
   curl -H "Authorization: Bearer ws_…" https://your-host/api/v1/tasks?status=pending,ready
   ```

3. Contract: `GET /api/v1/openapi.json` (OpenAPI 3.1) or the readable reference at `/api/docs`. Errors carry a stable
   `data.code`; versioned resources take `version` (409 `stale`); timer and bulk commands accept `Idempotency-Key`.

### MCP (Codex, Claude Code and other model clients)

`https://your-host/mcp` is an MCP server (Streamable HTTP) with one tool per API route, grouped by area
(default: Projects, Tasks, Planning, Time, Proposals, Conversations and Assist; `?toolsets=all` exposes every group), plus
four prompts (weekly summary, client update, next task, plan the week). It authenticates with the same API tokens — or,
with `MCP_OAUTH=on`, through OAuth with the person's own account — and runs every call through the API, so
permissions, limits and the audit trail are identical. Models never publish or touch amounts directly: they propose it
and a person approves (see [docs/integrations.md](docs/integrations.md), in Catalan).

```toml
# ~/.codex/config.toml
[mcp_servers.whitespring]
url = "https://your-host/mcp"
bearer_token_env_var = "WHITESPRING_TOKEN"
```

```bash
claude mcp add --transport http whitespring "https://your-host/mcp" --header "Authorization: Bearer $WHITESPRING_TOKEN"
```

With OAuth on, drop the header (Claude Code: then run `/mcp`; Codex: `codex mcp login whitespring`); claude.ai and
Claude Desktop connect as a custom connector to a public HTTPS install. Tools with effects accept `dryRun: true`.
Settings → API shows these snippets with your installation's URL.

A token never has more permissions than its owner, cannot manage tokens, people or settings, and stops working when
revoked or when its owner is deactivated. Each token may make 600 reads and 120 writes per minute (configurable); a 429
response says when to retry. Admins can create **agents** (service accounts) under Settings → API → Agents:
an agent has its own name in the audit log, only authenticates with tokens, works where it is added as a member, can be
assigned tasks and never tracks time. Details (ca): [docs/permissions.md](docs/permissions.md#tokens-dapi).

## Development

Requirements: Bun 1.4+, Docker. Node 22/24/26 for running the built server.

```bash
bun install
bun run test:db:up             # throwaway Postgres on 127.0.0.1:54329 (tests ignore DATABASE_URL; override with TEST_DATABASE_URL)
DATABASE_URL=postgres://whitespring:whitespring@localhost:54329/whitespring bun run db:migrate
bun run dev                    # reads .env (DATABASE_URL, APP_URL, BETTER_AUTH_SECRET)
bun run test                   # integration tests against the throwaway Postgres
bun run build && bun run test:e2e   # accessibility (axe) and keyboard suite on the production build (once: bunx playwright install chromium)
bun run typecheck
bun scripts/demo-seed.ts --admin=you@example.test   # fictional demo data (dev only)
bun run vapid                  # prints a VAPID key pair for optional push notifications
```

`bun run db:generate` creates a migration from `server/database/schema/*`. Constraints Drizzle cannot express live in
`server/database/migrations/0001_constraints.sql`.

Invoice PDFs are rendered by the [Typst](https://github.com/typst/typst) CLI 0.15.1 (Apache-2.0), which the Docker image
ships pinned. To issue invoices or preview their PDFs in local development, install that version
(`brew install typst`, `cargo install typst-cli --version 0.15.1 --locked`, or a release binary) and either keep it on the
`PATH` or point `TYPST_BIN` at it. The template and fonts are read from `server/pdf` (`PDF_ASSETS_DIR` to override).
Without the binary the app runs, but issuing and downloading PDFs answer `503 pdf_unavailable`. Tests use a stand-in
binary; `TYPST_REAL_BIN=/path/to/typst bun run test tests/invoice-pdf.test.ts` also renders with the real one.

## Layout

| Path | Holds |
|---|---|
| `server/contracts/` | One contract per `/api/v1` route (Zod schemas, auth, errors) → validation and OpenAPI |
| `server/api/v1/` | Thin HTTP handlers (`defineApi`): actor, validation by contract, delegation |
| `server/services/` | Domain rules and permissions (`access/scope.ts` decides what each person can see) |
| `server/database/` | Drizzle schema and versioned migrations |
| `app/` | Nuxt UI (Catalan via `i18n/locales/ca.json`) |
| `scripts/` | `migrate` and `bootstrap` CLIs bundled into the image |
| `tests/` | Behaviour tests against a real Postgres |
| `docs/` | Current product docs (decisions, permissions, deployment, verification) |
| `product/` | Planning: decision map, briefs, specs, changelog |

## Documentation

- [docs/deployment.md](docs/deployment.md) — install, Dokploy, backups, restore, upgrades
- [docs/permissions.md](docs/permissions.md) — who sees what (ca)
- [docs/decisions.md](docs/decisions.md) — decision index (ca)
- [docs/verification.md](docs/verification.md) — acceptance criteria and evidence (ca)
- [product/specs/nucli-intern.md](product/specs/nucli-intern.md) — v0.1.0 spec (ca)
- [product/specs/acces-api.md](product/specs/acces-api.md) — v0.2.0 spec: API tokens, agents, OpenAPI (ca)
