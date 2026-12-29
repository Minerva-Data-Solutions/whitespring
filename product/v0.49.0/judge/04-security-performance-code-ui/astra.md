## F1 — An expired session can leave private notes readable after the server rejects access

- **Severity:** P1
- **Where:** `app/composables/usePrivateNotes.ts:105–125,153–159`, `app/composables/useToasts.ts:37–43`, `app/pages/well-done.vue:27–33,87–92`
- **Evidence:** `keepOpening()` handles every failed vault or collection read by setting `state` to `failed`. It retains the key, vault, decrypted notes and IndexedDB entry. The collection renders `notes` independently of that state. The expiry cleanup in `useToasts()` only runs for errors explicitly passed to it. Even that path omits `tellSessionChanged()`.
- **Why it matters:** Open the private collection, reset the account password in another browser, then trigger a private-note refresh after the five-minute freshness period. The server rejects the request, but the previous plaintext remains available in the first browser. This is a separate failure from the acknowledged lack of support for browsers without `BroadcastChannel`. It happens with the channel available.
- **Fix:** Centralize handling of authenticated requests rejected with `unauthenticated`. Immediately clear the current private state, remove the remembered key, invalidate ordinary reads and notify the other tabs. Apply it to background vault reads as well as explicit actions. Test remote revocation while a note is open.

## F2 — Cancelling recovery-code renewal can still leave the password and key in memory

- **Severity:** P2
- **Where:** `app/components/NewRecoveryCode.vue:11–35`, `app/components/PrivateNotesGate.vue:10–12`, `app/composables/usePrivateNotes.ts:169–185`
- **Evidence:** `renewCode()` waits for password derivation and then installs a global offer containing the password and an extractable key. Its only cancellation check is `visit`, which changes when notes close. Escaping the renewal dialog clears its local password field but does not invalidate the operation. The gate’s unmount cleanup cannot cancel an offer that has yet to be created.
- **Why it matters:** Submit the correct password for a new code and immediately press Escape or leave the page while derivation is running. When it finishes, the cancelled operation can publish the recovery code and retain its secrets. The new cancellation test waits for the initial code to appear before closing, so it misses both asynchronous cancellation and renewal.
- **Fix:** Give each setup and renewal operation a cancellation identifier. Invalidate it on cancellation, dialog dismissal and page disposal. Check it before installing the offer. Transfer ownership explicitly to the confirmation gate on successful renewal.

## F3 — A successful save can destroy the next draft

- **Severity:** P2
- **Where:** `app/components/WellDoneForm.vue:38–55,89–104,137–143`
- **Evidence:** `save()` awaits the request and unconditionally closes the component’s current dialog on success. Escape, the backdrop and Cancel remain available during the request. `open()` accepts another draft immediately, and `clear()` removes both drafts.
- **Why it matters:** Submit a card on a slow connection, close the dialog, reopen it and start another card or private note. When the first response arrives, it closes the new dialog and erases the new text. The first save succeeds, so there is no error indicating that the second draft was lost.
- **Fix:** Capture a dialog generation when saving. Only close or clear the dialog if that generation is still active. Prevent changes to the submitted draft while its request is pending, or preserve subsequent edits.

## F4 — A completed collection refresh can still be overwritten by an older mutation response

- **Severity:** P2
- **Where:** `app/composables/usePrivateNotes.ts:66–76,119–136,230–250`
- **Evidence:** `show()` compares the `changes` counter before applying a response. Broadcast messages and mutations increment it, but `readWith()` can replace the entire collection without incrementing it. Creation always prepends its result, and editing replaces the matching item without checking its displayed version.
- **Why it matters:** Delay a successful creation response. While it is pending, let an ordinary refresh retrieve the newly created note. The original response then prepends the same note again, producing duplicate entries with identical Vue keys. A refresh that retrieves a newer edit made in another browser can similarly be overwritten by an older response. The new two-tab test exercises the broadcast path, which does increment the counter.
- **Fix:** Track a revision for every installed collection snapshot, including ordinary refreshes. Reconcile late mutations against that revision. Insert by identity and never replace a displayed note with a lower version.

## F5 — Today keeps deleted private notes indefinitely after changes in another browser

- **Severity:** P2
- **Where:** `app/components/TodayTree.client.vue:52–64`, `app/components/TodayWellDone.vue:11–14`, `app/pages/today.vue:54–67`, `app/composables/usePrivateNotes.ts:153–159`
- **Evidence:** Both Today components load private notes on mount. Subsequent Today refreshes reload ordinary cards through the `serverNow` watcher, but never call `loadNotes()` again. The five-minute freshness limit is checked only when `load()` runs. Broadcast messages reach tabs of the same browser.
- **Why it matters:** Leave Today open on a laptop. Delete a note or restart the vault from another device. Return to the laptop after an hour. Today refreshes its server data, yet the tree can still display and open the deleted note from memory. A newly selected private daily note can also appear locked because the collection has not been refreshed.
- **Fix:** Revalidate private notes when Today becomes visible, using the existing freshness check. Compare the vault identity and collection revision before fetching ciphertext again. Refresh immediately when the server selects a previously unknown daily note.

## F6 — Removing a project card erases its placement revision

- **Severity:** P2
- **Where:** `server/services/well-done/cards.ts:68–80,195–220`, `server/database/schema/well-done.ts:35–46`
- **Evidence:** `placedAt` comes from the current hang row. Removing a project card deletes that row. Its placement therefore returns to `null`, indistinguishable from a card the person has never taken. The text version remains unchanged.
- **Why it matters:** Open an untouched project card in tab A. In tab B, hang it and deliberately remove it. Return to the old tab A and select Hang. The original `placedAt: null` passes and the card becomes visible on the person’s tree again. No simultaneous requests are required. The addressed-card regression test covers `mine → tree → mine`, where the row survives.
- **Fix:** Preserve a per-person placement revision across removal, for example with a retained placement row that records an inactive state. Keep inactive placements out of collection and tree queries. Add a `none → tree → none` regression test.

## F7 — Private-note update and deletion can target a replacement vault when a note ID is reused

- **Severity:** P2
- **Where:** `server/services/well-done/private-notes.ts:91–122`, `server/contracts/routes.ts:525–529`, `app/composables/usePrivateNotes.ts:245–257`
- **Evidence:** The browser supplies the note ID. Restart deletes the old notes, freeing their IDs. Creation accepts a previously used ID in a new vault. Update and deletion check the current account, note ID and version, with no expected vault ID.
- **Why it matters:** Create note X under vault A, retain a version-1 deletion request, restart, and create X under vault B through the supported API. The old deletion request removes the replacement note. An old update can replace its ciphertext with text encrypted under the previous key. This requires deliberate ID reuse, so the ordinary random-ID browser flow has low exposure. The server guarantee claimed in the round-three response nevertheless does not hold.
- **Fix:** Require the expected `vaultId` on update and deletion. Check it against the vault locked by `touchVault()` and include it in the note mutation predicate. Test reuse across a populated replacement vault.

## F8 — The private collection renders every note even when the user only needs a page

- **Severity:** P2
- **Where:** `server/services/well-done/private-notes.ts:80–86`, `app/composables/usePrivateNotes.ts:66–75,127–136,162–167`, `app/pages/well-done.vue:27–33,87–95`
- **Evidence:** The server returns every note. The browser decrypts every ciphertext concurrently, and the Private filter creates a `PrivateNoteItem` for every result, including its SVG, controls, watchers and handlers. Opening notes after login also retrieves the entire collection regardless of the destination page. Each initialized receiving tab rereads and decrypts the collection after a broadcast.
- **Why it matters:** At the measured 1,000 notes, one read returns 366 KB. Three receiving tabs process about 1.1 MB and 3,000 decryptions per change. The Private filter mounts 1,000 interactive cards at once. The reported 8 ms measures Node decryption and excludes browser rendering, layout and memory. The earlier response accepted a complete read for small collections. The supplied benchmark now represents the size at which the unbounded rendering and repeated transfers deserve attention.
- **Fix:** First limit the rendered private collection to the existing 50-item page size. Separate unlocking the key from retrieving the notes. Use the vault revision for revalidation and invalidate inactive tabs until they need the data. Introduce paginated ciphertext reads with a targeted daily-note lookup as the collection grows.

## F9 — The tree redraws every second while idle and can animate continuously during a stationary drag

- **Severity:** P2
- **Where:** `app/pages/today.vue:25–32`, `app/components/TodayTree.client.vue:53–72`, `app/composables/useStripLabel.ts:7–18`, `app/components/HungTree.client.vue:28–44,57–63`, `app/composables/useTreeView.ts:60–77,97–113`
- **Evidence:** Today updates `nowMs` every second. `TodayTree` calls `stripsOf(keepsakes)` directly during rendering, creating a fresh array. `HungTree` derives another array and its watcher requests a frame. Separately, dragging leaves `view.spin` unchanged between pointer movements. The strip motion applies that same nonzero push every frame, while the camera only decays spin when dragging has ended.
- **Why it matters:** An idle Today page schedules approximately 3,600 unnecessary tree redraws per hour, including when the strip contents are unchanged. Drag horizontally and hold the pointer still without releasing it. The strips can keep requesting WebGL frames indefinitely because the constant push sustains their tilt. Both costs occur with a single user and become more noticeable on a battery-powered device.
- **Fix:** Compute the labeled strips once per actual keepsake or locale change. Consume each drag impulse once, separately from release inertia. Add a browser assertion that the frame count stabilizes during idle time and during a stationary drag.

## F10 — Every Today refresh starts another collection request

- **Severity:** P3
- **Where:** `app/components/TodayTree.client.vue:52–57`, `app/pages/today.vue:54–67`, `app/utils/read-memory.ts:61–86`
- **Evidence:** The `serverNow` watcher calls `refresh()` after every new Today response. Explicit refreshes bypass the ordinary fresh-entry and in-flight reuse branches. Returning to the tab, changing a task, moving a block or refreshing the timer can therefore trigger another six-card query.
- **Why it matters:** The measured six-card request costs 18 ms median and 26 ms p95, essentially the same as requesting 50 cards. A team member refreshing Today 30 times generates 30 additional collection requests even if no card changed. The cost is a separate browser round trip and repeated database work on a frequently used page.
- **Fix:** Refresh strips after card mutations and on visibility restoration when stale. Remove the dependency on every server timestamp. Retain the existing initial read.

## F11 — Keyboard focus is lost when collection, project or Friday actions remove their button

- **Severity:** P3
- **Where:** `app/components/WellDoneCardItem.vue:26–35,83–87`, `app/pages/well-done.vue:41–46,87–92`, `app/components/ProjectWellDone.vue:22–27`, `app/components/TodayWellDone.vue:65–73`
- **Evidence:** Placement buttons are keyed by their destination. Moving a card changes or removes the focused button. The collection’s `changed` handler only reloads data. Project and Friday handlers also reload without restoring focus. The collection’s removal fallback chooses the pending heading whenever any pending cards exist.
- **Why it matters:** Use the keyboard to take down a card in the middle of a collection. Its focused button disappears and the browser loses that position. Removing a collection card can instead send focus to an unrelated pending section. The existing keyboard test covers accepting the last pending card.
- **Fix:** Preserve the affected card’s identity and focus its replacement action or article. When the card disappears, focus its next sibling, previous sibling or its own section heading.

## F12 — The WebGL fallback can display seven strips

- **Severity:** P3
- **Where:** `app/components/TodayTree.client.vue:57–62`, `app/components/HungTree.client.vue:17–20,70–76`
- **Evidence:** `newest` contains up to six items. A daily card outside those six is prepended without truncating the result. The WebGL branch slices the resulting array, while the fallback iterates over the original `strips`.
- **Why it matters:** With six recent items and an older daily card, disabling WebGL produces seven buttons. This exceeds the specified maximum and makes the fallback show a different collection from the ordinary tree.
- **Fix:** Apply the maximum after inserting and deduplicating the daily card. Use the bounded collection in both rendering paths.

## F13 — The required verification record is still absent from the supplied diff

- **Severity:** P3
- **Where:** `product/specs/well-done.md` OR-6, `product/v0.49.0/judge/03-security-code-ui/response.md` F16, `docs/verification.md` (absent)
- **Evidence:** The response says the verification record was added. The supplied diff excludes migration snapshots and `product/`, but includes other changed documentation files and no change to `docs/verification.md`.
- **Why it matters:** The release evidence cannot establish which new regression tests ran successfully. The browser test named for opening replacement notes only restarts the vault and checks for the initial setup screen. It never creates and opens a populated replacement vault.
- **Fix:** Include the actual verification record and execution results. Extend the replacement-vault browser test to create a new vault containing a readable note.

## What I checked and found right

| Area | Verified result |
|---|---|
| Restart | Ordinary note creation, editing and deletion update the vault timestamp inside the mutation transaction. Restart locks the vault and compares that timestamp before cascading deletion. |
| Credential changes | Password verification happens before the transaction. The credential hash is subsequently checked under a shared row lock before vault changes. |
| Vault reads | Collection reads specify the expected vault. A missing vault triggers a fresh vault-and-key lookup. |
| Encryption implementation | The supplied browser code uses fresh IVs, independent salts, separate wrapping contexts, authenticated account and note identities, and non-exportable remembered keys. Private drafts remain separate from shared drafts. |
| Explicit session transitions | Login, successful logout and password reset send session-change notifications. Failed logout reports the failure and stays on the authenticated page. |
| Ordinary card races | Card mutations lock the card before checking visibility. Text versions prevent publishing an edited card from an obsolete screen. Existing addressed placements retain their revision when moving between `mine` and `tree`. |
| Discard privacy | Direct discard removes recipient access and the notice. The ordinary author projection remains unchanged. Previously accepted cards remain closed to editing after removal. |
| Project permissions | Project-only cards require current project visibility, including for their author. Addressed cards redact inaccessible project metadata. Hidden trees suppress addressed cards from third-party reads. |
| Contracts | All seven private routes require a session and a person. The supplied authorization code rejects bearer tokens and assistants. Company agents and clients are excluded from card operations. |
| Notices and audit | Creation passes neither body nor project name to notifications. Email and push default to off. The card audit calls omit bodies. |
| Daily selection | The installation time zone determines Friday and Monday. Normal concurrent first selections serialize on the person’s row. The historical-date guard checks cards and notes. |
| Interface | The targeted editor event is connected, cursor failure restarts pagination, deleted notes close their editor, duplicate strip names receive numbers, and fallback keyboard instructions are conditional. The mature-tree screenshot shows a visible focus outline. |

### Performance checks without additional findings

| Area | Assessment at the supplied scale |
|---|---|
| Pending, written and project lists | Appropriate leading recipient, author and project indexes exist. Cursor ordering is deterministic. The measured 9–18 ms medians do not justify speculative indexes. |
| Collection and team trees | The user index and composite hang primary key support the relevant lookups. The correlated visibility check has a measured improvement. Actual execution plans remain unverified. |
| Daily selection | Ordinary enabled reads add three SQL statements. An initial selection can reach nine, excluding transaction control. Candidate ordering grows with the person’s eligible collection. The measured 12 ms median difference is acceptable at the supplied size. |
| Friday recap | Work grows with cards received that week. Returning all of them is an explicit requirement. No evidence demonstrates a problematic weekly volume for this team size. |
| Lock duration | Password derivation is outside the transaction. Card mutations serialize by card, and daily selection by person. No measured contention justifies changing these locks. |
| Tree hit testing | `isClearAt()` redraws and reads a pixel only for a possible rear-strip tap. It is absent from the ordinary animation loop. No demonstrated latency warrants replacing it. |
| Layout and motion | Canvas dimensions are read before the per-strip style writes. Projection is bounded by six strips. Reduced motion is consulted during drawing. The implementation of `reducedMotion()` was omitted, so repeated `matchMedia` allocation remains unverified. |
| Bundle and cleanup | The reported compressed additions are small. The renderer and resize observer are disposed on unmount. The broadcast channels are window-scoped singletons. No accumulating per-navigation listener leak was established. |

### Unverified areas

The complete `defineApi` implementation, MCP discovery and execution, assistant transcript persistence, export implementation, audit readers, push workers, credential-reset transaction and project-membership mutation code were omitted. Their end-to-end guarantees remain unverified.

The screenshots support visual review of the earlier implementation. They cannot establish current 360 px behavior, actual screen-reader output, browser history restoration or frame timing. No commands or tests were executed.

## Verdict

**Do not ship until F1 is fixed.** Resolve F2–F7 before releasing private notes and placement changes. Address the avoidable rendering and request costs in F8–F10, then record the executed regression results.

The measured database performance is acceptable for the intended team size. The principal remaining risks are browser session isolation, asynchronous operations outliving their owners, and stale state replacing newer data.