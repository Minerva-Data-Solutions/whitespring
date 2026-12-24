# Whitespring v0.48.0 — Final security and code quality review

**DO NOT SHIP. Two P1 findings remain.** A previously transferred project can expose a former client's approval and identity. A publication review can retain its selection when a colleague replaces the selected draft, allowing the replacement to be published without being selected.

Both were reproduced against isolated PostgreSQL using synthetic data. Neither requires a redesign.

| Assessment | Score |
|---|---:|
| Security | **7.5/10** |
| Code quality | **8.0/10** |
| Release readiness | **Blocked** |

Reviewed `b1ed1bd...ed25849b`, covering 70 files, 782 insertions and 233 deletions, excluding product material and migration metadata.

## 1. Verification of previous findings

| Finding | Status | Evidence |
|---|---|---|
| G1 — Generated titles in reopening mail | **Fixed** | [deliveries.ts:66](../../../../server/services/portal/deliveries.ts#L66) applies `outwardTitle`. The existing regression and my concurrent same-key reopening test produced neutral digests without message text. |
| G2 — Concurrent text submissions | **Partly** | [asks.ts:247–256](../../../../server/services/portal/asks.ts#L247) returns a content revision, checked under lock at line 321. Concurrent saves, stale revisions and simultaneous same-key submission passed. An explicitly empty revision is ignored. H9. |
| G3 — Hidden grants lost when narrowing access | **Fixed** | [client-access.ts:119–135](../../../../server/services/client-access.ts#L119) preserves existing unseen business projects for active universal grants and explicit grants. Existing tests cover later projects and another account. |
| G4 — Stale editors after discard | **Fixed** | [items.ts:151–173](../../../../server/services/portal/items.ts#L151) produces a fresh timestamp and increments the project version. Both information and contact discard regressions passed. |
| G5 — Held replies on restored files | **Partly** | [deliverables.ts:57–65](../../../../server/services/deliverables.ts#L57) releases held replies during restoration. The ordinary case and simultaneous restoration passed. A concurrent archive can still lose delivery. H3. |
| G6 — Superseded invitation mail | **Partly** | [mail.ts:90–122](../../../../server/services/mail.ts#L90) drops invalid associated invitations. Competing invitations, two workers, acceptance, revocation and replacement of a locked pending row passed. Existing rows remain unassociated after upgrade. H5. |
| G7 — Older handled action overriding a newer one | **Fixed** | [threads.ts:84](../../../../server/services/portal/threads.ts#L84) advances the timestamp conditionally. Concurrent actions and an older retry preserved the newer actor and timestamp. |
| G8 — Incorrect upcoming version number | **Partly** | [turns.ts:41–49](../../../../server/services/portal/turns.ts#L41) now uses the numbering query. The file review receipt still calculates the next number independently. H6. |
| G9 — Replaying creation of a discarded ask | **Fixed** | [asks.ts:77–78](../../../../server/services/portal/asks.ts#L77) returns the standard 404. The regression confirmed that replay creates nothing. |
| G10 — Repeated project-summary queries | **Fixed within accepted scope** | [client.ts:24–41](../../../../server/services/portal/client.ts#L24) groups readers and invitations. Measured one query for each at both 1 and 12 projects. Total queries fell from the previous 93 to 71 at 12 projects. Per-project draft counting is explicitly accepted. |
| G11 — Oversized publication selections | **Fixed** | Both [publication](../../../../app/components/PortalPublishDialog.vue#L109) and [opening](../../../../app/components/PortalOpenDialog.vue#L66) dialogs disable submission above the shared limit of 50 and explain the excess. Contract boundary tests passed. |
| U1 — Editing changes publication selection | **Partly** | Parent-owned selection fixes the original unchecked-item substitution. [keptTicks](../../../../shared/utils/portal-drafts.ts#L19) still preserves a selection across replacement of the underlying revision. H2. |
| U3 — Superseded decisions in conversation summaries | **Partly** | [conversations.ts:74–104](../../../../server/services/portal/conversations.ts#L74) includes later uncommented decisions and filters their authors by account. The ordinary regression passed. Withdrawn decisions remain unmarked in summaries, and mixed clocks can reverse ordering. H7 and H8. |
| U5 — Preview with no readers | **Partly** | [PortalPreview.vue:54](../../../../app/components/PortalPreview.vue#L54) labels samples, and the portal header replaces the anonymous avatar. The client record identifies blocked work, but can misstate whether an invitation exists. H10. |
| U7 — Success toast blocks another upload | **Fixed in code** | [ToastStack.vue:44–51](../../../../app/components/ToastStack.vue#L44) makes ordinary notices transparent to pointer events. Interactive notices restore pointer events and retain keyboard and hover handling. |
| U8 — Receipt lacks a route to the submitted answer | **Fixed in code** | [PortalAnswerDialog.vue:171–184](../../../../app/components/PortalAnswerDialog.vue#L171) reloads the answer and moves focus into its detail view. Both client and team views include the original instructions. |
| U9 — Same-name uploads cannot be distinguished | **Fixed functionally** | [sent-times.ts](../../../../shared/utils/sent-times.ts) distinguishes minute, second and remaining ties. Labels are reused for accessible actions and withdrawal confirmation. The implementation has a measurable performance problem. H11. |
| U13 — Contextual wording and notice titles | **Fixed in ordinary flows** | Ownership wording, date formatting, instructions, contact choice and Markdown presentation changed as requested. [notifications.ts:142–164](../../../../server/services/notifications.ts#L142) adds the project to neutral request titles. Existing mail, event and rendered-HTML regressions passed. |

**F2 is fixed** through G1. **F24 remains accepted** under the explicit scope of this review.

## 2. Findings

### H1 — Historical account transfers expose the previous client's decision

**Severity — P1, must fix before release**

**Where** — [index.ts:67–82](../../../../server/services/portal/index.ts#L67), [versions.ts:18–24](../../../../server/services/portal/versions.ts#L18), [turns.ts:27](../../../../server/services/portal/turns.ts#L27), [portal-safety.test.ts:149–169](../../../../tests/portal-safety.test.ts#L149).

**Evidence** — I extended the existing synthetic historical-transfer regression to compare the conversation, complete thread, deliverable and home projections.

| Projection observed by the succeeding account | Result |
|---|---|
| Conversation summary | Former client's decision excluded |
| Complete thread | Former client's messages and decisions excluded |
| Deliverable detail | `approved`, with the former client's name |
| Home | No pending approval |

The existing account-transfer guard prevents new transfers through the normal service. The historical compatibility case remains relevant because the release explicitly supports projects moved before that guard existed.

The decision lookup used by deliverables and turns selects the latest decision for each version without the account restriction already used by conversations.

**Why it matters** — A client can receive another company's representative's name, decision and decision time. An earlier company's approval also determines the current company's outstanding work.

**Fix** — Apply the existing account-scoping rule to client-facing decision reads before selecting the latest decision. Use that same scoped result for live deliverables, home and preview. Preserve unrestricted internal history. Extend the existing historical-transfer regression to cover these projections together.

### H2 — A replacement draft inherits a previous publication selection

**Severity — P1, must fix before release**

**Where** — [portal-drafts.ts:3–20](../../../../shared/utils/portal-drafts.ts#L3), [ProjectPortal.vue:54–55](../../../../app/components/ProjectPortal.vue#L54), [ProjectPortal.vue:91–96](../../../../app/components/ProjectPortal.vue#L91), [PortalPublishDialog.vue:38–39](../../../../app/components/PortalPublishDialog.vue#L38).

**Evidence** — A temporary test exercised the actual selection helper and publication services with two team members.

1. The publisher selected their own project statement and left a news draft unchecked.
2. While the publisher edited the news, another team member discarded the statement and prepared a replacement.
3. The publisher saved the news, causing the review to reload.
4. The previous selection now referred to the replacement. Its author and revision had changed.
5. Submitting the originally reviewed revision correctly returned `409 publication_stale`.
6. Submitting the selection reconstructed by the UI successfully published the replacement. The news remained private.

The refreshed content is visible if the publisher rereads the review. The selection count remains unchanged, and changing an unrelated item causes no explicit warning about the selected replacement.

**Why it matters** — The publisher can release material prepared by somebody else without deliberately selecting it. Project statements and contacts reuse the project ID, so discarding and recreating them does not change their selection key. This defeats the intent of J10 and the reviewed-revision guarantee.

**Fix** — Retain the reviewed revision alongside each selection. Clear a selection whose revision changes externally and identify the changed item. Allow the editor's own successful save to advance the selected revision explicitly. Apply the same reconciliation rule to opening reviews.

### H3 — Concurrent archiving can permanently lose a file reply notification

**Severity — P2, should fix after release**

**Where** — [comments.ts:37–39](../../../../server/services/comments.ts#L37), [deliveries.ts:19–25](../../../../server/services/portal/deliveries.ts#L19), [notifications.ts:224–234](../../../../server/services/notifications.ts#L224).

**Evidence** — I paused execution between the shared-file lookup and `recordDelivery`, committed an archive through the normal service, then resumed the reply and restored the file.

The reply became readable after restoration. Its delivery record already had `deliveredAt`, while the outbox contained zero messages.

The first visibility check precedes the project lock. Delivery recording subsequently finds active project readers, while notification creation independently discovers the archived file and returns. Restoration cannot release a reply already marked delivered.

**Why it matters** — The team believes the reply reached the client. The client receives no notification. The actual message remains available, which limits the severity.

**Fix** — Acquire the project lock before resolving file visibility. Use the same locked visibility result for recording and notification creation.

### H4 — A held publication can be marked notified while its file remains archived

**Severity — P2, should fix after release**

**Where** — [deliveries.ts:52–71](../../../../server/services/portal/deliveries.ts#L52), [items.ts:315–321](../../../../server/services/portal/items.ts#L315), [deliverables.ts:64–65](../../../../server/services/deliverables.ts#L64).

**Evidence** — I published a version while paused, archived its deliverable, reopened the portal and restored the deliverable.

After restoration the client could read the version. Its publication already had `notifiedAt`. No email had been queued.

`deliverHeld` marks the entire publication notified before filtering temporarily invisible items. An archived version is classified as withdrawn for this calculation.

**Why it matters** — A newly available file can reach the portal without its promised notification. This is separate from G5's held-comment fix.

**Fix** — Preserve pending delivery for temporarily archived published versions. Track deferred items separately when one publication contains both visible and archived material, avoiding re-announcement of already delivered items.

### H5 — Migration 0072 leaves old client invitations outside cancellation checks

**Severity — P2, should fix after release**

**Where** — [0072_invitation_mail.sql:1](../../../../server/database/migrations/0072_invitation_mail.sql#L1), [mail.ts:98–106](../../../../server/services/mail.ts#L98), [data-model.md:337](../../../../docs/data-model.md#L337), [permissions.md:783](../../../../docs/permissions.md#L783).

**Evidence** — I applied migrations 0000–0071, inserted a synthetic revoked client invitation and its pending legacy mail, then applied 0072 through the normal migrator.

The outbox row retained a null invitation ID. The stub transport received the old invitation.

The data model documents this migration behavior. The permissions document promises that revoked, used and expired client invitations are never sent. The case accepts obsolete **team** invitations, while this reproduction involves a client invitation.

New associated invitations passed all tested cancellation and worker cases.

**Why it matters** — After deployment, a client can receive an obsolete invitation alongside its valid replacement. The obsolete link remains invalid, limiting the consequence to incorrect communication.

**Fix** — Reconcile pending legacy client invitations against their original invitation before delivery. Suppress unmatched or invalid rows and provide a deliberate resend path for unresolved valid invitations. Document the upgrade behavior consistently.

### H6 — The file receipt still promises an already-used version number

**Severity — P2, should fix after release**

**Where** — [File review:180](../../../../app/pages/portal/projects/[id]/files/[deliverableId].vue#L180), [turns.ts:41–49](../../../../server/services/portal/turns.ts#L41).

**Evidence** — I requested changes on version 1, published version 2 and withdrew it. The client home correctly reported that version 3 was being prepared. The deliverables response returned version 1 as latest, with changes requested.

The receipt still renders `latest.number + 1`, producing version 2.

**Why it matters** — Two client screens contradict each other about what happens next. G8 corrected the server calculation but left the duplicated browser rule.

**Fix** — Return the upcoming number from the shared server calculation in the file projection, or remove the number from the receipt and say that the team will notify the client when the next version is ready.

### H7 — The conversation summary presents a withdrawn approval without its withdrawal

**Severity — P2, should fix after release**

**Where** — [conversations.ts:74–99](../../../../server/services/portal/conversations.ts#L74), [conversations.ts:149–153](../../../../server/services/portal/conversations.ts#L149), [Conversation list:89](../../../../app/pages/portal/projects/[id]/conversations.vue#L89).

**Evidence** — A temporary test requested changes on version 1, approved version 2 without a comment and withdrew version 2.

The resulting views disagreed.

| View | Result |
|---|---|
| Conversation row | Approved version 2 |
| Full thread | Approved version 2, explicitly withdrawn |
| Current deliverable | Version 1, changes requested |

The summary selects uncommented decisions without projecting withdrawal state. The thread already retains that distinction.

**Why it matters** — A returning client can conclude that the current file has been approved while the operative version still requires changes.

**Fix** — Include the withdrawal state in the summary and display it, or derive the summary from the latest applicable activity using the same decision semantics as the thread.

### H8 — Comments and decisions use different clocks

**Severity — P2, should fix after release**

**Where** — [portal.ts:136–154](../../../../server/database/schema/portal.ts#L136), [conversations.ts:98](../../../../server/services/portal/conversations.ts#L98), [conversations.ts:165](../../../../server/services/portal/conversations.ts#L165), [portal-conversations.test.ts:308–326](../../../../tests/portal-conversations.test.ts#L308).

**Evidence** — The existing J5 ordering regression failed on two runs and passed on a subsequent run. Both failures placed “On second thoughts” before the approval that preceded it.

Comments receive application timestamps. Decisions receive PostgreSQL timestamps. I measured a 5–9 ms difference during successful diagnostic runs. An additional controlled test with a 50 ms clock offset reproduced a genuinely later comment being displaced by the earlier approval in both the list and thread.

**Why it matters** — The displayed chronology and latest activity depend on clock synchronization between the application and PostgreSQL. The regression suite is also unstable.

**Fix** — Generate comparable event timestamps from a single clock. Prefer an ordering value assigned under the existing project lock, with an explicit deterministic rule for equal timestamps. Keep the existing regression strict.

### H9 — An explicitly empty answer revision disables the comparison

**Severity — P2, should fix after release**

**Where** — [routes.ts:617](../../../../server/contracts/routes.ts#L617), [asks.ts:321](../../../../server/services/portal/asks.ts#L321).

**Evidence** — The public submission schema accepted an empty revision. After two sequential text saves, submitting with that value succeeded and committed the second text.

The normal UI supplies a populated revision and passed concurrent-save tests. The API intentionally supports callers omitting the revision. An explicitly supplied empty value currently receives the same behavior as omission.

**Why it matters** — An integration serializing an absent revision as an empty string silently loses its concurrency protection.

**Fix** — Reject empty revision strings in the schema and compare every provided revision using an explicit `undefined` check.

### H10 — Non-publishers receive misleading invitation guidance

**Severity — P3, note**

**Where** — [ClientPortal.vue:11–12](../../../../app/components/ClientPortal.vue#L11), [ClientPortal.vue:34](../../../../app/components/ClientPortal.vue#L34), [ClientPortal.vue:89](../../../../app/components/ClientPortal.vue#L89), [client.ts:40](../../../../server/services/portal/client.ts#L40).

**Evidence** — A temporary test confirmed that an ordinary team member receives a project summary with zero readers, one pending invitation and one waiting request, without receiving the invitation address.

The component derives `invited` solely from the restricted access-management response, which it intentionally does not load for that member.

**Why it matters** — A team member can be told to grant access when the client only needs to accept an existing invitation.

**Fix** — Use the already available `p.pending > 0` for the explanatory text. Keep addresses restricted to publishers.

### H11 — Duplicate-file labels repeatedly construct expensive date formatters

**Severity — P2, should fix after release**

**Where** — [sent-times.ts:4–11](../../../../shared/utils/sent-times.ts#L4), [format.ts:33–37](../../../../app/utils/format.ts#L33), [PortalSent.vue:24–27](../../../../app/components/PortalSent.vue#L24).

**Evidence** — With 30 same-name files in the same second, the actual formatter and grouping helper produced 30 distinct labels, invoked the formatter **3,630 times**, and took **406–409 ms** in repeated local Node runs.

Each comparison repeats minute or second formatting, and each formatting call constructs multiple `Intl.DateTimeFormat` instances.

**Why it matters** — A legitimate maximum-sized response can occupy the main thread for a noticeable interval. The loose-document list can contain more than 30 files.

**Fix** — Compute each file's minute and second labels once, then group by name and formatted timestamp with maps. Assign ordinals after sorting each group.

### H12 — A later database failure can repeat previously accepted mail

**Severity — P2, should fix after release**

**Where** — [mail.ts:109–147](../../../../server/services/mail.ts#L109).

**Evidence** — I queued two invitations and used a temporary database trigger to reject recording the second successful send. The stub transport accepted both messages. The surrounding transaction rolled back, leaving both eligible for delivery. The next worker run sent both again.

Two ordinary competing workers correctly avoided duplicate delivery through `SKIP LOCKED`. This finding concerns failure after the transport has accepted a message.

**Why it matters** — The worker's transaction covers an entire batch of external effects. One failed database write can repeat unrelated successful sends. This behavior predates the invitation change.

**Fix** — Give each outbox item an independent claim and completion transaction, with a recoverable claim timeout. Document the remaining at-least-once delivery semantics, since SMTP acceptance and PostgreSQL commit cannot be made atomic.

## 3. Regression checks that passed

- **Rendered news drafts.** [items.ts:230](../../../../server/services/portal/items.ts#L230) uses the same server renderer as the live portal. [markdown.ts](../../../../server/services/markdown.ts) disables raw HTML and images, restricts link schemes and adds safe external-link attributes. The existing Markdown and draft regressions passed.
- **Notice recipients.** Team recipients are restricted to eligible internal participants with project visibility. Immediate request replies intersect participants with current portal recipients. Client mail is rechecked against current project access before dispatch. The same-key reopening test produced one neutral digest per eligible reader.
- **Invitation concurrency.** Concurrent same-address invitations produced one outgoing invitation. Two workers did not duplicate it. Acceptance suppressed pending mail. Replacing an invitation already locked behind another queued message suppressed its obsolete mail when the worker reached it.
- **Agent and OAuth restoration.** Both actors received `403 approval_required` when restoring an outward-facing file. Two permitted human restorations delivered once to the remaining eligible reader. Revocation before dispatch dropped that queued message.
- **Hidden grants and grouped reads.** Existing narrowing, future-project, hidden-area and per-project invitation tests passed. Grouped query counts remained constant as projects increased.
- **Publication limits.** The two dialogs and API share the same constant. Both prevent an oversized submission.
- **Toasts.** Ordinary notices no longer intercept clicks. Action-bearing notices explicitly restore pointer handling and retain focus, hover and keyboard behavior. No conflicting DaisyUI pointer rule was found.
- **Scroll margins.** The new rules are conditional on the portal's sticky elements. The generic mobile padding remains in place elsewhere. The included keyboard regression checks actual hit targets at 320 and 390 px. I inspected that test without running the browser suite.
- **Existing portal controls.** The targeted suites retained coverage of publication atomicity, restricted access, revocation, paused portals, client documents, ZIP contents, withdrawn answers, proposals and response contracts.

## 4. Verification record

| Check | Result |
|---|---|
| Frozen dependency installation | Passed from local cache |
| Initial targeted run | 248 passed, 1 failed across 19 suites |
| Conversation regression reruns | Failed once more, then passed all 19 tests |
| Additional existing document, client-notice and request suites | 14 passed |
| Distinct existing tests exercised | 263 |
| Temporary service, concurrency and performance tests | 19 passed against observed behavior |
| Temporary populated migration test | 1 passed against observed legacy behavior |
| Working tree after cleanup | Clean |

The temporary tests asserted observed behavior, including defects. Passing them does not indicate that those defects are resolved.

The test database was `whitespring_test_judge4`. It was created specifically for this review and removed afterwards. Temporary test files and diagnostic logs were removed. No application changes, commits or pushes were made.

Two environment warnings remain. Nuxt reported an unsupported Node 25.6.1 runtime, and PostgreSQL's driver warned about overlapping queries on a single client. The reviewed diff also contains an extra blank line at the end of [portal-publications.test.ts:296](../../../../tests/portal-publications.test.ts#L296).

## 5. What I did not check

- Production data, real customer accounts or the prevalence of historical account transfers.
- External SMTP delivery, real push delivery, antivirus integration or production infrastructure.
- Browser execution, physical devices, assistive technology or actual focus geometry. UI conclusions in this round came from source inspection and service-level tests.
- A full production build, typecheck or the entire repository test suite.
- A comprehensive independent penetration test. Security verification was limited to the documented controls, existing regression scenarios and synthetic local fixtures.
- The explicitly accepted limitations concerning long conversations, per-project draft counting, paused closure reasons, reopening unread markers and cancelled team invitation mail.

## 6. Release decision

**Hold v0.48.0 for H1 and H2.** The release should proceed once both fixes have permanent regressions demonstrating that historical decisions are consistently scoped to the current account and that a publication selection cannot silently transfer to a replacement draft.

The remaining findings should enter the maintenance backlog. H3, H6 and H8 deserve first priority there because they affect delivery reliability, contradictory client guidance and repeatable verification.

---

**After this review (same day):** H1, H2, H3, H6, H7, H8, H9, H10 and H11 are fixed, each with a permanent test except the two
that are only wording on a screen (H6, H10). H4, H5 and H12 are in [the backlog](../../../backlog.md), item 20.
