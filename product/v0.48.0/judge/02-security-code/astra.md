# Whitespring v0.48.0 — Security and code quality review, round 2

**Verdict — Ship after fixing F2, G1, G2 and G3.** The original P0 has been addressed. The publication, revision, file handling and notification changes substantially improve the release. However, reopening still includes generated message text in email, concurrent text submissions can send the wrong answer, changing an access scope can unintentionally remove existing projects, and discarding a draft fails to invalidate an existing editor. I would require another regression pass before production.

Reviewed `main...HEAD` at `b1ed1bd`. The review checkout and requested feature branch pointed to the same commit. The scope contained 256 changed files, 13,638 insertions and 1,982 deletions.

**Verification:** 427 existing tests passed across 28 suites. I also ran 13 temporary tests against an isolated PostgreSQL database, including a populated v0.47.0 upgrade. The temporary tests asserted observed behavior, including defects. All temporary test files and the database have been removed. The working tree is clean.

## 1. Round 1 verification

The principal regression suites were [Portal safety](../../../../tests/portal-safety.test.ts), [Publication integrity](../../../../tests/portal-integrity.test.ts), [Portal access](../../../../tests/portal-access.test.ts) and [Team portal](../../../../tests/portal-team.test.ts).

| Finding | Status | Evidence |
|---|---|---|
| F1 — Project account transfer | **Fixed** | Project changes lock the project and check `hasClientHistory`. Safety tests cover opened, paused, never-opened and historically moved projects. Imports and templates create projects, and area moves update the area. |
| F2 — Generated titles in outbound messages | **Partly** | Immediate events, notices and replies use `outwardTitle`. The reopening digest still uses the generated request title. Reproduced with a temporary test. See G1. |
| F3 — Unconfirmed attachments | **Fixed** | The dialog reloads saved files, checks removal after opening, submits file IDs and uses the committed receipt. The service compares the selected files under lock. The separate text case remains in G2. |
| F4 — Mutable proposed publication | **Fixed** | `bindReviewedRevisions` records the reviewed revisions. Tests cover later edits, preceding proposal operations, future revisions and legacy proposals. |
| F5 — Date changes across publication | **Fixed** | Publication increments the revision. The locked version is checked for outward permission. The OAuth regression test passes. |
| F6 — Live deliverable titles | **Fixed** | Renaming or changing visibility takes the project lock and requires outward permission for published files. Renames invalidate draft reviews. Shared milestone editing follows the owner's decision. |
| F7 — Notices and queued mail after access changes | **Fixed** | `ownNotices` applies current project visibility to reads, counts and marking. `processOutbox` rechecks recipients. Narrowing, revocation, pause and migration tests pass. |
| F8 — Restoring withdrawn documents | **Fixed** | `takenBack` and the locked document checks protect restoration and review. Group and individual withdrawal regressions pass. |
| F9 — Post-commit deletion of stored bytes | **Fixed** | Upload notifications run in the recording transaction. Detached-file removal handles its own errors. Forced notification and filesystem failure tests pass. |
| F10 — Repeated withdrawal of historical values | **Fixed** | Information and contact publications carry predecessor IDs. Withdrawal checks the active publication. Repeated values, independent chains and obsolete histories pass. |
| F11 — Stale discard and orphaned files | **Fixed** | Discard requires the reviewed revision and locks the version before removing its attachments. The concurrent discard test passes. G4 covers the separate effect of discard on an existing editor. |
| F12 — Decisions on obsolete versions | **Fixed** | The keyed transaction locks the project and checks the latest published version before writing the decision. The interleaving regression passes. |
| F13 — Uploads finishing after closure | **Fixed** | Both upload paths call `lockOpenProject` when recording. Tests cover closure, pause, access changes and a closed request during transfer. |
| F14 — Approval and proposal scope | **Fixed** | Conditional publication checks include project visibility. Answer proposal scope requires `isSent`. Both regression cases pass. |
| F15 — Private quota usage in errors | **Fixed** | Quota enforcement retains the full calculation while `overQuota` returns only `limitBytes`. Regression passes. |
| F16 — Internal notice key | **Fixed** | The portal maps explicit notice fields and returns `dedupeKey: null`. Regression passes. |
| F17 — Archived reviewed attachment | **Fixed** | `answerLooked` includes reviewed documents regardless of archive status. The partial-review regression passes. |
| F18 — Resubmitting withdrawn answers | **Fixed** | The locked answer rejects an existing `submittedAt`. Same-key replay returns the stored receipt. Both cases pass. |
| F19 — Link replacement revisions and locking | **Fixed** | Editing takes the project lock, updates the relevant revisions and invalidates a detached replacement. All three integrity tests pass. |
| F20 — Contact edits changing statement attribution | **Fixed** | Separate `clientInfoBy` and `clientContactBy` attribution is updated only when the corresponding fields change. Regression passes. |
| F21 — Comment retries notifying later readers | **Fixed** | Delivery recording and notifications execute inside the keyed transaction. Repeating the reply after adding a reader produces no new notice. |
| F22 — Unicode truncation | **Fixed** | Publication snapshots and conversation titles use code-point-safe truncation. Both boundary tests pass. |
| F23 — Older publication controls | **Fixed** | History pages whole publications using timestamp and UUID ordering. Both the existing long-history test and the populated-upgrade test with equal timestamps pass. |
| F24 — Conversation performance | **Partly** | The badge uses SQL distinct counts and superseded decisions use maps. Conversation lists and messages remain unbounded. `latestAt` still scans versions per ordinary message. |
| F25 — Contact selection queries | **Fixed** | `contactChoices` uses a single eligibility query. The test compares it with the individual validation rule. |
| F26 — Same-name attachment withdrawal | **Fixed** | The grouped projection includes individual timestamps. The dialog adds an ordinal where displayed timestamps coincide and uses the label for confirmation. Service tests and component inspection. |
| F27 — Retrying notification links | **Fixed** | Initial navigation and successful retry both call `open()`. Verified by component inspection. |

**Result:** 25 fixed, 2 partly fixed, 0 wholly unaddressed within the original findings and the verification scope.

## 2. Findings

### G1 — Reopening email reintroduces F2

**Lens:** Security, regression  
**Severity:** P1 — must fix before release  
**Where:** [deliveries.ts:41–69](../../../../server/services/portal/deliveries.ts), [notifications.ts:182–190](../../../../server/services/notifications.ts), [portal-access.test.ts:167–187](../../../../tests/portal-access.test.ts).

**Evidence:** A temporary regression test compared two replies to the same untitled request. The immediate `clientReply` email omitted the original message text. The `clientPublished` reopening email contained it. The existing B18 test explicitly expects the generated title in the reopening email.

**Why it matters:** The two delivery paths disagree about the documented rule for untitled messages. The existing B18 assertion protects the incorrect behavior.

**Fix:** Apply `outwardTitle` when preparing held request replies. Change B18 to expect the neutral label and assert that message text is absent.

### G2 — Concurrent text saves can submit the wrong response

**Lens:** Code quality, data integrity  
**Severity:** P1 — must fix before release  
**Where:** [asks.ts:236–247](../../../../server/services/portal/asks.ts), [asks.ts:303–319](../../../../server/services/portal/asks.ts), [PortalAnswerDialog.vue:150–155](../../../../app/components/PortalAnswerDialog.vue).

**Evidence:** The temporary test saved `First`, then `Second`, for the same reader and ask. Both saves returned the same answer ID. Submitting the first save with its empty file selection succeeded. The committed response contained `Second`.

The dialog saves the text and submits it in separate requests. Only the file selection is bound to the submission.

**Why it matters:** Two open tabs can cause the client to confirm one answer while the team receives another.

**Fix:** Return a draft revision from the save operation and compare it under the answer lock during submission. Return `409 answer_changed` on mismatch. Alternatively, save and submit the confirmed text in one transaction.

### G3 — Switching from all projects to selected projects drops existing grants outside the editor’s scope

**Lens:** Code quality, access management  
**Severity:** P1 — must fix before release  
**Where:** [client-access.ts:114–133](../../../../server/services/client-access.ts), [portal-access.test.ts:277–290](../../../../tests/portal-access.test.ts).

**Evidence:** The existing B20 test starts with an explicitly restricted grant. My additional test started with all-project access, including an existing project outside the editing publisher's visible area. Switching to selected projects removed that existing project from the reader's home.

`unseenGrants` reads only explicit project grant rows. All-project grants have no such rows.

**Why it matters:** An ordinary scope adjustment can interrupt service for another project without the editor knowing it exists. This contradicts the documented preservation rule.

**Fix:** When narrowing an active all-project grant, preserve the existing eligible projects outside the editor's scope before replacing the grant. Keep future projects excluded. Add the all-to-selected case alongside B20.

### G4 — Discarding information leaves stale editors valid and moves timestamps backwards

**Lens:** Code quality, concurrency  
**Severity:** P1 — must fix before release  
**Where:** [items.ts:147–169](../../../../server/services/portal/items.ts), [items.ts:201–214](../../../../server/services/portal/items.ts), [publishing.ts:31–54](../../../../server/services/publishing.ts).

**Evidence:** A temporary test recorded the project version and timestamp after saving a statement. After another team member discarded it:

- The project version remained unchanged.
- `updatedAt` became earlier than its previous value.
- An editor holding the pre-discard version successfully saved another value.

`nextInfoRevision` is initialized once when the module loads. It increments `clientInfoRevision` without incrementing the project version checked by the editor.

**Why it matters:** Discarded work can return through an obsolete editor. Project ordering and change tracking can also use a timestamp from server startup.

**Fix:** Make the revision update a function that produces a fresh timestamp per write. Increment `projects.version` when discarding information or contact drafts. Reuse the existing project-touching logic without double-incrementing withdrawal operations.

### G5 — Restoring a shared file does not release a held reply

**Lens:** Code quality, delivery reliability  
**Severity:** P2 — should fix  
**Where:** [deliverables.ts:45–65](../../../../server/services/deliverables.ts), [deliveries.ts:40–69](../../../../server/services/portal/deliveries.ts).

**Evidence:** I published a file, paused the portal, recorded a team reply, archived the file and reopened the portal. The archived thread correctly remained outside the reopening digest. Restoring the file made the reply readable immediately, but the team still saw `undelivered` and no email was queued. Publishing unrelated news subsequently released the held reply.

**Why it matters:** A reply can remain pending indefinitely, then appear in an unrelated future digest.

**Fix:** Run the existing held-delivery operation when restoring a deliverable with a published version, within the transaction that changes visibility.

### G6 — Replacing an invitation still sends the superseded email

**Lens:** Code quality, delivery reliability  
**Severity:** P2 — should fix  
**Where:** [client-access.ts:40–64](../../../../server/services/client-access.ts), [mail.ts:91–113](../../../../server/services/mail.ts).

**Evidence:** I replaced a pending invitation before draining the outbox. The access service returned one active invitation. A stub mail transport received two emails for the same address. The existing invitation test verifies that the superseded invitation is invalid, without checking the outbox.

**Why it matters:** A customer receives two different invitation links, one of which is already invalid. Delivery order can leave the unusable link as the most recent email.

**Fix:** Associate queued invitation mail with its invitation. Cancel pending mail when replacing or revoking the invitation and check its validity before delivery.

### G7 — An older handled action can undo a newer one

**Lens:** Code quality, concurrency  
**Severity:** P2 — should fix  
**Where:** [threads.ts:63–85](../../../../server/services/portal/threads.ts).

**Evidence:** Two client messages produced timestamps T1 and T2. Marking through T2 removed the conversation from the team's queue. A second team member then submitted the earlier T1 action. The conversation returned to the queue without another client message.

The conflict update unconditionally replaces `handledThrough`.

**Why it matters:** Delayed actions and retries create work the team has already completed.

**Fix:** Only advance `handledThrough`. Use an atomic conditional update or `greatest` and preserve attribution when an older operation changes nothing.

### G8 — The portal promises a version number that has already been used

**Lens:** Code quality, duplicated business rule  
**Severity:** P2 — should fix  
**Where:** [turns.ts:41–45](../../../../server/services/portal/turns.ts), [versions.ts:63–67](../../../../server/services/portal/versions.ts), [PortalTurns.vue:23](../../../../app/components/PortalTurns.vue).

**Evidence:** I requested changes on version 1, published version 2 and withdrew it. Both the team queue and client home reported that version 2 was being prepared. Creating the next version returned number 3.

The turn calculation adds one to the latest visible version. The actual allocator adds one to the highest existing version.

**Why it matters:** The client and team see a promise that the version allocator cannot fulfill.

**Fix:** Derive the upcoming number from the existing numbering rule, accounting for withdrawn versions and prepared drafts.

### G9 — Replaying creation of a discarded ask returns an invalid response

**Lens:** Code quality, API contract  
**Severity:** P2 — should fix  
**Where:** [asks.ts:74–103](../../../../server/services/portal/asks.ts), [routes.ts:600](../../../../server/contracts/routes.ts).

**Evidence:** I created an ask with an idempotency key, discarded the draft and repeated the creation with the original key. The service returned `undefined`. The declared response schema rejected that result.

The keyed transaction stores only the ID, then `teamAsk` assumes that the corresponding row still exists.

**Why it matters:** A legitimate retry from an API client or agent can receive a response outside the documented contract.

**Fix:** Store the complete creation response inside `onceByKey`, or explicitly return a documented missing-resource error when the original draft no longer exists. Keep the original creation single-shot.

### G10 — The client portal summary performs seven additional queries per empty project

**Lens:** Code quality, performance  
**Severity:** P2 — should fix  
**Where:** [client.ts:29–43](../../../../server/services/portal/client.ts), [publications.ts:30–35](../../../../server/services/portal/publications.ts).

**Evidence:** I counted PostgreSQL pool queries during `getClientPortal` using empty projects belonging to one client.

| Projects | Queries |
|---:|---:|
| 1 | 16 |
| 12 | 93 |

The additional 11 projects produced 77 queries. The loop awaits readers, invitations and full draft projections separately for each project. More complex drafts require additional reads.

**Why it matters:** A customer record with many projects accumulates sequential database round trips. The summary also constructs full draft details solely to count them.

**Fix:** Fetch readers and pending invitations for the project set in grouped queries. Give the existing draft-kind registry a grouped count operation. Keep the full detail projections for the project review screen.

### G11 — Publication and opening dialogs allow selections the API will reject

**Lens:** Code quality, contract consistency  
**Severity:** P2 — should fix  
**Where:** [routes.ts:544](../../../../server/contracts/routes.ts), [PortalPublishDialog.vue:32–39](../../../../app/components/PortalPublishDialog.vue), [PortalOpenDialog.vue:19–25](../../../../app/components/PortalOpenDialog.vue).

**Evidence:** A temporary test created 51 valid drafts. The publication contract rejected the selection in both ordinary publication and opening mode. Both accepted 50. Component inspection shows that selection, bulk selection and the final buttons do not enforce or explain the maximum.

**Why it matters:** A publisher can complete a lengthy review only to encounter a validation failure. The opening flow is particularly confusing because several draft kinds share the same limit.

**Fix:** Share the maximum between the schema and both dialogs. Display a selected count, explain the remaining capacity and prevent oversized submissions. Preserve the atomic publication guarantee.

## 3. Migration and delivery verification

I applied migrations 0000–0063, inserted synthetic records representing v0.47.0 and then applied 0064–0071 with the Drizzle migrator.

| Upgrade behavior | Observed |
|---|---|
| Previously enabled portal | Remained open |
| Disabled project with a shared milestone | Became paused |
| Project without prior portal activity | Remained unopened |
| Published statement with a newer draft | Published statement remained visible |
| Published milestone and update | Both remained visible |
| Two published deliverable versions | Both remained visible, only the latest decidable |
| Historical publications | Four records, all marked previously notified |
| Existing publication email opt-outs | Combined preference remained disabled |
| Existing notification and pending email | Project association restored, email reader identified |
| History with equal timestamps | Four distinct publications traversed with page size one |

The existing regression suites also passed for competing publishers, changed publication selections, concurrent submissions, repeated opening, invitation acceptance, held delivery, ZIP construction, proposal approval, client document handling, project moves, imports, templates and MCP tool generation.

The preview service tests passed for live projection parity, unpublished drafts, unsent responses, read-only behavior and finished projects. An isolated middleware test confirmed the same-origin framing header on the two preview modes. The ordinary frame-denial rule was checked in configuration.

Two verification warnings remain. Nuxt reported that the installed Node 25.6.1 runtime is unsupported. PostgreSQL emitted a deprecation warning about overlapping queries on one client. I did not attribute the latter to a particular changed service.

## 4. Marks and limits

| Lens | Mark | Assessment |
|---|---:|---|
| Security | **7.5/10** | Substantial improvement to the known defects. The unresolved outbound-title regression prevents release approval. |
| Code quality | **7/10** | The shared publication registry, projections and regression coverage are strong. Revision consistency, delivery transitions, idempotent responses and query growth still need work. |

**What I did not check:** I limited security work to defensive inspection and verification of previously identified defects. I did not conduct unrestricted vulnerability discovery or exploitation. I did not independently exercise every search, export, audit, webhook or push path. I did not run a production build, browser accessibility suite, physical-device ZIP test, live SMTP, antivirus, external integrations or production-data migration. The migration rehearsal used synthetic records, and the middleware test did not verify final headers through a deployed reverse proxy.

**Release recommendation:** Fix G1–G4, retain permanent regression tests for each, and use the remaining review round to verify those fixes and the final integrated release. No application changes, commits or pushes were made.
