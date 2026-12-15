# Opus — round 2, cross-examination (code, UI, UX)

**Verdict:** two P1s survive the debate:
- **Week chips lose the task name.** All three judges flagged this.
- **The drop zone and auto-scroll use the scroller's whole box, not the part on screen.** Astra and I measured the same geometry.

How the other P1s fare:
- **Grok's P1** (toasts over the dialog's buttons) is real but lasts 4 s: P2.
- **None of Astra's six P1s holds at P1** once checked against the code:
  - two are real P2s: the wheel does not move the draft, and «Planifica» from a past week ignores today;
  - two are real but narrow P3s: stale chips after a person switch, and a second finger;
  - one is real but about the spec's wording, not a lost focus (P3);
  - one is right on a point I had wrong: the draft not following the wheel (A6, P2).

On my own report: I withdraw one sub-claim (the overdue state is also bold, not shown only by colour) and downgrade two of my P2s.

**Read this before checking anything: the shared checkout is moving.**
- `git status` shows uncommitted edits in nine files. They look like fixes in progress by another agent: `planning.vue`, `planning-grid.ts`, `ToastStack.vue`, `PlanTaskDialog.vue`, `main.css`, `ca.json`, both test files and `usePalette.ts`.
- Example: the working-tree `tests/planning-grid.test.ts` already calls `plannedMark(…, now)` and expects `freeHour([], 540, 1430) === 540`. At the commit, line 84 expects `1380`.
- Every line cited below comes from the reviewed commit `d798c21`, read with `git show d798c21:<path>`. Read the working tree and you will see different code.
- I changed nothing except this file.

---

## Grok's findings

### G1 — Drop toasts cover «Planifica»'s buttons on a phone (Grok P1) → **Refine**: real, P2; the fix belongs elsewhere
- **Verified:**
  - In `mobile-light-4`, three toasts cover «Cancel·la / Planifica».
  - In `mobile-dark-4`, two toasts leave both buttons visible.
  - `ToastStack.vue:26,36` moves the region into the top `dialog:modal`, still as `toast toast-end` (fixed, at the bottom).
- **Why P2, not P1:**
  - It lasts 4 s (`useToasts.ts:27`).
  - Tab and Enter still reach both buttons: they are covered, not removed.
  - The trigger is opening a dialog within 4 s of a drop that raised both warnings.
  - The common case is the same toasts right after the drop (`mobile-*-3`). That is why it matters at all.
- **«One toast only shortens the stack» is half right:**
  - On this screen, one toast does clear the buttons; the dark shot with two already does.
  - The anchor problem is older than this PR and app-wide. `PlanTaskDialog.vue:38-40` already raises a success toast plus two warnings, so any dialog opened within 4 s is covered the same way.
  - So one toast per drop belongs in this PR. Where ToastStack sits inside a modal is a separate, app-wide fix (and is already being edited in the working tree).

### G2 — The ghost covers the hour the draft shows (Grok P2) → **Refine**: real, P2; the fix is not enough
- **Verified** in all four `-2-dragging` shots (same as my F3 and Astra F11).
- **Lifting the ghost 8 px above the pointer does not always clear the label.** The label sits at the top of the 15-min slot, 0–15 px above the pointer. For a pointer low in its slot, the ghost's lower edge still crosses it.
  - Fix: show the landing time in the ghost (`11:15 · Revisar l'entrega` while over a column), and lift it above the finger on touch.
- **The cursor:**
  - Agreed that `cursor: grabbing` on the ghost never applies (`main.css:574`, `pointer-events: none`).
  - A rule on `body` alone may not show either. During pointer capture the browser may take the cursor from the capture target, the chip, which has `cursor: grab` (`main.css:570`).
  - Put `grabbing` on `.plan-due-lifted` (the capture target), and on `<html>` during the drag as a fallback. Not verified in a browser.

### G3 — On the week grid the chip stops naming the task (Grok P2) → **Agree**; I keep **P1**
- **Evidence:** the same as my F1 and Astra F13. `desktop-*-3` reads «▲ Re… 11:00»; Monday reads «▲ Vençud…».
- **Why P1:**
  - The drop creates the block directly (CONFIRMAT, no dialog).
  - A chip you cannot identify is one you can pick by mistake, and the mistake creates a real block at once.
  - With two or three chips a day reading «Re…» and «In…», hovering is the only way to tell them apart.
  - The fix is a few lines of CSS.
- **Grok's layout** (title on one line, time and button on the next, for every chip) works but makes every row taller. A container query that wraps only the time mark, only in narrow lists, is smaller.

### G4 — The tooltip never says when the task is planned (Grok P2) → **Agree**, P2
Same as my F7. The spec puts the sentence in the `title` («El `title` i el text per a lectors de pantalla diuen…»), but `planning.vue:649` has only the title and project.

### G5 — «Planifica» falls back to a busy or already-started hour (Grok P2) → **Refine**: right facts, wrong fix for today; P3
- **Verified:**
  - `freeHour` (`planning-grid.ts:108-112`) returns `from` when nothing fits.
  - The committed test freezes the late-night case: `freeHour([], 540, 1430) === 1380` (`tests/planning-grid.test.ts:84`). At 23:50 it proposes 23:00.
- **The proposed fix is wrong for today.** «Return 540, which is free» means proposing 09:00 when it is 10:00: free, but an hour in the past.
  - Read literally for today, the spec's «si no hi cap, l'inici de jornada» produces a block in the past.
  - The honest fallback for today is the next quarter. It overlaps, and the overlap toast says so after saving.
  - Drop the clamp that pulls the proposal back to 23:00, into the past.
  - Fix the spec's line for today, rather than steering the code into the past. (The working tree currently follows Grok's fix; I would not.)
- **Why P3:**
  - It needs the whole rest of the day busy until midnight; an all-day busy event is the likely case.
  - The dialog shows the time before saving.
  - Saving warns.

### G6 — «Planifica» on another week treats today as empty (Grok P2) → **Agree**, P2
- **Verified:** at `planning.vue:512-513`, `days.indexOf(today)` is `-1`, so `taken = []`.
- I had it as a P3 nit and now raise it to P2:
  - Opening last week to plan what is still open is a natural use, and every chip there is overdue.
  - From last week, the person cannot see today's calendar to check the proposal.
- Same as Astra F4.

### G7 — The other-day sentence is two sentences (Grok P3) → **Refine**: the proposed copy is wrong; P3
- `formatLongDay` capitalizes the weekday (`app/utils/format.ts:27`: «Dilluns, 16 de novembre»). That is why the string breaks with a period.
- Grok's «Planificada {day} a les {time}» would read «Planificada Dimecres, 16 de desembre a les 10:00»: a capital mid-sentence and an unmatched comma.
- A screen reader handles the current text fine. If it changes, use a lowercase date (no `cap`): «Planificada el dimecres 16 a les 10:00».

### G8 — The dialog says you are moving a block (Grok P3) → **Agree**, P3, older than this PR
- `PlanTaskDialog.vue:67` shows `planning.dueUnchanged` («Moure un bloc no canvia…», `ca.json:938`) for every entry point, and did before this PR. This PR makes it reachable from Planning.
- Related: `planning.overlap` («…amb un altre teu. No s'ha mogut res.», `ca.json:933`) is wrong after a create, and wrong when planning for someone else.
- Fix: one create-specific string for each.

### G9 — A second drop while the first request runs creates another hour (Grok P3) → **Agree**, P3
- **Verified:**
  - `onDueUp` clears the drag before `await dropDue` (`planning.vue:461, 466`).
  - Nothing marks a drop as in flight, and nothing is on screen between the release and the refreshed block.
- On a slow phone the drop looks ignored, and a retry makes a second real block. It shows up afterwards with «!» and a toast, so it can be undone.
- Fix: a `dropping` flag that refuses new presses on due chips, and keep the draft on screen until the answer.

### Gap in Grok's report
Nothing on auto-scroll, which the spec requires («Prop de la vora … s'hi desplaça sola»). From the page's default position it can never scroll down, on either device (my F2, Astra F1, same numbers).

---

## Astra's findings

### A1 — The tab bar accepts a block; the scroll edge is off screen (Astra P1) → **Agree**, P1
- Astra's independent numbers match mine:
  - Phone: the hours run from y≈409 to y≈981, the tab bar starts at 748, and the scroll-down zone at ≈933.
  - Desktop: in a 900 px window, the scroll-down zone starts at ≈1000, below the screen.
- `aimDue` (`planning.vue:427`) tests only the scroller's box.
- Astra adds that the hit test must accept points over blocks inside the grid. That is right, and it comes free with `scroller.contains(elementFromPoint(x, y))`.

### A2 — A second finger can commit the first finger's drag (Astra P1) → **Agree** on how it happens; P3
- **Verified:** `onDueMove` and `onDueUp` (`planning.vue:434, 459`) never compare `ev.pointerId` with `d.pointerId`. `TodayTimeline.vue:124, 137` does.
- **What a second finger (B) can do during finger A's drag:**
  - A tap by B on another chip runs that chip's `@pointerup="onDueUp"`, which drops A's task wherever A's draft is.
  - B's moves on that chip (touch captures implicitly) re-aim A's drag onto the «Vencen» row, which ends it with nothing made.
  - `onDown` and `onDayDown` (`:118, :249`) let B start a block drag or a drawing. The spec forbids this: «Mentre s'arrossega no es pot moure ni dibuixar cap altre bloc».
- **Why P3:**
  - It needs two touches at once. With one pointer, capture already isolates the gesture.
  - The worst result is a block exactly where the draft shows, the spot the person was aiming at.
  - The guards are three lines, so fix it together with the lost-capture fix (merged item 10).

### A3 — After switching person, the old chips stay active (Astra P1) → **Agree** on how it happens; P3
- **Verified:**
  - The `useFetch` key includes the query (`node_modules/nuxt/dist/app/composables/fetch.js:77-80`).
  - Nuxt 4.6.4 seeds the new key with the old key's data while it loads (`asyncData.js:169`).
  - `watch([weekStart, who], cancelDue)` (`planning.vue:484`) ends a running drag, but not one started on the stale list.
  - The server accepts a block of A's task for B when B may see that task (`server/services/planning.ts:61-74`).
- **Why P3:**
  - The window is the reload time, usually under half a second.
  - The result is a permitted, visible block that can be deleted.
  - Drawing a block already has the same stale window.
- **What the debate adds:** if the fresh list arrives mid-drag and removes the chip, the pointer capture is lost and the drag gets stuck (A7, my F12). Fix both together: ignore drags of due chips and «Planifica» while the due, blocks or busy request is still loading after a switch.

### A4 — «Planifica» from a past week ignores today's calendar (Astra P1) → **Agree**, P2
Same as G6. Not P1: the proposed time is visible before saving, and saving warns of the overlap.

### A5 — Saving with the keyboard does not focus the new block (Astra P1) → **Refute** the P1: the focus is not lost. P3, a spec clarification
- **Where the focus goes:** `PlanTaskDialog.vue:41` closes the modal. Under the HTML close steps for a modal dialog, focus returns to the element focused before `showModal()`: the «Planifica» button. That button survives the refresh (keyed `<li>`, `planning.vue:647`). Not checked in a browser.
- **What the spec asks:**
  - For the dialog path, the spec says «"Desa" crea el bloc, com sempre» (user story 4).
  - It puts the focus rule under the drop's «Desar» section.
  - Only R8's generic sentence supports the claim.
- **Why the current behaviour is better:**
  - Returning focus to the button that opened the dialog is the standard pattern.
  - A keyboard user planning several tasks in a row finds the next «Planifica» one Tab away, instead of behind the whole grid.
  - The success toast is in a live region, so screen readers announce the result.
- **Fix:** no code. State in the spec that a drop focuses the new block, and the dialog returns focus to «Planifica».

### A6 — The draft can stay on the previous slot (Astra P1) → **Agree**, P2
- **Verified:**
  - `aimDue` runs only from `onDueMove`, and from `edgeScroll` when it scrolls (`planning.vue:445, 455`).
  - There is no `scroll` listener.
  - `onDueUp()` takes no event (`:459`).
  - So a wheel scroll moves the grid under a still pointer. Unless the browser sends a move event, the draft keeps its old slot, and the release creates the block there.
- **Why P2, not P3:** on desktop, auto-scroll never goes down from the default page position (A1). During a drag, the wheel is the only way to reach the afternoon.
- **Why not P1:** the draft moves with the grid, so before the release it is visibly away from the pointer.
- **Fix:** during the drag, listen to the scroller's `scroll` and call `aimDue`. `onDueUp(ev)` re-aims from `ev.clientX/Y` before creating.
- My round-one F2 named this fix and pointed to «a P3 below» that I never wrote. This is that finding.

### A7 — Losing the source chip can block scrolling (Astra P2) → **Agree**, P3; it extends my F12
- **Verified:** there is no `@lostpointercapture`. When a chip leaves the page mid-drag, `dueDrag` stays active:
  - the ghost stays on screen;
  - the window `touchmove` listener (`planning.vue:403, 480-482`) blocks touch scrolling on the whole page;
  - `onDueDown` refuses every new press;
  - `edgeScroll` stops its loop when the scroller is gone, without ending the drag (`:450`).
- **New and right:** `@pointercancel="cancelDue"` (`:650`) never clears `dueClickBlocked`.
  - After Esc followed by a cancel, the `<li>` capture handler (`:647, 468-472`) swallows clicks in every chip row.
  - That includes Enter or Space on «Planifica».
  - It lasts until a pointer is released on a chip.
- **Smallest fix:**
  - Add `@lostpointercapture="cancelDue"`.
  - In `edgeScroll`, call `cancelDue()` instead of `return` when the scroller is gone.
  - Move the click guard from the `<li>` to the link, and let keyboard clicks through: `if (!dueClickBlocked || ev.detail === 0) return`, the page's own convention (`planning.vue:169, 709`).
- **Still P3:** the triggers are rare (a refresh that removes the chip mid-drag, or Esc followed by a cancel). A3 makes the first one somewhat likelier.

### A8 — A slow response undoes a day change (Astra P2) → **Agree**, P3
- **Verified:** after `await refresh()`, `showCreated` always calls `focusOn(date)` and focuses the block (`planning.vue:365-370`).
- On a phone the drop always lands on the day shown. The view only jumps back if the person picks another day during the reload, and then focus is taken too.
- The pattern predates this PR (`onQuickSaved`).
- Fix: note `focusDay`, `who` and `weekStart` before the await; skip `focusOn` and the focus if any of them changed.

### A9 — The proposed hour can be invalid, or overlap when nothing fits (Astra P2) → **Refine**: (a) agreed, (b) as G5; P3
- **(a) A workday start off the quarter. Verified:**
  - A start of 09:10 is reachable: the settings inputs have no `step` (`settings.vue:247, 419`), and the regex allows any minute.
  - `freeHour([], 550, null)` returns 09:10.
  - The dialog's time field has `step="900"` (`PlanTaskDialog.vue:63`). `v-submit` listens to `submit`, which only fires after the browser's form validation (`app/plugins/forms.ts`), so the browser refuses to submit.
  - Rare, but the button then proposes a value its own form rejects.
  - Fix: round the workday start up to the next quarter.
- **(b)** Same as G5, with the same refinement: no fallback into the past for today.

### A10 — Spring-forward night: books 03:30, announces 02:30 (Astra P2) → **Refine**: the fact holds; P3 with a smaller fix
- **Verified by running the committed `fromZoned`** for 2026-03-29 in Europe/Andorra. The 02:30 slot gives `01:30Z`, which is 03:30 local. The toast prints `hhmm(range.start)`, so it says 02:30 (`planning.vue:492`).
- It happens one night a year, on the 02:00–03:00 slots only.
- Fix: build the toast's time from `toZoned(startsAt, tz)`. Rejecting impossible slots belongs to every create path at once, not to this PR.

### A11 — The ghost hides the exact time (Astra P2) → **Agree**, P2
Same as G2 and my F3.

### A12 — Toasts cover the block and the next dialog's buttons (Astra P2) → **Agree**, P2; one fix refuted
- Same as G1 and my F5.
- Astra's extra evidence matters: in `mobile-dark-3`, the new 13:00 block, which has the focus, sits entirely under the two toasts.
- **Refuted:** «Retirar l'avís de l'operació anterior en obrir el diàleg següent». That would hide warnings R2 requires before anyone reads them. Combine them into one toast instead.

### A13 — Chips lose the name in narrow columns (Astra P2) → **Agree**; P1 (see G3)
Astra's 96 px columns at the 720 px minimum width match my calculation.

### A14 — On a phone, how to start the drag is hard to discover (Astra P3) → **Agree**, P3
- `dueDragHint` (`ca.json:922`) never says to hold a chip with a finger.
- `touchHint` (`ca.json:962`) only talks about blocks.
- On a phone the help sits at the bottom of the page (`max-md:order-last`, `planning.vue:581`).
- Fix: add «amb el dit, mantén-la premuda i arrossega-la» to `dueDragHint`.

### A15 — Two create paths give different warnings; the new `catch` does not log (Astra P2) → **Agree**, P3
- **Duplicated create path:** same as my F11. The different wording for another person is G8's `planning.overlap` («…un altre teu…»), already in `PlanTaskDialog` before this PR.
- **Logging:** the rule does say every `catch` logs (`.agent/rules/js-ts-error-handling.mdc:12-14`). But at the commit, the UI layer has 297 `catch` blocks and only 30 `console.error` calls, and this page logs in none of them. The new `catch` follows the page's pattern: a gap across the codebase, for its own ticket, not a regression of this PR.

### A16 — The tests pass without scrolling or a free hour (Astra P2) → **Agree**, P2
Verified in the committed e2e:
- After the swipe, the test only checks that no ghost remains once the finger lifts, and the end of any gesture removes it.
- The «Planifica» test accepts any quarter, then types over it.
- The drop lands on the chip's own due day, and the time mark is checked only for its format.

Merged with my F9.

---

## My round-one findings after the debate

- **F1, chips:** P1 kept.
  - **Withdrawn:** «the overdue state is shown only by colour». `.plan-due.late` is also bold (`main.css:575`).
  - The word «Vençuda» is still lost, so it should still move out of the truncating span.
- **F2, drop zone and auto-scroll:** P1 kept. Astra measured the same; Grok did not cover it.
- **F3, ghost:** P2 kept; all three judges agree.
- **F4, auto-scroll speed:** P2 kept; only I raised it.
  - How it happens: drag below 09:18, which arms auto-scroll, then come back up to 09:00 or 09:15.
  - The hours then run to 00:00 in under a second at 60 Hz (10 px a frame with `PX = 1`), faster at 120 Hz.
  - Coming back down needs the unreachable bottom zone (F2) or the wheel, which the draft does not follow (A6).
- **F5, toasts:** P2 kept.
- **F6, the other person is not named:** **down to P3.**
  - The «Vencen» row already lists the shown person's tasks (`assigneeId: who`, `planning.vue:25`), and the person picker is in the header. The context is on screen.
  - Naming them in the toast is still cheap.
- **F7, tooltip:** P2 kept.
- **F8, the mark counts past blocks:** **down to P3.** The spec's INICIAL rule is «the first block of the week», and the code does exactly that. Mine is a proposal to change the spec, for the owner, not a bug.
- **F9, tests:** P2 kept, together with A16.
- **F10, F11:** P3 kept.
  - F11's numbers: `planning.vue` was 625 lines on `main` and is 779 here; CODE-STYLE says to stop at 500 (line 27).
- **F12, lost pointer capture:** P3, extended by A7 and made likelier by A3.
- **F13, nits:** the past-week item goes up to P2 (G6, A4); the overlap-wording item joins G8.

---

## Merged list: the findings I consider real

### P1 — must fix

1. **Week chips lose the task name and the «Vençuda» word** (Opus F1, Grok F3, Astra F13)
   - Make each day's list a container. Below ~10rem, let `.plan-due` wrap and give `.plan-due-at` its own line (`flex-basis: 100%`).
   - Put «Vençuda» in its own `flex: none` element, outside the truncating span.
   - Check with screenshots at 1024 and 1280 px.
2. **Drops and auto-scroll use the scroller's whole box, not the visible part** (Opus F2, Astra F1)
   - Decide «over the hours» with `scroller.contains(document.elementFromPoint(x, y))`.
   - Take the bottom edge as `min(scroller bottom, innerHeight − fixed bar height)`, read at drag start.
   - Add an e2e that drags to the visible bottom without pre-scrolling and checks that `scrollTop` grows.

### P2 — should fix

3. **The ghost hides the landing time** (Opus F3, Grok F2, Astra F11)
   - Show `HH:MM · title` in the ghost while it is over a column.
   - On touch, move the ghost above the finger.
4. **One drop raises up to three toasts** (Opus F5, Grok F1, Astra F12)
   - Raise one toast per drop with the notes joined, as a warning when a note applies.
   - Where ToastStack sits inside a modal is a separate, app-wide fix.
5. **Auto-scroll up is too fast, depends on the frame rate, and its zone covers 09:00–09:15** (Opus F4)
   - Compute the speed from the rAF timestamp, ramped by depth into the zone (≈50–300 px/s).
   - Wait ~250 ms before starting.
   - Use a 24–32 px zone.
6. **The draft does not follow a wheel scroll, and the release ignores its own position** (Astra F6)
   - During the drag, a `scroll` listener on the scroller calls `aimDue`.
   - `onDueUp(ev)` re-aims from the release point before creating the block.
7. **«Planifica» from another week ignores today's blocks and busy time** (Grok F6, Astra F4, Opus F13)
   - When the date is not in `days`, fetch that day's blocks and busy time first, with the two existing GETs (`from`, `to`, `userId`), then call `freeHour`.
8. **The chip's `title` lacks the planned sentence** (Opus F7, Grok F4, Astra F13)
   - `[x.title, x.projectName, dueMarks.get(x.id)?.long].filter(Boolean).join(' · ')`.
9. **The risky paths have no tests** (Opus F9, Astra F16)
   - e2e for:
     - auto-scroll from the default page position;
     - a drop on another day, re-reading `dueDate` through the API and checking the mark reads `dc. HH:MM`;
     - the swipe, checking that `scrollY` changed;
     - «Planifica» on a known calendar, checking the exact hour.
   - Run the touch flow once on an iPhone or in WebKit, and record it in `docs/verification.md`.

### P3 — nits and hardening

10. **The drag and the click guard can get stuck** (Opus F12, Astra F7)
    - Add `@lostpointercapture="cancelDue"`.
    - End the drag when the scroller is gone.
    - Guard clicks on the link only, and let keyboard clicks (`detail === 0`) through.
11. **Stale chips after a person or week switch** (Astra F3)
    - Refuse presses on due chips and «Planifica» while the due, blocks or busy request is still loading after a switch.
12. **A second pointer can drive the drag** (Astra F2)
    - Compare `pointerId` on move, release and cancel.
    - `onDown` and `onDayDown` return while `dueDrag` is set.
13. **`freeHour` edge cases** (Grok F5, Astra F9)
    - Round the workday start up to the next quarter.
    - Today, with nothing free, propose the next quarter. No clamp back into the past; fix test line 84.
    - Update the spec's line, and correct the docstring's «the dialog warns».
14. **A second drop while the first request runs** (Grok F9)
    - Add a `dropping` flag, and keep the draft until the answer.
15. **The reload snaps the day back and takes the focus** (Astra F8)
    - Skip `focusOn` and the focus if the day, person or week changed during the await.
16. **Wrong toast time on the spring-forward night** (Astra F10)
    - Build the toast's time from `toZoned(startsAt, tz)`.
17. **Copy** (Grok F7, F8; Astra F14, F15; Opus F13)
    - In the create dialog, use create-specific strings instead of `dueUnchanged` and `overlap`.
    - Tell touch users to hold a chip («mantén premuda»).
    - Remove «El venciment no canvia.» from `dueDragHint`: the help already says it once.
    - Rewrite the day sentence only with a lowercase date.
18. **The toast does not name another person** (Opus F6)
    - Add a `dueDroppedFor` string that uses `shownName`.
19. **The mark counts past blocks; one-column views can drop an overdue chip only in the past** (Opus F8)
    - The owner decides on the INICIAL rule.
20. **Structure** (Opus F11, Astra F15)
    - One create helper for `save()` and `dropDue`.
    - One free-slot rule, or docs that name `freeHour`.
    - Extract `useDueDrag` from the page.
    - Remove `columnAt`'s unused `days` parameter.
21. **Every pointer move re-renders the whole page** (Opus F10)
    - Keep the ghost's position out of the page's reactive render.
22. **Small things** (Opus F13, Grok F2, Astra F5)
    - Give the overdue ghost its chip's style.
    - Put `cursor: grabbing` where it can apply.
    - The spec names a clock icon but the code uses `plan`; align them.
    - State in the spec that the dialog returns focus to «Planifica».

---

## Final scores

| Set | Score | Change from round 1 | Gap to 9 |
|---|---|---|---|
| Desktop light | **6.5/10** | none | Items 1, 3 and 8. Item 6 is how the afternoon is reached. |
| Desktop dark | **6.5/10** | none | Same as light; the dark palette holds (opaque draft, legible overdue pink). |
| Phone light | **6/10** | none | Item 4: three toasts hide the new block, the tab bar and the dialog's buttons. Then items 2 and 3. |
| Phone dark | **6.5/10** | none | Items 2 and 3. Item 4 still hides the focused 13:00 block, even with only two toasts. |

Why I differ from the others:
- **Grok's 7/10 on phones** counts the resting chip, but not the afternoon that cannot be reached (item 2), nor what `mobile-light-3` and `-4` show.
- **Astra's 7/10 on desktop** gives too little weight to the planned chip «▲ Re… 11:00». It is the resting state after every desktop drop.
