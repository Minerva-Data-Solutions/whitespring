# Opus — judgement 03, cross-examination (code, UI, UX)

**Verdict: no P1 survives. Four P2s and thirteen P3s.**

- **Astra F1 (`--plan-cols` at 767 px against Tailwind's `md` at 48rem) is real, but it is a P2, not a P1.**
  - I reproduced it in Chromium with the built CSS.
  - It needs a browser default font size other than 16 px (a Chrome, Edge or Firefox setting; Safari has none), and it only affects the week view.
  - It is not new: the rule dates from 2026-11-16, and in those windows `main` already draws every block in the wrong place.
  - The branch makes it worse: a drop there now creates a block on a day the person cannot see.
  - One CSS line fixes both. I verified it.
- **Two changes in `158fa6a` broke things that the spec or `main` had right.**
  - While a drop saves, the grid starts gestures again. This is Astra F4 and my F4, now P2.
  - The shared plan dialog preselects an assignee who is not a person, shows them as a raw id, and saving then fails. This is Astra F3, P2.
  - A third change throws an error in a rare race (Astra F6, P3). I reproduced it with the real composable.
- **Two of Grok's readings do not hold.**
  - The new block in `mobile-dark-3` is the 13:00 one, and the toast hides all of it. My F1 stands as a P2.
  - A «Planifica» button that is still loading does look disabled: its icon is at 20 % (measured).

**How I checked** (HEAD `158fa6a`, nothing written to the repo):
- I re-read every line the other two cite. `git show 158fa6a` shows what the last fix changed.
- I rendered static copies with Playwright's Chromium in my scratchpad. They use the built CSS: `.output/public/_nuxt/entry.CLGYGwDf.css`, Tailwind 4.3.5 and DaisyUI 5.
  - The grid's markup, with `Page.setFontSizes` at 12, 16, 18, 20 and 24 px and windows from 700 to 1280 px.
  - A «Planifica» button, enabled and with `aria-disabled`.
- I ran the real `useDueDrag.ts` under Bun with stubbed browser globals (Astra F6), before and after a one-line fix.
- Evidence is marked *measured*, *observed* (in the shots) or *read* (in the code).

---

## Astra F1: the drop day when the browser's default font size is not 16 px

**Agree it is real (measured). Refine the severity to P2.**

There are two thresholds:
- `main.css:552` switches the column variables with `@media (max-width: 767px)`, compiled to `(width<=767px)`.
- The markup switches with Tailwind's `max-md:hidden` and `md:grid-cols-7`, compiled to `(width>=48rem)` or its negation.

Rem in a media query means the browser's default font size, not the page's. The two thresholds therefore agree only at 16 px.

*Measured* (static copy with the built CSS; Tuesday shown on a phone; one probe at the centre of each visible column):

| Default font | Windows where they disagree | What is drawn | What a drop sends |
|---|---|---|---|
| 16 px (the default) | none at whole pixels; only 767–768 px, a fractional width under zoom | as intended | as intended |
| 18 px | 768–863 | one day, full width | `--plan-cols: 7`: the centre of Tuesday sends Thursday |
| 20 px | 768–959 | the same | the same |
| 24 px | 768–1151, so 1000 and 1100 px windows too | the same | the same |
| 12 px | 576–767 | seven days | `--plan-cols: 1`: every column sends the focus day |

What the drawing looks like:
- 18 px font, 800 px window: Tuesday's existing block is drawn at x 104–187 inside a 708 px Tuesday column, as if it were a seventh of the grid.
- 12 px font, 700 px window: the block is stretched across all seven columns (x 3–669 of 684).

**Is it reachable, and how often?**
- Yes, but only under three conditions together:
  - the browser's default font size is not 16 px (Chrome's «Large», «Very large» or «Small», a custom size, or Firefox's or Edge's setting);
  - the week view (the day view sets `--plan-cols` inline);
  - a window width inside that band.
- Safari has no default font size setting, so the team's iPhones and Macs on Safari never get there. At 16 px, no whole-pixel width does.
- It is rare for this team. It is not rare for the people it hurts: a larger default font is how many people with low vision read. At 24 px the band covers ordinary laptop windows of 1000–1150 px.

**Introduced or made worse by this branch?**
- **Not introduced.** `main.css:552` comes from `676c4fc` (2026-11-16).
  - On `main`, every block, busy band, session, slot cursor and draft is placed with `--plan-cols`. In those bands the calendar is already visibly wrong (measured above).
  - `main`'s own block drag also computes the day shift with the wrong column width (`planning.vue:144-147`, cols from `--plan-cols`).
- **Made worse.** The branch adds the first write that goes straight through the mismatch.
  - At 18–24 px, the due draft for any day other than the focus day is hidden (`max-md:hidden`, `planning.vue:680-683`).
  - The ghost still shows a time.
  - Letting go creates the block on a day the person cannot see.

**Why P2 and not P1:**
- The root cause is older than the branch.
- It needs a setting most people never change.
- In those bands the page is already visibly wrong, so the calendar does not look trustworthy.
- The write is announced and can be undone:
  - the toast names the day;
  - `showCreated` jumps there and focuses the block, which Supr deletes;
  - the due date never changes.

It should still be fixed in this branch: one line, and it also repairs the old drawing.

**Fix (verified):**

```css
@media (width < 48rem) { .plan { --plan-cols: 1; --plan-first: var(--plan-focus, 0); } }
```

- With it, my copy shows no mismatch at any font size or width in the table.
- The block sits inside its column: x 3–693 of 708 at 18 px and 800 px.
- Optional: a test with `Page.setFontSizes` at 20 px and an 800 px window that compares the date under the pointer with the date sent.

**Same family, not this branch's:** `main.css:694` sets the phone's scroll padding at `max-width: 1023.98px`, while the tab bar it pads for uses rem (`lg:hidden`).

---

## Astra's other findings

### F2: a «Planifica» answer can undo a change of day. **Refine: P3.**
- *Read:*
  - The dialog closes (`PlanTaskDialog.vue:41`), waits for `refreshNuxtData()` (`:42`), then sets `saved` (`:43`).
  - The page passes `viewNow()` (`planning.vue:465`), and `showCreated` compares it with `viewNow()` in the same tick (`:373`), so the check always passes.
  - If the person picks another day during that reload (a day button on a phone, or the day view), `focusOn` (`:374`) takes them back.
  - If they chose another person in the dialog, `focusOn` still changes the day, although the block is not in this calendar.
- Before `158fa6a`, the check ran across a second `refresh()`. Removing that double reload was right (judgement 02), but it removed the only window the check covered.
- **Why P3:** the view jumps and the focus moves; no data changes. The window is the reload, roughly 0.2–2 s.
- **Fix:**
  - Remember the view when the dialog opens: `let planView = ''; watch(planTarget, v => { if (v) planView = viewNow() })`. Pass `planView` at `:465`.
  - In `showCreated`, return before `focusOn` if `!blocks.value?.some(b => b.id === id)`.

### F3: the shared dialog preselects an agent as the block's owner. **Agree: P2.**
- *Read:*
  - `PlanTaskDialog.vue:24` now keeps any `v.userId`, and `:60` labels it `target.userName || form.userId`.
  - Four screens pass `assigneeId` with no name, through `PlanButton.vue:9` (`tasks.vue:296`, `TaskBoard.vue:280`, `ProjectTaskList.vue:144`, `TaskSheet.vue:625`). So does `useTaskKeys.ts:149`.
  - Agents can be assignees: `tasks.ts:239` and `:287` call `requireInternalUser` without `personOnly`.
  - `GET /users` lists people only, and hides deactivated people from members (`users.ts:17-26`).
  - `createBlock` refuses both with `400 invalid_user` (`planning.ts:67`, `actor.ts:138-141`).
  - On `main`, the `users.some(…)` check fell back to «me».
- **Result:** «Planifica» on a task assigned to an agent opens with a UUID under «Planificació de», and saving fails until the person changes it.
- **Why P2:** it is a regression in four existing screens outside this feature, it shows a raw id in the UI, and the main action fails. The last fix introduced it.
- **Fix:** one condition.

  ```ts
  userId: v.userId && v.userId !== me.value?.id && (v.userName || users.value.some(u => u.id === v.userId)) ? v.userId : ''
  ```

  - Planning passes `userName`, so judgement 02's fix holds.
  - An assignee from a task list is kept only when the dialog knows them as a person. As on `main`, it falls back to «me» before the list loads.

### F4: the grid accepts gestures again while a drop saves. **Agree: P2 (I raise mine).**
- *Read:*
  - `158fa6a` replaced `dueState.task` with `dueState.pressed` at `planning.vue:119` and `:250`.
  - `task` stays set while saving, because `stop()` keeps it (`useDueDrag.ts:97`). `pressed` is cleared by `end()` before the POST (`:186`).
  - The guard the spec requires («Mentre es desa … no comença cap altre gest», spec `:52-53`) is therefore gone.
- **Result:**
  - A slot clicked during the save opens «Nou bloc» with its search focused.
  - When the reload ends, `showCreated` gives the focus to the dropped block (`:376`).
  - The next keys go to `onBlockKey`: `d` copies the block to the next day (`:184`), and an arrow moves it.
- I rated it P3 in round one because the window is short. I raise it because:
  - the last fix brought it back;
  - the spec states this guard explicitly;
  - the stolen focus can turn the first letter typed into an unwanted copy.
- **Fix:**
  - `dueState.pressed || dueState.saving` in both guards.
  - `if (draft.value) return` before the focus in `showCreated`, which also covers the dialog path.

### F5: the pending draft is drawn on another week or person. **Agree: P3** (same as Grok F1).
- *Read:*
  - `stop()` keeps `task` and `day` while saving (`useDueDrag.ts:97`).
  - The view watcher only calls `cancel()` (`planning.vue:402`).
  - The draft checks only `task` and `day` (`:680-683`).
  - For the length of the POST and the reload, the new week or person shows a draft that belongs to the old one.
- **Fix:** in the composable, `cancel` ends the press and clears `task` and `day`. `saving` stays.

### F6: a reload during the press makes the first move throw. **Agree it is real (measured). Refine: P3, with a better fix.**
- *Measured:* I ran the real composable under Bun.
  - Mouse press, then `canStart()` turns false, then the first move.
  - Result: `TypeError: Object.assign requires that input parameter not be null or undefined`.
  - Cause: `begin()` calls `end()` (`useDueDrag.ts:83`), then `onMove` writes to `press`, which is now null (`:154`).
- `158fa6a` introduced it: `begin()` gained `return end()`, and `onMove` no longer keeps its own reference to the press.
- *Read:* the trigger is any reload that starts between the press and the first 4 px. For example, `save()` reloads after moving a block (`planning.vue:485`), because Nuxt 4.6.4 sets `status = 'pending'` on every refresh.
- **Why P3:** no state is left behind; the press had already ended. What the person sees: the release then opens the task sheet, because the chip still holds the mouse capture and no click is swallowed.
- **Fix (verified on a copy):** in `begin()`, treat it like Esc: `if (!opts.canStart()) { press.cancelled = true; return }`.
  - No error and no drag.
  - The press lasts until the release, and the release swallows the chip's click, so the sheet does not open.

### F7: losing pointer capture no longer cancels. **Refine: P3, merged into my F5.**
- *Read:*
  - While the chip holds the capture, every move and release reaches the window.
  - So `lostpointercapture` is no longer needed for what judgement 02 upheld («el gest es queda enganxat»). That finding is fixed, not regressed.
- One edge remains:
  - the chip is removed mid-drag (its task left the list after a reload), and
  - the release lands on a block's 8 px resize handle, whose `@pointerup.stop` (`planning.vue:672`) stops it before the bubbling window listener.
  - The drag then stays live, and the next click on the hours drops the task.
  - Both conditions are needed, so P3.
- **Fix:** smaller than a filtered `lostpointercapture`.
  - Add the window listeners with `{ capture: true }` and remove them the same way.
  - Correct the spec at `:40`.

### F8: on a phone the toast still hides the new block. **Agree: P2** (same as my F1).

### F9: one toast can cover «Planifica» inside the dialog. **Agree with the geometry. Refine: P3, with a smaller fix.**
- *Observed and derived from `mobile-light-4`:*
  - The dialog is 508 px tall and centred. Its «Planifica» button ends 26 px above the dialog's bottom.
  - The four-line toast is 106 px tall, 16 px from the bottom of the screen.
  - In a 667 px tall window, the button sits at y 528–562 and the toast starts at 545. The lower half of the button is covered; the upper half is not. A long title covers more.
- 667 px is close to what Safari shows on many iPhones with its toolbars, so the team's phones can reach it. The installed app has the full height.
- **Why P3:** half the button can still be tapped, the toast goes after 4 s, and no data is touched.
- *Assumed, not tested:* the toast's `@mouseenter="hold"` may fire on a tap in touch browsers and keep it up until the next tap elsewhere.
- **Fix:** do not move the toasts. Judgement 02 settled where they go. Instead:

  ```css
  dialog .toast .alert:not(:has(button)) { pointer-events: none; }
  ```

  A plain toast in a dialog never takes a tap; toasts with «Desfés» keep theirs.

### F10: the ghost loses its interval at the edges of the screen. **Agree: P3.**
- This is the other half of judgement 02's touch-ghost finding. My report there asked to keep `left` on screen; only the `touch` class was fixed.
- *Read:* `place()` sets `left` to the pointer, and nothing keeps the ghost inside the window (`useDueDrag.ts:137-139`, `main.css:592-593`).
  - Mouse in the last column: the ghost runs past the right edge.
  - Finger on the left of a phone's column: the triangle and the first digits of the time are cut.
- **Fix:** in `place()`, clamp `left` with the ghost's width.
  - Touch: keep the centre within `[w/2 + 8, innerWidth − w/2 − 8]`.
  - Mouse: put the ghost on the left of the pointer when it would run past the right edge.

### F11: the dialog's toast leaves out the task and the person. **Agree: P3 nit.**
- *Read:*
  - The spec's example (`:47-48`) is the drop sentence, but the dialog still says «Planificat el … a les …» (`plannedAt`).
  - The response already has `taskTitle` and `userName`.
- **Fix:** use `dueDropped` or `dueDroppedFor` with `res.taskTitle` when it is not hidden, and `res.userName` when it is another person.

### F12: the test for judgement 02's P1 does not cover that P1. **Agree: P3.**
- *Read:*
  - The test (`planning-create.spec.ts:361`) uses «Preparar la retrospectiva», which is due today, and runs only at 1280 px.
  - Its chip has no «Vençuda», so removing `flex-wrap` from `.plan-due-meta` would not make it fail.
- **Fix:**
  - Run the same inside-the-chip check on «Enviar l'acta revisada», which the seed makes overdue (except on Mondays: skip then).
  - Add one run at 1024 px.

### F13: errors not logged. **Refine: P3, narrowed to the new catch.**
- Only `takenOn(date).catch(() => [])` (`planning.vue:458`) is new.
- The dialog's `catch (e) { toasts.error(e) }` was already on `main`, and `app/` has 163 catches written that way. That is a codebase convention gap, not this branch's.
- **Fix:** log only the error code.

  ```ts
  .catch((e) => { console.error('planning: free hour read failed', errorCode(e)); return [] })
  ```

---

## Grok's findings

### F1: the draft stays on the new week while saving. **Agree: P3** (same as Astra F5). Same fix.

### F2: «Planifica» looks active while loading and does nothing. **Refute the visual claim.**
- *Measured* (built CSS, light and dark): DaisyUI's rule for `.btn` with `[aria-disabled=true]` sits in the `daisyui` layer, which comes after `components`.
  - It turns the icon to the text colour at 20 % (`oklch(… / 0.2)`).
  - It sets `pointer-events: none`.
- So the button looks disabled, and a click or tap never reaches it. `data-hold` would add nothing visible.
- What is left: a keyboard press while loading is dropped without a word, while the spec says the button «espera». That is my F5.

### Grok's judgement 02 table: «the toast over the new block: fixed». **Refute.**
- `mobile-dark-2` shows the drag to 13:00–14:00, and `mobile-dark-3`'s toast says «a les 13:00».
- The 11:00 block that Grok read as the new one comes from the light run: the chip already said 11:00 in `mobile-dark-1`.
- The 13:00 block would sit at y≈674–732, under the toast (y 643–748). None of it shows. My F1 stands.

---

## My own findings, after the debate

| Round 1 | Now | Why |
|---|---|---|
| F1 P2: the phone toast hides the new block | **P2, holds** | Astra agrees (F8). Grok's dissent rests on the wrong block. |
| F2 P3: names cut at 1206–1346 px | **P3, holds** | The owner's call. The spec is met: the name keeps its line, up to two lines. |
| F3 P3: the due draft's text is clipped | **P3, narrowed** | I keep only the bold text cut by the border. Judgement 02 dismissed the ghost covering the draft as taste. |
| F4 P3: grid gestures during the save | **P2** | It is a regression of `158fa6a` in a guard the spec requires (see Astra F4). |
| F5 P3: spec statements | **P3, widened** | It now also holds Astra F7's capture-phase fix and what is left of Grok F2. |
| F6 P3: debris | **P3, holds** | |
| F7 P3: phone toasts on the template editor's save bar | **P3, widened** | `PrepareChain.vue:576` has an action bar 4.5rem from the bottom, under the same toasts. |

**A correction to my round-one table:** «P2 On touch, the ghost loses its class: Fixed» should read **partly fixed**. The class is bound now, but the clamp that came with it was not done (Astra F10).

---

## Merged list: what I consider real

| # | Severity | Finding | Smallest correct fix |
|---|---|---|---|
| 1 | **P2** | On a phone, the toast hides the block it announces, focus ring included (`mobile-dark-3`). Judgement 02's fix freed only the tab bar. (Opus F1, Astra F8) | Below `lg`, `.plan-block { scroll-margin-bottom: 8rem }` (measured in Chromium; check once on an iPhone), and `.due-dragging .toast { visibility: hidden }` so a toast never blocks a drop. |
| 2 | **P2** | Week view with a browser default font size other than 16 px: the column variables (767 px) and the layout (48rem) disagree, so a drop writes another day. `main` already draws the blocks wrong there; this branch makes it worse. (Astra F1) | `main.css:552`: `@media (width < 48rem)`. Verified: no mismatch at 12–24 px and 700–1280 px. |
| 3 | **P2** | The shared plan dialog preselects an assignee who is not in the list of people (an agent, or a deactivated person for a member). It shows a UUID, and saving fails with `invalid_user`. A `158fa6a` regression on Tasks, the board, the task sheet and project task lists. (Astra F3) | `PlanTaskDialog.vue:24`: keep `v.userId` only if `v.userName` is set or `users` contains it. |
| 4 | **P2** | While a drop saves, the grid starts gestures again (spec `:52-53`). The new block then takes the focus from «Nou bloc», and `d` copies it. A `158fa6a` regression. (Opus F4, Astra F4) | `\|\| dueState.saving` at `planning.vue:119` and `:250`. `if (draft.value) return` before the focus in `showCreated`. |
| 5 | P3 | A reload between the press and the first move throws a `TypeError` (measured); the release then opens the task sheet. A `158fa6a` regression. (Astra F6) | `begin()`: `if (!opts.canStart()) { press.cancelled = true; return }`. Verified. |
| 6 | P3 | The pending draft is drawn on a new week or person until the save ends. (Grok F1, Astra F5) | `cancel` also clears `task` and `day`. |
| 7 | P3 | Dialog path: the view check is a no-op, so a change of day during the reload is undone; a block for another person still changes the day. (Astra F2) | Remember `viewNow()` when the dialog opens. Skip `focusOn` when the id is not among the reloaded blocks. |
| 8 | P3 | In a 667 px tall window (Safari on an iPhone) or with a long title, a toast covers the lower half of the plan dialog's buttons. (Astra F9) | `dialog .toast .alert:not(:has(button)) { pointer-events: none; }` |
| 9 | P3 | The ghost is not kept on screen: last column on a desktop, left side of the column on touch. (Astra F10; the unfinished half of judgement 02's touch-ghost finding) | Clamp `left` in `place()` with the ghost's width. |
| 10 | P3 | The spec and a comment say what the code does not: `lostpointercapture` cancels (`:40`), and «Planifica» «espera» (`:69`, `planning.vue:453`). A release on a resize handle (`.stop`) is not seen if the chip vanished. (Opus F5, Astra F7, Grok F2) | Window listeners with `{ capture: true }`. Spec: drop `lostpointercapture`; «mentre carreguen no fa res». |
| 11 | P3 | At 1206–1346 px with the sidebar open, chips show about half the name. (Opus F2) | The owner's call: threshold `8.5rem`, or accept. |
| 12 | P3 | The due draft's bold title is cut by its border in a week column. (Opus F3, narrowed) | Only `{{ dueSlot }}` in the due draft. |
| 13 | P3 | The e2e test for judgement 02's P1 never has «Vençuda» and the time on the same chip. (Astra F12) | The same check on «Enviar l'acta revisada» (skip on Mondays), plus one run at 1024 px. |
| 14 | P3 | The dialog's toast leaves out the task and the person. (Astra F11) | `dueDropped` or `dueDroppedFor` with `res.taskTitle` and `res.userName`. |
| 15 | P3 | On a phone, toasts sit on the sticky bars of the template editor and PrepareChain. (Opus F7) | A CSS variable the stack reads, which a page with a bottom bar raises. |
| 16 | P3 | An orphan JSDoc (`planning.vue:364`), and `HOLD_MS` declared twice. (Opus F6) | Delete the line. Export one `HOLD_MS`. |
| 17 | P3 | The new `takenOn(…).catch(() => [])` logs nothing. (Astra F13, narrowed) | Log only the code. |

**Refuted:**
- Grok F2's «looks active»: measured, the icon is at 20 % and pointer events are off.
- Grok's «phone toast: fixed»: it misread which block was new.
- Astra's «regression» status for judgement 02's chip-removal finding: it is fixed, with the edge case in row 10.

## Final scores

The shots did not change, and none of the new P2s shows in them: row 2 needs another font size, and rows 3 and 4 are not on screen. I keep my round-one scores. Grok's 8 for phone dark rests on the misread block.

| Set | Score | Gap to 9 |
|---|---|---|
| Desktop light | **8.5/10** | Whole names at 1206–1346 px (row 11). A due draft whose text is not cut (row 12). |
| Desktop dark | **8.5/10** | The same. |
| Phone light | **8/10** | The toast covers a third of the visible hours and the new block's last line (row 1). |
| Phone dark | **7.5/10** | The new 13:00 block, with its focus, is entirely under the toast that announces it (row 1). |
