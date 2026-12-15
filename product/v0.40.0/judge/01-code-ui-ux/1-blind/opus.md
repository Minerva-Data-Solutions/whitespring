# Opus — blind review, round 1 (code, UI, UX)

**Verdict:** the main path works: a mouse drop at a pre-scrolled slot, Esc, dropping outside, click-to-open and «Planifica».
I re-ran `tests/planning-grid.test.ts` here: 9/9 pass. Two P1s stop it from being a 9. (1) In the 7-day week the chip loses its title, and on planned overdue chips the «Vençuda» word, once the time mark and the button take the room. (2) Auto-scroll and the drop zone use the scroller's full box, not the part the person can see, so on a phone the afternoon is out of reach and drops under the tab bar land blind. Six P2s and a few P3s follow. Each finding says whether the evidence is *observed* (screenshot or code) or *computed* (from the CSS, calibrated on the 1280 px screenshot).

**Holds up (checked, no finding):**
- Listeners and the rAF loop are removed on every normal path (up, cancel, Esc, unmount, week or person change).
- Esc and «drop outside» both stop the click that follows.
- A drop at 23:30 is cut at midnight.
- The new block gets the focus.
- The chip is still a single link (Enter opens the sheet). «Planifica» is 24 px and its name carries the title.
- The «Planifica» hour in the shots (15:00) is the right first free hour for that day: busy 08:48–12:48, then blocks until 15:00.
- No server change; same `POST /api/v1/planned-blocks`.

---

## F1 — In the 7-day week a planned or overdue chip loses its title (and the «Vençuda» word)
- **Severity:** P1 must fix
- **Where:** `app/pages/planning.vue:647-655` (the `<li>`: chip `flex-1 min-w-0` + 24 px button + `gap-0.5`); `app/assets/css/main.css:572` (`.plan-due-at { flex: none; margin-left: auto; padding-left: 0.25rem; … }`). Screens: `desktop-*-1-rest`, `desktop-*-3-after-drop`.
- **Evidence:**
  - *Observed* at 1280 px: the planned chip reads «▲ Re… 11:00» and the overdue one «▲ Vençud…», with no title at all.
  - The arithmetic matches: column ≈128 px, minus the button and gap, leaves a chip of ≈89 px. Fixed parts take ≈67 px: border 3, padding 12, flag 10, two gaps 8, mark padding 4, and «11:00» ≈30. That leaves ~22 px of title, which is what the screenshot shows.
  - *Computed*, same CSS:
    - A mark on another day («dc. 10:00», ≈50 px) leaves ~0 px, so the chip reads «▲ dc. 10:00».
    - At 1024–1150 px with the sidebar open, `md:min-w-[720px]` gives 96 px columns and a ≈57 px chip. Even «11:00» does not fit there. `.plan-due` does not clip and the mark is `flex: none`, so the time spills past the chip's border onto the «Planifica» icon.
  - A planned overdue chip is the main case: plan it today and it shows «dt. 11:00». It loses the «Vençuda:» prefix too, because the prefix sits inside the same `truncate` span. That leaves the colour as the only overdue cue.
  - On `main` the chip had the whole ≈115 px column: «Revisar l'entr…».
- **Why it matters:**
  - The chip is what you pick up. With up to three per day («Re…», «In…», «dc. 10:00»), you can't tell tasks apart without hovering each one.
  - The overdue case breaks A19 visually: the state is shown only by colour.
- **Fix:**
  - In narrow columns, give the mark its own line instead of the title's width. Make the day list a container and add `@container (width < 10rem) { .plan-due { flex-wrap: wrap } .plan-due-at { flex-basis: 100%; margin-left: 14px; padding-left: 0 } }`.
  - Render the overdue cue outside the truncating span: its own `flex: none` element, or a distinct overdue glyph with sr-only text. Truncation can then never remove it.
  - Confirm with screenshots at 1024 and 1280 px.

## F2 — Auto-scroll down never starts from the page's normal position; on phones, slots hidden under the tab bar take drops
- **Severity:** P1 must fix
- **Where:**
  - `app/pages/planning.vue:427` (`const over = sr && gr && d.y >= sr.top && d.y < sr.bottom`).
  - `:452` (`… d.y >= r.bottom - EDGE ? 1 : 0`).
  - `:660` (scroller `h-[calc(100vh-15rem)]`).
  - `app/layouts/default.vue:235` (fixed tab bar: `lg:hidden fixed bottom-0 … z-40 h-[calc(4rem+env(safe-area-inset-bottom))]`).
- **Evidence:**
  - *Observed geometry*, measured on the shots (09:00 sits 30 px below the scroller's top):
    - The scroller is `100vh − 240 px` tall but starts ≈387 px from the top on desktop and ≈408 px on the phone.
    - Its bottom is ≈1047 px on a 900 px window, and ≈980 px on 812 px. Both are well below the fold.
  - The down zone `[bottom − 48, bottom)` therefore cannot be reached from inside the window.
  - On the phone the tab bar covers y 748–812, which still counts as «over the hours». The dashed draft is drawn under the bar, and letting go there creates a block at a time the person never saw; only the toast says it.
  - Hours you can drop on during a phone drag: 08:30–14:10.
  - The e2e never meets this: `dueDropPoint` scrolls the hours and the page into place before every drop.
- **Why it matters:**
  - User story 5 and the spec's own decision («Prop de la vora … s'hi desplaça sola») fail for any afternoon hour on a phone. There is no wheel, and touch scrolling is blocked during the drag.
  - The natural gesture, pushing the finger to the bottom to scroll, creates a wrong block instead.
  - On desktop, people must know to use the wheel; see also the P3 below on the draft not following a wheel scroll.
- **Fix:**
  - Take the edges from the visible part of the hours: `bottom = Math.min(r.bottom, innerHeight − bottomBarHeight)`, reading the fixed bar's height once at drag start.
  - Decide «over the hours» with a hit test: `scroller.value.contains(document.elementFromPoint(d.x, d.y))`. The ghost is `pointer-events: none`, so it does not block the test. This also rejects points under the bar, outside the window, or in a column clipped by the 720 px horizontal scroll.
  - Call `aimDue` on the scroller's `scroll` event during a drag, so a wheel scroll moves the draft too.
  - Add an e2e that drags to the visible bottom without pre-scrolling and asserts that `scrollTop` grows.

## F3 — While dragging, the landing time is hidden (under the ghost with a mouse, under the finger on touch)
- **Severity:** P2 should fix
- **Where:** `app/assets/css/main.css:574` (`.plan-due-ghost { … transform: translate(-0.75rem, -50%) … }`); `app/pages/planning.vue:726-730` (the draft's label `HH:MM–HH:MM · title` at its top-left).
- **Evidence:**
  - *Observed* in all four `-2-dragging` shots: the draft's first line reads «11:…» or «13:…», and the rest is under the ghost «▲ Revisar l'entrega».
  - The ghost is centred vertically on the pointer and starts 12 px left of it. The draft starts at the 15-min slot that contains the pointer. So its label line is under the ghost unless the pointer is at the column's far right.
  - On touch, the finger sits on that same spot.
- **Why it matters:** with 15-min snapping, the label is the only precise feedback (11:00 vs 11:15). People drop blind and fix it afterwards.
- **Fix:**
  - Show the landing time in the ghost itself: `11:15 · Revisar l'entrega` while `dueDrag.day !== null`.
  - On touch, lift the ghost above the finger, e.g. `translate(-50%, calc(-100% - 1.5rem))` when the drag's `pointerType` is `touch`.

## F4 — Auto-scroll up is far too fast, depends on the frame rate, and its zone covers the first slots of the workday
- **Severity:** P2 should fix
- **Where:** `app/pages/planning.vue:390` (`EDGE = 48`) and `:454` (`sc.scrollTop += dir * 10` on each animation frame); `app/utils/planning-grid.ts:62` (`openingScroll`: workday start 30 px below the top).
- **Evidence:**
  - 10 px per frame is 10 calendar minutes per frame: 600 px/s (10 h/s) at 60 Hz, and 1200 px/s at 120 Hz (ProMotion Macs, iPhone Pro). There is no ramp and no delay.
  - In the opening position the top zone covers 08:30–09:18.
  - Once the drag is armed (pointer once below 09:18), aiming back at 09:00 or 09:15 sends the hours to 00:00 in under a second.
  - On a phone there is then no way back down (F2).
- **Why it matters:** the workday's first hour is a prime target («Al matí, arrossego…»). Overshooting forces a cancel and a restart.
- **Fix:**
  - Scale the speed by elapsed time and by depth into the zone, e.g. 50–300 px/s using the rAF timestamp.
  - Wait ~250 ms before starting.
  - Use a thinner zone (24–32 px), so 09:00 sits outside it in the opening position.

## F5 — One drop can raise three toasts; on a phone they bury the new block, the tab bar and the dialog's buttons
- **Severity:** P2 should fix
- **Where:** `app/pages/planning.vue:492-494`.
- **Evidence:**
  - *Observed*: `toasts.success(dueDropped)`, then `warning(dueOverlap)`, then `warning(busyWarning)`, 4 s each.
  - `mobile-light-3`: three full-width toasts cover y≈583–800, which includes the new, focused block and the tab bar.
  - `mobile-light-4`: `ToastStack` moves into the open modal by design, so the three toasts cover «Cancel·la / Planifica».
  - The existing `save()` raises at most the two warnings, with no success toast.
- **Why it matters:** after each drop with an overlap, a third of the phone screen is hidden for 4 s, right where the person checks the result. With a dialog open, its main action can't be reached until they fade.
- **Fix:**
  - Raise one toast per drop: `[t('planning.dueDropped', …), res.hasOverlap && t('planning.dueOverlap'), res.overlapsBusy && t('planning.busyWarning')].filter(Boolean).join(' ')`. Use `warning` when there is a note, `success` otherwise.
  - Optional: a «Desfés» action on it that deletes the block, as Today's moves have. It pairs well with a create that has no dialog.

## F6 — Dropping on someone else's calendar never says whose
- **Severity:** P2 should fix
- **Where:** `app/pages/planning.vue:12` (`who = usePersistedRef('planning.who', '')`, remembered across visits); `:492` (the toast has no person); compare `app/components/QuickBlock.vue:28` (its «when» line ends with `personName`).
- **Evidence:**
  - The drop creates the block for `who` at once (CONFIRMAT, fine), but nothing on this path names the person.
  - The toast `dueDropped` is ««{title}» planificada. {day}, a les {time}.», and there is no dialog.
  - Drawing a block shows the person in QuickBlock before saving, and the «Planifica» dialog shows «Planificació de».
- **Why it matters:** the person picker is remembered, so Planning can reopen on a colleague's week. A drag then quietly fills their calendar.
- **Fix:** when `who` is someone else, say so: a `dueDroppedFor` key, ««{title}» planificada per a {name}. {day}, a les {time}.», with `shownName`.

## F7 — The time on a due chip is unexplained to sighted users (the spec's `title` text is missing)
- **Severity:** P2 should fix
- **Where:** `app/pages/planning.vue:649` (`:title="\`${x.title} · ${x.projectName}\`"`, unchanged).
- **Evidence:**
  - The spec («Marca d'hora al triangle») says: «El `title` i el text per a lectors de pantalla diuen «planificada dimecres a les 10:00»».
  - Only the sr-only span says it. The help text (`dueDragHint`) does not mention the mark either.
- **Why it matters:** a bare «11:00» in a row named «Vencen», next to a warning triangle, reads as «due at 11:00», yet due dates have no time. Hovering is the only way a mouse user could learn otherwise, and the tooltip does not say it.
- **Fix:** `:title="[x.title, x.projectName, dueMarks.get(x.id)?.long].filter(Boolean).join(' · ')"`.

## F8 — The mark counts past blocks, and in one-column views an overdue chip can only land in the past
- **Severity:** P2 should fix
- **Where:** `app/utils/planning-grid.ts:96-101` (`plannedMark`: the week's first block by start, past or not); `app/pages/planning.vue:485-498` (`dropDue`: no check for the past); `:645` (`'max-md:hidden': i !== focusDay` on each day's «Vencen» list).
- **Evidence:**
  - (a) *Code*: a task is due Friday and its only block was Monday 10:00, not done. On Wednesday the chip still says «dl. 10:00».
  - (b) *Code*: a phone or the day view shows only one day's chips and hours. So Monday's overdue chip can only be dropped on Monday, in the past.
  - That past block is created directly (no QuickBlock step to notice it), and then (a) shows the chip as planned.
- **Why it matters:**
  - The mark should answer «is this covered?». A past block answers yes while the task is still open and nothing is planned ahead.
  - On a phone, the most urgent chips (overdue) are the ones whose drag can only do harm.
- **Fix:**
  - `plannedMark` takes `now` and returns the first block that ends after it: no mark, or a muted one, when all are past.
  - When a drop ends before now, add a «planned in the past» note to the single toast (F5).
  - Owner question, not part of this fix: in one-column views, should this week's earlier overdue chips also show under today?

## F9 — The risky paths are untested: auto-scroll, WebKit touch, another day, another person
- **Severity:** P2 should fix
- **Where:** `e2e/planning-create.spec.ts` (new tests); `playwright.config.ts` (every project is `devices['Desktop Chrome']`).
- **Evidence:**
  - `dueDropPoint` scrolls everything into place before each drop, so auto-scroll (F2, F4) never runs.
  - Touch runs only as CDP events in Chromium, but the team uses iPhones and Macs. This drag relies on details that WebKit may handle differently:
    - a non-passive `touchmove` listener added on `window` during `pointerdown` (the grid's own listener is added at mount);
    - `-webkit-touch-callout`;
    - a long-press on an `<a>`.
  - Behaviour 3 (drop on another day: due date unchanged, mark «dc. HH:MM») and behaviour 9 (another person) have no test.
  - The swipe test checks that no ghost appears, not that the page scrolled (R7).
- **Why it matters:** these are the paths that break (F2, F4) on the devices people actually use, yet `docs/verification.md` marks touch «En verd».
- **Fix:**
  - Add an e2e for auto-scroll.
  - Add a drop on another day, asserting via `GET /api/v1/tasks/:id` that `dueDate` is unchanged and that the chip reads `dc. HH:MM`.
  - Assert that `scrollY` changes after the swipe.
  - Run the touch flow once on a real iPhone (or in a WebKit project) and record it in `docs/verification.md`.

## F10 — Every pointer move re-renders the whole Planning page
- **Severity:** P3 nit
- **Where:** `app/pages/planning.vue:444` (`Object.assign(d, { x: ev.clientX, y: ev.clientY })` on the reactive `dueDrag`); `:774` (the ghost's style reads `dueDrag.x` and `dueDrag.y` inside the page's own template).
- **Evidence:**
  - A Teleport stays part of the page's render, so every move invalidates the page's render effect: all blocks (each calls `pos(b)` several times), busy time, sessions and chips.
  - The existing block drag writes only snapped `dMin` and `dDay`, so it re-renders once per 15-min step.
  - The cost is not measured.
- **Why it matters:** on a phone this is the likeliest cause of a laggy ghost.
- **Fix:** move the ghost into a small child component fed by a `shallowRef` position, or set its `style.translate` in the handler. Keep only `day` and `start` in reactive state.

## F11 — The code duplicates what already exists, and the spec and docs describe different code
- **Severity:** P3 nit
- **Where:** `app/pages/planning.vue:485-498` vs `:518-537`; `app/utils/planning-grid.ts:108` vs `app/utils/today.ts:84`; `planning.vue:726-730` vs `:721-725`; `docs/decisions.md:787`; the whole page file.
- **Evidence:**
  1. `dropDue` re-implements `save()`'s create (same POST, same `who && who !== me` rule), although the spec says «el `save()` de la pàgina».
  2. `freeHour` is a second «first free slot in 15-min steps», next to `firstFree`. The spec and `docs/decisions.md` («`firstFree` per a l'hora lliure») claim `firstFree` is used.
  3. The due draft copies the draft element with other fields.
  4. No caller passes `columnAt`'s `days = 7` parameter.
  5. `planning.vue` is now 779 lines (CODE-STYLE: stop at 500). The ~130 lines of due-drag state machine stand on their own.
- **Why it matters:** two create paths and two free-slot rules will drift apart. They already differ: `firstFree` wraps back before `want`. Docs that name the wrong function mislead the next reader.
- **Fix:**
  - One create helper shared by `save()` and `dropDue`.
  - Reuse `firstFree` (minutes × 60 000), or give the rule one owner and delete the other.
  - One draft element fed by a computed `{ day, start, end, label }`.
  - Drop the unused `days` parameter.
  - Extract `useDueDrag` (state, listeners, auto-scroll) out of the page.
  - Make `decisions.md` and the spec match the code.

## F12 — A lost pointer capture leaves the drag stuck and blocks every chip
- **Severity:** P3 nit
- **Where:** `app/pages/planning.vue:394` (`if (ev.button !== 0 || dueDrag.value) return`); `:650` (no `@lostpointercapture`).
- **Evidence:**
  - Cleanup runs only from `pointerup`, `pointercancel`, Esc, unmount, or a week or person change.
  - If the captured chip leaves the DOM mid-drag, `pointerup` never reaches it. That happens when a refresh (reconnect's `refreshNuxtData()`, or a just-finished drop's `refresh()`) takes the task off the list or out of the first three.
  - Then the ghost stays on screen, the window listeners and the rAF loop keep running, and `onDueDown` refuses every new press until the person leaves the page.
  - The trigger is rare.
- **Fix:** add `@lostpointercapture="cancelDue"`. After a normal `pointerup`, `dueDrag` is already null, so the call does nothing.

## F13 — Nits
- **Severity:** P3 nit
- **Where / Evidence / Fix:**
  - **Overdue ghost:** the ghost of an overdue chip is neutral (no `late` class, no «Vençuda:»; `planning.vue:774`). Fix: give it the chip's classes.
  - **Dead cursor rule:** `.plan-due-ghost { cursor: grabbing }` never applies, because the ghost is `pointer-events: none` and the captured chip keeps `cursor: grab`. Fix: move `cursor: grabbing` to `.plan-due-lifted`.
  - **Help text:** it says twice that the due date doesn't change (`dueDragHint` «El venciment no canvia.» plus `dueUnchanged`, `planning.vue:583`). It doesn't explain the mark (F7), and it sits under «Com es mouen els blocs», which on a phone is at the very bottom. Fix: drop the sentence from `dueDragHint`.
  - **Overlap toast wording:** «Planifica» now leads to `PlanTaskDialog`, whose overlap toast after *creating* a block says «…amb un altre teu. No s'ha mogut res.» (`PlanTaskDialog.vue:39`, existing before this PR, now reachable from the new button). Fix: use the neutral `dueOverlap`.
  - **Wrong comment:** `freeHour`'s doc says «the dialog warns» when no hour is free, but the dialog checks nothing before saving; only the server's toast comes after. Fix the comment.
  - **Past week:** «Planifica» on an overdue chip in a past week proposes today, but computes the free hour without today's blocks (`days.indexOf(today) === -1`, so `taken = []`; `planning.vue:512-513`).
  - **Icon:** the spec says a clock icon; the button uses `plan` (calendar-plus). That is arguably better; update the spec.

---

## Scores

| Set | Score | Per state (rest · dragging · after drop · dialog) | Gap to 9 |
|---|---|---|---|
| Desktop light | **6.5/10** | 6 · 6.5 · 7 · 8.5 | Readable chips at 1280 and 1024 px (F1); landing time visible while dragging (F3); the mark explained on hover (F7); overdue ghost styled like its chip (F13). |
| Desktop dark | **6.5/10** | 6 · 6.5 · 7 · 8.5 | Same as light. The dark palette holds: the draft is opaque over blocks and the overdue pink is legible. |
| Phone light | **6/10** | 8 · 6 · 5 · 5 | One toast per drop (F5): today three hide the new block, the tab bar and the dialog's buttons. Ghost above the finger, showing the time (F3). Auto-scroll that reaches the afternoon, and no drops under the tab bar (F2). |
| Phone dark | **6.5/10** | 8 · 6 · 6 · 7.5 | Same as phone light. Here only two toasts appear, so the dialog's buttons stay visible. |

What already earns its points:
- The look is on-brand: ink borders, a short hard-shadow ghost, the same dashed coral draft as draw-to-create, and a tidy 24 px «Planifica» icon.
- After a drop, the new block gets the focus.
- The dialog opens filled in: task, day, the correct free hour, 60 min.
- On the phone, the resting chip is exemplary: full title, time on the right, button beside it.

Not counted: the dialog's native date and time fields show «12/15/2026» and «03:00 PM» because the test browser runs in en-US, not because of the app.
