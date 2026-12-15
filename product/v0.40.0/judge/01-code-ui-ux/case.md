# Judgement 01 — v0.40.0 plan-due-tasks (code, UI, UX)

**Repo:** /Users/polo/Documents/MinervaDS/minerva/whitespring (branch `feature/v0.40.0-plan-due-tasks`, PR #31 on GitHub, base `main`).

**Diff:** `git diff main...feature/v0.40.0-plan-due-tasks` (code: `app/pages/planning.vue`, `app/utils/planning-grid.ts`,
`app/assets/css/main.css`, `i18n/locales/ca.json`, `tests/planning-grid.test.ts`, `e2e/planning-create.spec.ts`; docs under
`product/` and `docs/`).

**What it does:** on Planning, the «Vencen» row shows open tasks due each day (chips with a triangle). Now a chip can be
dragged onto the hours grid: on drop, a one-hour block of that task is created at once (`POST /api/v1/planned-blocks`)
for the person shown; the due date never changes; the chip stays and shows the planned time. Esc or dropping outside
makes nothing; a click still opens the task sheet. Touch: hold 350 ms then drag. A «Planifica» button beside each chip
opens the existing plan dialog with the task, its due day (today when overdue) and the first free hour. UI only.

**Product docs (the contract):** `product/features/plan-due-tasks.md` (brief), `product/specs/plan-due-tasks.md` (spec,
decisions, behaviors). Owner decisions are CONFIRMAT there: 1 h fixed, direct create, chip stays, «Planifica» button,
hold-to-drag on touch, person shown, Today/Tasks out of scope.

**Rules to judge against:**
- `/Users/polo/Documents/MinervaDS/minerva/whitespring/AGENTS.md` (invariants: due ≠ block ≠ session; API-first; A19
  accessibility: keyboard, focus visible, alternative to drag-and-drop, 24 px targets, states not only by colour; UI text
  via i18n in Catalan)
- `/Users/polo/Documents/MinervaDS/minerva/whitespring/.agent/rules/` (all apply except noted in AGENTS.md)
- Code style: `/Users/polo/.claude/skills/refactor/CODE-STYLE.md` and `/Users/polo/.claude/skills/refactor/SOFTWARE-DESIGN.md`
- Existing planning patterns: the rest of `app/pages/planning.vue` (block drag, draw-to-create, slot cursor, QuickBlock)
- Brand/design: `docs/` and `app/assets/css/main.css` (soft brutalism: ink borders, hard short shadows)

**Lens:** code (correctness, pointer/touch edge cases, leaks, races, a11y, style), UI (how chips, the «Planifica»
button, the drag ghost, the draft and the planned-time mark look) and UX (is it easy and obvious; discoverability; what
happens on errors, other people, other days, narrow columns).

**Screenshots** (`shots/`, fictional e2e data, 2026-12-15 09:48, desktop 1280×900 and phone 375×812, light and dark):
`<device>-<scheme>-1-rest.png` (week with due chips), `-2-dragging.png` (mid-drag: ghost + dashed draft),
`-3-after-drop.png` (block created, chip with time, toasts), `-4-planifica-dialog.png` (dialog from «Planifica»).
Note: the mobile run happened after the desktop one on the same data, so its chips already show the desktop's block time.

**Verified already:** unit tests (36), playwright planning-create 1280/375/touch (14), axe on planning views light/dark
desktop/375 (19), typecheck, build.
