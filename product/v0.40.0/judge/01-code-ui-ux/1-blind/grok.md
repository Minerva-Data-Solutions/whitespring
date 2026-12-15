# Blind review — Grok — v0.40.0 plan-due-tasks

Read-only. Diff `main...feature/v0.40.0-plan-due-tasks`, spec `product/specs/plan-due-tasks.md`, screenshots in `shots/` (2026-12-15). No P0. The mouse path, Esc, drop-outside, 1 h via `clickRange`, focus on `[data-block]`, and the other-person `userId` match the spec and the e2e that the case already ran.

## F1 — Drop toasts cover Planifica's buttons on a phone
- **Severity:** P1 must fix
- **Where:** `app/pages/planning.vue:492-494` (up to three toasts) and `app/components/ToastStack.vue:23-36` (they are moved into the open dialog). Screen: `shots/mobile-light-4-planifica-dialog.png`, `shots/mobile-dark-4-planifica-dialog.png`.
- **Evidence:** `dropDue` always emits a success toast, then `dueOverlap` and `busyWarning` when those flags are set. Toasts last 4 s (`useToasts.ts`, default 4000). `ToastStack` teleports that region into the topmost `dialog[open]` and keeps `class="toast toast-end"`, which is `position: fixed` at the bottom of the viewport. On the phone light dialog, three alerts (success, «S'ha creat igual», busy calendar) sit on the lower half of the sheet: the note is still readable, and **Cancel·la / Planifica are not**. On the phone dark dialog the same drop produced two alerts; the buttons survive, pressed against the first toast. Desktop `shots/desktop-light-4-planifica-dialog.png` keeps the buttons clear because the sheet does not reach the corner where the toasts sit.
- **Why it matters:** Drop, then Planifica, is the normal next step, and it happens inside the toast lifetime. On a phone the primary action of the dialog this feature opens is hidden. The warnings are required; burying the buttons is not.
- **Fix:** When the toast region is teleported into a dialog, do not anchor it to the viewport bottom. Pin it to the top of the dialog (or above `.modal-action`) so the actions stay visible. Emitting one drop toast instead of three only shortens the stack; it does not fix the anchor.

## F2 — The drag ghost covers the hour the draft is there to show
- **Severity:** P2 should fix
- **Where:** `app/assets/css/main.css:574`, draft label `app/pages/planning.vue:727-730`, ghost `app/pages/planning.vue:773-776`. Screens: `shots/desktop-light-2-dragging.png`, `shots/desktop-dark-2-dragging.png`, `shots/mobile-light-2-dragging.png`, `shots/mobile-dark-2-dragging.png`.
- **Evidence:** The ghost is `transform: translate(-0.75rem, -50%)` with `pointer-events: none`, so its vertical center is the pointer, and the pointer is the top of the one-hour draft, where the label is painted. Desktop light shows `11:` then the ghost «Revisar l'entrega», and the title wrapped underneath; `11:00–12:00` is not readable. Desktop dark is the same at 13:00 (`13:` beside the ghost). Phone light splits one line into `11:` and `ntrega`. `cursor: grabbing` on the ghost never applies, because the pointer hits the grid underneath.
- **Why it matters:** The dashed draft exists to show the slot. During the drag that text is the thing under the finger and under the ghost.
- **Fix:** Hang the ghost off the pointer, above it (`translate(-0.75rem, calc(-100% - 8px))`), so the draft's first line stays clear on desktop and on a finger. While `dueDrag.active`, set `cursor: grabbing` on `body`.

## F3 — On the week grid the chip stops naming the task
- **Severity:** P2 should fix
- **Where:** `app/pages/planning.vue:647-655`. Screens: `shots/desktop-light-1-rest.png`, `shots/desktop-light-3-after-drop.png`, `shots/desktop-dark-3-after-drop.png`. Phone contrast: `shots/mobile-light-1-rest.png`.
- **Evidence:** At 1280 with the sidebar, a day column leaves the chip about a hundred pixels once the 24 px button sits outside it. Monday (overdue) reads **«Vençud…»** — the prefix `Vençuda:` and no task name. Tuesday before the drop reads **«Revisar l…»**. After the drop the time mark is intact, as the spec requires (`flex: none`), and the title becomes **«Re… 11:00»**. The same chip on the phone, one column, reads «Revisar l'entrega» plus `11:00` plus the icon. The button is a 14 px `plan` glyph (calendar-plus, not a clock) with `muted` on `btn-ghost btn-xs`.
- **Why it matters:** After a successful drop the week row no longer says which task was planned. The time survived; the name did not. Hover still has the name in `title`, which is not how a week is scanned.
- **Fix:** Keep the time unclipped and the 24 px button. Give the title the full chip width: title on its own line, time and button on the next. «Vençuda: Revis…» and «Revisar l'ent…» are still truncated; «Re…» is not a name. Do not drop the overdue word (it is the non-color signal).

## F4 — The chip tooltip never says when it was planned
- **Severity:** P2 should fix
- **Where:** `app/pages/planning.vue:649` versus the sr-only at `app/pages/planning.vue:653`. Spec, decisions: the `title` and the screen-reader text both say «planificada dimecres a les 10:00».
- **Evidence:** The link `title` is only `` `${x.title} · ${x.projectName}` ``. The sentence is only in `.sr-only` (`dueBlockAt` / `dueBlockOn`). Another day is rendered as `` `${weekdayShort(m.date)} ${time}` ``, which in Catalan is `dc. 10:00`, with no tooltip that says it is the planned block rather than the due day. The due day is already the column the chip sits in.
- **Why it matters:** Screen readers get the sentence. A pointer user hovering `dc. 10:00` does not, and on the week grid (F3) the tooltip is the only full name.
- **Fix:** When `dueMarks` has an entry, append its `long` to the `title`. Leave the sr-only text as it is.

## F5 — «Planifica» falls back to a busy or already-started hour
- **Severity:** P2 should fix
- **Where:** `app/utils/planning-grid.ts:108-112`, locked in by `tests/planning-grid.test.ts:81-84`. Spec: search from the workday start, or from the next quarter after now if it is today; if no hour fits, the workday start.
- **Evidence:** `from` is `min(max(workdayStart, next quarter), 23:00)` and the function `return from` when the forward scan finds nothing. Two cases the spec does not allow:
  - Today at 10:00 (`now = 600`), workday 09:00, busy from 10:15 through midnight: `freeHour([{ start: 615, end: 1440 }], 540, 600)` returns **615**, which overlaps, and does not return **540**, which is free.
  - Today at 23:50 with an empty day: `freeHour([], 540, 1430)` returns **1380** (23:00), fifty minutes in the past. The test expects that and comments «there is still a whole hour to offer».
  The loaded Tuesday in `shots/desktop-light-4-planifica-dialog.png` showing 15:00 is the forward scan working (busy until 12:48, blocks until 15:00). It is not this fallback. The plan dialog does not warn before save; the overlap toast happens after the block exists.
- **Why it matters:** The button's job is the first free hour. It can open on a collision while the morning is free, or on an hour that has already started.
- **Fix:** If the scan from the next quarter finds nothing, return `workdayStart`, not `from`. If the next quarter cannot hold 60 minutes, do not clamp back to 23:00; use the workday start. Update the 23:50 test, which currently freezes the wrong result. The fully busy *other* day already returns 540 and can stay.

## F6 — «Planifica» on another week treats today as empty
- **Severity:** P2 should fix
- **Where:** `app/pages/planning.vue:509-515`. Blocks are loaded for the week only (`useFetch` planned-blocks and busy with `range`).
- **Evidence:** Overdue uses `date = today`. `const i = days.value.indexOf(date)` is **-1** when the week on screen is not the current one, and `taken` is `placed` and `busyPlaced` filtered with `p.day === i`, which matches nothing. `freeHour([], workday, now)` then proposes the workday start or the next quarter as if today had no blocks and no busy time. Every chip on a past week is overdue, so every Planifica on that week takes this path. The current-week dialog in the shots does not.
- **Why it matters:** The spec says the hour comes from that day's blocks and busy time. A glance at last week and a press on Planifica can book today on top of a block the page never looked at. The warning still arrives only after save.
- **Fix:** When `i < 0`, do not call `freeHour` on an empty list. Request that day's planned blocks and busy (the same list endpoints, `from`/`to` of that date) and then run `freeHour`. Same for a due date that is not in `days`.

## F7 — The other-day announcement is two sentences
- **Severity:** P3 nit
- **Where:** `i18n/locales/ca.json:926`, used at `app/pages/planning.vue:506`.
- **Evidence:** `dueBlockOn` is `Planificada. {day}, a les {time}`. With `formatLongDay` the sr-only (and, after F4, the tooltip) reads «Planificada. dimecres, 16 de desembre, a les 10:00». The spec's sentence is «planificada dimecres a les 10:00».
- **Why it matters:** The period splits the announcement. The long date is fine; the break is not.
- **Fix:** `Planificada {day} a les {time}`.

## F8 — The dialog says you are moving a block
- **Severity:** P3 nit
- **Where:** `app/components/PlanTaskDialog.vue:67`, string `planning.dueUnchanged`. Visible in every `*-4-planifica-dialog.png`.
- **Evidence:** Under the fields: «Moure un bloc no canvia el venciment ni les hores registrades.» This entry point creates a block. The due date indeed stays; the verb is the other operation. The new hint on the page (`dueDragHint`) already says the due date does not change.
- **Why it matters:** The only sentence in the dialog about the due date describes a different gesture.
- **Fix:** One line for this dialog: planning the task does not change the due date or the logged time. Leave the move wording on the move path.

## F9 — A second drop while the first request is in flight creates another hour
- **Severity:** P3 nit
- **Where:** `app/pages/planning.vue:459-466` and `485-498`.
- **Evidence:** `onDueUp` calls `cancelDue()` before `await dropDue`, so the ghost and the draft vanish immediately and `dueDrag` is null. Nothing sets a flag. `QuickBlock.save` bails on `saving`; `dropDue` does not. A second press-and-drop before the POST returns is a second `POST /api/v1/planned-blocks`. There is no optimistic block in between.
- **Why it matters:** On a slow response the UI looks like the drop did nothing, and the retry is a second real hour. The due date still does not change, so both blocks are «valid».
- **Fix:** Ignore a new due gesture while a drop is in flight, and leave the draft in place until `showCreated` or the error toast.

## Scores

| Set | Score | What is missing for a 9 |
|---|---|---|
| Desktop light | 6/10 | Week chips must still name the task once `11:00` and the button are there (`desktop-light-3`: «Re… 11:00», Monday «Vençud…»). The ghost must leave `11:00–12:00` readable (`desktop-light-2`). The tooltip must carry the planned sentence. The dialog itself is fine: ink border, hard shadow, task in the title, buttons clear. `03:00 PM` / `12/15/2026` is the browser locale of the shot, not a formatter this change added. |
| Desktop dark | 6/10 | Same layout gaps. The rose draft, the light ghost and the overdue chip stay readable on the dark ground (`desktop-dark-2`, `desktop-dark-3`). Same three holes as the light set. |
| Phone light | 7/10 | The resting chip is the right row: full title, `11:00`, icon (`mobile-light-1`). The drag still splits the draft label (`mobile-light-2`: `11:` / `ntrega`). The dialog shot hides Cancel·la and Planifica under three toasts (`mobile-light-4`). A 9 needs those buttons clear and the hour range readable while the finger is down. |
| Phone dark | 7/10 | Same chip and the same ghost. Two toasts leave the buttons visible and already touching them (`mobile-dark-4`); a third toast, as on the light shot, covers them. |

Checked and not filed: 4 px / 350 ms / 8 px thresholds match the spec; Esc and drop-outside clear the gesture before the request (e2e); `clickRange` cuts 23:30 at midnight; `showCreated` focuses the new block; overlap and busy toasts do fire (they are the pile in F1); the 24 px target is the `btn-xs btn-square` and the e2e measures it; the other-person `userId` is added only when `who` is someone else, on both the direct POST and `plan()`.
