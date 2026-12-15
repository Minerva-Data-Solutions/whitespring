# Cross-examination — Grok — round 2

Judged commit `d798c21` (`git diff main...feature/v0.40.0-plan-due-tasks`). Line numbers below are that commit. The working tree was dirty on these files while this was written; those edits are not the case.

No finding below is withdrawn. Two of mine move up to P1 (the week chip, and «Planifica» from another week). One severity I was ready to raise (Esc leaves every «Planifica» dead) does not survive the mouse-up path; it stays a P2 for the cancel that never delivers `pointerup`.

Owner decisions left alone: 1 h fixed, direct create, the chip stays, the button alternative, hold-to-drag, the person shown.

---

## Opus

### F1 — Week chip loses the title — **Agree, P1**

[desktop-light-3-after-drop.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/desktop-light-3-after-drop.png) and [desktop-dark-3-after-drop.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/desktop-dark-3-after-drop.png) show Tuesday as «Re… 11:00» and Monday as «Vençud…». Before the drop, [desktop-light-1-rest.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/desktop-light-1-rest.png) still has «Revisar l…». The phone column in [mobile-light-1-rest.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/mobile-light-1-rest.png) shows the full title, the time and the button together. The failure is the seven-day column, not the chip component.

The CSS makes that inevitable. [`.plan-due-at`](app/assets/css/main.css) is `flex: none`. The overdue word sits inside the same `truncate` span as the title ([planning.vue:652](app/pages/planning.vue)). `truncate` sets `overflow: hidden`, so the flex item may shrink to zero while the time may not. A planned overdue chip whose mark is `dc. 10:00` can lose «Vençuda» and leave the rose border as the only overdue cue. That combination is not in the shots; the CSS plus the «Re…» shot is enough. My round-one P2 was too low: this is the week view after the feature’s own success, with up to three chips a day.

The spec does say the title is cut before the time. It does not say the title may become «Re» or that the overdue word may disappear. The container wrap (day list, under about `10rem`, which already includes the 1280 px column with the sidebar) plus an overdue label that is not inside the truncated span is the right fix. The 24 px button stays. Keep the word «Vençuda».

The 1024 px spill (time painted past the chip onto the icon) follows from the same `flex: none` and no `overflow: hidden` on `.plan-due`. I have no 1024 px shot. The wrap covers it; it does not need its own finding.

### F2 — Auto-scroll and drops use the scroller’s full box — **Agree, P1**

[`aimDue`](app/pages/planning.vue) treats the pointer as over the hours when `sr.top <= y < sr.bottom` ([planning.vue:427](app/pages/planning.vue)). The scroller is `h-[calc(100vh-15rem)]` ([planning.vue:660](app/pages/planning.vue)): 572 px on an 812 px phone, 660 px on a 900 px window. Above it sit the chrome, the toolbar, the day headers or the day picker, and the «Vencen» row. That is more than the 240 px the height formula subtracts, so the scroller’s border-box continues past the window. The down zone is `y >= bottom - 48` ([planning.vue:452](app/pages/planning.vue)), which is off-screen in the resting layout the shots use.

On a phone the tab bar is `fixed bottom-0 z-40 h-[calc(4rem+env(safe-area-inset-bottom))]` ([default.vue:235](app/layouts/default.vue)). A release on «Planificació» still has a `y` inside the scroller box. Pointer capture sends `pointerup` to the chip, so the tab bar never receives it, and [`onDueUp`](app/pages/planning.vue) posts whatever `slotAt` computed under the bar. The e2e never meets this: `dueDropPoint` in [e2e/planning-create.spec.ts](e2e/planning-create.spec.ts) sets `scrollTop` and scrolls the chip into view before every drop.

The spec’s own sentence is «prop de la vora de dalt o de baix de la zona desplaçable». That edge is not on screen, and user story 5 is a drag to an hour of the day you can see. Desktop can still wheel the inner scroller; a phone cannot, because `stopDueScroll` calls `preventDefault` once the drag is active.

`elementFromPoint` plus the visible intersection (scroller ∩ viewport, minus the fixed bar) is the right test, and those same edges should drive the auto-scroll. Re-aiming when the scroller scrolls belongs in this fix; the stale-slot case is Astra F6 and is not, by itself, this P1.

### F3 — Landing time hidden under the ghost — **Agree, P2**

All four `*-2-dragging` shots. [`.plan-due-ghost`](app/assets/css/main.css) is `translate(-0.75rem, -50%)`. The draft label is the first line of the slot the pointer is in ([planning.vue:730](app/pages/planning.vue)). Desktop light shows `11:` and then the ghost; the phone light shot splits the title into `11:` and `ntrega`. `cursor: grabbing` on the ghost never applies (`pointer-events: none`).

Put the full range on the ghost and hang it above the pointer (`translate(-0.75rem, calc(-100% - 8px))`), on mouse and on touch. The dashed rectangle stays the duration. Set `cursor: grabbing` on `body` while `dueDrag.active`, not only on `.plan-due-lifted`: the pointer is over the grid, not over the lifted chip.

### F4 — Auto-scroll up is too fast and covers 09:00 — **Agree, P2**

`scrollTop += dir * 10` inside `requestAnimationFrame` ([planning.vue:454](app/pages/planning.vue)), with no timestamp. That is 600 px/s at 60 Hz and 1200 px/s at 120 Hz: 10 or 20 hours per second. `openingScroll` leaves the workday start 30 px under the top ([planning-grid.ts:62](app/utils/planning-grid.ts)). With `EDGE = 48`, the opening frame’s up-zone is 08:30–09:18. Aiming back at 09:00, after the drag has armed, runs the day to midnight in under a second. On a phone there is then no edge that scrolls back down (F2).

Scale by the frame timestamp and by depth in the zone. A thinner zone (24–32 px) puts 09:00 outside it in the opening position. A 250 ms delay is optional; the speed and the zone are the bug.

### F5 — Three toasts bury the block and the dialog — **Refine: P1, and no «Desfés»**

The pile is real and it is the drop path only. [`dropDue`](app/pages/planning.vue) always emits `dueDropped`, then `dueOverlap`, then `busyWarning` ([planning.vue:492-494](app/pages/planning.vue)). Each lasts 4 s ([useToasts.ts](app/composables/useToasts.ts)). `save()` emits at most the two warnings.

[mobile-light-3-after-drop.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/mobile-light-3-after-drop.png): three alerts cover the new block and the tab bar. [mobile-dark-3-after-drop.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/mobile-dark-3-after-drop.png): the 13:00 block this drop just created is under the two alerts; 11:00–12:00 stays visible. [mobile-light-4-planifica-dialog.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/mobile-light-4-planifica-dialog.png): `ToastStack` teleports into the open dialog ([ToastStack.vue:35-36](app/components/ToastStack.vue)) and keeps `toast toast-end`, which is `position: fixed` at the viewport bottom. Cancel·la and Planifica are not on screen. [mobile-dark-4-planifica-dialog.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/mobile-dark-4-planifica-dialog.png) has two alerts; the buttons survive, already touching the first one. A third alert, as in the light shot, covers them. Desktop keeps the buttons because the sheet does not reach that corner.

This is P1. Drop, then «Planifica», is the path the button exists for, and it happens inside the toast lifetime. The primary action of the dialog is gone.

One toast (warning if there is a note, success otherwise) is necessary so the calendar stays readable. It is not sufficient inside the dialog: one tall alert anchored to the viewport bottom still sits on the actions. When the region is teleported into a dialog, pin it to the top of the dialog, above `.modal-action`. Do not add «Desfés». The spec does not ask for it, and a direct create is undone by deleting the block that already has the focus.

### F6 — A drop on someone else’s week never says whose — **Agree, P2**

`who` is `usePersistedRef('planning.who', '')` ([planning.vue:12](app/pages/planning.vue)). `dueDropped` is ««{title}» planificada. {day}, a les {time}.» ([ca.json:923](i18n/locales/ca.json)). `shownName` already exists ([planning.vue:307](app/pages/planning.vue)) and QuickBlock prints it on the `when` line ([QuickBlock.vue:28](app/components/QuickBlock.vue)). The toolbar still shows the person, so this is a missing confirmation on a direct create, not a silent switch of `who`. When `who` is someone else, name them in the one toast from F5.

### F7 — The mark’s `title` never says it is planned — **Agree, P2**

The spec, «Marca d’hora al triangle»: the `title` and the screen-reader text both say «planificada dimecres a les 10:00». The link title is only `` `${x.title} · ${x.projectName}` `` ([planning.vue:649](app/pages/planning.vue)). The sentence is only in `.sr-only` ([planning.vue:653](app/pages/planning.vue)). On the week grid that tooltip is also the only full name (F1). Append `dueMarks.get(x.id)?.long` when there is a mark. Leave the sr-only text.

### F8 — The mark counts past blocks; a phone can only drop an overdue chip in the past — **Refute**

The spec locks the mark: «el primer bloc (pel començament) d’aquella tasca entre els blocs carregats de la setmana» ([product/specs/plan-due-tasks.md](product/specs/plan-due-tasks.md), decisions and behavior 7). [`plannedMark`](app/utils/planning-grid.ts) does that ([planning-grid.ts:96-101](app/utils/planning-grid.ts)). A Monday 10:00 block still covering an open Friday task on Wednesday is what the sentence says. Changing it to «the first block that ends after now» contradicts the spec. The shots’ second block at 13:00 leaving the chip on 11:00 is the same rule, and it is correct.

R1 is a drag onto any visible slot, including overdue chips. On a phone one day is visible (`max-md:hidden` on the other columns, [planning.vue:645](app/pages/planning.vue)), so Monday’s chip lands on Monday. That is the visible-day rule, not a defect. A past block is allowed; the spec never says a drop before now is an error. Showing earlier overdue chips under today is an owner question. It is not part of this fix.

### F9 — The risky paths are untested — **Refine: P2, no iPhone gate**

Against `d798c21` this is true. `dueDropPoint` pre-scrolls. The touch test asserts that the ghost is gone after a swipe, not that `scrollY` changed. The keyboard test overwrites the proposed hour and then counts blocks; it does not read the free hour and does not check focus. There is no other-day `dueDate` assertion and no other-person assertion. Playwright projects are Chromium.

Those tests should lock the bugs that are real: the visible bottom edge grows `scrollTop` without a pre-scroll, a swipe changes `scrollY`, a drop on another day keeps `dueDate` and the chip shows the short day, and «Planifica» proposes a known free hour. A second pointer must not POST (Astra F2). «Run it on a real iPhone and mark verification green» is not a demonstrated WebKit bug. `-webkit-touch-callout: none` is already on `.plan-due-drag`. Do not block the merge on a device lab.

### F10 — Every pointer move re-renders the page — **Agree, P3**

`Object.assign(d, { x, y })` on the page’s reactive `dueDrag` ([planning.vue:444](app/pages/planning.vue)), and the ghost’s style reads `dueDrag.x/y` in the page template ([planning.vue:774](app/pages/planning.vue)). A Teleport stays in the parent render. The block drag writes snapped minutes, so it renders once per 15 minutes. The cost is not measured. Move the ghost’s pixel position off the page render (a child fed by a `shallowRef`, or `style.translate` set on the element). Keep `day` and `start` reactive. Not a merge blocker.

### F11 — Duplication, and the docs name the wrong function — **Refine**

The behavior drift is real and is filed elsewhere: `dropDue` and [`PlanTaskDialog` submit](app/components/PlanTaskDialog.vue) do not share a result, so one says `dueOverlap` («S’ha creat igual») and the other says `overlap` («No s’ha mogut res») — Astra F15, P2. `freeHour` does not implement the fallback the spec wrote — my F5, P2.

`save()` cannot be called as it stands. It returns `'saved' | 'failed' | 'gone'`, not the id, and its overlap string is the move string ([planning.vue:518-537](app/pages/planning.vue)). The spec’s «el `save()` de la pàgina» described a helper that did not exist. One create function that returns `{ id, hasOverlap, overlapsBusy }` is the fix for the toast drift. Do not force `dropDue` through today’s `save()`.

`firstFree` ([today.ts:84-89](app/utils/today.ts)) is a different unit (ms) and a different fallback (`want`, which is the search start, not the workday start). Reusing it does not fix the 10:15 case unless the caller also changes the arguments. Keep `freeHour`, make it match the spec sentence, and change the spec and [docs/decisions.md](docs/decisions.md) so they stop saying `firstFree`. That doc edit is P3.

The second draft element and the unused `days` parameter of `columnAt` are P3. `planning.vue` at 779 lines is over the 500-line guidance. Extracting `useDueDrag` is justified after the behavior fixes, not instead of them.

### F12 — Lost pointer capture sticks the drag — **Refine: P2 together with Astra F7, not a rare P3**

There is no `@lostpointercapture`. Cleanup is `pointerup`, `pointercancel` → `cancelDue`, Esc, unmount, and the `weekStart`/`who` watch ([planning.vue:483-484](app/pages/planning.vue)). `edgeScroll` returns when the scroller is gone and does not cancel ([planning.vue:450](app/pages/planning.vue)). Switching to Capacitat unmounts the calendar (`v-if="!capacityMode"`) without changing week or person, so the watch does not run. The ghost is teleported from the page root ([planning.vue:773](app/pages/planning.vue)) and stays. The window `touchmove` listener keeps calling `preventDefault`.

The refresh-removes-the-chip story is the rare one. Capacitat during a drag is enough. See Astra F7 for the click flag, which is the same cleanup and is not cured by `lostpointercapture` alone.

### F13 — Nits — **Agree, with two of them moved out of the nit list**

- Overdue ghost has no `late` class ([planning.vue:774](app/pages/planning.vue)). P3. Give the ghost the chip’s classes.
- `cursor: grabbing` is dead. P3. Covered by the ghost fix in F3.
- The help prints `dueDragHint` (already «El venciment no canvia.») and then `dueUnchanged` («Moure un bloc…») in one paragraph ([planning.vue:583](app/pages/planning.vue)). P3. Drop `dueUnchanged` from that paragraph. The dialog sentence is my F8.
- The create overlap string «No s’ha mogut res» is Astra F15, P2, not a nit.
- `freeHour`’s comment says the dialog warns before save. The dialog checks nothing; the toast comes after. P3. Fix the comment when the fallback is fixed.
- Past week is Astra F4, P1, not a nit.
- The spec says a clock; the button uses `plan` (calendar-plus, 14 px inside the 24 px `btn-xs`). The calendar-plus is the clearer control. P3: update the spec. Do not swap the icon.

---

## Astra

### F1 — The tab bar accepts a drop; the scroll edge is off-screen — **Agree, P1**

Same bug as Opus F2. The geometry holds without the exact pixel claims. `100vh - 15rem` plus a scroller that starts below the day picker and the due row cannot end inside an 812 px or 900 px window. `(180, 780)` on a 375 × 812 phone is inside that box and inside `columnAt`, and capture delivers the release to the chip. One fix for both reports: visible intersection, `elementFromPoint`, the same edges for auto-scroll.

### F2 — A second finger can save the first finger’s block — **Refine: P2, not P1**

`pointerId` is stored and used only for `setPointerCapture` ([planning.vue:395-406](app/pages/planning.vue)). [`onDueMove`](app/pages/planning.vue) and [`onDueUp`](app/pages/planning.vue) do not compare it. `onDueDown` returns when `dueDrag` is already set, so a second press does not replace the task. The second chip’s `@pointerup="onDueUp"` still runs, and `onDueUp` saves `d.task` at `d.day`/`d.start` if the drag is active. A second finger moving across a chip also rewrites `x`/`y`, because every chip calls `onDueMove`.

`onDayDown` ([planning.vue:249](app/pages/planning.vue)) and `onDown` ([planning.vue:118](app/pages/planning.vue)) do not look at `dueDrag`. The spec says that while a due chip is dragging, no other block is moved or drawn. A second contact on an empty slot starts a draft.

This is a direct create before the gesture ends. It needs a second pointer whose `pointerup` hits a chip (or a move that crosses one). The block it writes is the one the draft already shows, unless that second move retargeted it. That is P2, not a broken primary path. The fix is the one Today already uses ([TodayTimeline.vue:124-137](app/components/TodayTimeline.vue)): ignore every move, up and cancel whose `pointerId` is not the origin, and refuse `onDown` / `onDayDown` / a new due press while a due drag or its hold timer is live.

### F3 — Switching person keeps the previous tasks live — **Agree, P1**

Nuxt’s key watcher, when the new key has no cache, initialises it with the previous entry’s data ([node_modules/nuxt/dist/app/composables/asyncData.js](node_modules/nuxt/dist/app/composables/asyncData.js) lines 157–170). `getDefaultCachedData` returns `static.data[key]` off the hydration path (lines 463–466), which is empty for a new key, so `cachedData === void 0` and the old value is copied. The due, block and busy fetches are `useFetch` with a computed query and no custom `getCachedData` ([planning.vue:14-25](app/pages/planning.vue)). The `who` watch only calls `cancelDue`. The chips stay clickable.

`createBlock` then accepts a company task for the new person. [`assertTaskForPerson`](server/services/tasks.ts) rejects only a personal-area task whose owner is someone else ([tasks.ts:33-38](server/services/tasks.ts)). A company task of the person you just left can be planned for the person you just selected, and `planDue` will also read the previous person’s blocks as if they were today’s free hours.

Disable the chips and the button while the due, block or busy fetch for the current `who` and week is still the previous payload. Do not call `freeHour` on that payload. The same gate covers a week change.

### F4 — «Planifica» from another week ignores today’s agenda — **Agree, P1**

I had this at P2. That was low. Every chip on a past week is overdue, and overdue forces `date = today` ([planning.vue:511](app/pages/planning.vue)). `days.indexOf(today)` is `-1`. `taken` filters `p.day === i`, which matches nothing ([planning.vue:512-513](app/pages/planning.vue)). `freeHour([], workday, now)` then proposes the workday start or the next quarter. With the Tuesday in [desktop-light-1-rest.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/desktop-light-1-rest.png) (busy until 12:48, blocks until 15:00), a press at 09:48 from last week proposes 10:00. The dialog does not warn until after the POST. The spec says the hour comes from that day’s blocks and busy time. The same hole is a future week: overdue still retargets to today, which is not in the loaded seven days.

When `i < 0`, GET the existing planned-block and busy lists for that one date, then run `freeHour`. If either read fails, say the availability is unknown and do not pretend the day is empty. Drop the response if `who` or the chosen date changed.

### F5 — Keyboard save does not focus the new block — **Refine: P2**

R8 says the new block is announced and receives the focus. The drag path does both (`dueDropped` plus [`showCreated`](app/pages/planning.vue), [planning.vue:365-369](app/pages/planning.vue)). [`PlanTaskDialog` submit](app/components/PlanTaskDialog.vue) toasts `plannedAt`, closes, and `refreshNuxtData()` ([PlanTaskDialog.vue:38-42](app/components/PlanTaskDialog.vue)). It does not return the id, and the e2e at `d798c21` stops at the block count ([e2e/planning-create.spec.ts](e2e/planning-create.spec.ts), the keyboard test). On the current week the block does appear after the refresh. Focus goes back to the button. Arrow-adjust (user story 2, from the keyboard) does not start.

That is a real R8 gap. It is P2: the block is created and announced. It is not a lost write.

The off-week half is real and is part of this fix, not a reason to call the whole thing P1. Overdue retargets to today (F4). `focusOn` only moves `focusDay` when the date is in `days` ([planning.vue:91](app/pages/planning.vue)). A save from last week leaves the new block off the loaded week, so there is nothing to focus. Scope it to an opening that came from «Vencen»: after one refresh, if the saved date is outside the week, `showDay` that date, then focus `[data-block]`. Do not make every `PlanTaskDialog` (Avui, the palette, a task row) jump the planning page.

### F6 — The slot can stay on the previous hour — **Refine: P2, same machinery as F2**

`aimDue` runs from `pointermove` and from `edgeScroll` only. `onDueUp` takes no event and posts `d.start` ([planning.vue:459-466](app/pages/planning.vue)). A wheel tick moves the grid under a still pointer. The draft is positioned by `dueDrag.start` inside the grid, so it stays on 11:00 and scrolls away; the ghost stays on the pointer, now over 12:00. Release writes 11:00. The spec’s landing mark and the pointer disagree, and the create is direct.

This is P2. The draft still shows the hour that will be saved, if you look at the draft. It is not the phone tab-bar drop, where the finger is on a control and the hour was never on screen.

Call `aimDue` on the scroller’s `scroll` while the drag is active, and run it once more from the `pointerup` coordinates before clearing the gesture. If that point is outside the visible hours, cancel. That is the scroll half of the F2 fix, not a second design.

### F7 — Losing the origin can leave scrolling blocked — **Refine: P2**

Two different sticks:

1. **Click flag.** Esc sets `dueClickBlocked = true` and does not arm the timeout ([planning.vue:473-478](app/pages/planning.vue)). The timeout lives only in `onDueUp`. The ordinary mouse path recovers: capture is still on the chip, so the release’s `pointerup` hits the link, `onDueUp` sees the flag and schedules `setTimeout(…, 0)`, and the click that follows is the one that must not open the task. I do not hold «every Esc kills Planifica». `pointercancel` after Esc does not run `onDueUp` (`@pointercancel` is `cancelDue` only, [planning.vue:650](app/pages/planning.vue)). The flag then stays true. `@click.capture` is on the `<li>`, which wraps the button ([planning.vue:647](app/pages/planning.vue)), so it `stopPropagation`s both the chip and «Planifica», including a keyboard click. Clear the flag on `pointercancel`, on `lostpointercapture`, and on blur of the window. Scope the suppressor to the chip’s click, not the row.

2. **Listeners.** Capacitat, or any unmount of the chip that is not a week or person change, hits the `edgeScroll` early return and leaves the ghost and the non-passive `touchmove`. Cancel when the calendar hides or the origin leaves the document. `lostpointercapture` covers the capture half and does nothing after a normal `pointerup`, because `dueDrag` is already null.

### F8 — A slow refresh snaps the day back — **Agree, P2**

[`showCreated`](app/pages/planning.vue) awaits five reloads and then `focusOn(date)` unconditionally ([planning.vue:365-368](app/pages/planning.vue)). On a phone `focusDay` is the day you see. Drop on Tuesday, tap Thursday while `refresh()` is in flight, and the finished request puts Tuesday back and moves focus. A `who` change during the wait does not invalidate that `focusOn` either: the watch cancels a drag, not an in-flight `showCreated`.

Ignore the focus and the day change when the user has moved day, changed person, or started another create. Still apply the reload.

### F9 — The suggested hour can be off-quarter or already busy — **Agree, P2**

Same defect as my F5, plus the quarter step, which I had missed.

`workday_start` accepts any `HH:MM` ([server/database/schema/core.ts](server/database/schema/core.ts), the check constraint). The dialog’s start field is `step="900"` ([PlanTaskDialog.vue:63](app/components/PlanTaskDialog.vue)). At `d798c21`, `freeHour([], 550, null)` returns 550 (09:10). The field can reject the value the button just proposed.

The busy fallback is the spec break. `from` is `min(max(workday, next quarter), 23:00)` and the function `return from` when the forward scan finds nothing ([planning-grid.ts:108-111](app/utils/planning-grid.ts)). Today at 10:00, workday 09:00, busy 10:15 through midnight: `freeHour([{ start: 615, end: 1440 }], 540, 600)` returns **615**, which overlaps, and does not return **540**, which is free. Today at 23:50 with an empty day: `freeHour([], 540, 1430)` returns **1380** (23:00). The next quarter is 24:00, which does not fit, so the spec’s fallback is the workday start. The HEAD test expects 1380 and comments «there is still a whole hour to offer». That hour started fifty minutes ago. The loaded Tuesday at 15:00 in the dialog shots is the forward scan working, not this fallback.

Snap the search start up to a quarter the field accepts. If the scan from the next quarter finds nothing, return the workday start snapped to a quarter, not `from`. Update the 23:50 test. Do not switch to `firstFree` unless its fallback and its units are changed to this rule; as written it returns `want`.

### F10 — A spring-forward drop saves 03:30 and says 02:30 — **Agree, P2**

Checked with `fromZoned` / `toZoned` / `zonedCandidates` for `Europe/Andorra`. `fromZoned('2026-03-29', 150, tz)` is `2026-03-29T01:30:00.000Z`, which `toZoned` reads back as 03:30 (`minutes: 210`). `zonedCandidates` for 02:30 that day is empty. [`dropDue`](app/pages/planning.vue) uses `fromZoned` and then `hhmm(range.start)`, so the toast and the draft say 02:30 and the POST is 03:30 ([planning.vue:488-492](app/pages/planning.vue)). The time-entry path already throws on this gap ([tests/time-math.test.ts](tests/time-math.test.ts), «a nonexistent spring-forward time is rejected»). The string `time.nonexistent` is already in [ca.json](i18n/locales/ca.json).

The fall-back hour is the same helper picking one instant: `fromZoned('2026-10-25', 150, tz)` is the later occurrence (`01:30Z`); `zonedCandidates` returns both `00:30Z` and `01:30Z`. One fix covers both: if `zonedCandidates` is empty, toast `time.nonexistent` and do not POST; if it returns two, keep the one the rest of planning already prefers, and say the hour the server stored. This is one night twice a year. P2, because the write is silent and the confirm text is wrong. The dialog’s `submitForm` has the same `fromZoned` call; fix the drop, and use the same helper if the dialog is touched for F15.

### F11 — The ghost covers the exact minute — **Agree, P2**

Same as Opus F3 and my F2. One fix: ghost above the pointer, full range in the ghost, dashed box for the duration. Do not leave the range only in the draft label.

### F12 — Toasts cover the block and the next dialog’s buttons — **Refine: P1**

Same shots as Opus F5 and my F1. I hold P1 because [mobile-light-4](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/mobile-light-4-planifica-dialog.png) hides the dialog’s actions, not only the new block. One combined toast, and the teleported stack pinned to the top of the dialog. Dismissing the previous operation’s toast when the dialog opens is a good extra; the anchor is what keeps the buttons visible if a toast is still up.

### F13 — Due chips lose the name in a narrow column — **Agree, and it is P1**

Same as Opus F1. The `title` half is Opus F7. One layout fix, one title-attribute fix.

### F14 — On a phone the hold is hard to discover — **Agree, P3**

`dueDragHint` says «arrossega-la» and does not say to hold ([ca.json:922](i18n/locales/ca.json)). `touchHint` is the block gesture. The help is `max-md:order-last`, under the grid ([planning.vue:581](app/pages/planning.vue)). The first drag without a hold scrolls the page, which is the spec (R7). The button is the alternative and it is on the row.

Put «Mantén premuda la tasca i arrossega-la» in `dueDragHint`. Do not add a visible «Planifica» label beside the icon: the spec’s control is the 24 px button with the accessible name, and the phone row already shows the full title.

### F15 — The two create paths warn differently — **Agree, P2**

`dueOverlap` is «El bloc nou se solapa amb un altre bloc. S’ha creat igual.» `overlap`, which [`PlanTaskDialog`](app/components/PlanTaskDialog.vue) emits after this new button, is «Aquest bloc se solapa amb un altre teu. No s’ha mogut res.» ([ca.json:924](i18n/locales/ca.json) and [ca.json:933](i18n/locales/ca.json)). For a create, nothing was moved. For Biel’s calendar, the other block is not «teu». The button makes this string the keyboard path.

Share the POST and the reading of `{ id, hasOverlap, overlapsBusy }`. Creates use `dueOverlap` and `busyWarning`. Keep the move string on the move path.

The new `catch (e) { toasts.error(e) }` in `dropDue` does not `console.error`. [useToasts.error](app/composables/useToasts.ts) does not either. The error-handling rule requires it on a new catch, with the code and without the task title. One line inside the shared helper. P3 beside the P2 copy fix. `save()`’s catch is the same omission and is older; touch it only if the helper replaces it.

### F16 — Tests can pass without a scroll or a known free hour — **Refine**

Same evidence as Opus F9, same limit. Assert `scrollY` on the swipe, the exact proposed hour against a fixed busy day, `dueDate` after a drop on another column, and the visible-edge auto-scroll. Do not treat a green Chromium run as a WebKit run, and do not make a device lab a finding of its own.

---

## My round 1, re-rated

| Mine | Was | Now |
|---|---|---|
| F1 toasts over the phone dialog | P1 | **P1 holds.** Opus and Astra called it P2. The light dialog shot has no actions. |
| F2 ghost over the draft label | P2 | P2. Fix now includes the range in the ghost, for both pointer types. |
| F3 chip name in the week | P2 | **P1.** The shots are worse than a truncation the spec allowed. |
| F4 tooltip missing the planned sentence | P2 | P2. Unchanged. |
| F5 `freeHour` fallback | P2 | P2, widened by Astra’s 09:10 step. The 23:50 → 23:00 result is still the wrong fallback. |
| F6 «Planifica» on another week | P2 | **P1.** It is every chip on a past week, not an edge. |
| F7 `dueBlockOn` split by a period | P3 | P3. «Planificada. {day}, a les {time}» versus the spec’s one sentence. `Planificada {day} a les {time}`. |
| F8 dialog says you are moving a block | P3 | P3. The string is pre-existing and this dialog never moves a block. Change it to a create sentence; Today and the task row use the same dialog. |
| F9 a second drop while the POST is in flight | P3 | P3. `onDueUp` clears the gesture before `await dropDue`, and unlike QuickBlock there is no `saving` flag. The UI looks idle and the retry is a second hour. Ignore a new due gesture until `showCreated` or the error toast, and leave the draft up. |

---

## Merged findings

### P1

1. **Week column: the chip stops naming the task, and can drop «Vençuda».** Shots `desktop-*-1` and `desktop-*-3`. Wrap under about `10rem` on the day list; keep the time unclipped; put the overdue word outside the truncated span; keep the 24 px button.
2. **The drop target is the scroller’s border box, not the hours you can see.** The phone tab bar accepts a direct create; the auto-scroll-down edge is below the window. Hit-test the visible intersection (`elementFromPoint`, ghost is `pointer-events: none`) and use those edges for auto-scroll.
3. **After a person change, the previous due list is still live and posts for the new person.** Company tasks pass `assertTaskForPerson`. Gate the chips, the button and `freeHour` until due, blocks and busy belong to the current `who` and week.
4. **«Planifica» on a day that is not loaded (every overdue chip off the current week) treats today as empty.** Fetch that day’s blocks and busy. If a read fails, say so. Discard a late response.
5. **One drop can raise three toasts, and inside the dialog they sit on the actions.** One toast per drop. When `ToastStack` moves into a dialog, anchor it to the top of the dialog, not the viewport bottom.

### P2

6. **The ghost covers the landing hour.** Above the pointer, with `HH:MM–HH:MM` in the ghost, on mouse and touch. `cursor: grabbing` on `body` during the drag.
7. **Auto-scroll up is per-frame and its zone covers 09:00 in the opening position.** Speed from the rAF timestamp; zone about 24–32 px.
8. **A wheel or any scroll under a still pointer leaves `d.start` behind.** `aimDue` on scroll and from the `pointerup` point; cancel if that point is outside the visible hours.
9. **A second pointer can POST the first drag, retarget it, or start a draw.** Check `pointerId` on move, up and cancel. Refuse the other two gestures, including during the 350 ms hold.
10. **Esc plus `pointercancel`, or hiding the calendar mid-drag, sticks the click flag or the window listener.** Clear the flag on cancel, lost capture and window blur. Suppress only the chip’s click. Cancel the gesture when the origin or the scroller goes away.
11. **`freeHour` returns an overlapping or off-quarter start, and the 23:50 test locks the wrong hour.** Snap to a quarter the `step="900"` field accepts. If nothing fits from the next quarter, return the workday start (also snapped), not the search start.
12. **A drop in the spring-forward gap stores 03:30 and announces 02:30** (checked: `fromZoned('2026-03-29', 150, 'Europe/Andorra')` → `01:30Z` → 03:30). Use `zonedCandidates`. Empty list: `time.nonexistent`, no POST.
13. **`showCreated` puts the day back when a slower request finishes.** Ignore that focus if the user has moved.
14. **«Planifica» announces the block and does not focus it.** R8. From a «Vencen» opening only: after the refresh, show the saved day if it is outside the week, then focus `[data-block]`.
15. **The keyboard create says «No s’ha mogut res» and «un altre teu».** One create helper; creates use `dueOverlap`. Name the other person in the drop toast when `who` is not you (Opus F6). `console.error` in the new catch, code only.
16. **The mark’s `title` is title and project only.** Append the `long` sentence the sr-only text already has.
17. **e2e never runs the paths above.** Visible-edge scroll without pre-scrolling, swipe changes `scrollY`, other-day `dueDate` plus the short day on the chip, a fixed free hour, second pointer does not POST. No device-lab gate.

### P3

18. **`dueBlockOn` is two sentences.** `Planificada {day} a les {time}`.
19. **The dialog says «Moure un bloc…».** This dialog creates. One create sentence; drop the duplicate from the help paragraph.
20. **The overdue ghost is neutral, and the hold is only described as a drag.** `late` on the ghost. «Mantén premuda…» in `dueDragHint`.
21. **A second drop while the first POST is in flight creates another hour.** A flag until the request settles; keep the draft.
22. **Every pointer move re-renders the page.** Pixel position off the page’s reactive state.
23. **Docs say `firstFree`; the code is `freeHour`.** After 11, make the spec and `docs/decisions.md` name `freeHour`. Fix the comment that says the dialog warns first. The clock-icon sentence: the control is the calendar-plus; update the spec. Extracting the drag from the 779-line page comes after the behavior fixes, not before.
24. **`columnAt`’s `days` parameter has no caller.** Delete it.

### Not findings

- The mark includes a past block of this week. The spec asks for the first block by start.
- An overdue chip on a phone lands on that past day. R1 is the visible day.
- «Desfés» on the drop toast. Out of the spec.
- A physical iPhone run as a merge condition. No WebKit failure is shown.
- Replacing `freeHour` with `firstFree` as the only correct structure. `firstFree` does not implement this fallback.

---

## Scores

| Set | Score | Gap to a 9 |
|---|---|---|
| Desktop light | **6/10** | The week chip has to name the task once `11:00` and the button are there (`desktop-light-3`: «Re… 11:00», Monday «Vençud…»). The ghost has to leave `11:00–12:00` readable (`desktop-light-2`). The tooltip has to carry the planned sentence. The dialog itself is fine: ink border, hard shadow, task in the title, buttons clear of the toasts. |
| Desktop dark | **6/10** | The same three holes. The rose draft, the light ghost and the overdue chip stay readable on the dark ground (`desktop-dark-2`, `desktop-dark-3`). |
| Phone light | **6/10** | The resting chip is the right row (full title, `11:00`, icon). The three toasts hide the new block, the tab bar and Cancel·la / Planifica (`mobile-light-3`, `mobile-light-4`). The drag splits the hour (`mobile-light-2`). A 9 also needs the afternoon reachable, and a release on the tab bar must not create a block. |
| Phone dark | **6.5/10** | Two toasts leave the dialog buttons visible and already touching them (`mobile-dark-4`). They still cover the 13:00 block this drop created (`mobile-dark-3`). Same ghost and the same unreachable afternoon as the light phone. |

`03:00 PM` / `12/15/2026` in the dialog shots is the browser locale of the capture, not a formatter this change added.
