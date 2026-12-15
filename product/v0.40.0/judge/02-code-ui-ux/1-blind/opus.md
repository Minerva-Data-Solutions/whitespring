# Opus — judgement 02, blind round (code, UI, UX)

**Verdict: not clean yet. One new P1 and three P2s.** Judgement 01's fixes hold up in the code and in the shots: the drop zone, the auto-scroll, one gesture at a time, the toast, the ghost's interval and the focus. But the fix for the chip's name broke something new. In the week, «Vençuda» and the planned time now spill out of the chip: onto its own «Planifica» button at 1280 px, and into the next day at 1024 px (F1). That state is an overdue task you have just planned, and the shots don't show it. The P2s:
- The name still shows only 4–5 letters at 1024–1100 px (F2).
- Toasts now cover the task sheet's header buttons (F3).
- One test passes whatever the chip shows, and the docs call it verified (F4).

**How I checked** (HEAD `c1fbd93`):
- Read the whole diff and the 16 shots. `tests/planning-grid.test.ts`: 9/9 pass here.
- Three checks in my scratchpad, nothing written to the repo:
  - a static copy of the chip (same markup, same CSS, same DM Sans file), rendered in Playwright's Chromium at the week's column widths. It reproduces the 1280 shots' chips line for line;
  - a pointer-capture test;
  - a focus test.
- Evidence is marked *observed* (shots), *measured* (those checks) or *read* (code).

**Holds up (checked, no finding):**
- Listeners and the rAF loop exist only while a chip is pressed. Every normal path removes them: release, cancel, Esc, window blur, unmount, and a change of week, person or view.
- `aim()` hit-tests with `elementFromPoint`; the ghost and the drafts don't catch the pointer. The tab bar, the sticky header, toasts and the hour labels never take a drop. The slot is recomputed on scroll and on release.
- Auto-scroll:
  - It starts only once the pointer has been 40 px inside the hours, waits 250 ms, and runs at 120–720 px/s by elapsed time (one frame counts at most 50 ms).
  - At the opening scroll, 09:00 sits in the top band, but the band is not armed yet, so aiming at it no longer throws the hours.
- A pointer move re-renders the page only when the slot or the day changes. The ghost is moved through its style.
- While saving, the draft stays and no gesture starts. `showCreated` focuses the new block only if the week, the person and the day are unchanged. The toast says the server's `startsAt`. Errors log only the code.
- «Planifica» reads another week's day from the API. `freeHour` runs on `firstFree`, in quarters, never before now. In the shots 15:00 is the right hour: busy 09:34–13:34, blocks until 15:00, now 10:34.
- One toast per drop, with «per a {persona}» when it is someone else's calendar. Inside a dialog it goes to the top (observed).
- No server change: the drop uses the same `POST /api/v1/planned-blocks`, so API-first holds.

---

## F1 — In the week, «Vençuda» and the planned time spill out of the chip
- **Severity:** P1 must fix
- **Where:**
  - `app/assets/css/main.css:576`: `.plan-due-meta { flex: none; display: inline-flex; … }`.
  - `:581`: the narrow query, `flex-basis: 100%; padding-left: 0.875rem`.
  - Markup: `app/pages/planning.vue:592-595`.
  - Screen: the week view, an overdue chip that has a block this week. At 1024–1100 px, any overdue chip.
- **Evidence:** *measured* on the static copy. The meta line cannot wrap, and `.plan-due` does not clip. So when «Vençuda» plus the time is wider than the chip, the text runs past the border:

  | Window (sidebar open) | «Vençuda» | «Vençuda 10:00» | «Vençuda dt. 11:00» |
  |---|---|---|---|
  | 1024 (96 px columns) | 16 px past the border | 55 px past, 23 px into the next day | 51 px past, 19 px into the next day |
  | 1180 | fits | 38 px past: over «Planifica», 6 px into the next day | 34 px past, over «Planifica» |
  | 1280 (the shots) | fits | 23 px past, over the «Planifica» icon | 19 px past; «dt.» and «11:00» split |
  | 1440–1470 (the team's MacBooks) | fits | fits | 7 px past, split over two lines |

  - A non-overdue «dc. 10:00» runs 7 px past the border at 1024.
  - On `main`, «Vençuda» was a prefix inside the truncated title: it could be cut off, but never spill. The spill came with `4cf9080`/`c1fbd93`.
  - The shots can't show it: the e2e's overdue task («Enviar l'acta revisada») has no block, so its chip never shows a time.
- **Why it matters:**
  - An overdue chip lands in this state right after the feature's main use: drag it onto today, and it reads «Vençuda dt. 11:00».
  - At the widths the spec names for the narrow week (1024–1280), the time then covers that chip's own «Planifica» icon, or the next day's chips.
  - The ink-bordered chip looks broken, in the flow this version exists for.
- **Fix:** *measured* on the static copy; with it, every case above fits inside the chip.
  - In the narrow query, let the meta wrap: `.plan-due-meta { flex-wrap: wrap; row-gap: 0 }`. «Vençuda» takes one line and the time goes under it.
  - Below about 1190 px the chip also needs the width that «Planifica» takes (see F2).
  - Add a planned overdue task to the e2e seed. At 1024 and 1280, assert that the meta's children end inside the chip, and take a screenshot.

## F2 — At 1024–1100 px the week's chip shows only 4–5 letters of the name
- **Severity:** P2 should fix
- **Where:**
  - `app/pages/planning.vue:586`: in the `li`, the chip is `flex-1`, plus a 24 px button and `gap-0.5`.
  - `main.css:580`.
  - Screen: the week at 1024–1100 px with the sidebar open, or 768–850 px without it. There, the week's `md:min-w-[720px]` gives 96–100 px columns.
- **Evidence:** *measured*.
  - Width the name gets per line:

    | Window | Width per line | What it reads |
    |---|---|---|
    | 1024 | 29 px | «Revis / ar…», «Envi / ar…» |
    | ≈800 | 34 px | |
    | 1180 | 46 px | «Revisar / l'entre…» |
    | 1280 | 61 px | «Revisar / l'entrega» (matches the shots) |
    | 1440 | 84 px | |

  - Where a 96 px column goes: 13 px of list padding and border, 26 px for «Planifica» and its gap, 15 px of chip padding and border, and 14 px for the triangle. That leaves the name 29 px.
  - The spec names 1024 as the low end of the narrow week («setmana a 1024–1280 px»).
- **Why it matters:** judgement 01's P1 was «you can't tell the chips apart». At 1024 px that is still true: «Revis…», «Envi…». The team's Macs open wider windows, so the cost falls on small windows.
- **Fix:** *measured*. When the list is narrower than about 6.5rem, put «Planifica» on its own line under the chip:

  ```css
  @container (width < 6.5rem) {
    .plan-due-list > li { flex-wrap: wrap; justify-content: flex-end }
    .plan-due-list > li > .plan-due { flex-basis: 100% }
  }
  ```

  Together with F1's wrap, the name then gets 55 px at 1024 («Revisar / l'entrega») and every meta fits. The cost is a 26 px row under each chip below about 1190 px.

## F3 — Toasts inside any modal now go to the top, where the task sheet has its header buttons
- **Severity:** P2 should fix
- **Where:**
  - `app/components/ToastStack.vue:37`: `'toast-top': host`, which applies to every modal.
  - `app/components/TaskSheet.vue:618-628`: the sheet is a full-height modal on the right. Its Start, «Planifica» and Close buttons sit at its top right.
  - DaisyUI 5.7.50: `.toast-top { top: 1rem }` and `.toast-end { inset-inline: auto 1rem }`.
- **Evidence:** *read*.
  - The toasts move into the top-most open modal, and are now pinned to the window's top right. Over the task sheet, that spot is its header buttons.
  - The path: press «Planifica» in the sheet's header, which opens `PlanTaskDialog`, and save.
    - The dialog raises the toast and closes.
    - The toasts then move into the sheet, which is still open.
    - They cover Start / «Planifica» / Close for 4 s (8 s for an error).
  - A toast also stays while the pointer is on it (`@mouseenter="hold"`). Reaching for Close therefore keeps the toast over Close.
  - The shots only show Planning, so they can't show this.
- **Why it matters:** a fix for Planning changes every modal in the app. The task sheet is the main task surface, and its Close button disappears right where the hand goes.
- **Fix:** keep toasts at the top only for centred dialogs: `'toast-top': host?.classList.contains('modal')`. `PlanTaskDialog`, `ConfirmDialog` and `NewTaskDialog` carry the `.modal` class; the sheet does not.

## F4 — A test passes whatever the chip shows, and the docs call the day mark verified
- **Severity:** P2 should fix
- **Where:**
  - `e2e/planning-create.spec.ts:394`: `if (other > due) … toHaveText(/\d\d:\d\d$/)`.
  - `docs/verification.md:10`: «… i la marca diu el dia», marked «En verd».
  - `:362`: the bottom-edge scroll is skipped on the `-mobile` projects.
- **Evidence:** *read*.
  - The first drag test of the run already plans «Revisar l'entrega» today at 07:00. So the task's first block this week is today's, and the chip's mark is «07:00».
    - «07:00» matches `/\d\d:\d\d$/` without any weekday. A wrong weekday would match too.
    - When `other < due` (a Sunday), nothing is asserted at all.
  - The weekday format comes from `dueMarks` (`planning.vue:419-426`), which has no unit test.
  - Also untested:
    - a planned overdue chip (F1);
    - the phone's bottom band, and the tab bar refusing a drop. Judgement 01's P1 was about the phone;
    - behaviour 9 (another person's calendar).
- **Why it matters:** AGENTS.md marks nothing «Complert» without a test that ran. Judgement 01 upheld «proves amb falsos positius» as P2. This is a new false positive, on user story 3.
- **Fix:**
  - Use a task with no block this week, or clear its blocks first. Then assert the exact text, `` toHaveText(`${weekday} ${hhmm(at)}`) ``, with the Catalan weekday of `other`.
  - Add the planned overdue chip, with the layout assertion from F1.
  - Run the bottom-edge part at 375 px too, including one point under the tab bar that must not create a block.
  - Reword `verification.md` until those tests exist.

## F5 — On touch, the ghost does not reliably stay above the finger and on screen
- **Severity:** P3 nit
- **Where:**
  - `app/composables/useDueDrag.ts:112-117`: `place()` adds the `touch` class with `classList.toggle`.
  - `app/pages/planning.vue:717`: the ghost's bound `:class`.
  - Vue's `runtime-dom.esm-bundler.js:372-383`: `el.className = value`.
  - `main.css:588`.
- **Evidence:** *read*.
  - **The class gets lost.**
    - Vue 3.5.45 rewrites the whole `className` whenever the bound class string changes.
    - That string changes each time `dueState.day` goes from null to a day or back, through `opacity-60`: whenever the finger enters or leaves the hours.
    - The rewrite drops `touch`, so the ghost falls back to `translate(14px, 14px)`, which puts it under the finger. It stays there until the next `pointermove` calls `place()`.
    - While the finger keeps moving, that lasts one frame. If the finger stops right after entering, for example aiming at the first slots under «Vencen», it lasts until the finger moves again.
  - **The ghost goes off screen.**
    - `translate(-50%, …)` centres a ghost up to 16rem wide on the finger. On a 375 px phone the hours start at x≈66.
    - With a long title (a 256 px ghost), a finger left of x≈106 cuts off the triangle and the start of the interval. With the e2e title (a 190 px ghost), only left of x≈73.
  - The phone shots drag with a mouse, and no test reads the ghost's position.
- **Why it matters:** judgement 01's fix («amb el dit, va a sobre del dit») fails at the moments it matters most: when the finger enters the hours, and on the left side of the column.
- **Fix:**
  - Keep `touch` in `state`, set it once in `begin()`, and bind it in the template: `:class="{ touch: dueState.touch, … }"`. Then `place()` only writes `left` and `top`. Vue never touches style properties that aren't bound.
  - On touch, clamp `left` to `[w/2 + 8, innerWidth − w/2 − 8]`.

## F6 — A chip removed mid-press still freezes every gesture
- **Severity:** P3 nit
- **Where:**
  - `app/pages/planning.vue:589`: every listener of the press is on the chip.
  - `useDueDrag.ts:171-173`: `onLost`.
- **Evidence:** *measured* in Chromium 158 with a static page: capture the pointer on an element, then remove the element mid-drag. The element then gets neither `lostpointercapture` nor `pointerup`; `lostpointercapture` fires on the document instead.
  - In `useDueDrag` that leaves the gesture (`g`) set:
    - The ghost freezes and the rAF loop keeps running. If the last point was in an armed band, the hours keep scrolling.
    - Every chip press is refused (`g` is set), and so is every grid gesture (`dueState.task` is set).
    - Esc clears the ghost and frees the grid, but chips stay refused, because `g` is still set.
  - Only a window blur, a change of week, person or view, or leaving the page recovers.
  - The trigger is rare: a refresh that takes the chip off the list mid-drag. It can come from:
    - the reconnect `refreshNuxtData()` (`useConnectivity.ts:42`);
    - the task being closed or re-dated elsewhere;
    - a new task sorting into the first three;
    - a load error replacing the calendar.
- **Why it matters:** this is exactly judgement 01's F12 case, and the verdict lists it as fixed. Recovering from it is not obvious.
- **Fix:** while a press is held, also listen on `document` for `pointerup`, `pointercancel` and `lostpointercapture` with the same `pointerId`, and call `end()`.

## F7 — `calendarReady` blocks on every refresh, not only on a change of person or week
- **Severity:** P3 nit
- **Where:** `app/pages/planning.vue:391`, `:393` and `:597` (`:disabled="!calendarReady"`).
- **Evidence:** *read*, plus a focus check in Chromium 158.
  - Every `refresh()` puts the three fetches back to `pending` (`nuxt/dist/app/composables/asyncData.js:370`). A refresh follows a move, a resize, a copy, a delete, a drop, a dialog save or a reconnect. So:
  - (a) Every «Planifica» icon fades to disabled for the round trip, after each change.
  - (b) A chip pressed in that window starts no drag; dragging it does nothing.
  - (c) A focused «Planifica» loses the focus: Chromium moves the focus to the body when a focused button is disabled.
    - After saving from the «Planifica» dialog, the focus comes back to the button, then `refreshNuxtData()` disables it.
    - `showCreated` restores the focus only if the new block is on the calendar shown.
    - If the person picked another week or another person in the dialog, the focus stays on the body.
- **Why it matters:** the spec's reason is «canviar de persona o setmana no planifica amb la llista d'abans», which needs only the person and week case. The rest is flicker, dead drags and a lost focus.
- **Fix:**
  - Block only while the loaded data belongs to another person or week than the one shown: keep the `who` and `weekStart` of the last finished load, and compare.
  - Use `aria-disabled` plus an early return in `planDue` instead of `disabled`, so the focus stays on the button.

## F8 — On a phone, the single toast can still cover the new block
- **Severity:** P3 nit
- **Where:** screens `mobile-dark-3-after-drop` and `mobile-light-3-after-drop`.
- **Evidence:** *observed*.
  - In the dark shot, the block dropped at 13:00 has the focus but sits under the 4-line toast (y≈690–795) for 4 s.
  - In both shots, the toast covers the tab bar.
  - Drops near the bottom of the visible hours land under it, and that is where auto-scroll leaves the finger.
- **Why it matters:** the new block is the result the person checks. Judgement 01 cut three toasts to one, and that one still hides it.
- **Fix:** on phones, show the toast for a new block at the top, as inside dialogs. Or scroll the new block above the toast when giving it the focus.

## F9 — The due draft is opaque and hides the block it will overlap
- **Severity:** P3 nit
- **Where:** `main.css:667` (the `.plan-draft` background); `planning.vue:669-672`. Screens: `desktop-dark-2-dragging`, `mobile-light-2-dragging`.
- **Evidence:** *observed*.
  - In desktop dark, the draft at 13:00 hides the «Incidències d.» 13:00–14:30 block completely.
  - On the phone, the draft hides the earlier «Revisar l'entrega» block at 11:00.
- **Why it matters:**
  - When you draw a new block, QuickBlock warns about overlaps before it saves.
  - Here the block is created the moment you let go (CONFIRMAT), so you only learn about the overlap afterwards, from the toast.
  - Then you have to move or delete the block.
- **Fix:** give the due draft a translucent fill, for example `color-mix(in oklab, var(--color-primary) 14%, transparent)`. Or add «· se solapa» to the ghost when `overlapping()` finds a block or busy time there.

## F10 — Nits
- **Severity:** P3 nit
- **Where / Evidence / Fix:**
  - **Style** (`useDueDrag.ts`):
    - Abbreviations `g`, `d`, `sc`, `gr`, `r`, `n` (CODE-STYLE: full words).
    - A nested ternary for `depth` (`:139`; CODE-STYLE: named steps).
    - Clever returns: `return void (state.day = null)` (`:106`) and `return moved > 8 ? end() : undefined` (`:125`).
    - `g!` after `mine(ev)` (`:120`, `:152`, `:172`, `:188`).
    - `interface` (`:6`, `:8`; CODE-STYLE: `type`).
    - `cols()` (`:47`) repeats the page's `gridCols()` (`planning.vue:247`), which `onMove` repeats a third time (`:144`).
    - Fix: full names, a named `edgeDepth(y, band)`, a type guard instead of `g!`, and pass `gridCols` in from the page.
  - **Shadowing:** `dropDue` declares `const range = clickRange(start)` (`planning.vue:401`), hiding the page's `range` from `useWeekRange`. Fix: call it `slot`.
  - **Comma:** `dueBlockOn` (`ca.json:926`) reads «planificada el dimecres, 16 de desembre a les 10:00». The spec and `dueDropped` have «…desembre, a les…». Fix: «planificada el {day}, a les {time}».
  - **Double refresh:** after a «Planifica» save the page refreshes twice. First the dialog's `refreshNuxtData()` (`PlanTaskDialog.vue:41`), then `showCreated` (`planning.vue:454` → `:367`). Fix: let `showCreated` skip its refresh on that path.
  - **Hold window:** during a touch hold, `dueState.task` is still null. So a second finger can start a block drag or a draw, and `begin()` (`useDueDrag.ts:64`) does not check `canStart()` again. Fix: `if (!opts.canStart()) return end()` in `begin()`.

---

## Judgement 01 fixes

| Upheld finding (verdict) | Status | Note |
|---|---|---|
| P1 The week chip loses its name and «Vençuda» | **Partly fixed, with a new break** | The name reads at 1280 (observed) and wider. At 1024–1100 it shows 4–5 letters (F2). «Vençuda» can no longer be cut, but it now spills out of the chip (F1). |
| P1 The drop zone and auto-scroll use the whole box | Fixed | `aim()` hit test and `visibleHours()`. The e2e covers the visible bottom on desktop only (F4). |
| P1 The previous person's chips stay active | Fixed | `calendarReady`; a change of week, person or view cancels the gesture; `planDue` discards stale answers. The gate is broader than needed (F7). |
| P1 «Planifica» from another week ignores that day | Fixed | `takenOn` reads that day's blocks and busy time from the API. |
| P2 Up to three toasts; dialog buttons covered | Fixed | One toast, at the top inside dialogs (observed). Side effects: the task sheet (F3), and on a phone it can still cover the new block (F8). |
| P2 The ghost hides the exact time | Fixed, with two touch defects | The interval is in the ghost (observed). On touch, Vue drops the class at each crossing, and the ghost can leave the screen (F5). |
| P2 Auto-scroll too fast; its zone covers 09:00 | Fixed | 40 px band, 250 ms delay, 120–720 px/s by time, armed only once inside. |
| P2 The hour is stale after scrolling without moving | Fixed | `aim` runs on scroll and on release. |
| P2 A second finger takes over | Fixed | `pointerId` on every event, both directions. Small gap during the touch hold (F10). |
| P2 Lost capture, Esc or leaving the window leave the gesture stuck | Mostly fixed | Esc, `pointercancel`, `lostpointercapture`, blur and a view change all end it. A chip removed mid-press still freezes everything (F6). |
| P2 A slow answer jumps back to an earlier day | Fixed | `showCreated` compares the week, the person and the day. |
| P2 The suggested hour; the 23:50 test | Fixed | `freeHour` runs on `firstFree`; tests updated. |
| P2 Clock-change night says the wrong hour | Fixed | The toast reads `res.startsAt`. |
| P2 The chip's `title` doesn't explain the time | Fixed | Now says «planificada a les…» (comma nit, F10). |
| P2 «un altre teu» for a colleague's block | Fixed | `createdOverlap`. |
| P2 No focus on the new block after «Planifica» | Fixed | `saved` + `showCreated`, with an e2e. The focus is lost when the block is not on the calendar shown (F7). |
| P2 False-positive tests | Fixed for the ones listed | The swipe really scrolls, the due date is re-read, the bottom-edge scroll is real. One new false positive on the day mark (F4). |
| P3 bundle (lower-case day, «Moure un bloc», neutral ghost for late tasks, hint without the hold, second save, comments, extra parameter, `catch` without a log) | Fixed | All checked in the code. |

## Scores

| Set | Score | Per shot (rest · dragging · after drop · dialog) | Gap to 9 |
|---|---|---|---|
| Desktop light | **8/10** | 8 · 8 · 8.5 · 8.5 | Not in these shots, but at this width a planned overdue chip spills over its «Planifica» (F1). From the shots: show the block under the draft before letting go (F9). |
| Desktop dark | **8/10** | 8 · 8 · 8.5 · 8.5 | Same. The dark palette holds: the grey dashed draft, the pink overdue chip and the brown toast all read well. |
| Phone light | **8/10** | 8.5 · 8 · 7 · 8.5 | The toast covers the tab bar and the block under it (F8). The touch ghost isn't shown (the shots drag with a mouse); F5 would show there. |
| Phone dark | **7.5/10** | 8.5 · 8 · 6.5 · 8.5 | The new, focused 13:00 block sits under the toast (F8). |

What already earns its points:
- The chips read at 1280: «Revisar / l'entrega», «Enviar / l'acta… / Vençuda». The 24 px «Planifica» is tidy.
- The ghost carries «▲ 11:00–12:00 Revisar l'entrega», with the brand's ink border and hard shadow.
- The time mark is bold and reads as a time.
- One toast says what, when and what it overlaps.
- The dialog opens filled with the right free hour, and the toast sits at its top.

Not counted: the dialog's date and time fields show `12/15/2026` and `03:00 PM` because the test browser runs in en-US.
