**Do not ship v0.49.0 yet.** The second round fixes several important defects, but stale browser state can still cause permanent data loss, and sign-out does not reliably remove private information from other tabs.

This is a static review of the supplied implementation, tests, documentation and six screenshots. I did not execute commands or tests. Line references refer to the supplied files.

## F1 — An old restart confirmation can delete a replacement vault

- **Severity:** P1
- **Where:** `app/components/PrivateNotesGate.vue:46–50`, `app/composables/usePrivateNotes.ts:114–121,202–208`
- **Evidence:** The confirmation captures neither the vault ID nor its version. `startAgain()` reads the mutable global `vault` **after** confirmation. A `changed` broadcast can replace that variable while the confirmation is open.
- **Why it matters:** Tab A opens the restart confirmation for V1. Tab B restarts, creates V2 and saves a note. Its broadcasts refresh tab A's vault. Confirming the original dialog can now submit V2's ID with the current password. The server accepts the request and permanently deletes V2. Unmounting the original gate does not cancel the outstanding confirmation promise.
- **Fix:** Capture an immutable `{ id, version }` before opening the confirmation. Pass that exact snapshot through the request. Invalidate outstanding confirmations when the vault changes. Test with two actual tabs and a populated replacement vault.

## F2 — Restart still accepts an obsolete vault version

- **Severity:** P1
- **Where:** `server/contracts/routes.ts:526–529`, `server/services/well-done/private-notes.ts:49–55`, `app/composables/usePrivateNotes.ts:202–208`
- **Evidence:** The author's response says updates and deletion require both ID and version. The restart contract accepts only `password` and `vaultId`. Its SQL checks ownership and ID. Recovery increments the version while preserving the ID.
- **Why it matters:** Two browsers have the same locked vault. One opens the restart confirmation. The other successfully recovers the vault with its recovery code and saves new notes. Confirming the old restart deletes the recovered vault, including those notes. The ID check succeeds.
- **Fix:** Require the expected vault version on restart and include it in the conditional `DELETE`. Reject an outdated confirmation with `409 stale`. Add a regression test covering recovery followed by a delayed restart.

## F3 — Note deletion can still erase an edit made during confirmation

- **Severity:** P1
- **Where:** `app/components/PrivateNoteItem.vue:22–29`, `app/composables/usePrivateNotes.ts:114–121,228–231`, `app/pages/well-done.vue:89–93`
- **Evidence:** `remove()` awaits confirmation and subsequently accesses `props.note`. Cross-tab changes refresh the notes collection. Vue retains the component for the same keyed note ID and updates its props, including `version`.
- **Why it matters:** Tab A opens the delete confirmation for version 1. Tab B saves version 2. The broadcast refreshes tab A. Confirming deletion submits version 2, which the server correctly accepts. The user has permanently deleted an edit they never reviewed.
- **Fix:** Snapshot the note ID and version before awaiting confirmation. Submit that snapshot. Keep the existing server-side version check and test an edit arriving while the confirmation is open.

## F4 — A previous account's cards remain readable after cross-tab sign-out

- **Severity:** P1
- **Where:** `app/composables/usePrivateNotes.ts:114–121`, `app/components/OpenedKeepsake.vue:17–19`, `app/pages/well-done.vue:15–32`, `app/layouts/default.vue:150–159`, `app/utils/read-memory.ts:61–86`
- **Evidence:** The `left` handler clears private-note state. It does not clear the receiving tab's account, card collections or read cache. `OpenedKeepsake` closes only when the displayed item is a private note. The layout clears ordinary reads only in the tab performing sign-out.
- **Why it matters:** Ana opens a pending or privately kept letter in tab A. She signs out in tab B and another person signs in. Tab A still displays Ana's letter. The next person can also inspect the previously loaded collection without making an authorized request.
- **Fix:** Handle session termination at the application level. Clear account-scoped reads, invalidate outstanding requests, close sensitive dialogs and leave authenticated pages in every tab. Cover pending, privately kept and opened cards in the account-switch browser test.

## F5 — A stale tab can create an unusable vault for the next account

- **Severity:** P1
- **Where:** `app/composables/usePrivateNotes.ts:49–61,105–121,138–152,169–181`, `app/components/PrivateNotesGate.vue:74–86`, `app/utils/private-notes/crypto.ts:37–48`
- **Evidence:** `close()` leaves `owner` unchanged. A receiving tab retains its previous `useMe()` identity. Retrying `load()` assigns that identity to `owner`, while HTTP requests use the browser's current session cookie. Vault responses contain no owner identity against which the browser can validate its assumption.
- **Why it matters:** Ana signs out in another tab and Biel signs in. Biel has no vault. In Ana's old tab, retrying the failed gate fetches Biel's empty vault. Setting it up with Biel's current password succeeds on the server, but the browser authenticates both key wrappers using Ana's user ID. On Biel's next normal login, neither his password nor his recovery code can open them. Notes saved through the stale tab become inaccessible.
- **Fix:** Invalidate the receiving tab's authenticated application state on account changes. Bind vault operations to a verified current identity. Include the owner identity in the vault response or obtain it from a fresh session check before creating a vault. Reject mismatches before wrapping or saving keys.

## F6 — Disabled IndexedDB can prevent the user from signing out

- **Severity:** P1
- **Where:** `app/utils/private-notes/key-store.ts:33–45`, `app/composables/usePrivateNotes.ts:57–62,147–152`, `app/layouts/default.vue:150–155`, `app/layouts/portal.vue:30–35`
- **Evidence:** If opening IndexedDB fails, `forgetKey()` calls `settled(indexedDB.deleteDatabase(DATABASE)).catch(...)`. An exception thrown synchronously while accessing IndexedDB or calling `deleteDatabase()` occurs before that promise and its catch handler exist. Both layouts await `forget()` before requesting server sign-out.
- **Why it matters:** In a browser that denies IndexedDB access synchronously, the cleanup promise rejects. Neither layout reaches the server sign-out request. The cross-tab `left` message is also skipped. This affects people who have never created a private note because cleanup runs unconditionally.
- **Fix:** Handle synchronous and asynchronous storage failures together. Ensure cross-tab invalidation runs in `finally`, and ensure storage cleanup cannot prevent server sign-out. Test both layouts with IndexedDB access denied.

## F7 — A pending recovery form retains the old password across sign-out

- **Severity:** P1
- **Where:** `app/components/PrivateNotesGate.vue:11–22,53–57,96–112`, `app/components/NewRecoveryCode.vue:6–13,32–37`, `app/components/WellDoneForm.vue:50–59`
- **Evidence:** The recovery form stores the recovery code or previous password in a component-local ref and renders it in a plain text input. The gate watches `unsavedCode`, which does not change when it is already empty. It does not watch `visit`. The renewal dialog also lacks a session-change handler. The writing dialog closes on a visit change only when editing an existing note.
- **Why it matters:** Open the recovery form, enter the old password or recovery code, then sign out in another tab. The failed-state branch hides the form, but its local values survive while the gate remains mounted. Returning to the locked state can restore the previous recovery field and its contents. An open renewal dialog can also retain its password immediately after sign-out.
- **Fix:** Clear every credential, recovery field and confirmation state on a visit change. Close all private-note dialogs, including setup and renewal. Mask the previous-password input and provide an explicit reveal control if needed.

## F8 — An in-flight vault save can execute after the account changes

- **Severity:** P1
- **Where:** `app/composables/usePrivateNotes.ts:169–181,191–200,210–226`
- **Evidence:** `saveCode()` captures `visit`, then awaits key wrapping before issuing `saveVault()`. The generation check occurs after the server request. `recover()` has the same ordering. `write()` and `rewrite()` obtain their generation inside `show()`, after encryption and request initiation.
- **Why it matters:** Begin first-vault setup, then sign out while the two password derivations are running. A subsequent login changes the browser cookie. The old operation can still submit a vault creation request under the new account. If both accounts use the same password and the second has no vault, the server accepts wrappers bound to the previous account. The later generation check cannot undo that write.
- **Fix:** Capture identity and generation before the first asynchronous step. Check both immediately before every request and before applying its result. Cancel pending operations on sign-out. Bind creation to the intended authenticated user on the server as well.

## F9 — Project-only card mutations authorize before obtaining the lock

- **Severity:** P1
- **Where:** `server/services/well-done/cards.ts:164–182,186–205,209–217`
- **Evidence:** `lockCard()` first calls `getCard()` to establish visibility. It then obtains a separate `FOR UPDATE` lock using only card ID and withdrawal status. The locked row is never checked against current project visibility again. The mutation commits before the final `getCard()` call.
- **Why it matters:** A project-only card's author begins editing while authorized. The request waits for the card lock. Meanwhile, the project moves into another person's personal area. Once the lock becomes available, the edit can commit despite the author having lost access. The subsequent read can return 404 even though the unauthorized mutation succeeded. Withdrawal has no subsequent visibility check at all.
- **Fix:** Establish authorization under the relevant resource locks, following a consistent project-before-card order. Recheck current visibility after acquiring the locks and before mutation. Add concurrent project-move and membership-revocation tests.

## F10 — Changing placement back to an earlier value defeats stale-request protection

- **Severity:** P1
- **Where:** `server/services/well-done/cards.ts:186–205`, `server/contracts/routes.ts:518–521`
- **Evidence:** Placement compares only the current place and the text version. A placement change does not increment the text version. Returning to a previous place therefore restores the exact conditions accepted by an older request.
- **Why it matters:** Tab A prepares `mine → tree`. Tab B hangs the letter and then deliberately returns it to `mine`. Tab A's delayed request now matches `from: 'mine'` and the unchanged text version. The letter becomes visible again despite the more recent decision to keep it private.
- **Fix:** Add a recipient-specific placement revision that survives every transition, including removal and reacceptance. Require it on placement requests. Keep it outside the author's projection so discard privacy remains intact.

## F11 — A discarded letter remains accessible through its notification

- **Severity:** P2
- **Where:** `server/services/well-done/cards.ts:37–41,135–139,196–205`, `app/pages/well-done.vue:48–60`, `i18n/locales/ca.json:264–267`
- **Evidence:** The recipient branch of `isVisibleTo()` ignores `discardedAt`. Discarding retains the notification. The new targeted lookup directly retrieves the card and returns `place: 'none'`, which the UI permits changing back to `tree` or `mine`.
- **Why it matters:** Discard a pending letter after accepting the confirmation that says “No la tornaràs a veure.” Open its original notification. The supposedly discarded letter reappears and can be accepted again. The new targeted lookup introduced an accessible path around the collection's discard behavior.
- **Fix:** Enforce one consistent discard contract. If dismissal is final in the UI, exclude discarded letters from recipient reads and remove their notices within the placement transaction. If restoration is intentional, provide an explicit recovery path and correct both confirmations.

## F12 — Recovery can preserve a wrapper using the obsolete login password

- **Severity:** P2
- **Where:** `app/composables/usePrivateNotes.ts:159–181,185–200`, `app/components/PrivateNotesGate.vue:40–44`
- **Evidence:** `unlock()` accepts whichever password opens the stored wrapper. It does not verify that it matches the current account password. Renewal subsequently reuses `current.byPassword` unchanged, even when a different password is supplied to satisfy the server's password check.
- **Why it matters:** After a password reset, enter the old password in the ordinary unlock form. The notes open. Renew the recovery code using the old password, then supply the current password when the server rejects it. Renewal succeeds while retaining the old password wrapper. Future logins still fail to unlock automatically, and the previous password continues to open the notes.
- **Fix:** When a corrected current password is supplied during renewal, recreate the password wrapper using the unlocked notes key and that verified password. Distinguish ordinary unlocking from password migration in the UI.

## F13 — Cross-tab refresh can restore deleted plaintext in an open dialog

- **Severity:** P2
- **Where:** `app/components/OpenedKeepsake.vue:7–19,30–35`, `app/composables/usePrivateNotes.ts:64–73,114–121,202–208`
- **Evidence:** The opened dialog stores a snapshot of the entire private note. Its watcher closes it only when `visit` changes. A `changed` broadcast performs `read()` without changing `visit`, including after restarting the vault.
- **Why it matters:** Open a private note from Today in tab A. Delete that note in tab B, or restart its vault. Tab A refreshes the collection but continues displaying the deleted plaintext through its independent dialog snapshot.
- **Fix:** Store the selected note's ID and resolve it against the current notes collection. Close the dialog when the note disappears or its vault changes. Apply the same invalidation to open editing forms.

## F14 — A delayed collection read can undo newer local changes

- **Severity:** P2
- **Where:** `app/composables/usePrivateNotes.ts:64–73,105–121,210–231`
- **Evidence:** `readWith()` replaces the complete local collection after fetching and decrypting it. Its only validity check is `visit`, which does not change when notes are created, edited or deleted. Incoming change notifications reuse an existing `opening` promise without scheduling another read.
- **Why it matters:** Start refreshing notes, then delete a note after the server has produced the earlier list. The deletion removes it locally. The older response finishes decrypting and restores it to the collection. The stale result is marked fresh for five minutes. A second change broadcast arriving during the original read can also be lost.
- **Fix:** Track a collection revision independently of the session generation. Discard responses older than a successful mutation and schedule a follow-up refresh when changes arrive during an existing read.

## F15 — A stale withdrawal can remove a newer card revision

- **Severity:** P2
- **Where:** `app/components/WellDoneCardItem.vue:59–66`, `server/contracts/routes.ts:520–522`, `server/services/well-done/cards.ts:209–217`
- **Evidence:** Withdrawal accepts no expected text version. It checks authorship and whether an addressed card was taken. Project-only cards remain withdrawable after acceptance.
- **Why it matters:** An author opens a withdrawal confirmation in tab A. In tab B, they revise the card. Tab A confirms the earlier withdrawal and removes the revised card from every reader's collection. The assistant's destructive confirmation has the same stale-content problem.
- **Fix:** Include the reviewed text version in the withdrawal request and check it under the card lock. Capture that version before displaying confirmation.

## F16 — The daily selection can repeat a card before all others complete their turn

- **Severity:** P2
- **Where:** `server/services/well-done/today.ts:18–33`, `server/services/well-done/turn.ts:6–12`
- **Evidence:** The midnight safeguard checks only the selected candidate's `shownOn`. It does not establish the most recent selection date for the person. The ordering prioritizes unseen candidates before previously shown ones.
- **Why it matters:** With three unseen eligible cards A, B and C, the first request for Tuesday selects A. A delayed Monday request then selects B and records Monday because B has no `shownOn`. Wednesday selects C. Thursday selects B before A, even though B was selected later in real request order. A delayed request has consumed a turn and rewritten the effective rotation. The supplied midnight test assigns a future date to every candidate, missing this case.
- **Fix:** Under the existing per-person lock, reject historical selection writes whenever the person already has a later selection. Store a per-person selection date or check the latest date across both cards and notes. Test a mixture of future, older and unseen candidates.

## F17 — The private-notes fallback fails silently when browser storage is unavailable

- **Severity:** P2
- **Where:** `app/utils/private-notes/key-store.ts:28–30`, `app/composables/usePrivateNotes.ts:74–82,105–112,138–144`
- **Evidence:** The storage layer documents an in-memory fallback. When the freshness window expires, `read()` nevertheless looks exclusively in IndexedDB. `open()` clears the existing in-memory key and notes when no remembered key is found.
- **Why it matters:** Use a browser that permits Web Crypto but denies persistent storage. Unlock the notes successfully. After five minutes, revisit the section or receive another tab's change notification. The application discards a still-valid in-memory key and asks for the password again during the same session. The documented fallback does not last for the page's lifetime.
- **Fix:** Reuse the current in-memory key when the verified owner and fetched vault ID match. Consult IndexedDB when there is no matching in-memory key.

## F18 — A card-list cursor reveals information about inaccessible cards

- **Severity:** P2
- **Where:** `server/services/well-done/cards.ts:81–86`
- **Evidence:** The pagination subquery resolves `after` directly against `well_done_cards` by ID. It does not apply the reader's visibility predicate, withdrawal status or requested collection filter. The outer query applies those restrictions only to returned cards.
- **Why it matters:** Someone who previously knew a card ID can continue using it as a pagination boundary after losing access. An existing hidden card and a nonexistent ID can produce different results. The caller can infer continued existence and relative creation time from their own visible rows.
- **Fix:** Resolve the cursor within the same authorized collection as the main query, or issue a server-generated cursor containing the ordering values from an authorized result. Test inaccessible and nonexistent cursor IDs for equivalent behavior.

## F19 — The recovery form exposes the previous password as ordinary text

- **Severity:** P2
- **Where:** `app/components/PrivateNotesGate.vue:99–104`
- **Evidence:** The combined recovery-code and old-password field has no `type` attribute. HTML therefore renders it as a text input. `autocomplete="off"` and `spellcheck="false"` do not mask the entered characters.
- **Why it matters:** Someone using the supported previous-password recovery method types their login credential visibly on screen. This is especially problematic on shared workstations and during screen sharing.
- **Fix:** Default the field to `type="password"` and offer an accessible reveal control. Alternatively, separate recovery-code entry from previous-password entry.

## F20 — Pending-card load failures are presented as an empty inbox

- **Severity:** P2
- **Where:** `app/pages/well-done.vue:15–19,66–77`
- **Evidence:** The page retains the error from the collection request and discards the error from the pending request. The pending section renders only when its array contains entries.
- **Why it matters:** If `/well-done?box=pending` fails while the ordinary collection succeeds, the page silently hides all letters awaiting a decision. The user receives neither an error nor a retry action for the failed request.
- **Fix:** Capture the pending request's error and render a scoped retry state. Keep the successfully loaded collection available.

## F21 — The filtered collection can incorrectly claim there are no matching cards

- **Severity:** P3
- **Where:** `app/pages/well-done.vue:14–32,94–98`
- **Evidence:** The received and project filters operate on the already-loaded collection page. The empty state depends on `entries.length`, independently of `hasMore`.
- **Why it matters:** A person with 50 recent received cards and an older project card selects “De projecte”. The page says there are no cards while offering a generic load-more button. The matching project card exists.
- **Fix:** Filter by card type on the server before pagination, or defer the empty-state claim until the filtered search has exhausted the collection.

## F22 — Non-WebGL users receive instructions for a control that does not exist

- **Severity:** P3
- **Where:** `app/components/HungTree.client.vue:68–74`, `app/components/PersonTree.vue:53–57`, `i18n/locales/ca.json:339–342`
- **Evidence:** The fallback renders `label` as visible text. `PersonTree` supplies a label telling the reader that the tree can be rotated with the arrow keys. The fallback contains neither a canvas nor a rotation handler.
- **Why it matters:** A keyboard or screen-reader user receives explicit instructions to operate an unavailable control. The accessible fallback list itself works independently of that instruction.
- **Fix:** Separate the tree description from interaction instructions. Render the rotation hint only when the interactive canvas exists.

## F23 — Several private strips have indistinguishable accessible names

- **Severity:** P3
- **Where:** `app/composables/useStripLabel.ts:4–9`, `app/components/HungTree.client.vue:69–80`
- **Evidence:** Private strips are named using only their kind and formatted date. Received strips additionally include the author. Neither includes an ordinal, time or another distinguishing value.
- **Why it matters:** Write three private notes on the same day. All three tree buttons have the same accessible name. A screen-reader user must open them individually to find a particular note. Several letters from the same person on one day have the same problem.
- **Fix:** Include a localized position or sufficiently precise creation time in the accessible name. Continue excluding private note text.

## F24 — The verification record still does not substantiate the claimed fixes

- **Severity:** P3
- **Where:** `e2e/well-done.spec.ts:202–262`, `tests/private-notes.test.ts:37–54`, `product/specs/well-done.md` OR-6
- **Evidence:** The supplied diff contains no `docs/verification.md` change. The browser test titled “starting again in one tab leaves the other one unable to touch the new notes” uses one tab, creates no replacement vault and submits a manually constructed stale request. The service test covers replacement IDs, but uses synthetic wrappers and does not exercise live browser confirmation state.
- **Why it matters:** The test can pass while F1 and F2 remain reproducible. The author's response overstates the browser coverage, and OR-6 requires recorded execution evidence.
- **Fix:** Add genuine simultaneous-tab tests with delayed confirmations and responses, replacement vaults containing readable notes, same-ID recovery, and credential cleanup. Record actual execution results in `docs/verification.md`.

## What I checked and found right

The following round-one corrections hold in the supplied code.

| Area | Verified result |
|---|---|
| Vault updates | SQL now matches user ID, vault ID and version together. An obsolete vault cannot overwrite a replacement through the update endpoint. |
| Vault deletion by ID | A request carrying the old vault ID cannot delete a replacement vault. F1 concerns how the browser obtains that ID. |
| Key renewal | Renewal unwraps the currently open vault and uses its matching key. The earlier direct mixing of a freshly fetched vault with an old key is removed. |
| Initial recovery setup | The server receives no vault creation request before recovery-code confirmation. Reloading before confirmation cannot bypass setup. |
| Private drafts | Separate private and shared draft fields prevent switching audiences from automatically copying private text into an ordinary card. |
| Ordinary card visibility | The SQL predicate now incorporates current project access and tree sharing. Project-only authors lose access when their project becomes inaccessible. |
| Notifications | Card creation supplies an empty title and the author. Neither the card body nor the project name is passed to the notification service. |
| Audit | The supplied card calls omit card bodies. Direct private keeping and discarding generate no separate audit events. |
| Exports | The supplied portable export has no collection for cards, vaults or notes. |
| Assistant confirmation | Discard and withdrawal carry destructive confirmation metadata. The tests cover the conditional discard predicate. |
| Token access | All seven vault and private-note contracts are session-only and person-only. The supplied authorization function rejects tokens and assistants on those routes. |
| Encryption | Fresh 96-bit IVs, random 256-bit note keys, distinct wrapper contexts, user-and-note authenticated context, independent salts and non-exportable remembered keys are present. |
| Storage transactions | The IndexedDB implementation now waits for transaction completion and handles aborts. |
| Note deletion SQL | The server checks note ownership and version atomically. F3 concerns the version selected by the browser. |
| Placement | The new `from` check rejects ordinary competing decisions when the current placement differs from the original one. |
| Pagination | The SQL ordering and continuation use both timestamp and ID. The browser prevents simultaneous load-more requests and rejects responses from replaced first pages. |
| Friday recap | The installation time zone determines Friday and Monday. The weekly query no longer inherits the 50-card limit. |
| Daily selection | The per-person lock serializes ordinary concurrent first selections. The ordinary sequential ordering prioritizes today's choice, unseen items and least recently shown items. |
| SSR | The supplied code initiates private-note loading through client lifecycle callbacks and user actions. I found no server-rendered path populating the shared plaintext refs. |
| Accessibility | Tree and keepsake dialogs use unique IDs and wait for content before opening. Private-note disclosure explicitly transfers focus. The fallback provides native buttons in a list. |
| Motion | Strip swinging and unrolling respect the reduced-motion preference at initialization. The swing calculation has a settling condition. |
| Visual presentation | The supplied light, dark and mobile screenshots show consistent styling. The final mature-tree screenshot shows a visible focus outline and distinguishable strip symbols. |

### Unverified areas

- The complete `defineApi` implementation, MCP tool generation, assistant execution and transcript persistence were omitted. Runtime enforcement and assistant content retention remain unverified.
- Audit-reading endpoints and push delivery workers were omitted. Their complete exposure rules remain unverified.
- Global handling of remote session revocation, browser history restoration and suspended tabs was omitted. I cannot establish whether other application code compensates for those cases.
- The complete renderer initialization was omitted. The new rear-strip hit testing is plausible, but the final screenshot cannot establish pointer behavior across all species.
- Actual 360 px layout, contrast, keyboard traversal, screen-reader announcements, reduced-motion changes during use and test execution remain unverified.

## Verdict

**Do not ship.** Fix F1–F10 before release and rerun the privacy and concurrency tests with real simultaneous browser tabs.

The most important remaining problem is that several operations obtain their identity, vault or version after the user has already made a decision. The database increasingly enforces the right conditions, but the browser can supply newer values than the ones the user actually reviewed.