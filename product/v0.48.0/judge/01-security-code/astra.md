# Judge 01 · Security and code quality

## Verdict

Do not ship after OR-6–8 without fixing the cross-company disclosure and the 12 P1 findings. A non-publisher can move an enabled project to another company and expose the former customer’s submitted answers. Other release risks include unreviewed publication, unintended file sharing, stale access, lost uploads and decisions recorded against superseded versions. This review covers OR-1–5 at `04c5fda...1ca22e3`, including existing paths used by the redesigned portal.

## F1 — Changing the project account exposes the previous company’s answers

- **Lens:** security
- **Severity:** P0 blocker
- **Where:** `server/services/portal/asks.ts:160–171`, `server/services/portal/access.ts:22`, `server/services/projects.ts:264–278`, `server/contracts/routes.ts:913–916`
- **Evidence:** The portal checks `eq(projects.clientId, a.clientAccountId)` against today’s owner. Answers are selected by project with `or(isSent, …)` and no originating account. In a service test a member with `canPublish=false` changed only `clientId` on an enabled project using the parsed project contract. A Globex reader with all-project access read the exact text submitted by Acme. The agent approval predicate also returned false for this patch.
- **Why it matters:** The existing project editor can silently transfer confidential client history to a different company. The new answer projection inherits this flaw.
- **Fix:** Block account changes under the project lock once the portal has been opened or client data exists, including while paused. Any supported transfer must isolate prior client records and require explicit publisher approval for the new audience.

## F2 — Generated titles carry client message text into events and email

- **Lens:** security
- **Severity:** P1 must fix
- **Where:** `app/components/PortalWrite.vue:20`, `server/services/portal/index.ts:226–233`, `server/services/portal/conversations.ts:29–31`, `server/services/notifications.ts:155`, `server/services/automations/webhooks.ts:213`
- **Evidence:** The composer omits a title. `title = titleFrom(input.body)` takes up to 80 characters and `emitEvent` includes `title`. A test found the complete short message in `client_request.created.data.title`, the team notice and the mail outbox. The webhook code serializes the event. No webhook was sent.
- **Why it matters:** A private message can reach external integrations and notification previews. This violates the event catalog’s exclusion of client text and the push rule against sending content.
- **Fix:** Keep the excerpt inside authorized conversation views. Store a neutral resource label for untitled messages and use it for events, mail and push, including subsequent replies and status changes.

## F3 — Submission can include files absent from the confirmation screen

- **Lens:** security
- **Severity:** P1 must fix
- **Where:** `app/components/PortalAnswerDialog.vue:24,49–53,68,94–101,118–121`, `server/services/portal/asks.ts:231–235,291–296`
- **Evidence:** The dialog initializes `items` from props once. Upload completion calls `forgetStaleReads()` without updating the parent. `await upload(next, await open())` can also continue after removal while opening. Submit sends no file list and the receipt uses local `ready.value`. A service test reopened a draft with `old.png`, added only `new.png` and submitted. The team received both under the same answer ID.
- **Why it matters:** A stale dialog or second tab can send an attachment the client never saw in that selection. The receipt can understate what was shared.
- **Fix:** Refresh the saved draft on open, check cancellation after awaiting open and submit expected file IDs or a draft revision. Compare under the answer lock, reject mismatches and return the committed receipt.

## F4 — A pending publication proposal follows edits to a mutable version

- **Lens:** security
- **Severity:** P1 must fix
- **Where:** `server/contracts/routes.ts:529`, `server/services/deliverables.ts:114–137,202–205`, `server/services/portal/items.ts:230–238`
- **Evidence:** `publishVersion` passes only kind and ID. The comparison runs only if `revision !== undefined`. A test created a proposal, changed the note as a non-publisher, then ran `approveProposal` with a service-backed executor. The proposal was approved and the client saw the replacement text.
- **Why it matters:** The single-version path can publish a different note, URL or file from the one a person reviewed. Draft editing makes the former ID-only operation unsafe.
- **Fix:** Capture the reviewed revision when constructing the proposal and compare it during publication. Reuse batch checks for single-item reviews and reject stale or unbound proposals for edited drafts.

## F5 — Publication between approval checks and date edits bypasses approval

- **Lens:** security
- **Severity:** P1 must fix
- **Where:** `server/contracts/routes.ts:526`, `server/utils/handler.ts:45–48`, `server/services/deliverables.ts:119–125`, `server/services/portal/items.ts:237–238`
- **Evidence:** The handler evaluates `approvalWhen` before the service locks the version. Publication changes `status` without incrementing `revision`. In a controlled sequence, `needsApprovalFor` returned false for an OAuth publisher editing a draft date. After publication, `updateVersion` accepted that actor’s original revision and changed the live date. This exercised the two checks separately.
- **Why it matters:** An assistant acting for a publisher can change a published deadline without the human approval required by B30.
- **Fix:** Increment the revision on publication. Enforce approval against the locked live row for agent and OAuth calls, allowing only an authorized approval execution.

## F6 — Non-publishers can change live titles and shared milestones

- **Lens:** security
- **Severity:** P1 must fix
- **Where:** `server/services/deliverables.ts:38–44`, `server/services/portal/items.ts:224,237–241`, `server/services/projects.ts:311–322`, `server/contracts/routes.ts:520–522`
- **Evidence:** The title comes from the parent deliverable while the review tracks only `revision: v.revision`. A member without publishing permission renamed the parent after review. Publishing the original batch succeeded with the new title. The same member renamed it again live and changed a shared milestone. Both changes appeared in the client projection.
- **Why it matters:** Existing internal edit paths bypass the new review boundary. A publisher can approve one title while a client receives another, and later edits require no publisher.
- **Fix:** Require publish permission and matching agent approval for changes to visible fields or visibility. Serialize parent edits with publication and invalidate affected draft revisions on rename.

## F7 — Project access removal leaves notices readable and queued mail deliverable

- **Lens:** security
- **Severity:** P1 must fix
- **Where:** `server/services/portal/index.ts:351–358`, `server/services/notifications.ts:268–280,293–302`, `server/services/mail.ts:81–99`
- **Evidence:** After publication and a file reply, I narrowed a reader’s grant to another project. The original project returned 404. `portalNotifications` still returned the private title, `portalUnreadNotifications` returned 2 and `processOutbox` delivered both messages to a stub transport. `ownNotices` does not enforce current portal project access.
- **Why it matters:** A client who retains another project can still learn restricted project activity. Already queued mail also survives loss of access.
- **Fix:** Associate client notices and queued mail with project and recipient. Apply current grant and portal visibility to lists, counts and read operations, and check again before sending.

## F8 — Restoring a withdrawn file makes it visible to other client users

- **Lens:** security
- **Severity:** P1 must fix
- **Where:** `server/services/portal/sent.ts:7–11`, `server/services/client-documents.ts:48–69`, `server/services/portal/index.ts:303–319`
- **Evidence:** `sentDocument()` checks `submitted_at is not null` but omits the `withdrawn_at` condition in `isSent`. After the author took back a group, an ordinary team member restored one document. A second client user saw it in `portalDocuments` while the answer was null. A separate test reviewed a withdrawn file and left both review and withdrawal timestamps on its answer.
- **Why it matters:** Internal archive controls can reverse the client’s withdrawal and expose a file outside its group.
- **Fix:** Require an active sent parent for client lists and downloads. Under the answer lock, reject restoration to client visibility and new reviews of withdrawn groups. Keep any allowed team archive access separate.

## F9 — Post-commit failures delete bytes referenced by committed rows

- **Lens:** code
- **Severity:** P1 must fix
- **Where:** `server/services/portal/index.ts:278–291`, `server/services/deliverables.ts:142–147,178–183`, `server/services/files.ts:186`
- **Evidence:** `await notifyClientFiles(...)` runs after commit inside the catch that calls `discard(stored.storageKey)`. I forced only the client-files notification insert to fail. The upload rejected, the document was listed and its resolved path was missing. The version edit and copy paths also place old-file removal inside the catch that deletes new bytes.
- **Why it matters:** A notification or filesystem error can cause permanent data loss while the database still advertises a downloadable file.
- **Fix:** Restrict cleanup of new bytes to pre-commit failures. Queue notifications atomically and handle removal of old keys separately with retries.

## F10 — Withdrawing project information can bring back withdrawn values indefinitely

- **Lens:** code
- **Severity:** P1 must fix
- **Where:** `server/services/portal/items.ts:89–98,120–129,155–161`, `app/components/PortalHistoryDialog.vue:28`
- **Evidence:** `rows.find(r => isCurrent(r.snapshot))` matches values. After publishing A, B, A, four successive withdrawals produced B, A, B, A in the portal. Contacts use the same lookup. The dialog targets the project ID without identifying the publication being withdrawn.
- **Why it matters:** An operator trying to remove a statement can inadvertently republish it. A stale dialog can also withdraw a newer publication.
- **Fix:** Keep the current publication item and its predecessor by ID for each field group. Require the expected active entry on withdrawal and advance the pointer once under the project lock.

## F11 — Discard loses later edits and can orphan an uploaded file

- **Lens:** code
- **Severity:** P1 must fix
- **Where:** `server/services/portal/publications.ts:90–98`, `server/services/portal/items.ts:115–118,243–245`, `server/services/portal/versions.ts:76–79`
- **Evidence:** Discard accepts `ref: ItemRef` without a revision. I used an old reference to delete newly edited project information. In a second test I held a draft version lock and verified discard was waiting on the parent DELETE after `detachFiles`. I inserted file metadata and bumped the revision as an editor would, then committed. Discard removed the version and left one ownerless file row.
- **Why it matters:** A stale team dialog can destroy someone else’s work. The missed key is also absent from disk cleanup.
- **Fix:** Require the reviewed revision for every discard. Lock and validate the parent draft before collecting its storage keys, then conditionally delete it and check the affected row count.

## F12 — An obsolete version can receive a new client decision

- **Lens:** code
- **Severity:** P1 must fix
- **Where:** `server/services/portal/index.ts:148–162`, `server/services/portal/publications.ts:22–25`
- **Evidence:** `if (latest?.id !== versionId)` runs before `onceByKey`. I blocked the decision on its idempotency insert and verified the lock wait in PostgreSQL. I then published version 2 and released the wait. Version 1 received a new approval visible in its history.
- **Why it matters:** Concurrent publication invalidates the decision screen. A superseded version should be read-only under B7, and its approval could become effective again after withdrawal.
- **Fix:** Take the same project lock as publication inside the keyed transaction. Recheck visibility, project state, approval requirement and latest published version before inserting the comment and decision.

## F13 — Uploads can finish after the project stops accepting writes

- **Lens:** security
- **Severity:** P1 must fix
- **Where:** `server/services/portal/asks.ts:242–252,261–267`, `server/services/portal/index.ts:262–284`
- **Evidence:** `requireOpenProject` and grant validation happen before streaming. Recording an answer file locks the ask and answer but trusts the saved project and account. I began an upload, completed the project, then stored the file. It appeared in the closed project’s draft. The loose-upload path also trusts its original context.
- **Why it matters:** A client can write after closure despite B31. An in-flight transfer also lacks a final check for grant or account changes during streaming. Only closure was reproduced.
- **Fix:** Keep early checks. Revalidate current access, account, open project and applicable request status under consistent locks in the recording transaction. Remove staged bytes on refusal.

## F14 — Approval and proposal checks reveal hidden record state

- **Lens:** security
- **Severity:** P2 should fix
- **Where:** `server/services/deliverables.ts:298–301`, `server/services/portal/asks.ts:121–124`, `server/utils/handler.ts:45–48`, `server/services/proposals.ts:92`
- **Evidence:** `isPublishedVersion` and `isPublishedAsk` query by ID alone. A restricted agent received true from `needsApprovalFor` on a hidden published version whose service returned 404. Separately, `createProposal` accepted a review operation for an unsent answer where `reviewAskAnswer` returned 404.
- **Why it matters:** For a known UUID, approval-required versus missing or proposal acceptance reveals publication status or the existence of a client draft. The tests did not expose its contents.
- **Fix:** Resolve actor-visible resources before computing conditional approval. Use the same active sent-answer predicate for proposal scope and review, with indistinguishable missing-resource errors.

## F15 — Quota errors disclose the size of another user’s pending uploads

- **Lens:** security
- **Severity:** P2 should fix
- **Where:** `server/services/client-quota.ts:32–33,45–46`, `server/services/portal/asks.ts:250`
- **Evidence:** With a 1 MiB limit, one client user staged a private 10-byte file. Another user’s 1 MiB upload preflight failed with `usedBytes: 10` while the team quota view showed zero.
- **Why it matters:** Another account member can measure private draft activity and exact size changes before submission.
- **Fix:** Keep the full usage calculation for enforcement. Return the stable error code and limit without the private usage total.

## F16 — Portal reply notices expose a user UUID in the deduplication key

- **Lens:** security
- **Severity:** P2 should fix
- **Where:** `server/services/notifications.ts:209,224,277`, `server/services/portal/index.ts:354`
- **Evidence:** The key `comment:${commentId}:${r.id}` is projected by `listNotifications`. The portal strips only `actor`. A test found the recipient’s own user UUID inside the returned `dedupeKey`.
- **Why it matters:** B27 excludes user identifiers from portal responses. This leaks the recipient’s internal ID, with no evidence of another user’s ID.
- **Fix:** Use an explicit portal notice projection. Return null for the internal key where required by the existing response schema.

## F17 — Archiving a reviewed file reopens group withdrawal

- **Lens:** code
- **Severity:** P2 should fix
- **Where:** `server/services/portal/sent.ts:14–16`, `server/services/client-documents.ts:53–57`
- **Evidence:** `answerLooked` requires `d.archived_at is null`. In a two-file response, reviewing the first file blocked withdrawal while the parent was still only partially reviewed. After the team archived that file, the client could withdraw the entire group and the ask returned to waiting.
- **Why it matters:** The client can retract an answer after the team has reviewed part of it, contrary to B16.
- **Fix:** Preserve the first review independently of active file counts. Include archived reviewed documents in the withdrawal guard or record a durable first-view timestamp on the answer.

## F18 — Resubmitting a withdrawn answer emits a false completion event

- **Lens:** code
- **Severity:** P2 should fix
- **Where:** `server/services/portal/asks.ts:290–301`
- **Evidence:** The locked answer is checked for content only. A fresh submission after submit and withdrawal reused the old text answer ID, rewrote `submittedAt` and emitted a second `client_ask.answered` event. The team still saw the ask as waiting because `withdrawnAt` remained set.
- **Why it matters:** The client receives success and integrations see work completed although no answer is available.
- **Fix:** Reject previously submitted or withdrawn rows after acquiring the answer lock. Let same-key retries return their original stored result.

## F19 — Link replacements retain stale approval and reverse the lock order

- **Lens:** code
- **Severity:** P2 should fix
- **Where:** `server/services/portal/items.ts:354–360,375`, `server/services/portal/links.ts:37,53–58`
- **Evidence:** Withdrawal sets `replacesId: null` without incrementing the draft version. I withdrew the target after review and the stale replacement still published as a new link. Editing through the original locks original then draft, while publication updates draft then original. The latter deadlock risk is from code inspection.
- **Why it matters:** A reviewer can publish an action with a different effect from the one shown. Concurrent edit and publication can also make PostgreSQL abort one operation.
- **Fix:** Increment the draft version when detaching its target. Take the project lock first for edits and publication, then check the replacement’s own revision before updating it.

## F20 — Editing the contact can auto-select a colleague’s statement

- **Lens:** code
- **Severity:** P2 should fix
- **Where:** `server/services/publishing.ts:39–44`, `server/services/portal/items.ts:106,139`, `shared/utils/portal-drafts.ts:10`
- **Evidence:** Both drafts use `mine: p.clientInfoBy === actor.userId`. In a test Ana wrote the statement, then the administrator set and cleared the contact. `preselectedDrafts` selected Ana’s statement for the administrator as the only remaining draft.
- **Why it matters:** The reviewer can publish another person’s work unintentionally. This contradicts J10 and gives the wrong author in B13.
- **Fix:** Track the last editor separately for statement and contact. Change each attribution only when its own fields change.

## F21 — Retrying a comment notifies readers added after delivery

- **Lens:** code
- **Severity:** P2 should fix
- **Where:** `server/services/comments.ts:34–42`, `server/services/notifications.ts:216–225`, `server/services/client-requests.ts:126–133`
- **Evidence:** `recordDelivery` runs inside `onceByKey`, while `notifyFileReplyToClient` runs after it and fetches current readers. I posted a reply, invited a new reader and repeated the same key. The same comment ID came back and the new reader’s notices increased from zero to one.
- **Why it matters:** Retries change the audience and contradict the original delivery record. A request reply also repeats its notification step outside the keyed operation.
- **Fix:** Determine recipients once and enqueue notices and mail within the original keyed transaction. Suppress recipients who have since lost access at delivery time.

## F22 — Valid Unicode can abort the entire publication

- **Lens:** code
- **Severity:** P2 should fix
- **Where:** `server/services/portal/items.ts:181`, `server/services/portal/conversations.ts:22–25`
- **Evidence:** `u.body.slice(0, 280)` splits UTF-16 code units. I saved 279 ASCII letters followed by 😀 and reproduced a failed publication. The snapshot ends with an unpaired surrogate, which PostgreSQL JSONB cannot store. `cutAtWord` uses the same slicing approach.
- **Why it matters:** An ordinary update can block every item in its batch, with no meaningful correction available to the publisher.
- **Fix:** Truncate by Unicode code point, including word-boundary fallback. Cover a supplementary character crossing each limit.

## F23 — Older live links disappear from the management dialog

- **Lens:** code
- **Severity:** P2 should fix
- **Where:** `server/services/portal/publications.ts:113`, `app/components/PortalHistoryDialog.vue:83–84`
- **Evidence:** The joined history query ends with `.limit(200)` and has no cursor. I published a link followed by four batches of 50 asks. The link was still live on the client project but absent from the history response that supplies edit and withdrawal controls.
- **Why it matters:** The team loses the history controls for content the customer can still use. A batch can also be split at the cutoff.
- **Fix:** Paginate history with a stable ordering and expose all live items independently of the recent history window.

## F24 — The unread badge loads full conversation history and thread work grows quadratically

- **Lens:** code
- **Severity:** P2 should fix
- **Where:** `app/components/PortalUnread.vue:5–6`, `server/services/portal/conversations.ts:45–69,104–122`
- **Evidence:** The badge calls `usePortalTalks` just to count unread threads. The service loads every request body and shared ID, renders Markdown excerpts and sorts the result without a limit. For each decision the thread uses `decisions.slice(decisions.indexOf(d) + 1)` and another search. Static review.
- **Why it matters:** Heavy projects impose increasing database, memory and rendering costs even when the reader only needs a badge. Repeated decisions can make the thread expensive to open.
- **Fix:** Count distinct visible unread threads in SQL. Page conversation summaries and messages, index comments and versions by ID and compute superseded decisions in one reverse pass.

## F25 — Contact selection performs serial queries for every team member

- **Lens:** code
- **Severity:** P2 should fix
- **Where:** `server/services/portal/contact.ts:11–16,25–31`
- **Evidence:** `for (const p of team) if (await findContact(...))` loads an actor and queries project visibility separately for every candidate. The full internal team is selected before filtering. Static review.
- **Why it matters:** Opening the project portal incurs multiple sequential database round trips per employee even for private projects with few eligible contacts.
- **Fix:** Select eligible active people with a set-based membership and project visibility query. Keep the single-contact validation for writes.

## F26 — Same-name group attachments have indistinguishable withdrawal controls

- **Lens:** code
- **Severity:** P2 should fix
- **Where:** `server/services/portal/asks.ts:31–36,174`, `app/components/PortalSent.vue:21–26`, `app/components/PortalAnswerDialog.vue:167–177`, `tests/portal-asks.test.ts:338–346`
- **Evidence:** The J4 test checks timestamps in `portalDocuments`. The UI filters grouped files out of those rows and renders answer files with one group timestamp. Individual rows show name and size, and the withdrawal label uses only `f.name`. Static review.
- **Why it matters:** Two same-size documents with the same name cannot be reliably distinguished before removing one, especially with a screen reader. The passing test misses the projection used by the dialog.
- **Fix:** Expose each group file’s upload time, display it and include a distinguishing ordinal in the accessible action and confirmation. Test the grouped projection and rendered controls.

## F27 — Retrying a failed notification link leaves a blank page

- **Lens:** code
- **Severity:** P2 should fix
- **Where:** `app/pages/portal/requests/[id].vue:6–12`
- **Evidence:** `if (r.value) await navigateTo(...)` runs once during setup. The only template element is `PageError` and its retry handler runs `refresh()` alone. A successful retry clears the error without running the redirect again. Static review.
- **Why it matters:** A client who retries a transient failure from an email or notice loses the route to the conversation.
- **Fix:** Use one redirect function on initial success and after a successful refresh, or watch the resolved request ID and navigate once.

## What I checked and found right

- Ran 150 existing tests across 15 suites on the isolated local `whitespring_judge1` database. All passed. A temporary Vitest loader restricted the test database guard to that exact local host, port and database because its name falls outside the repository’s test-name pattern. I also ran 29 temporary regression probes. They asserted the observed behavior, including failures, with a stub mail transport, a forced notification error and two verified PostgreSQL lock waits.
- The portal ask and ZIP suites rejected other companies, restricted readers, paused portals and revoked access on direct reads. The ask suite also verified competing submissions, parallel same-day reminders, photo content checks, size and quota limits, and cleanup of unsent files.
- The publication suite verified rollback for a changed selected item, keyed retries, competing publishers and append-only history. I traced the route contracts through authorization and proposals, including optional multipart handling, and checked the contract and proposal suites.
- The ZIP suite unpacked Unicode names and bytes with system unzip, checked path sanitization and exercised cancellation. I inspected file access, inline type restrictions, content disposition, CSP and sniffing headers, Markdown rendering and HTTP(S) URL validation with credential rejection.
- I reviewed migrations 0064–0068 and ran migrations on a fresh database. I did not rehearse a populated upgrade, run browser or device tests, contact live services or exercise a live antivirus scanner. UI findings are based on component code and the indicated service tests.
