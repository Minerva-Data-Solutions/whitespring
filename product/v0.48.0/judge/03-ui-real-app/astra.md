# Whitespring v0.48.0 · Built portal review

**Hold release for two P1s.** Editing a draft can silently change which item will be published. The mobile publication bar can completely conceal keyboard focus. The approved design translates well into the real app, but neither side reaches 9 across all four lenses.

## Scores out of 10

| Experience | Intuition | UX | UI | Catalan clarity |
|---|---:|---:|---:|---:|
| Client | 9.0 | 8.3 | 9.0 | 8.5 |
| Team | 8.4 | 7.6 | 8.3 | 8.3 |
| **Overall** | **8.7** | **7.9** | **8.6** | **8.4** |

The client can quickly understand what to do, review work and send material. The team's main weakness is confidence at the point of publication. The remaining visual problems concentrate around mobile controls layered over content.

**Evidence.** I built commit `b1ed1bd`, seeded the isolated fictional database `whitespring_e2e_judge3`, and ran the production server on port 4600. I used Playwright Chromium at 1440 × 900 and 390 × 844 in both themes, plus 320 px checks. I opened the approved r6 mockup locally, compared it with the built screens and inspected the captured journeys. All three role sign-ins passed. I saved 331 PNGs, including 36 mockup references.

All screenshots and measurements (captura)

## Findings

### U1 · Editing an unchecked draft silently selects it for publication

**Severity** P1 — must fix before release.

**Where** Team → Revisa i publica, 1440 px. [ProjectPortal.vue](../../../../app/components/ProjectPortal.vue), [PortalPublishDialog.vue](../../../../app/components/PortalPublishDialog.vue), [portal-drafts.ts](../../../../shared/utils/portal-drafts.ts).

**Evidence** I selected the news item «La botiga ja es pot provar», left «Botiga en proves» unchecked, edited that website's note and saved. The review reopened with precisely the opposite selection. The primary button still said «Publica 1 canvi». Pressing it published the website and left the news private. Cancelling an edit also lost my existing selection.

Before editing (captura) · After saving (captura) · Published result (captura)

**Why it matters** Someone can release unfinished work while believing they are publishing the item they deliberately selected. The unchanged count makes the substitution particularly easy to miss.

**Fix** Keep the review's selected draft keys in the parent through edit, cancel and save. Reconcile them with the refreshed draft list. Apply initial preselection only when beginning a fresh review. Never silently select an edited row that was unchecked.

### U2 · The mobile publication bar hides keyboard focus

**Severity** P1 — must fix before release.

**Where** Team → Feina i eines, 390 px, with drafts. [ProjectPortal.vue:240](../../../../app/components/ProjectPortal.vue) and [PortalTurns.vue](../../../../app/components/PortalTurns.vue).

**Evidence** I focused «Qui hi entra» and advanced with Tab through the populated work queue. «Ja fet» became partially obscured. «Documents del client» and «Sol·licituds» then received focus at y=720–764, entirely beneath the publication bar at approximately y=695–764. Hit testing returned the publication bar for both controls. The next creation tile became visible again.

Partially hidden focus (captura) · Hidden document link (captura) · Hidden requests link (captura)

**Why it matters** A keyboard user cannot identify the current action. This directly fails B34 and reintroduces a problem addressed in the design rounds.

**Fix** Reserve the measured height of both bottom bars in the scrolling container's `scroll-padding-bottom`. Apply matching focus scroll margins where necessary. Account for the publication bar wrapping at 320 px. Add a keyboard regression test that checks the focused element's actual visibility against the sticky bars.

### U3 · Conversations still presents a superseded change request as current

**Severity** P2 — should fix.

**Where** Client → Converses, 390 and 1440 px. [conversations.ts](../../../../server/services/portal/conversations.ts) and [conversations.vue](../../../../app/pages/portal/projects/[id]/conversations.vue).

**Evidence** I requested «Poseu un preu més gran» on Portada v2, changed my answer to approved and reopened Conversations. The thread correctly marked the request «Substituïda» and showed the later approval. The conversation list continued to show «Tu: Poseu un preu més gran.» Its ordering also followed the earlier comment. The desktop split view showed both states simultaneously.

Conversation list (captura) · Actual thread (captura) · Desktop comparison (captura)

**Why it matters** A returning client can conclude that the team still owes a change. J5 is solved within the thread, only partly solved across the journey.

**Fix** Include the most recent decision in the service's conversation summary and ordering. When it is newer than the last comment, use an excerpt such as «Has aprovat la versió 2». Reuse the decision projection already used by the thread.

### U4 · A failed final-file request silently removes the handover

**Severity** P2 — should fix.

**Where** Client → Completed project, 390 px dark. [Project home](../../../../app/pages/portal/projects/[id]/index.vue).

**Evidence** I opened Catàleg Acme normally, then repeated the journey from all projects with an injected HTTP 503 on the deliverables read only. The final-file section and «Baixa-ho tot» disappeared. «Aquí hi tens tot el que et quedes» remained, followed by the contact and a news item mentioning the missing file. There was no error or retry.

Successful handover (captura) · Failed read (captura)

**Why it matters** The primary reason to revisit a finished project is to retrieve its files. A temporary failure looks like an incomplete delivery.

**Fix** Capture `filesError` alongside `refreshFiles` and display the existing compact `LoadError` in the final-files section. Hide the section only after a successful empty response.

### U5 · A portal with no readers still looks live in the preview and client record

**Severity** P2 — should fix.

**Where** Team → Preview and client record, 390 and 1440 px. [PortalPreview.vue](../../../../app/components/PortalPreview.vue), [ClientPortal.vue](../../../../app/components/ClientPortal.vue), [portal.vue](../../../../app/layouts/portal.vue).

**Evidence** I restricted Carla to the other two projects, leaving Web Acme with only Jordi's pending invitation. Carla's own session correctly lost access. The team queue correctly warned that she was excluded. The preview still said «Com ho veu ara», showed a question-mark avatar and offered «Et toca a tu · 2 coses». The client record simultaneously said «Encara no hi entra ningú» and «Esperem · 2» with an ordinary deadline.

Desktop preview (captura) · Phone preview (captura) · Client record (captura)

**Why it matters** The team can mistake an inaccessible request for a late client response. The owner's J2 requirement explicitly asks for a sample label in this state.

**Fix** Use the existing reader count to show «Mostra · Ara no hi entra ningú» alongside the preview controls. Replace the question-mark account with a clearly labelled sample. In the client record, retain the count but label these requests «Pendents d'accés» and point to the existing invitation.

### U6 · Phone preview tools cover client content

**Severity** P2 — should fix.

**Where** Team → Com ho veu el client, 320 and 390 px. [PortalMark.vue](../../../../app/components/PortalMark.vue) and [ProjectPortal.vue](../../../../app/components/ProjectPortal.vue).

**Evidence** The absolutely positioned «Canvia» button intersected the project's actual status sentence. At 320 px it covered part of «Un web nou abans de l'estiu». At 390 px the outer publication bar could cover the embedded three-tab navigation. Moving the outer page exposed the tabs again.

320 px overlap (captura) · 390 px overlap (captura)

**Why it matters** The person checking a publication needs to see the actual sentence and navigate the preview without negotiating two independent scrolling surfaces.

**Fix** Reserve vertical space for section marks inside narrow preview cards. Size the frame against the actual available space between the app header and publication controls. Keep the existing «Feina i eines» switch.

### U7 · An upload success message blocks the next send button

**Severity** P2 — should fix.

**Where** Client → Fitxers → Envia fitxers, 390 px. [ToastStack.vue](../../../../app/components/ToastStack.vue) and [PortalUpload.vue](../../../../app/components/PortalUpload.vue).

**Evidence** I uploaded `full.pdf`, reopened the upload sheet immediately and selected another file. The previous «Hem rebut 1 fitxer» message moved inside the newly opened dialog and covered «Envia 1 fitxer». Playwright's click timed out after 2.7 seconds. A direct centre-point check returned the old success message. Sending worked once it disappeared.

Blocked send button (captura)

**Why it matters** A normal sequence of two uploads looks like a broken form. The user can see an old confirmation while trying to submit a new file.

**Fix** Keep the accessible live region inside the active dialog. Position its visual messages above the sheet's action area or at the top of the dialog. Make noninteractive success messages transparent to pointer events.

### U8 · Submission receipts promise a withdrawal action that is elsewhere

**Severity** P2 — should fix.

**Where** Client → Photo, file and text requests, 390 px. [PortalAnswerDialog.vue:205](../../../../app/components/PortalAnswerDialog.vue) and [PortalSent.vue](../../../../app/components/PortalSent.vue).

**Evidence** After sending one photo, two files and a text, every receipt said «Mentrestant, ho pots veure i retirar des d'aquí.» The only action was «Fet». Closing removed the request from home. I had to discover Fitxers → El que ens heu enviat → Mira. Even a text answer lives there. Reopening the answer displayed my response but omitted the original instructions.

Photo receipt (captura) · Text receipt (captura) · Reopened answer (captura)

**Why it matters** Someone who notices an incorrect attachment immediately after pressing send has no obvious recovery route. The approved photo receipt provided that route.

**Fix** Add «Mira què has enviat» to the receipt, opening the existing answer view with the correct request selected. Show the original detail alongside the answer on both sides. At minimum, explicitly name «Fitxers → El que ens heu enviat».

### U9 · Repeat uploads remain indistinguishable within the same minute

**Severity** P2 — should fix.

**Where** Client → Fitxers → El que ens heu enviat, 390 px. [PortalSent.vue](../../../../app/components/PortalSent.vue).

**Evidence** I uploaded three separate copies of `full.pdf` within one minute. They had identical names, sizes, sender, timestamp and review state. All three buttons had the same accessible name. The confirmation only named `full.pdf`. Withdrawing one correctly left two entries.

Three identical rows (captura) · Confirmation (captura) · Two remaining (captura)

**Why it matters** Corrected documents frequently retain their filename. The underlying withdrawal is now independent, but choosing the correct copy still requires guesswork.

**Fix** Show seconds when timestamps collide and add an upload sequence number for remaining ties. Reuse that distinguishing label in the «Mira» button, detail dialog and withdrawal confirmation.

### U10 · Returning to unfinished writing loses keyboard focus

**Severity** P2 — should fix.

**Where** Client → Version review, 390 px. [Review page](../../../../app/pages/portal/projects/[id]/files/[deliverableId].vue).

**Evidence** I typed a change request, compared the previous version and activated «Torna al que escrivies» with Enter. The text survived. Focus returned to the document body, and the next Tab reached «Amplia» instead of the textarea. The label promised a return to the writing task.

Previous version (captura) · Next keyboard focus (captura)

**Why it matters** The client has to traverse unrelated controls again. On a phone the keyboard also loses its editing context.

**Fix** After restoring the latest version, wait for the DOM update and focus `changesBox` when the user was writing a change request. Preserve the caret position. Reuse the existing focus behaviour from `askForChanges()`.

### U11 · The selected Portal tab is clipped on the client record

**Severity** P2 — should fix.

**Where** Team → Clients → Portal, 320 and 390 px. [Client record:175](../../../../app/pages/clients/[id].vue).

**Evidence** Opening the client record directly on Portal left its horizontal tab strip at the left edge. At 320 px the selected label ended at «Por…». At 390 px the unread-work count was clipped after «3 ens t…». The page itself did not overflow.

320 px (captura) · 390 px (captura)

**Why it matters** The selected section and its outstanding-work count are the two things the tab strip needs to communicate.

**Fix** On mount and tab change, scroll the active tab into the nearest visible horizontal position. Keep the existing tabs and keyboard navigation.

### U12 · Several touch targets miss the agreed 44 px minimum

**Severity** P2 — should fix.

**Where** Client header, notices and publication review, 390 px. [NotificationBell.vue](../../../../app/components/NotificationBell.vue), [PageHeader.vue](../../../../app/components/PageHeader.vue), [PortalPublishDialog.vue](../../../../app/components/PortalPublishDialog.vue).

**Evidence** With touch enabled, I measured the following actual control boxes.

| Control | Measured |
|---|---:|
| Notice bell | 36 × 36 px |
| Recents | 85 × 27 px |
| No llegits primer | 121 × 27 px |
| Marca-ho tot com a llegit | 197 × 36 px |
| Els teus projectes | 137 × 20 px |
| Publication checkbox | 24 × 24 px |

The checkbox has an associated label, but only the short author line toggles it. The main draft content does not.

Notices (captura) · Publication selection (captura) · Measurements (captura)

**Why it matters** Most portal controls already feel comfortable on a phone. These exceptions are noticeable, especially when approving publication or managing notices.

**Fix** Apply the existing `pointer-coarse` sizing conventions and extend the checkbox label's clickable area without incorporating independent edit or discard actions.

### U13 · Catalan wording needs a final contextual pass

**Severity** P3 — polish, with particular attention to dates and ownership.

**Where** Both sides, multiple widths. [Catalan locale](../../../../i18n/locales/ca.json), [PortalTurns.vue](../../../../app/components/PortalTurns.vue), [PortalAskRow.vue](../../../../app/components/PortalAskRow.vue).

**Evidence and smallest corrections**

| Built wording | Suggested wording | Reason |
|---|---|---|
| «Novetat · teu», «Petició · teu», «Versió · teu» | «Novetat · teva», or use «Ho has preparat tu» consistently | Incorrect gender agreement. |
| «Fins al 1 de gen. del 2027» | «Fins a l'1 de gener» | The client already gets the correct elision. Reuse `useDueWords()`. |
| «Escriu-ho com t'ho explicaria a la botiga» | «Explica-ho amb les teves paraules» | The speaker is unclear, and the shop reference is inappropriate for many clients. |
| «Persona de contacte» → «Tria'l» | «Tria una persona» | The pronoun conflicts with the visible noun. |
| «Admet Markdown bàsic…» | «Pots posar text en negreta, en cursiva, llistes i enllaços.» | Use everyday language and move syntax into optional help. |
| Raw `**reservar**` in publication review | Render the existing safe Markdown preview | The final check should show the appearance the client receives. |
| «L'equip ha respost “Un dubte”» | Include the project name alongside the request category | Two different questions produced identical notice titles. Preserve the existing privacy rule that keeps message bodies out of notices. |

Publication wording (captura) · Team dates (captura) · Text prompt (captura) · Setup (captura) · Notices (captura)

**Why it matters** These small inconsistencies accumulate in a product where trust depends on precise deadlines, ownership and actions.

## What is good and must stay

- **The approved visual language.** The real shell, typography, paper surfaces, borders, restrained illustrations and hard action shadows fit together. Both themes remain readable. The configured primary colour works within the app's existing visual system. Desktop (captura) · Dark mobile (captura)
- **Client home hierarchy.** «Et toca a tu» prioritises the next action, with clear dates and generous buttons. Completing the last request updates the home to explain what the team is preparing. Finished projects prioritise retained files and contact details. Nothing pending (captura)
- **Review decisions.** The approval, change request and ordinary comment are distinct. Previous versions are read-only. My unfinished text survived enlargement and comparison. Long website addresses wrapped correctly. A reference-only PDF explicitly said «No cal que responguis res». Website (captura) · Reference PDF (captura)
- **Upload recovery.** A rejected PDF in a photo request was individually named. I interrupted one of two file uploads, retried only the failed file and successfully sent both. The team received both and downloaded both. Retry state (captura) · Team receipt (captura)
- **Downloads.** The real client ZIP passed `unzip -t`. It contained `maqueta.pdf` and `portada-v2.png`, correctly excluding the previous image version, the website URL and client uploads.
- **Preparation and access.** The two initial milestones and existing link began unchecked. The opening review contained precisely the sentence, milestone and link I selected. A project invitation preselected only its project. Changing universal access to specific projects initially retained every existing project and warned about future ones. Pause blocked the client, and reopening restored access. Opening review (captura) · Invitation (captura) · Access scope (captura)
- **Real publication.** I prepared and published all seven content types together from the phone. The client saw the new sentence, milestone, contact, link, rendered update, PDF and request. A long image in the publication inspection was fully scrollable, resolving the previous mockup's clipping problem. Withdrawal correctly removed a published website from the client view. Seven changes (captura) · Bottom of tall proof (captura)
- **Reply safety.** Switching between a client reply and an internal note preserved their separate text. A response to a project with no eligible readers correctly offered «Desa la resposta» and explained deferred delivery. Internal note (captura) · No readers (captura)
- **Responsive foundation.** No measured screenshot state had document-level horizontal overflow, including the 320 px checks. Keep the existing layouts and address the local clipping and overlay problems.

## What I did not check

- Physical iPhone or Android devices, Safari, Firefox, virtual keyboard behaviour, native file pickers and native ZIP extraction.
- Real SMTP delivery, invitation acceptance by another human, push delivery or a configured antivirus service. The invitation was created only in the local fictional environment.
- External website availability. I verified the displayed addresses and review flow. I verified a generated PDF's response and MIME type, without assessing a production document's rendering in a physical device's PDF viewer.
- A complete screen-reader or automated axe audit, every keyboard sequence, concurrent publication races, or every prior design-review edge case.
- Every mutation in all four viewport/theme combinations. I captured the core screens and dialogs across the matrix and exercised the state-changing journeys in selected combinations.
- Full regression, migration, security or performance certification. This was a built-product UI and UX review.

## Release recommendation

Resolve **U1 and U2 before release**. Then prioritise the stale conversation summary, silent final-file failure, no-reader state and misleading submission receipts. Those changes will improve trust more than another visual redesign.

The workspace remains clean. I made no repository changes, commits or pushes. I stopped only the application and fake-model processes I started.
