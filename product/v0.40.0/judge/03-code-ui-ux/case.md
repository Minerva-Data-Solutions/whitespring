# Judgement 03 — v0.40.0 plan-due-tasks (code, UI, UX)

**Repo:** /Users/polo/Documents/MinervaDS/minerva/whitespring (branch `feature/v0.40.0-plan-due-tasks`, PR #31 on GitHub, base `main`).

**Diff:** `git diff main...feature/v0.40.0-plan-due-tasks`. Code: `app/pages/planning.vue`, `app/composables/useDueDrag.ts`
(the gesture), `app/composables/useBlockCreatedToast.ts`, `app/components/PlanTaskDialog.vue`, `app/components/ToastStack.vue`,
`app/composables/usePalette.ts`, `app/utils/planning-grid.ts`, `app/assets/css/main.css`, `i18n/locales/ca.json`,
`tests/planning-grid.test.ts`, `e2e/planning-create.spec.ts`, `e2e/seed.ts`; docs under `product/` and `docs/`.

**What it does:** on Planning, the «Vencen» row shows open tasks due each day (chips with a triangle). A chip can be
dragged onto the hours grid: on drop, a one-hour block of that task is created at once (`POST /api/v1/planned-blocks`)
for the person shown; the due date never changes; the chip stays and shows the planned time. Esc or dropping outside
makes nothing; a click still opens the task sheet. Touch: hold 350 ms then drag. A «Planifica» button beside each chip
opens the existing plan dialog with the task, its due day (today when overdue) and the first free hour. UI only.

**This is the third (and last) judgement.** Judgements 01 and 02 (`../01-code-ui-ux/verdict.md`,
`../02-code-ui-ux/verdict.md`) found 4 P1 and then 1 P1, all fixed; the last fixes are commit `158fa6a` (branch HEAD).
Judge the code as it is now. Do not re-raise what those verdicts dismissed or left disputed unless the new code breaks
it again; do check that each upheld finding of judgement 02 is really fixed and that the fixes broke nothing.

**Product docs (the contract):** `product/features/plan-due-tasks.md` (brief), `product/specs/plan-due-tasks.md` (spec,
decisions, behaviors; updated after judgements 01 and 02). Owner decisions are CONFIRMAT there: 1 h fixed, direct create, chip
stays, «Planifica» button, hold-to-drag on touch, person shown, Today/Tasks out of scope.

**Rules to judge against:**
- `/Users/polo/Documents/MinervaDS/minerva/whitespring/AGENTS.md` (invariants: due ≠ block ≠ session; API-first; A19
  accessibility: keyboard, focus visible, alternative to drag-and-drop, 24 px targets, states not only by colour; UI text
  via i18n in Catalan)
- `/Users/polo/Documents/MinervaDS/minerva/whitespring/.agent/rules/` (all apply except noted in AGENTS.md)
- Code style: `/Users/polo/.claude/skills/refactor/CODE-STYLE.md` and `/Users/polo/.claude/skills/refactor/SOFTWARE-DESIGN.md`
- Existing planning patterns: the rest of `app/pages/planning.vue` (block drag, draw-to-create, slot cursor, QuickBlock)
- Brand/design: `docs/` and `app/assets/css/main.css` (soft brutalism: ink borders, hard short shadows)

**Lens:** code (correctness, pointer/touch edge cases, leaks, races, a11y, style), UI (chips, «Planifica» button, drag
ghost, draft, planned-time mark, toast) and UX (ease, discoverability, errors, other people, other days, narrow columns).

**Screenshots** (`shots/`, fictional e2e data, 2026-12-15 ~11:22, desktop 1280×900 and phone 375×812, light and dark):
`<device>-<scheme>-1-rest.png` (week with due chips), `-2-dragging.png` (mid-drag: ghost + dashed draft),
`-3-after-drop.png` (block created, chip with time, toast), `-4-planifica-dialog.png` (dialog from «Planifica», right
after the drop, so the toast may still be up). The mobile run happened after the desktop one on the same data, and the
dark run after the light one, so later chips already show earlier blocks' time. The mobile shots drag with a mouse.

**Verified already:** unit tests (36), playwright planning-create 1280/375 incl. touch via CDP (15 pass, 2 skipped by
size), axe on planning views light/dark desktop/375 (19), typecheck, build.
Also measured by hand after judgement 02: a planned overdue chip («Vençuda dt. 16:00») stays inside its border at 1024,
1180, 1280 and 1440 px (sidebar open); at 1024 px «Planifica» sits under the chip.
