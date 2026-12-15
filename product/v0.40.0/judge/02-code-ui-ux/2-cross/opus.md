# Opus — judgement 02, round two (cross-examination)

**Bottom line: one P1 and five P2s.**
- **The P1:** an overdue chip, once planned, spills «Vençuda» and its time out of the chip (my F1). Astra derived the same geometry on its own (its F10) and rated it P2.
- **Astra's two P1s:** both races are real but narrow, and one is older than this branch. I rate both P3.
- **Raised:**
  - The phone toast that covers the new block goes to P2: all three of us found it.
  - The focus lost after «Planifica» (part of my F7) goes to P2: Astra's F5 shows it happens on the default path from a past week.
- **Refuted:** Grok's 14 px icon, and two sub-claims of Astra's.

**How I checked** (HEAD `c1fbd93`, read only, nothing written to the repo but this file):
- I re-read every claim in the code; file:line below.
- Two scratch runs with bun:
  - `fromZoned('2026-03-29', 02:30, 'Europe/Andorra')` gives `01:30Z`, which reads back as 03:30;
  - `freeHour([], 23:50, null)` gives «24:00».
- I grepped the app's icon sizes in `btn-xs` buttons, Nuxt 4.6.4's `asyncData.js` (SSR) and DaisyUI's `.toast` rules.
- Evidence is marked *read*, *ran*, *measured* (my round-one checks) or *observed* (shots).

---

## Grok's findings

### G-F1 — On a phone, the toast covers the new block and the tab bar (Grok P2) → **Agree, P2**
- This is also my F8 and Astra's F12.
- *Observed:* in `mobile-dark-3-after-drop`, only the top ~15 px of the 13:00 block (just dropped, and focused) shows above the toast. In both phone shots the toast sits on the tab bar.
- *Read:*
  - The stack is `toast toast-end z-50` (`ToastStack.vue:37`). DaisyUI's `.toast` is `bottom: 1rem`, with no `pointer-events: none`.
  - The tab bar is `fixed bottom-0 z-40` below `lg` (`default.vue:235`). So the toast is above the bar and catches its taps.
  - A tap on the toast also fires `mouseenter` on touch, and `hold()` keeps the toast until the next tap elsewhere (`ToastStack.vue:41`). *Read*, not tried on a device.
- **I raise my F8 from P3 to P2.** The new block is what the person wants to check after a drop. And the drop tends to land under the toast: the hours scroll by themselves only while the finger sits in the bottom band of the visible hours, which is where the toast appears.
- **Refine the fix.**
  - Lifting the stack above the bar (Grok) frees the bar, but still covers the ~110 px above it, where those drops land.
  - `scroll-margin-bottom` on the block does nothing here. `focus()` only scrolls when the block is outside the scroller's box, and that box runs on under the tab bar (`planning.vue:602`, see A-F4). So a block under the toast counts as visible.
  - Smallest fix: below `lg`, when no dialog is open, put the stack at the top, as dialogs already do:

    ```vue
    :class="host ? { 'toast-top': host.classList.contains('modal') } : 'max-lg:toast-top'"
    ```

    The `host` part is my F3. This moves every page toast on phones, so the verdict should say so. The phone's top bar (timer, search, bell) is not the next step after a drop; the tab bar and the new block are.

### G-F2 — The ghost lies on the draft (Grok P2) → **Refine, P3**
- *Observed* (`desktop-light-2-dragging`, `desktop-dark-2-dragging`): the ghost covers the right half of the draft's second and third lines. The draft's top edge, its left edge and «11:00–12:00 ·» stay visible.
- What it covers is the title, and the ghost repeats the title with the interval. Judgement 01's fix for «la còpia tapa l'hora exacta» was the interval in the ghost, and it holds. The 14 px offset is what the spec asks: «amb el ratolí va al costat del punter».
- Grok's `translate(16px, calc(-100% - 8px))` moves the overlap to the 15–30 min above the slot, where an earlier block ends. That is not better.
- The shots show a worse problem than the ghost: the *draft* is opaque and hides the block it will overlap. In desktop dark it hides the whole 13:00 «Incidències d.» block (my F9). Fix the draft (a translucent fill) and leave the ghost.

### G-F3 — The dialog announces the typed time, not the saved one (Grok P2) → **Agree on the fact, P3**
- *Ran:* 02:30 typed on 2026-03-29 saves `01:30Z`, which is 03:30. The toast prints `planned.time` (`PlanTaskDialog.vue:33`, `:39`), so it says 02:30.
- P3, not P2:
  - It happens one night a year, and only for a time typed by hand.
  - `freeHour` never proposes that hour unless the workday starts at 02:00.
- But the spec promises it: «Un sol avís… també al diàleg… L'hora que diu és la que ha desat el servidor». Fixing it is cheaper than rewording the spec. Merged with A-F7.

### G-F4 — A second finger can open a grid gesture during the hold (Grok P2) → **Agree on the fact, P3**
- This is also my F10 «hold window» and Astra's F8.
- *Read:*
  - During the 350 ms hold, `g` is set (`useDueDrag.ts:52`), but `dueState.task` is still null.
  - The grid only checks `dueState.task` (`planning.vue:119`, `:250`).
  - `begin()` does not check `canStart()` again (`useDueDrag.ts:64-71`).
- P3:
  - What judgement 01 upheld, a second finger ending or redirecting the first gesture, is fixed: every handler checks `pointerId` (`useDueDrag.ts:48`).
  - What is left needs two touches less than 350 ms apart.
  - Both results are visible: a block, and a draft or a moved block.
- Fix (either line closes it): expose `pressed: () => g !== null` and refuse in `onDown` and `onDayDown` while it is true. Or, in `begin()`: `if (!opts.canStart()) return end()`.

### G-F5 — The «Planifica» icon is 14 px (Grok P3) → **Refute**
- Of the app's other 13 icons inside `btn-xs` buttons, 12 are 14 px (grep over `app/`). This is the convention.
- The spec's «24 × 24 px» is the target. Behaviour 11 says «"Planifica" té 24 px», and the e2e asserts it (`planning-create.spec.ts:340`).
- `muted` is 76 % ink, documented as 4.5:1 on paper and stone (`main.css:234`). That is above the 3:1 minimum for icons and other non-text controls.
- The help text names the button: «o fes servir el botó "Planifica" del costat» (`dueDragHint`).
- No change.

---

## Astra's findings

### A-F1 — «Planifica» can plan a colleague's block for me (Astra P1) → **Refine: real, older than this branch, P3**
- *Read:*
  - The swap is at `PlanTaskDialog.vue:24`: an explicit `userId` survives only if the dialog's own `users` list holds it.
  - With an empty list, the person selector also hides (`:54`).
  - The dialog's toast doesn't name the person (`plannedAt`, `ca.json:943`).
- **Not new:**
  - This branch doesn't touch line 24. The diff changes `:8-9`, `:35`, `:39-42` and `:67`.
  - `main`'s `onQuickMore` already sends `who` through it (`planning.vue:384`), and `PlanButton` sends the assignee.
- **Narrow trigger:**
  - SSR is on (`nuxt.config.ts:23`), and Nuxt waits for lazy fetches on the server too (`asyncData.js:114-116`). So the dialog's list arrives with the page.
  - It is empty only when that request failed while the page's identical `/api/v1/users` request succeeded.
- P3: it is rare, but silent when it happens.
- Smallest fix that keeps what the dialog means for its other callers: when `v.userId` is given and the list is empty, refresh the list before choosing. And name the person in the toast (A-F7).

### A-F2 — A stale «Planifica» answer replaces the task and wipes the note (Astra P1) → **Refine: real, P3**
- *Read:*
  - `planDue` only checks that the person and the week are unchanged (`planning.vue:445-448`).
  - `plan()` replaces `target` (`usePalette.ts:24`).
  - The dialog's watcher then resets the form, note included (`PlanTaskDialog.vue:21-24`).
- **Narrow trigger:**
  - `takenOn` asks the server only for a day outside the week shown (`planning.vue:432-439`). For «Planifica», that means an overdue task seen from a past week: its date becomes today (`:444`).
  - Inside the week shown there is no request, so no race.
  - Once the dialog is open, the page is inert. So both presses must come before the first answer, and the first press's answer must arrive last, after the person has started typing.
- P3. Fix: a counter.
  - `const ask = ++planAsk` before the `await`, and `if (ask !== planAsk) return` after it.
  - Also bump it in `onBeforeUnmount`, so a late answer never opens the dialog on another page.

### A-F3 — A slow drop answer: wrong name, a jump back, a stale draft (Astra P2) → **Agree on all three facts, P3**
- *Read:*
  - **Name.** `other` is read before the POST (`planning.vue:404`), but `shownName` after it (`:409`). Switch the person during the POST, and the toast names the new person.
  - **Jump back.** `showCreated` reads its `view` after the POST (`:366`, called at `:411`). A day changed during the POST goes unnoticed, and the page jumps back.
    - Judgement 01's F8 named the whole wait («després del POST i de cinc lectures»). The fix covers only the reads.
    - The dialog path has the same gap: `saved` is set after the dialog's `refreshNuxtData()` (`PlanTaskDialog.vue:41-42`).
  - **Stale draft.** While saving, `stop()` keeps `task` and `day` (`useDueDrag.ts:79`). After a change of week or person, the draft is drawn on the new calendar until the answer comes.
- P3: the window left is one POST (the five reads were the larger part), and each effect is mild and visible.
- Fix:
  - In `dropDue`, read the view before the POST and pass it in: `showCreated(id, date, view)`.
  - Take the name from `res.userName`: the answer has it (`responses.ts:858`).
  - When the page's watcher cancels for a change of week or person, clear `task` and `day` even while saving. That draft belongs to a calendar no longer shown.

### A-F4 — Auto-scroll can't reach the last hours (Astra P2) → **Agree on the fact, P3**
- *Read, plus the shots:* `edgeScroll` scrolls only the hours box (`useDueDrag.ts:144`). The box is `h-[calc(100vh-15rem)]` (`planning.vue:602`) and runs past the bottom of the window.

  | Screen | Hours box | Visible | Most it scrolls | Latest time reachable |
  |---|---|---|---|---|
  | Phone 375×812 | 572 px from y≈409 (`mobile-light-1-rest`) | 339 px (tab bar from y=748) | 868 px | about 20:00 (minute ≈1207) |
  | Desktop 1280×900 | 660 px from y≈414 | 486 px | 780 px | about 21:00 |

- **Desktop:** a wheel turn should still scroll the page during the drag. Wheel events are not pointer events, so the chip's pointer capture doesn't take them, and the release recomputes the slot (`useDueDrag.ts:156`). *Read*, not measured.
- **Phone:** the finger can't scroll the page while it drags (`useDueDrag.ts:196`).
- P3: slots after 20:00 are rare for this team, and «Planifica», or moving the block afterwards, reaches them.
- Fix:
  - When the hours are scrolled to their end and the bottom of the box is still out of sight, scroll the window too (`window.scrollBy`), and call `aim` on the window's `scroll`.
  - Add a phone e2e that drags from the page at rest to 23:30 (merged into the tests finding).

### A-F5 — The block from «Planifica» on a past week gets no focus (Astra P2) → **Agree, P2; refine the fix**
- *Read:*
  - From a past week, an overdue task's date is today (`planning.vue:444`), which is not one of the days shown.
  - After saving, `focusOn` does nothing, and `[data-block]` is not in the DOM (`:369-371`).
- It is worse than «no focus»:
  - The dialog gives the focus back to «Planifica».
  - The dialog's `refreshNuxtData()` then puts the three loads back to `pending`. `calendarReady` goes false, and the focused button gets `disabled` (`:597`).
  - Chromium then drops the focus to the body (my round-one focus check, F7c).
- So every keyboard plan of last week's overdue tasks ends on the body. That is the default path, so I raise this part of my F7 to P2.
- **Don't jump to today's week** (Astra's `showDay`). Last week's overdue chips show only in last week (`planning.vue:25`, `dueFrom: weekStart`). A jump would throw the person out of the list they are working through, after every task.
- Fix:
  - On «Planifica», use `aria-disabled` plus an early return in `planDue` instead of `disabled`, so the button keeps the focus.
  - When the block isn't on the calendar shown, leave the focus on the button. The toast says where the block went.
  - Add that case to the spec's «En desar, el bloc nou rep el focus».

### A-F6 — One failed request drops even the known busy time (Astra P2) → **Refine, P3**
- *Read:*
  - `takenOn(date).catch(() => [])` (`planning.vue:447`) drops both halves (blocks and busy time) if one request fails.
  - It logs nothing, which breaks `js-ts-error-handling` («`console.error` in every `catch`»). This line is new: the judgement 01 fix added it.
- P3:
  - The fallback is deliberate (the comment at `:446`).
  - The person sees the proposed hour and can change it.
  - Saving warns of overlaps with blocks and busy time (`useBlockCreatedToast`).
- Fix:
  - `Promise.allSettled`, to keep the half that loaded.
  - `console.error('planning: free hour lookup failed', errorCode(e))`, with the code only.
  - No retry UI.

### A-F7 — The dialog announces the typed time (Astra P2) → **Agree, P3**, merged with G-F3
- Astra adds that `plannedAt` («Planificat el {date} a les {time}.», `ca.json:943`) names neither the task nor the person. True. The spec's single toast names both: «"{title}" planificada per a {persona}: …».
- Naming the person is also the cheap way to make a wrong-person save visible (A-F1).
- Fix:
  - One text builder in `useBlockCreatedToast`, used by both the drop and the dialog.
  - Feed it the POST's answer: `startsAt`, `userName` and `taskTitle` are all in `PlannedBlockSaved` (`responses.ts:857-864`).
  - This also removes a second way of formatting the same toast (CODE-STYLE: no redundancy).

### A-F8 — Two fingers during the hold (Astra P2) → **Agree on the hold window, P3; refute the day-picker part**
- **Hold window:** the same as G-F4.
- **Day picker:**
  - A second finger picking another day changes `focusDay`.
  - The draft hides until the next `aim()`: it is `max-md:hidden` while its day isn't `focusDay` (`planning.vue:670`). Then it shows on the new day.
  - The drop lands on the column under the finger (`useDueDrag.ts:109`).
  - So the block lands where the draft shows. Nothing is misdirected.
- **«Planifica» while a drop is saving:** that makes a second block, visible like any other. No fix needed.

### A-F9 — Capture lost before the 4 px threshold freezes the next press (Astra P2) → **Refine: fold into my F6, P3**
- With the mouse button held, nothing else in the page can capture that pointer. The browser drops its own capture only after `pointerup` or `pointercancel`, and `onUp` and `onCancel` handle those.
- One real trigger is left: the chip leaves the DOM mid-press. Then, as I measured in round one (Chromium 158), `lostpointercapture` and the release go to the document, so `onLost` never runs, before or after the threshold.
- Same fix as my F6: while a chip is pressed, listen on `document` for `pointerup`, `pointercancel` and `lostpointercapture` with the same `pointerId`.

### A-F10 — «Vençuda» and the time don't fit together (Astra P2) → **Agree; I keep P1** (my F1)
- Astra's sums (about 58 px of room for about 86 px of text at 1280) match my measurements:
  - «Vençuda 10:00» ends 23 px past the chip's border;
  - «Vençuda dt. 11:00» ends 19 px past.
- Why P1:
  - **A regression.** The judgement 01 fix caused it: on `main`, «Vençuda» sat inside the truncated name and could not spill.
  - **The main flow.** It is the chip's state right after this version's main use for an overdue task: drag it onto today, and it reads «Vençuda dt. 11:00».
  - **Over the new controls.** At 1280 the text runs over the chip's own «Planifica» icon. At 1024 it runs into the next day's chips.
  - **Cheap.** The fix is two CSS declarations.

### A-F11 — The touch ghost loses its place on entering the hours (Astra P2) → **Agree, P3** (my F5)
- It doesn't last:
  - Vue rewrites `className` only when `opacity-60` flips, that is, when the day goes from null to a day or back.
  - The next `pointermove` puts `touch` back (`useDueDrag.ts:131`).
  - It only sticks while the finger rests right after entering.
- Fix, as in my F5:
  - Bind `touch` from the state in the template.
  - Keep `place()` to `left` and `top`.
  - On touch, clamp `left` so the ghost stays on screen.

### A-F12 — The phone toast (Astra P2) → **Agree, P2** (the same as G-F1)

### A-F13 — The tests pass without checking the day or the free hour (Astra P2) → **Agree, P2** (with my F4)
Checked, and added to my F4:
- **Sundays.**
  - On a Sunday, `other` is Saturday (`planning-create.spec.ts:374`). The desktop run then leaves Saturday 20:45 as the task's first block of the week.
  - The phone run's first test expects «08:00», or an earlier bare time (`:280`). The chip says «ds. 20:45».
  - The case says the two runs share their data, so the suite fails on Sundays. That is a failure that depends on the day of the week, not a false pass.
- **The «Planifica» test:**
  - It accepts any quarter, then overwrites it (`:348-350`). So «the first free hour» rests on the unit tests. That is fine for the logic, but `verification.md` should say so.
  - It is called «keyboard», yet confirms with `.click()` (`:351`). Use Enter.
- **Axe.**
  - The `planning-dialog` view opens «Nou bloc» from the header (`a11y.spec.ts:50`), not the plan dialog from «Planifica».
  - The doc's row doesn't claim otherwise, but the dialog's new text goes unchecked. Add a view that opens it from «Planifica».

### A-F14 — A workday start of 23:46–23:59 proposes «24:00» (Astra P3) → **Agree, P3**
- *Ran:* `freeHour([], 23:50, null)` returns «24:00». A `type="time"` input rejects that value, so the field is left empty.
- Settings accept up to 23:59 (`routes.ts:235`).
- Fix: `Math.min(Math.ceil(workdayStart / SNAP) * SNAP, 1440 - SNAP)`, and a unit test.

### A-F15 — Two reloads per dialog save (Astra P3) → **Agree, P3** (my F10 nit)
- The palette part is not a defect. A plan made from the palette while on Planning also focuses its block. The comment at `planning.vue:452` says so, and it does no harm.

---

## Judgement 01 fixes: where the three reports differ

| Upheld finding | Grok | Astra | Opus, after the debate |
|---|---|---|---|
| P1 the chip's name | fixed | fixed | Fixed at 1280 and wider. Not at 1024–1100 (merged list, #2). Neither of the others looked below 1280. |
| P2 a slow answer jumps back to the earlier day | fixed | not fixed | Partly. The POST's window is still open (#9). |
| P2 clock-change night | not fixed (dialog) | not fixed (dialog) | Partly. The drop is right; the dialog is not (#7). |
| P2 a second finger | not fully | not fixed | Partly. The 350 ms hold is still open (#8). |
| P2 lost capture | fixed | not fixed | Mostly fixed. The one real trigger left is a chip that leaves the DOM (#15). |
| P2 focus after «Planifica» | fixed | not fixed | Fixed within the week shown. From a past week the focus ends on the body (#5). |
| P2 false-positive tests | fixed | not fixed | Fixed for the tests listed. One new false pass and a failure on Sundays (#6). |
| P3 logging in `catch` | fixed | not fixed | The drop logs. The free-hour lookup's silent `catch` is new code (#13). The dialog's `catch` without a log is older than this branch. |

## My round-one findings after the debate

| Mine | Now | Why |
|---|---|---|
| F1 the spill | P1, kept | Astra confirms the geometry (A-F10). |
| F2 the name at 1024–1100 | P2, kept | Grok and Astra judged at 1280 only. The spec names 1024–1280 for the narrow week. |
| F3 toasts over the task sheet's header | P2, kept | Re-read: the sheet is a `<dialog>` (`TaskSheet.vue:613-628`) opened with `showModal()` (`:171`). Start, Plan and Close sit at its top right. |
| F4 tests | P2, kept and extended | A-F13. |
| F5 the touch ghost | P3, kept | A-F11. |
| F6 a chip removed mid-press | P3, kept | It absorbs A-F9. |
| F7 `calendarReady` | Split: the lost focus is **P2** (with A-F5); the fading buttons and dead drags stay P3 | A-F5 shows the default path. |
| F8 the phone toast | **P2** (was P3) | Three judges, and the dark shot. |
| F9 the opaque draft | P3, kept | It answers G-F2's concern better than moving the ghost. |
| F10 nits | P3, kept | The hold window is G-F4 and A-F8; the double reload is A-F15. |

---

## Merged list: what I consider real

| # | Sev. | Finding | Found by | Smallest correct fix |
|---|---|---|---|---|
| 1 | **P1** | In the week, a planned overdue chip spills «Vençuda» and the time out of the chip: over its own «Planifica» at 1280, into the next day at 1024. The judgement 01 fix caused it. | Opus F1, Astra F10 | In the narrow query: `.plan-due-meta { flex-wrap: wrap; row-gap: 0 }`. Seed a planned overdue task; at 1024 and 1280, assert that the meta's children end inside the chip. |
| 2 | P2 | At 1024–1100 px, the week's chip shows only 4–5 letters of the name. | Opus F2 | `@container (width < 6.5rem)`: «Planifica» on its own line under the chip. |
| 3 | P2 | On a phone, the single toast covers the new, focused block and the tab bar (and a tap holds it there). | all three | Below `lg`, when no dialog is open, toasts at the top (`max-lg:toast-top`). This changes every page toast on phones. |
| 4 | P2 | Toasts now go to the top of *every* modal, where they cover the task sheet's Start, Planifica and Close. | Opus F3 | `toast-top` only when the host is a `.modal`. `PlanTaskDialog`, `ConfirmDialog` and `NewTaskDialog` are; the sheet is not. |
| 5 | P2 | After «Planifica», when the block is not on the calendar shown, the keyboard focus ends on the body. From a past week that is every time. | Astra F5, Opus F7 | `aria-disabled` plus an early return, instead of `disabled`. When the block is elsewhere, the focus stays on the button. Amend the spec line. No jump to another week. |
| 6 | P2 | Tests: the day mark is never asserted (a false pass), and the suite fails on Sundays. The phone's bottom band, the tab bar refusing a drop and another person's calendar are untested. The keyboard test confirms with a click. `verification.md` calls it all verified. | Opus F4, Astra F13 | Use a task of its own and assert the exact text (`` `${weekday} ${hhmm}` ``). Add a planned overdue chip, the phone's bottom band, a point under the tab bar and a drop at 23:30. Confirm with Enter; run axe on the plan dialog. Reword the doc until then. |
| 7 | P3 | The dialog's toast says the typed time and names neither the task nor the person. The spec says otherwise. | Grok F3, Astra F7 | One text builder in `useBlockCreatedToast`, fed by the POST's answer (`startsAt`, `userName`, `taskTitle`), for both paths. |
| 8 | P3 | A second finger can start a grid gesture during the 350 ms hold. | all three | The grid refuses while a chip is pressed (`pressed()`), or `begin()` checks `canStart()` again. |
| 9 | P3 | A drop's answer reads the person and the view too late: a wrong name, a jump back, a stale draft. | Astra F3 | Read the view before the POST. Name from `res.userName`. A cancel clears the draft even while saving. |
| 10 | P3 | From a past week, a stale «Planifica» answer can replace the open dialog's task and its note. | Astra F2 | A request counter, also bumped on unmount. |
| 11 | P3 | When the dialog's own user list is empty, it plans for me without saying so. Older than this branch. | Astra F1 | Refresh the list when an explicit `userId` meets an empty list. Name the person in the toast (#7). |
| 12 | P3 | On a phone, from the page at rest, a drag reaches about 20:00 at most. | Astra F4 | Once the hours are scrolled to their end, scroll the window; `aim` on window scroll. Covered by the e2e in #6. |
| 13 | P3 | The free-hour lookup drops both halves on one failure and logs nothing (`js-ts-error-handling`). | Astra F6 | `Promise.allSettled`; `console.error` with the code only. |
| 14 | P3 | Touch ghost: Vue drops the `touch` class on entering the hours, and a long ghost can leave the screen. | Opus F5, Astra F11 | Bind `touch` from the state; clamp `left`. |
| 15 | P3 | A chip that leaves the DOM mid-press freezes every gesture. | Opus F6, Astra F9 | Listen on `document` while a chip is pressed. |
| 16 | P3 | `calendarReady` greys every «Planifica» and blocks drags on every refresh. | Opus F7 | Block only while the loaded data is another person's or week's. That also settles #5's cause. |
| 17 | P3 | The due draft is opaque and hides the block it will overlap. That the ghost sits on the draft (G-F2) matters less. | Opus F9, Grok F2 | A translucent draft fill, or «· se solapa» on the ghost. |
| 18 | P3 | A workday start of 23:46–23:59 proposes «24:00». | Astra F14 | Clamp to `1440 - SNAP`; a unit test. |
| 19 | P3 | Nits: abbreviations and a nested ternary in `useDueDrag`; `range` shadowing in `dropDue`; the missing comma in `dueBlockOn`; two reloads per dialog save. | Opus F10, Astra F15 | As in my round one. |

**Refuted:**
- Grok F5: the icon follows the app's convention, and the 24 px target and the contrast are met.
- The day-picker part of Astra F8: the block lands where the draft shows.
- The palette part of Astra F15: focusing that block is intended and harmless.

## Final scores (the shots)

| Set | Score | Gap to 9 |
|---|---|---|
| Desktop light | **8/10** | A planned overdue chip must fit (#1). It isn't in these shots, but this is the width where it spills. Show what the draft will overlap (#17). |
| Desktop dark | **8/10** | The same. In `-2-dragging`, the opaque draft hides the whole 13:00 block. |
| Phone light | **7.5/10** (was 8) | The toast covers the tab bar on every drop (#3, now P2). The new 11:00 block shows here. The touch ghost isn't in these shots: they drag with a mouse (#14). |
| Phone dark | **7/10** (was 7.5) | The new, focused 13:00 block sits under the toast (#3). |

Not counted: the dialog shows `12/15/2026` and `03:00 PM` because the test browser runs in en-US.
