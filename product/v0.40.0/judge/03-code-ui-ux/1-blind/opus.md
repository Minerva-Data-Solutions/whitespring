# Opus — judgement 03, blind round (code, UI, UX)

**Verdict: no P1. One P2, six P3s.**

- The P2: on a phone, the toast still hides the block it announces (F1). Judgement 02 upheld «tapa la barra de pestanyes i el bloc nou»; only the tab-bar half is fixed. `mobile-dark-3` shows the new 13:00 block completely under its own toast.
- Judgement 02's P1 (the mark leaving the chip) holds at every reachable width. I measured it, not just read it.
- The gesture code after `158fa6a` is sound. Window listeners exist only during a press, every exit path removes them, and the touch hold blocks the grid.

**How I checked** (HEAD `158fa6a`):
- Read the whole code diff, the spec and brief, judgements 01 and 02, and the 16 shots. I zoomed into crops of the drafts, the chips and the phone toast.
- `bunx vitest run tests/planning-grid.test.ts`: 9/9 pass.
- In my scratchpad (nothing written to the repo):
  - A static copy of the chip: same markup, same `main.css` rules, the same DM Sans woff2. I rendered it in Playwright's Chromium at column widths from 80 to 170 px.
  - A model of the phone's focus scroll: `scroll-padding-bottom: 80px`, a 60 px block at y 710–770 in an 812 px window.
- Evidence is marked *observed* (shots), *measured* (those checks) or *read* (code).

**Holds up (checked, no finding):**
- **Listeners.** `pointermove`, `pointerup`, `pointercancel`, `keydown` (capture) and `blur` go on the window only during a press. `end()` removes them all on every path: release, cancel, Esc then release, blur, unmount, and a change of week, person or view. `stop()` clears the hold timer, the rAF loop and the scroll listener.
- **Touch hold.** `pressed` covers the hold, so the block and draw handlers refuse to start (`planning.vue:119`, `:250`). `begin()` checks `canStart()` again after the hold. A second pointer is ignored in both directions (`pointerId`).
- **Drop.** `onUp` aims again at the release point. Only the hours that can be seen accept a drop: `elementFromPoint` sees the toast and the tab bar, not the ghost or the drafts. The click after a drag is swallowed only on the chip, never on «Planifica».
- **Saving.** `dropDue` fixes the person, the name and the view before the POST. The toast says the server's `startsAt`. An error logs only its code.
- **«Planifica».**
  - Only the last press counts, and it never opens over a dialog that is already open.
  - The dialog keeps the person, with their name, even before its own user list arrives.
  - 15:00 is the right hour in all four dialog shots: busy 10:22–14:22, blocks until 15:00, now 11:22.
- **Esc.** It is caught on the window in the capture phase. The global shortcut listeners are bubble-phase, so they never see it.
- **Rules.** No server change, so API-first holds. All text goes through i18n. «Vençuda» is said in text, not only in colour.

---

## F1 — On a phone, the toast still hides the block it announces
- **Severity:** P2 should fix
- **Where:**
  - `app/components/ToastStack.vue:37`: toasts at `bottom: calc(4rem + env(safe-area-inset-bottom))` below 1024 px.
  - `app/assets/css/main.css:694`: `html { scroll-padding-bottom: calc(5rem + …) }` below 1024 px.
  - `app/pages/planning.vue:376`: `showCreated` calls `.focus()`, which scrolls only as far as that padding.
  - `app/composables/useDueDrag.ts:116`, `:127`: `elementFromPoint` hits the toast.
  - Screens: `mobile-dark-3-after-drop`, `mobile-light-3-after-drop`.
- **Evidence:**
  - *Observed*, `mobile-dark-3`:
    - The toast says «…a les 13:00» and covers y≈643–748.
    - The page has scrolled 35 px: the title is cut at the top, and 09:00 moved from y 469 to 434.
    - No 13:00 block is visible. The new block, which has the focus, is entirely under the toast.
  - *Observed*, `mobile-light-3`: the toast covers 11:45–13:30. That is about 105 of the ≈308 px of hours that can be seen, plus the last line of the new 11:00 block. The toast also sits flush on the tab bar.
  - *Measured* (scroll model, Chromium):
    - `focus()` scrolls the page 38 px and leaves the block at y 672–732: its bottom stops at 812 − 80, which is inside the toast's band. This reproduces the shot.
    - With `scroll-margin-bottom: 8rem` on the block, the same `focus()` leaves it at 544–604, clear of a four-line toast.
  - *Read*:
    - The 5rem padding was sized for the 4rem tab bar. The toast now sits right above the tab bar, so "scrolled into view" now means "under the toast".
    - For the next 4 s, a second drag over that band hits the toast in `aim()` and `visibleHours()`. There is no draft, letting go makes nothing, and the auto-scroll band moves up above the toast.
- **Why it matters:**
  - The new block is what the person looks for after a drop, and its focus ring is hidden too.
  - Planning several due tasks in a row, the brief's «pocs segons», runs straight into the masked band.
  - Judgement 02 confirmed this as a P2. Its fix freed the tab bar but did not move the block out from under the toast.
- **Fix:** two lines in `main.css`:
  - `@media (max-width: 1023.98px) { .plan-block { scroll-margin-bottom: 8rem; } }`: focusing the new block lifts it above the toast (measured above).
  - `.due-dragging .toast { visibility: hidden; }`: a transient toast never masks a drag, and `elementFromPoint` ignores hidden elements.
  - The broader alternative is phone toasts at the top, outside dialogs.

## F2 — From 1206 to 1346 px (the 1280 shots), the chip still shows about half the name
- **Severity:** P3 nit
- **Where:**
  - `app/assets/css/main.css:584`: `@container (width < 6.5rem)` sends «Planifica» under the chip.
  - Screens: `desktop-*-1-rest`, `-3-after-drop`.
- **Evidence:**
  - *Observed*: at 1280 px with the sidebar open, «Enviar l'acta…» and «Preparar la…»; two of the three names are cut.
  - *Measured* (static copy), name width by day column (window width with the sidebar open; with the rail collapsed it is 184 px less):

  | Column | Window | Name today | With threshold `8.5rem` |
  |---|---|---|---|
  | 117 px | 1206 | 47 px, cut | 76 px, whole |
  | 127 px | 1280 | 57 px, cut | 86 px, whole |
  | 137 px | 1346 | 67 px, cut | 96 px, whole |
  | 150 px | 1437 | 80 px, whole | 80 px, whole |

  - Cost of `8.5rem`: three chips need 245–260 px of row instead of 173, so the hours start about 80 px lower.
- **Why it matters:** 1280–1366 with the sidebar open is the most common laptop window. The name is what tells two due tasks apart; the `title` tooltip only helps with a mouse.
- **Fix:** the owner's call between the two columns of that table. Either raise the threshold to `8.5rem`, or keep it and accept about 9 characters per line.

## F3 — The due draft's text is clipped in a week column
- **Severity:** P3 nit
- **Where:** `app/pages/planning.vue:683` (`{{ dueSlot }} · {{ dueState.task.title }}`); `app/assets/css/main.css:672` (`.plan-draft`: 58 px tall, `overflow: hidden`).
- **Evidence:** *observed*, crop of `desktop-light-2` (also `desktop-dark-2`):
  - «11:00–12:00 · / Revisar / l'entrega» takes three bold lines.
  - The dashed border cuts the third line's descenders.
  - The ghost, 14 px off the pointer, covers the same text and repeats it.
- **Why it matters:** the brand's drafts are crisp, and this one looks broken mid-gesture. The title already travels in the ghost.
- **Fix:** show only `{{ dueSlot }}` in the due draft, as the drawn draft shows «11:00–12:00 · 1 h».

## F4 — While a drop saves, the grid can start a gesture, and the new block then takes its focus
- **Severity:** P3 nit
- **Where:**
  - `app/pages/planning.vue:119` and `:250` check only `dueState.pressed`.
  - `app/composables/useDueDrag.ts:185-186`: `end()` clears `pressed` before `drop()` runs.
  - `app/pages/planning.vue:371-377`: `showCreated` focuses after `refresh()`.
  - `app/components/QuickBlock.vue:139-142`: it focuses its search on mount.
  - The spec says the opposite: «Mentre es desa … no comença cap altre gest».
- **Evidence:** *read*. Clicking an empty slot during the POST plus the 5-request refresh opens «Nou bloc» with its search focused. When the refresh ends, `showCreated` moves the focus to the dropped block. QuickBlock stays open, because only a pointerdown outside closes it. The next keys go to the block through `onBlockKey`:
  - `d` copies it to the next day (`:184`);
  - an arrow moves it;
  - Enter opens it.

  The dialog's `saved` path has the same window, because the page is live during `refreshNuxtData()`.
- **Why it matters:** the window is narrow, though longer on a phone network. Typing «disseny» into what looks like the search makes a copy of the block, and the code contradicts the spec.
- **Fix:** add `|| dueState.saving` to both grid checks, as the spec says. Add `if (draft.value) return` before focusing in `showCreated`, which covers the dialog path too.

## F5 — Two spec statements no longer match the code
- **Severity:** P3 nit
- **Where:** `product/specs/plan-due-tasks.md:40` and `:69`; `app/pages/planning.vue:453`.
- **Evidence:** *read*.
  - **Lost capture.** The spec still lists `lostpointercapture` as a cancel. `158fa6a` removed that listener, which is right: with window listeners, a lost capture no longer has to end the gesture.
  - **«Espera».** The spec says «Planifica» «espera» while loading, and the comment says «it only waits». In fact `planDue` returns at once. DaisyUI's `.btn[aria-disabled=true]` also sets `pointer-events: none`, so a click never even arrives. The press is dropped, not delayed.
- **Why it matters:** the spec is the contract for the next person who touches the gesture.
- **Fix:** drop `lostpointercapture` from line 40. Say «mentre carreguen no fa res; cal tornar-lo a prémer» on line 69 and in the comment.

## F6 — Code debris from the last refactor
- **Severity:** P3 nit
- **Where / Evidence:** *read*.
  - `app/pages/planning.vue:364`: an orphan JSDoc («A block just created: …») sits stacked on `viewNow`'s own JSDoc. `showCreated` has its own JSDoc at `:367-370`.
  - `HOLD_MS = 350` is declared twice, at `planning.vue:112` and `useDueDrag.ts:26`. The spec ties the chip's hold to the blocks' («com els blocs»), and two copies can drift apart.
- **Fix:** delete line 364. Export one `HOLD_MS`, for example from `app/utils/planning-grid.ts`, and import it in both places.

## F7 — Phone toasts now sit exactly on the template editor's sticky save bar
- **Severity:** P3 nit
- **Where:** `app/components/ToastStack.vue:37`; `app/pages/projects/templates/[id].vue:612` (`sticky bottom-[calc(4rem+env(safe-area-inset-bottom))]`).
- **Evidence:** *read*.
  - Both now sit 4rem from the bottom on a phone.
  - A wide toast covers «Desa» and «Cancel·la». After a failed save that is an error, which stays 8 s.
  - Before `158fa6a`, a toast 1rem from the bottom overlapped only the bar's lower half.
- **Why it matters:** this is a side effect, outside Planning, of judgement 02's app-wide toast move. It is minor, since templates are rarely edited on a phone.
- **Fix:** move phone toasts to the top, which also solves F1. Or let a page with a sticky bar raise the toast offset through a CSS variable that the stack reads.

---

## Judgement 02 fixes

| Upheld finding (verdict 02) | Status | Note |
|---|---|---|
| P1 A planned overdue chip pushes «Vençuda» and the time out of the chip (1024–1280) | **Fixed** | *Measured* at every column from 80 to 170 px. The week's 720 px minimum keeps columns at 96 px or more, and no overflow happens at or above 87 px. Tightest case, 117 px: «Vençuda» (52 px bold) ends 0.5 px inside the border. |
| P2 At 1024–1100 px the name shows 4–5 letters | **Fixed** | The name now gets 47 px or more over two lines, with «Planifica» under the chip below 117 px. Still cut at 1206–1346 px (F2). |
| P2 On a phone the toast covers the tab bar and the new block | **Partly fixed** | The tab bar is free (observed). The new block is still under the toast, entirely so in `mobile-dark-3` (F1). |
| P2 Toasts at the top inside dialogs cover the task sheet's buttons | Fixed | Back at the bottom. In `mobile-*-4` the dialog's buttons are clear of the toast. |
| P2 After «Planifica», focus fell to the body; the button lost focus on every reload | Fixed | `aria-disabled` instead of `disabled`; the focus stays where it was. A press made while loading is dropped, not awaited (F5). |
| P2 A slow answer: the view was read after the POST | Fixed | `view`, `name` and `other` are fixed before the `$fetch`. |
| P2 A second finger during the 350 ms hold | Fixed | `pressed` covers the hold; both grid handlers check it; `begin()` checks `canStart()` again. |
| P2 A chip re-rendered or removed mid-gesture leaves it stuck | Fixed | Move, release and cancel listen on the window during the press. The spec still names `lostpointercapture` (F5). |
| P2 On touch, the ghost loses its class | Fixed | `touch` is reactive state, bound with `:class`. |
| P2 The «day mark» test passed whatever the chip showed | Fixed | It uses its own seeded task, checks the exact text and checks that the mark stays inside the chip. |
| P3 The dialog announced the typed time | Fixed | It reads `res.startsAt`. |
| P3 «Planifica» could save for me before the user list loaded | Fixed | The target's `userId` is kept, with `userName` as an extra option. |
| P3 Two «Planifica» presses with answers out of order | Fixed | `planAsked`, the `planTarget` check, and invalidation on a view change and on unmount. |
| P3 A workday start in the last quarter gave «24:00» | Fixed | It caps at 23:45, with a unit test. |
| P3 Double reload; short names, `interface`, `g!`, nested ternary, `range`; the comma | Fixed | `reloaded` flag, `press`, `type`, `edgeDepth()`, `slot`, «…, a les …». The refactor left an orphan comment (F6). |

## Scores

| Set | Score | Per shot (rest · dragging · after drop · dialog) | Gap to 9 |
|---|---|---|---|
| Desktop light | **8.5/10** | 8.5 · 8 · 8.5 · 9 | Names whole at 1206–1346 px (F2). A due draft whose text fits (F3). |
| Desktop dark | **8.5/10** | 8.5 · 8 · 8.5 · 9 | Same. Dark holds up: the grey dashed draft, the pink «Vençuda» chip and the brown toast all read. |
| Phone light | **8/10** | 9 · 8.5 · 7.5 · 9 | The toast covers a third of the visible hours and the new block's last line, flush on the tab bar (F1). |
| Phone dark | **7.5/10** | 9 · 8 · 6.5 · 9 | The new, focused 13:00 block is entirely under the toast that announces it (F1). |

What already earns its points:
- On the phone the chips show whole names with the time aligned at the end. «Planifica» is a tidy 27 px target.
- The ghost carries «▲ 11:00–12:00 Revisar l'entrega», with the brand's ink border and hard shadow, and the source chip fades while it is in hand.
- One toast says what, when, for whom, and what the block overlaps.
- The dialog opens with the right free hour and the «Planificar no canvia el venciment…» note.

Small things, not scored as findings:
- After a drop the hours shift down 15 px (09:00 moves from y 468 to 483), because the chip gains its time line.
- Not counted: in the mobile shots the ghost sits over the tab bar because the run drags with a mouse; on touch it sits above the finger. The en-US date format in the dialog comes from the test browser.
