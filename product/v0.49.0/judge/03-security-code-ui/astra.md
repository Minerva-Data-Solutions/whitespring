**Do not ship v0.49.0 yet.** The previous corrections substantially improve the implementation, but two paths can still permanently lose private notes. There are also remaining session-isolation and concurrency defects.

Static review of the supplied diff, supporting files, previous reports and screenshots. No commands or tests were executed.

## F1 — Restart can permanently delete notes saved after confirmation opened

- **Severity:** P1
- **Where:** `app/components/PrivateNotesGate.vue:46–50`, `server/services/well-done/private-notes.ts:51–60,68–92`
- **Evidence:** Restart now correctly captures and checks the vault ID and version. However, creating, editing or deleting a note never changes the vault version. Only replacing its key wrappers increments that version.
- **Why it matters:** Open the restart confirmation in a browser without the remembered key. In another browser where the same vault is unlocked, create an important note or update an existing one. Confirm the original restart. The vault ID and version still match, so the cascading deletion permanently removes the newly saved work. The new regression test covers recovery changing the vault version, which misses ordinary note mutations.
- **Fix:** Include a collection revision in the restart confirmation and increment it transactionally on every note mutation. Require that revision alongside the vault ID and wrapper version when restarting. Test a delayed restart against both a newly created note and an edited note.

## F2 — A refresh can associate an obsolete key with a replacement vault’s notes

- **Severity:** P1
- **Where:** `app/composables/usePrivateNotes.ts:66–75,87–96,119–128,228–239`, `server/services/well-done/private-notes.ts:63–66,80–84`
- **Evidence:** `open()` fetches the vault and selects its key. `readWith()` subsequently fetches every note belonging to the account, without specifying that vault. The notes response contains no vault ID. On a concurrent change, `readWith()` recursively retries with the **same** key and vault. The update endpoint checks ownership and note version, without checking the vault under which the replacement ciphertext was encrypted.
- **Why it matters:** Browser A reads vault V1 and pauses before retrieving notes. Browser B restarts, creates V2 and saves a note. Browser A retrieves V2’s notes and attempts to decrypt them using V1’s key. It displays them as unreadable while retaining V1 as its current vault. The delete control remains available even for unreadable notes. More seriously, an existing edit using an obsolete key has no server-side vault identity check on update. The supplied implementation cannot establish that the key and collection belong together.
- **Fix:** Bind collection reads and note updates to an expected vault ID. Return `409 vault_changed` on mismatch. Restart the entire vault-and-key lookup when the vault changes during a read. Disable destructive actions on a collection whose vault identity has not been established.

## F3 — A stale confirmation can now permanently discard a deliberately retained letter

- **Severity:** P1
- **Where:** `app/components/WellDoneCardItem.vue:47–58`, `server/services/well-done/cards.ts:190–213`, `server/contracts/routes.ts:518–522`
- **Evidence:** Placement still checks only the text version and current place. The author declined the previous round’s placement revision because hanging a letter sends immediately. However, removing one **does** await a confirmation. The new definitive-discard behavior removes both recipient access and the notification.
- **Why it matters:** Tab A opens the removal confirmation for a letter kept in `mine`. In tab B, the recipient hangs it, reconsiders and deliberately keeps it in `mine` again. Tab A confirms the old removal. Both expected values match, so the letter disappears permanently from the recipient’s account. There is no network timing requirement and no one-click undo. This is additional damage introduced by the definitive-discard fix.
- **Fix:** Add a placement revision belonging to the recipient, increment it on every placement change and include it in placement requests. Exclude it from the author’s projection. Preserve the revision across removal for project cards.

## F4 — Password reset leaves private notes and credentials open in other tabs

- **Severity:** P1
- **Where:** `app/pages/reset/[token].vue:4–39`, `app/utils/session-tabs.ts:3–6`, `app/plugins/session-tabs.client.ts:1–4`, `server/contracts/routes.ts:546–548`
- **Evidence:** The password-reset completion contract explicitly closes every session. The reset page adds a warning but no call to `forget()` or `tellSessionChanged()`. The new cross-tab session mechanism is invoked by ordinary login and logout only.
- **Why it matters:** Open a private note in one tab. Complete a password reset in another tab and stop at the login screen. The first tab receives no session-change message. Its decrypted note, remembered key and any open recovery form remain available despite the session having ended. The browser test signs in immediately after resetting, masking this interval.
- **Fix:** After successful reset completion, clear the private-note state and remembered key, and broadcast the session change before navigating to login. Test the interval before signing back in. Separately handle session expiry and remote revocation when the application detects them.

## F5 — Browsers without BroadcastChannel retain the previous account’s private data

- **Severity:** P1
- **Where:** `app/utils/session-tabs.ts:3–6`, `app/composables/usePrivateNotes.ts:38–40,118–128`, `app/plugins/session-tabs.client.ts:1–4`
- **Evidence:** Both cross-tab mechanisms silently become no-ops when `BroadcastChannel` is unavailable. Neither implements a fallback or checks the authenticated identity when a tab becomes visible again.
- **Why it matters:** In a browser or embedded environment without that API, open a private note in tab A. Sign out in tab B and sign in as another teammate. Tab A retains the previous user’s decrypted notes, ordinary cards and dialogs. Removing the IndexedDB key does not clear the key or plaintext already held in memory.
- **Fix:** Provide a fallback session-change signal containing no private data, and revalidate the session on tab restoration or activation. Clear sensitive state before displaying an authenticated page whose session is uncertain. Add a browser test with `BroadcastChannel` disabled.

## F6 — A failed server sign-out can reopen the authenticated application in other tabs

- **Severity:** P1
- **Where:** `app/layouts/default.vue:150–159`, `app/layouts/portal.vue:31–40`, `app/plugins/session-tabs.client.ts:1–4`
- **Evidence:** Both layouts catch and log an unsuccessful sign-out request, then broadcast a session change and navigate to login anyway. Receiving tabs respond by reloading their current authenticated URL.
- **Why it matters:** Have a temporary server failure reject the sign-out request while leaving the session cookie valid. The initiating tab appears signed out. Another tab reloads with the still-valid session and retrieves the previous person’s cards and other authenticated data again. The newly introduced reload behavior makes the failed logout especially misleading.
- **Fix:** Distinguish successful termination, an already-ended session and an unsuccessful termination. On failure, immediately obscure sensitive content across tabs, report that sign-out could not be completed and offer a retry. Do not reload authenticated URLs assuming the session has ended.

## F7 — Cross-tab deletion leaves the private-note editor displaying deleted plaintext

- **Severity:** P2
- **Where:** `app/components/WellDoneForm.vue:24–33,38–59`, `app/composables/usePrivateNotes.ts:66–75,118–128`, `app/components/OpenedKeepsake.vue:9–20`
- **Evidence:** The read-only keepsake dialog now resolves its note against the current collection. The editing dialog still holds the original note object and copies its plaintext into `drafts.private`. It watches `visit`, which ordinary cross-tab deletion and refresh do not increment.
- **Why it matters:** Edit a private note in tab A. Delete it in tab B. After A receives the broadcast and refreshes its collection, the editor continues displaying the deleted text. Saving the obsolete edit returns an error, but the private content stays visible. The previous round explicitly requested invalidation of editing forms as well.
- **Fix:** Watch the edited note’s identity against the current collection and vault. Clear and close the editor when the note disappears or its vault changes. If another tab edits it, preserve the unsaved draft while clearly reporting the conflict.

## F8 — An earlier successful response can overwrite a newer note in memory

- **Severity:** P2
- **Where:** `app/composables/usePrivateNotes.ts:118–128,217–246`
- **Evidence:** The new `changes` counter protects collection reads. `show()` checks only `visit` before applying a completed mutation. It does not compare the arriving note version with the currently displayed version or check whether a newer collection has arrived.
- **Why it matters:** Tab A saves version 2, but its response is delayed. Tab B reads version 2, saves version 3 and broadcasts the change. Tab A refreshes and displays version 3. Its delayed save now completes and replaces that note with version 2. The server still holds version 3, but tab A displays obsolete plaintext and its next edit fails. A delayed creation response can likewise reinsert a note already deleted elsewhere.
- **Fix:** Capture the collection revision before starting each mutation. When it changes during the request, reconcile against a fresh collection instead of applying the old response blindly. Never replace an existing note with a lower version.

## F9 — Vault password verification can become obsolete before the destructive operation

- **Severity:** P2
- **Where:** `server/services/well-done/private-notes.ts:25–29,36–48,55–59`
- **Evidence:** `requirePassword()` independently reads the credential hash and verifies it. The subsequent vault insert, update or deletion runs outside that credential read’s transaction. The vault condition does not include the credential that was verified.
- **Why it matters:** Start a restart or recovery request using the current password. While password verification is running, complete a password reset in another browser. The earlier request can still complete using the previously fetched hash. It can delete the vault or install wrappers using the superseded password after the reset has completed.
- **Fix:** Verify the password, then transactionally confirm that the credential hash remains the one verified before mutating the vault. Serialize that final check with credential changes. Return a conflict if the credential changed.

## F10 — Removing the last card of a page can strand all older cards

- **Severity:** P2
- **Where:** `server/services/well-done/cards.ts:84–90`, `app/composables/useOlderCards.ts:21–31`, `i18n/locales/ca.json:3222–3230`
- **Evidence:** The cursor correction rejects inaccessible cards with `invalid_cursor`. The browser retains the same last card and only displays a toast on failure. There is no recovery for that error and no translation for the new code in the supplied locale changes.
- **Why it matters:** Load 50 pending cards. The author withdraws the fiftieth before the recipient selects “Mostra'n més”. The continuation request fails, and every subsequent attempt uses the same rejected cursor. Older pending letters remain unreachable until the page is refreshed.
- **Fix:** On `invalid_cursor`, refresh the first page and reset pagination, with a localized explanation. Alternatively, use an opaque continuation cursor carrying authorized ordering values so removing the boundary row does not invalidate navigation.

## F11 — The tree dialog offers an Edit button that does nothing

- **Severity:** P2
- **Where:** `app/components/OpenedKeepsake.vue:34–36`, `app/components/WellDoneCardItem.vue:83–86`, `app/pages/well-done.vue:49–58,101–103`
- **Evidence:** `WellDoneCardItem` renders Edit whenever `card.canEdit` is true and emits `edit`. `OpenedKeepsake` handles `changed` and `left`, with no handler for `edit`. The targeted card lookup can open an editable card through this dialog.
- **Why it matters:** Open a direct link to an authored, still-pending letter that is outside the currently rendered collection. The dialog displays Edit. Clicking it or pressing Enter has no effect. The same card is editable through the written collection.
- **Fix:** Forward the `edit` event to the owning form, closing the keepsake dialog appropriately. Where editing is intentionally unavailable, explicitly suppress the action.

## F12 — The new recovery flow can leave a recovery code and password in memory after cancellation

- **Severity:** P2
- **Where:** `app/components/WellDoneForm.vue:50–55,99–104`, `app/composables/usePrivateNotes.ts:20–24,46–49,162–177`, `app/pages/well-done.vue:25–26`
- **Evidence:** Closing the writing dialog clears its drafts and editing state. It does not cancel an outstanding recovery-code offer. That offer retains an extractable key and the entered password in module-level state. The page displays the private-notes gate whenever `unsavedCode` exists.
- **Why it matters:** Begin creating the first private note, enter the password, generate the recovery code and dismiss the writing dialog with Escape. The setup remains active outside the dialog, and its recovery code is still available on the page. Navigating away and returning within the same application session can display it again. The person has dismissed the flow without clearing its secrets.
- **Fix:** Give each setup or renewal flow explicit ownership of its pending offer. Cancel an unconfirmed offer when its owning dialog is dismissed or its page is left. Avoid retaining the password longer than needed.

## F13 — The non-WebGL fallback still announces unavailable keyboard instructions

- **Severity:** P3
- **Where:** `app/components/PersonTree.vue:53–58`, `app/components/TodayTree.client.vue:68–75`, `app/components/HungTree.client.vue:68–77`
- **Evidence:** The fallback label no longer contains the rotation instruction. However, both parent components still render their separate `sr-only` keyboard-help paragraphs unconditionally. Visually hidden text remains available to screen readers.
- **Why it matters:** With WebGL disabled, a screen-reader user navigating the dialog in reading order can encounter instructions to rotate a tree that has no interactive canvas. The previous fix corrected the label, leaving the independent help text in the accessibility tree.
- **Fix:** Render keyboard instructions inside `HungTree`’s supported branch, or expose renderer availability to the parent and conditionally render the help paragraph.

## F14 — Several strips can still have identical accessible names

- **Severity:** P3
- **Where:** `app/composables/useStripLabel.ts:3–9`, `app/components/HungTree.client.vue:71–80`
- **Evidence:** The revised label uses kind, optional author and a timestamp documented as precise to the minute. There is no ordinal or other distinction.
- **Why it matters:** Write two private notes within one minute, or receive two letters from the same teammate within that minute. Their tree buttons have identical accessible names, including in the fallback list. A screen-reader user must open both to distinguish them.
- **Fix:** Append a localized position within the rendered list, such as “2 of 4”. Keep private note text out of accessible names.

## F15 — Enabling reduced motion during use leaves the tree swinging

- **Severity:** P3
- **Where:** `app/components/HungTree.client.vue:24,36–38,57–61`, `app/composables/useTreeView.ts:26–28,68–71,104–105`
- **Evidence:** Both components capture `matchMedia(...).matches` once during setup. Neither listens for preference changes. The CSS media query disables the SVG transition, while JavaScript continues applying swing and camera inertia.
- **Why it matters:** Enable reduced motion at operating-system level while Today remains open. Hovering over strips and dragging the tree continue to animate until the component is recreated.
- **Fix:** Share a reactive reduced-motion preference. When it becomes active, reset existing swing and inertia and request one stationary frame.

## F16 — The verification record remains absent from the supplied change

- **Severity:** P3
- **Where:** `product/specs/well-done.md` OR-6, `e2e/well-done.spec.ts:230–272`, `docs/verification.md` (absent from the supplied diff)
- **Evidence:** The second-round response says results go into `docs/verification.md`. The supplied diff contains no change to that file. The new simultaneous-tab test genuinely exercises delayed confirmation, but its restart scenario recovers the same vault. It does not create a populated replacement vault or change notes without changing the vault version.
- **Why it matters:** The release lacks the required execution record in the material available for review. The existing restart test can pass while F1 remains reproducible.
- **Fix:** Add the missing concurrency cases, execute the relevant suites and record actual results, environment and remaining limitations in `docs/verification.md`.

## What I checked and found right

The following corrections hold in the supplied code under their stated conditions.

| Area | Verified result |
|---|---|
| Restart confirmation | The browser captures the vault before confirmation. The server checks owner, ID and version atomically. Replacement vaults and same-ID wrapper updates invalidate obsolete confirmations. |
| Note deletion | The component captures the original note before confirmation. SQL checks ownership and version together. |
| Vault ownership | Creation and replacement reject a `userId` different from the authenticated actor. |
| Storage denial | Synchronous IndexedDB exceptions are caught in both cleanup attempts. |
| Password recovery | Recovery checks the supplied recovery code or previous password before submitting new wrappers. Renewal now recreates the password wrapper using the supplied current password. |
| Encryption | Fresh 96-bit IVs, random 256-bit keys, independent salts, separate wrapper contexts, authenticated user and note IDs, and non-exportable remembered keys are present. |
| Private drafts | Switching from private to shared does not copy private text into the shared draft. |
| Ordinary card mutations | Card locking precedes the visibility check. Text revisions protect placement, editing and withdrawal. Accepted addressed cards remain closed to their author after removal. |
| Discard privacy | Direct discard removes the recipient’s notice and prevents subsequent recipient reads. The author’s ordinary projection remains unchanged. |
| Project permissions | Project-only cards require current project visibility, including for their authors. Addressed cards redact inaccessible project metadata. |
| Hidden trees | Hiding a recipient’s tree removes addressed cards from ordinary third-party reads and project lists. |
| Pagination | Timestamp and ID provide deterministic ordering. Hidden and nonexistent cursor cards receive the same error. |
| Notices and audit | The supplied creation code passes no card text or project name to notifications. Card audit calls omit bodies. Direct private keeping and discard do not produce separate audit events. |
| Route authorization | All seven private-note and vault contracts require a browser session and a person. The supplied authorization gate rejects bearer tokens and assistants for those routes. |
| Daily rotation | The installation time zone determines Friday and Monday. The new historical-date check covers both cards and notes. Ordinary concurrent first selections serialize on the person’s row. |
| SSR | I found no server-rendered path populating the module-level private plaintext or key state. |
| UI | Pending-load failures have their own error state. Filtered lists defer their empty claim. The recovery field is masked by default. The read-only private-note dialog follows the current collection. |
| Screenshots | The supplied light, dark and mobile views are visually consistent. The mature-tree screenshot shows a visible focus outline and distinguishable strip symbols. |

### Unverified areas

- The first-round report itself was omitted. Its response and the current implementation were available.
- Complete `defineApi`, MCP discovery, assistant execution, transcript persistence, export implementation, audit readers and push delivery workers were omitted. Their full runtime behavior remains unverified.
- Project and membership mutation implementations were omitted. I cannot establish whether their locking fully serializes authorization changes with card creation and mutation.
- Actual 360 px behavior after the corrections, screen-reader output, rear-strip pointer behavior, browser history restoration, suspended tabs and test execution remain unverified.

## Verdict

**Do not ship.** Fix F1–F6 before release. Address F7–F12 and rerun the privacy, recovery and simultaneous-tab tests before closing the review.

The strongest improvements are the server-side ownership checks, immutable confirmation snapshots and definitive discard handling. The remaining release blockers concern changes that those snapshots cannot detect and browser sessions that terminate outside the ordinary logout path.