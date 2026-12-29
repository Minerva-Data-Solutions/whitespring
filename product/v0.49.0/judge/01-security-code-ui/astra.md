**Do not ship v0.49.0 yet.** The implementation has release-blocking privacy and data-loss defects, particularly around vault replacement, concurrent browser sessions and project visibility.

This is a static review of the supplied diff, supporting files and five screenshots. I did not execute commands or tests. Findings below are based on identifiable code paths. Missing dependencies and unverified areas are listed separately at the end.

## F1 — A stale browser tab can replace the encryption keys of a new vault

- **Severity:** P0
- **Where:** `server/services/well-done/private-notes.ts:31–41`, `app/composables/usePrivateNotes.ts:122–129,135–142`
- **Evidence:** Updating a vault checks only `userId` and `version`. Every newly created vault starts at version 1. Neither the recovery request nor the recovery-code renewal request identifies the vault whose key it is rewrapping.
- **Why it matters:** Tab A reads vault V1 at version 1. Tab B starts again, creates V2 at version 1 and writes a new note. Tab A completes recovery using V1's key and the current account password. The update succeeds against V2 because its version also equals 1. V2's notes remain encrypted with their original key, but both stored wrappers now contain V1's key. The new recovery code cannot restore those notes.
- **Fix:** Require `vaultId` alongside `version` for every vault update. Match user, vault ID and version in the same SQL update. Return `409 vault_changed` when the vault identity differs. Add a two-tab regression test that verifies V2's notes remain decryptable.

## F2 — Signing out leaves private notes readable in other tabs

- **Severity:** P0
- **Where:** `app/composables/usePrivateNotes.ts:17–27,35–42`, `app/layouts/default.vue:150–159`, `app/layouts/portal.vue:30–34`, `app/pages/login.vue:17–21`
- **Evidence:** The decrypted notes, recovery code and encryption key live in module-level browser memory. `forget()` clears the current window's variables and the shared IndexedDB store. No mechanism in the supplied implementation informs other tabs that the session ended or the account changed.
- **Why it matters:** Open private notes in two tabs. Sign out in one and sign in as another person. The other tab still holds the previous person's decrypted notes. Even a tied note can be opened locally without another server request. Clearing IndexedDB does not revoke an existing `CryptoKey` reference.
- **Fix:** Broadcast session termination and identity changes across tabs. Clear all decrypted state, pending recovery codes and open private-note dialogs in every receiving tab. Invalidate pending operations and recheck the session when a suspended page becomes visible again. Test two tabs in the same browser context, including a subsequent login by another person.

## F3 — Operations finishing after sign-out can restore private data

- **Severity:** P1
- **Where:** `app/composables/usePrivateNotes.ts:44–68,94–110,122–142,151–163`
- **Evidence:** The `visit` counter protects parts of `open()`, `use()` and `readWith()`. Creation, recovery, renewal and note mutations lack equivalent protection. In particular, `create()` and `renewCode()` assign `vault` and `unsavedCode` after awaited requests. `use()` calls `readWith()` after `rememberKey()` without checking whether the visit changed during storage.
- **Why it matters:** An authenticated vault creation reaches the server. The person signs out before its response arrives. The late response restores the old vault and recovery code in shared memory. `use()` can then capture the new visit number and persist the old key again. A late note decryption can likewise append plaintext after `forget()` emptied the collection.
- **Fix:** Capture an immutable session identity and generation at the start of every asynchronous operation. Check both before every state mutation and storage write, including after IndexedDB operations. Serialize key storage changes with sign-out and cancel outstanding requests where possible. Test delayed responses during sign-out and account switching.

## F4 — A private draft can be submitted as an ordinary plaintext card

- **Severity:** P1
- **Where:** `app/components/WellDoneForm.vue:23–29,60–68,92–116`
- **Evidence:** All three audiences share the same `text` ref. Changing the audience replaces the form wrapper but retains the draft. `send()` chooses encryption or ordinary card submission solely from the current audience.
- **Why it matters:** Select “Per a mi”, write a sensitive private note, then switch to “Per a un projecte”. The private draft remains populated. Publishing sends that text directly to `/api/v1/well-done`, stores it in plaintext and makes it readable by project viewers. The same transfer is possible when switching to a person.
- **Fix:** Keep private drafts separate from ordinary card drafts. Switching out of private mode must never populate a shared form with private content automatically. Clear the private draft when closing its dialog. Add a browser test covering all audience transitions and inspecting outgoing requests.

## F5 — Hiding a tree does not hide its personal cards from project viewers

- **Severity:** P1
- **Where:** `server/services/well-done/cards.ts:26–33,102–116`, `docs/permissions.md:847–850`
- **Evidence:** `isOpenTo()` accepts a personal card whenever a shared hang exists and the reader can see its project. It never checks `shareWorkTree`. Only `listTreeCards()` checks that preference. `listProjectCards()` uses `isOpenTo()` directly.
- **Why it matters:** Ana sends Bru a project-linked card. Bru hangs it and subsequently hides his tree. Carla, another project member, gets an empty response from Bru's tree endpoint but still reads the personal card from the project endpoint. This contradicts the documented visibility rule.
- **Fix:** Include the recipient's current tree-sharing preference in the shared-personal-card visibility predicate. Preserve ordinary project cards' independent visibility. Test both endpoints after toggling sharing off and back on.

## F6 — Authors retain access to project cards after losing project access

- **Severity:** P1
- **Where:** `server/services/well-done/cards.ts:33,80–87,117–121,153–168,187–197`, `docs/permissions.md:845–849`
- **Evidence:** `isVisibleTo()` grants unconditional access to the author of any non-withdrawn card. Project visibility only controls the project fields and the third-party branch of the predicate.
- **Why it matters:** Bru writes a project-only card. The project moves into Ana's personal area. Bru's written collection still returns its body. He can also edit it if nobody has taken it, or withdraw it. The confirmed project visibility rule and the brief require current project access. The supplied project-move test creates precisely this situation but never checks Bru's access to his project-only card afterward.
- **Fix:** Require current project visibility for project-only cards, including their authors and mutations. Preserve the explicit recipient exception for addressed cards. Reconcile the conflicting “authors always” statement in the permissions documentation with the confirmed decision.

## F7 — Starting again can permanently erase a replacement vault

- **Severity:** P1
- **Where:** `server/services/well-done/private-notes.ts:44–48`, `app/composables/usePrivateNotes.ts:145–149`, `server/contracts/routes.ts:526–529`
- **Evidence:** `DELETE /me/private-vault` takes no vault identity or version. Its SQL deletes whichever vault currently belongs to the authenticated user. The database cascades the deletion to all its notes.
- **Why it matters:** Tab A opens the recovery screen for an inaccessible vault. Tab B starts again, creates a replacement and writes new notes. Confirming the old dialog in tab A deletes the replacement and its readable notes. The confirmation described the old vault.
- **Fix:** Require the expected vault ID and version on deletion. Delete conditionally and reject stale confirmations. Refresh the recovery screen before offering another destructive action.

## F8 — Notification records retain project names after access is revoked

- **Severity:** P1
- **Where:** `server/services/well-done/cards.ts:135–143`, `i18n/locales/ca.json:6405–6410`
- **Evidence:** Card creation passes `project?.name` as the notification title without a project ID for authorization checks. The localized notification headline does not use the title. The card projection separately removes the project name when access is lost.
- **Why it matters:** A recipient loses access to a project or the project moves into a personal area. The card correctly returns `project: null`, while its notification still contains the original project name in storage. This creates a second, unnecessary copy outside the card's visibility rules. The supplied notification test covers only a card without a project.
- **Fix:** Send an empty title for this notification kind and retain only the author, card ID and destination. Test a project-linked notification before and after a project move, including the notification API response.

## F9 — A stale tab can attach ciphertext encrypted with the previous vault's key to a new vault

- **Severity:** P1
- **Where:** `app/composables/usePrivateNotes.ts:135–142,151–155`
- **Evidence:** `renewCode()` fetches the currently existing vault, unlocks its password wrapper and assigns the updated vault to the global `vault` variable. It never replaces the global `key`. `write()` subsequently combines `vault!.id` with encryption using `key!`.
- **Why it matters:** Tab A has V1 open. Tab B starts again and creates V2 using the same account password. Tab A renews the recovery code. It reads V2 and successfully renews its code while retaining V1's encryption key. The next note is accepted into V2 because its vault ID is current, but it is encrypted with V1's key. Reloading makes it unreadable.
- **Fix:** Treat vault identity and encryption key as a single immutable state. Reject renewal when the fetched vault differs from the open vault. Require reopening before writing again.

## F10 — Two placement requests can override a newer privacy decision

- **Severity:** P1
- **Where:** `server/services/well-done/cards.ts:165–184`, `app/components/WellDoneCardItem.vue:43–53`
- **Evidence:** Placement checks only the card's text version. Changing `tree`, `mine` or `none` never changes that version. The row lock serializes requests but does not detect stale placement decisions.
- **Why it matters:** Two tabs display the same pending card. In the first, the recipient discards it or chooses to keep it private. The second submits an earlier decision to hang it. Both requests succeed, and the latter makes the card public to eligible viewers. The same issue affects delayed retries.
- **Fix:** Add a recipient-specific placement revision or equivalent compare-and-set condition. Keep this revision separate from the author-visible text version so discarding remains undiscoverable. Return `409 stale` when the recipient's decision has changed.

## F11 — The assistant can discard cards without destructive confirmation

- **Severity:** P1
- **Where:** `server/contracts/routes.ts:518–521`, `tests/assistant.test.ts:387–391`, `app/components/WellDoneCardItem.vue:43–48`
- **Evidence:** Withdrawal has `confirm: 'destructive'`. Placement has no confirmation metadata, even when `place` is `none`. The human interface explicitly confirms that operation. For a personal card, discarding removes it from every recipient-facing list.
- **Why it matters:** The in-app assistant can discard a received card directly. The person gets no confirmation and the UI provides no way to recover it from a discarded collection. This bypasses the repository's rule for destructive assistant actions.
- **Fix:** Mark placement as destructive with `confirmIf` restricted to `place === 'none'`. Update the closed-list test and verify that `tree` and `mine` remain direct operations.

## F12 — Daily selection is not atomic across concurrent requests

- **Severity:** P2
- **Where:** `server/services/well-done/today.ts:18–27`, `server/services/well-done/cards.ts:94–99`, `server/services/well-done/private-notes.ts:84–90`
- **Evidence:** Selecting the next card, selecting the next note and recording the winner are separate database operations. There is no per-person transaction or lock protecting the choice. The age cutoff also advances with each request.
- **Why it matters:** Two requests straddle the instant when an unseen note becomes eligible. The first selects an already-seen card. Before it records the result, the second sees the newly eligible note and selects it. Both mark different items for the same day and return different answers. Requests crossing midnight can also overwrite a later `shownOn` with an earlier date.
- **Fix:** Serialize selection per person in a transaction. Read both candidates and record the winner through that transaction. Prevent older requests from moving `shownOn` backward. Add concurrent tests around the eligibility boundary and local midnight.

## F13 — The Friday recap silently drops cards beyond 50

- **Severity:** P2
- **Where:** `server/services/well-done/cards.ts:20,72–77,90–91`, `server/services/well-done/today.ts:34–36`, `app/components/TodayWellDone.vue:52–67`
- **Evidence:** `listReceivedSince()` inherits the default page limit of 50. The recap endpoint provides neither a continuation cursor nor an indication that more cards exist.
- **Why it matters:** A person who receives 51 cards during the week sees only the newest 50 in Friday's recap. The interface describes the result as everything received since Monday.
- **Fix:** Add explicit pagination or continuation metadata to the recap and provide access to the remaining cards. Test with more than 50 eligible cards.

## F14 — Older pending cards cannot be reached from the section or their notices

- **Severity:** P2
- **Where:** `app/pages/well-done.vue:15–19,44–49,58–65`, `server/services/well-done/cards.ts:72–87`
- **Evidence:** The pending list loads one page of 50 cards. Only the collection uses `useOlderCards()`. Notification navigation searches the currently rendered DOM once during mounting.
- **Why it matters:** With 51 pending cards, opening the oldest notification cannot locate its card. The user must process newer cards before the oldest becomes available. A previously accepted card can also be missing because of the persisted filter or pagination.
- **Fix:** Paginate pending cards independently. Add an authorized single-card read or equivalent targeted lookup for notification links. Handle query changes and show a clear unavailable state for withdrawn cards.

## F15 — Timestamp-only pagination skips cards and late responses mix lists

- **Severity:** P2
- **Where:** `server/services/well-done/cards.ts:72–76`, `server/contracts/routes.ts:247–248`, `app/composables/useOlderCards.ts:10–19`
- **Evidence:** SQL sorts by `createdAt` and `id`, but the next page uses only `createdAt < before`. The browser also appends every completed pagination request without checking whether its original list is still active or another request is already running.
- **Why it matters:** Cards sharing the boundary timestamp disappear from pagination. The supplied seed itself creates identical timestamps. Separately, switching from the collection to written cards while “Load more” is pending can append the old collection response to the written list. Repeated clicks can duplicate rows.
- **Fix:** Use a cursor containing both timestamp and ID with matching SQL ordering. Track the active list generation, discard stale responses and disable concurrent pagination requests.

## F16 — Private-note reads are unbounded and repeated unnecessarily

- **Severity:** P2
- **Where:** `server/services/well-done/private-notes.ts:50–53`, `app/composables/usePrivateNotes.ts:44–50,82–91`, `app/components/TodayTree.client.vue:52–55`, `app/components/TodayWellDone.vue:11–12`
- **Evidence:** `listNotes()` returns every encrypted note. `readWith()` decrypts the entire result concurrently with `Promise.all`. `load()` deduplicates only requests currently in progress. Today invokes it from two components, and opening a private-note gate invokes it again.
- **Why it matters:** A growing collection makes ordinary navigation download and decrypt the full private archive repeatedly, even when Today needs only a few strips or no private daily note. This also increases the amount of plaintext held in memory.
- **Fix:** Add bounded pagination and targeted reads for the daily note and recent strips. Reuse already-open state for the same verified session and vault. Decrypt additional notes on demand.

## F17 — No-WebGL browsers lose all tree strips

- **Severity:** P2
- **Where:** `app/components/HungTree.client.vue:42–49,61–70`, `app/composables/useTreeView.ts:55–64,119–139`, `app/components/PersonTree.vue:51–57`
- **Evidence:** `useTreeView()` exposes `supported`, but `HungTree` ignores it. Without a renderer, `request()` returns immediately. Consequently, `onBuild` never populates `hangs`, and the accessible HTML list is never rendered.
- **Why it matters:** A browser without WebGL receives a blank tree and no strip buttons. In another person's tree, successfully fetched cards have no alternative reading path. The canvas still invites keyboard interaction.
- **Fix:** Render the same labeled strip buttons in a non-graphical list when rendering is unsupported. Remove the inactive canvas from keyboard navigation. Test with WebGL disabled.

## F18 — Visible rear strips cannot be clicked through the transparent canvas

- **Severity:** P2
- **Where:** `app/components/HungTree.client.vue:36–39,43–45,61–67,74–77`
- **Evidence:** Rear strip buttons receive `z-index: 1`. The full-size canvas sits above them at `z-index: 5` and accepts pointer events everywhere. Canvas transparency affects painting, not pointer targeting.
- **Why it matters:** A strip visible beside or beneath the crown can respond to a click as though the user tapped the tree. The multi-species screenshot shows exposed rear strips, especially around the smaller trees. Keyboard focus can rotate them forward, but direct pointer interaction is inconsistent.
- **Fix:** Separate visual depth from hit testing. Keep accessible hit targets reachable over transparent regions, or provide an equivalent visible strip selector. Test clicks on rear strips across all five species.

## F19 — Dialogs reuse HTML IDs and open before their accessible content exists

- **Severity:** P2
- **Where:** `app/components/TaskTeam.vue:85–87`, `app/components/TeamForest.vue:48`, `app/components/PersonTree.vue:32–45`, `app/components/OpenedKeepsake.vue:9–12,21–26`
- **Evidence:** `TaskTeam` creates a `PersonTree` directly and another through `TeamForest`. Their dialogs use fixed `person-tree-title` and `keepsake-title` references. Both components set reactive content and call `showModal()` synchronously while the title and close button are inside `v-if`.
- **Why it matters:** On opening, the browser can run its dialog focus algorithm before Vue inserts the heading and close control. The dialog can initially lack its accessible name or a useful focus target. Fixed IDs also make the components unsafe when multiple instances have content.
- **Fix:** Generate IDs with `useId()`. Set the content, await `nextTick()`, then call `showModal()` and focus the intended control. Verify initial focus and accessible names in both nested and standalone dialogs.

## F20 — Untying and retying notes removes the focused control

- **Severity:** P2
- **Where:** `app/components/PrivateNoteItem.vue:26–34`, `app/components/TodayWellDone.vue:41–46`
- **Evidence:** The untie button is conditionally replaced with a paragraph. The retie button is also removed when activated. Neither path explicitly transfers focus or announces the newly available text.
- **Why it matters:** A keyboard user activates a private note and loses the focused element. A screen-reader user has no reliable announcement of the revealed content and may need to navigate back to find it.
- **Fix:** Keep a stable disclosure button with `aria-expanded` and `aria-controls`, or explicitly transfer focus to the revealed text and back to the restored control. Apply the same behavior to Today.

## F21 — The recovery confirmation can be bypassed by reloading

- **Severity:** P2
- **Where:** `app/composables/usePrivateNotes.ts:19–20,94–110`, `app/components/PrivateNotesGate.vue:56–66`
- **Evidence:** Vault creation persists both wrappers and remembers the usable key before the person confirms saving the recovery code. The outstanding confirmation exists only in the volatile `unsavedCode` ref.
- **Why it matters:** Create a vault, then reload before saving the recovery code. IndexedDB unlocks the vault automatically, and the browser permits writing notes without ever completing the required confirmation. The original code is no longer available.
- **Fix:** Persist a non-secret setup-completion state with the vault. Prevent note creation until confirmation. After an interrupted setup, offer a fresh recovery code before permitting the first write.

## F22 — IndexedDB operations report success before the transaction commits

- **Severity:** P2
- **Where:** `app/utils/private-notes/key-store.ts:9–24`
- **Evidence:** `inStore()` awaits the individual `IDBRequest` success event and immediately closes the database connection. It never awaits the transaction's `complete` event or handles a subsequent abort. Removal errors are reduced to a console message.
- **Why it matters:** Sign-out can proceed believing the remembered key was removed even if the transaction later aborts. A failed storage operation can likewise leave the user believing the key will survive a reload.
- **Fix:** Resolve write and deletion operations only after transaction completion. Handle aborts explicitly. If removal fails, invalidate the remembered key against the ended session and warn the user that local cleanup failed.

## F23 — Concurrent note deletion can erase a newer edit

- **Severity:** P2
- **Where:** `server/services/well-done/private-notes.ts:67–81`, `app/composables/usePrivateNotes.ts:160–163`, `app/components/PrivateNoteItem.vue:14–20`
- **Evidence:** Note updates enforce `version`. Permanent deletion checks ownership and ID only.
- **Why it matters:** Tab A opens the deletion confirmation for version 1. Tab B saves important changes as version 2. Tab A confirms and permanently removes version 2 without seeing it.
- **Fix:** Include the expected version in the deletion request and SQL predicate. Return `409 stale` when the note has changed and require a fresh confirmation.

## F24 — The interface contradicts the actual behavior of privately kept cards

- **Severity:** P3
- **Where:** `i18n/locales/ca.json:241–260`, `app/components/TodayTree.client.vue:52–62`, `server/services/well-done/cards.ts:80–87`
- **Evidence:** The Catalan status and success message describe `mine` as “Guardada, fora de l'arbre”. The collection includes shared and unshared hangs, and Today renders both on the owner's tree. The specification explicitly requires this behavior.
- **Why it matters:** Choosing “Despenja-la” leaves the strip visible on the owner's tree while the interface claims it was removed. Users may reasonably suspect their privacy choice failed.
- **Fix:** Describe `mine` as visible only to the owner. Explain that keeping it removes it from the team's view while retaining it on the owner's tree.

## F25 — Recovery instructions contradict the implemented recovery options

- **Severity:** P3
- **Where:** `i18n/locales/ca.json:315–333`, `app/composables/usePrivateNotes.ts:122–129`
- **Evidence:** The recovery-code help calls the code the only way to reopen notes after changing passwords. `recover()` also accepts the previous password, as the separate recovery form and deployment documentation explain.
- **Why it matters:** Someone who misplaced the code but remembers the old password may believe their notes are permanently inaccessible and consider starting again unnecessarily.
- **Fix:** Make the setup, recovery and reset instructions consistently describe both recovery methods.

## F26 — The verification record and schema documentation are incomplete

- **Severity:** P3
- **Where:** `docs/data-model.md:1–4,304–315`, `product/specs/well-done.md` OR-6, `e2e/well-done.spec.ts:95–177`
- **Evidence:** The data-model introduction still identifies migration 0072 as the latest, while the implementation adds 0073–0075. The supplied diff contains no update to `docs/verification.md`. The private-note browser test signs out and signs back into the same account, without exercising a second person's session.
- **Why it matters:** The release cannot demonstrate completion of its own mandatory privacy verification. The existing test misses the cross-account and simultaneous-tab failures in F2 and F3.
- **Fix:** Update the schema introduction and verification record. Add the missing concurrency, replacement-vault and second-person browser tests. Record actual execution results before marking OR-6 complete.

---

## What I checked and found right

These conclusions are based on static inspection, without claiming that the tests passed.

| Area | Verified behavior |
|---|---|
| Encryption | The implementation generates a random 256-bit notes key and a fresh 96-bit AES-GCM IV for each encryption operation. |
| Authenticated context | Note encryption binds the user and note IDs. Key wrappers bind the user and distinguish password from recovery. |
| Recovery code | The 32-character alphabet supports the stated 140 bits of randomness. Independent salts and 600,000 PBKDF2-SHA-256 iterations are implemented. |
| Remembered key | `keepable()` imports the remembered key with `extractable: false`. The storage layer does not persist note plaintext. |
| Ordinary recovery | Incorrect recovery credentials return before updating the vault. Successful recovery rewraps the existing notes key. |
| Note ownership | Note reads, updates and deletes constrain access through the actor's vault. Creation checks the supplied vault ID and obtains a database lock. |
| Token restrictions | All seven private-note and vault contracts specify `auth: 'session'` and `personOnly`. The supplied access test includes them in the session-only list. |
| Card recipients | Creation rejects inactive people, company agents, clients, the author and recipients without project visibility. |
| Card editing | The row lock and text-version check protect concurrent edits and prevent accepting changed text. |
| Discard privacy | `takenAt` remains set after an accepted card is discarded. The author's projection does not directly expose `discardedAt`, and ordinary private placement changes do not generate audit events. |
| Notifications | Card bodies are absent from the supplied notification and audit calls. Email is disabled by default, including when the first preference change enables push only. |
| Calendar | Friday and Monday are calculated using the installation time zone. The ordinary sequential turn ordering prioritizes today's selection, unseen items and least recently shown items. |
| SSR | Private-note loading is initiated through browser lifecycle callbacks and user actions. I found no supplied server-rendering path that populates the module-level plaintext refs. |
| Accessibility | Strip buttons use native HTML inside a list, with labels that omit private text. The visual categories use recognizable symbols alongside color. |
| Motion | The strip swing and unrolling animation respect the reduced-motion preference at initialization. The ordinary animation has a settling condition. |
| Visual design | The supplied light and dark Today views, opened cards, mobile forms and five species maintain a consistent visual language. The screenshots show no obvious horizontal page overflow. |

## Unverified areas

The following dependencies were omitted from the supplied material. I have not promoted assumptions about them into findings.

- **Audit and export visibility.** The complete `audit.ts`, audit-reading services and `export-data.ts` are needed to establish which actors can inspect card metadata and whether every export excludes the new tables.
- **Notification exposure.** The full notification projection, bell rendering and delivery workers are needed to determine exactly where the retained project title in F8 becomes visible.
- **MCP and assistant enforcement.** The complete authorization, MCP generation, assistant execution and transcript-storage implementations are needed to verify runtime exclusion of private routes and retention of card content.
- **Session expiration and revocation.** The authentication middleware and global session lifecycle are needed to verify cleanup after remote revocation, inactivity and browser history restoration.
- **Runtime accessibility.** Exact keyboard focus order, screen-reader announcements, touch behavior, contrast measurements and WebGL-disabled rendering require execution. Screenshots alone cannot establish them.
- **Test execution.** No test output, typecheck output or updated verification record was supplied.

## Verdict

**Do not ship.** Fix F1–F11 before release, then verify the vault and session behavior with two simultaneous browser tabs and two different accounts.

The encryption implementation has a sound basic structure. The release blockers are primarily in how the application associates keys with vaults, handles asynchronous session changes and enforces visibility across different access paths. Those failures can expose private information or permanently destroy readable notes.