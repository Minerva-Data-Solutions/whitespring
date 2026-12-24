# Client portal · Design review 05

## Verdict

I would ship Carla’s home and the basic review flow, but I would hold the full portal for four publication and access problems. Marc can still replace a newer release with an older one by mistake, miss the bottom of a proof, promise an approval Carla cannot give, or address a reply to someone who has lost access.

## Scores out of 10

| Side | Intuition | UX | UI | Clarity |
| --- | ---: | ---: | ---: | ---: |
| Client · Carla | 9.2 | 8.6 | 9.1 | 8.7 |
| Team · Marc | 8.6 | 7.8 | 8.5 | 8.0 |

A 9 means I would be proud to ship that experience. The side scores weight the consequences of a mistake across the whole journey. The screen scores judge the named state and the immediate action it offers.

**Carla’s first five seconds.** At 390 px she gets both jobs, both dates, Marc’s update and the current stage before scrolling. The pictures distinguish the print cover from the site. “Et toca a tu”, “Vull canvis” and “Tria fotos” need little explanation. The answer sits within thumb reach, the previous version has no approval action, and the receipt moves into view. The weakest point is coming back days later through a conversation or another project.

**Marc’s first five seconds.** The client tab answers who is waiting and which project is late. Inside the project, “Ens toca”, “Esperem el client” and the dashed drafts give him a good working order. On the phone, “Feina pendent” also hides the tools for adding content. The main risk is the gap between the preview, the final check and the result when a release or the readership changes.

**Fit and legibility.** Compare the [real client record](../../claude-r1/abans/c-projects-1440.png), [project shell](../../claude-r1/abans/p-portal-1440.png), [team documents](../../claude-r1/abans/team-clientDocs.png) and [client phone page](../../claude-r1/abans/client-project-phone.png). The paper surfaces, DM Sans, fine borders, hard action shadows, slate primary action and underlined tabs fit [Whitespring’s style](../../../../plans/ui-ux/decisions/01-estil-visual.md) and [palette](../../../../plans/ui-ux/decisions/02-paleta-de-colors.md). The route starts at Clients, keeps Sol·licituds and adds no sidebar entry. Retain the real shell’s account controls, full navigation and project summary when integrating. The mockup abbreviates those surroundings. Dark mode keeps the artwork intact and reinforces selection and privacy with checks, lock icons and words. I found no reason to restyle either side.

**Evidence.** I viewed all 87 [round 6 PNGs](../../claude-r6/) and all 12 [current-app PNGs](../../claude-r1/abans/). I used headless Chromium and Playwright on the [local mockup](../../claude-r6.html) at 1440 × 900, 768 × 1024 and 390 × 844, with touch enabled on the two smaller viewports. I switched roles in the same session for handoffs, measured clipping and targets, and checked keyboard focus. Axe reported no definite text-contrast failures in 12 sampled states per theme and width. This was a design inspection with simulated uploads, no physical iPhone or timed user study. I excluded mock-only controls, the screen selector and ordinary field persistence. None of the observations establish real delivery, data loss or a production permission breach. I read [round 04](../04-ui-ux/astra.md) after forming this assessment, then replayed its cases.

### Client screens

| Screen | Score | Gap to 9 or strength to keep |
| --- | ---: | --- |
| [01 · Project home](../../claude-r6/01-client-inici.png) | 9.4 | Keep the paired deadlines and the short account of current work. |
| [02 · Phone home](../../claude-r6/02-client-inici-mobil.png) | 9.4 | Both jobs and the current stage fit on a first visit. |
| [02b · Full phone home](../../claude-r6/02b-client-inici-mobil-sencer.png) | 9.1 | The path, news, contact and links read in a natural order. |
| [03 · Review](../../claude-r6/03-client-revisar.png) | 9.1 | The decision and comment have different wording and separate controls. |
| [03b · Older version](../../claude-r6/03b-client-versio-antiga.png) | 9.2 | The old proof is read-only with a direct route back. |
| [03c · Released v3](../../claude-r6/03c-client-versio-3.png) | 9.2 | The changed artwork, requested wording and version agree. |
| [03d · Tablet review](../../claude-r6/03d-client-revisar-tauleta.png) | 9.1 | Large comparison controls and the decision strip coexist comfortably. |
| [03e · Catalogue review](../../claude-r6/03e-client-revisa-coberta.png) | 8.5 | Return to the project list when print is the last job. F8. |
| [03f · Older version on phone](../../claude-r6/03f-client-versio-antiga-mobil.png) | 9.3 | A single-line warning and a separate return to unfinished writing. |
| [04 · Phone review](../../claude-r6/04-client-revisar-mobil.png) | 9.2 | The complete artwork and two main actions fit together. |
| [04b · Phone change request](../../claude-r6/04b-client-canvis-mobil.png) | 9.2 | One field keeps its own text through comparison and project changes. |
| [04c · Phone receipt](../../claude-r6/04c-client-aprovat-mobil.png) | 9.1 | The receipt comes into view and names the next project. |
| [05 · Request changes](../../claude-r6/05-client-canvis.png) | 9.2 | One explicit submission beside the proof. |
| [06 · Approval](../../claude-r6/06-client-aprovat.png) | 9.0 | Name, time, next step and reversal are together. |
| [06b · Changes requested](../../claude-r6/06b-client-canvis-demanats.png) | 9.1 | Carla can reread her actual request and see who acts next. |
| [06c · Replace a decision](../../claude-r6/06c-client-canvia-resposta.png) | 8.6 | Reflect the new answer in the thread as well as the receipt. F6. |
| [06d · Replace on phone](../../claude-r6/06d-client-canvia-resposta-mobil.png) | 8.7 | Keep the safe exit and mark superseded requests in the thread. F6. |
| [07 · Nothing due](../../claude-r6/07-client-tot-fet.png) | 9.3 | The reassurance leaves both the update and receipts in reach. |
| [08 · Files](../../claude-r6/08-client-fitxers.png) | 8.3 | Distinguish repeat uploads and resolve withdrawal per submission. F5. |
| [08b · Reopen text](../../claude-r6/08b-client-mira-text.png) | 9.2 | The prompt, actual answer and review state stay together. |
| [08c · Reopen photos](../../claude-r6/08c-client-mira-fotos-mobil.png) | 9.1 | The whole batch is visible and withdrawal is clearly plural. |
| [08d · Interrupted upload](../../claude-r6/08d-client-fitxer-no-arriba-mobil.png) | 9.1 | One file can go ahead and the failed file can be retried alone. |
| [09 · Conversations](../../claude-r6/09-client-converses.png) | 8.4 | Show the current decision in a file thread after reversal. F6. |
| [09b · Resolved thread](../../claude-r6/09b-client-conversa-resolta.png) | 9.1 | The resolved state and related follow-up are explicit. |
| [09c · Tablet conversations](../../claude-r6/09c-client-converses-tauleta.png) | 9.0 | Both panes fit with a 48 px reply field. |
| [10 · New message](../../claude-r6/10-client-escriu.png) | 9.2 | Three everyday reasons, one field and named readers. |
| [11 · All projects](../../claude-r6/11-client-projectes.png) | 9.2 | The overdue print job comes first and each review names its project. |
| [12 · Dark home](../../claude-r6/12-client-inici-fosc.png) | 9.2 | Dates, current step and primary action retain their hierarchy. |
| [13 · Phone files](../../claude-r6/13-client-fitxers-mobil.png) | 8.4 | Add a distinguishing time to repeated filenames. F5. |
| [14 · Phone conversation list](../../claude-r6/14-client-converses-mobil.png) | 8.7 | A superseded request can still be the last visible update. F6. |
| [15 · Phone message](../../claude-r6/15-client-escriu-mobil.png) | 9.1 | The client sees the project and people before sending. |
| [16 · Phone conversation](../../claude-r6/16-client-conversa-mobil.png) | 8.6 | Keep the good composer and show the latest decision on file threads. F6. |
| [17 · Choose photos](../../claude-r6/17-client-tria-fotos-mobil.png) | 9.0 | The restriction is already on the home card. The picker opens directly. |
| [17b · Selected photos](../../claude-r6/17b-client-fotos-triades-mobil.png) | 9.2 | The invalid video is named separately from the valid count. |
| [17c · Photo receipt](../../claude-r6/17c-client-fotos-rebudes-mobil.png) | 9.3 | The total and direct path to the batch remove doubt. |
| [18 · Text request](../../claude-r6/18-client-escriu-text-mobil.png) | 9.2 | The prompt and due date lead to an answer Carla can reopen. |
| [19 · Completed project](../../claude-r6/19-client-acabat.png) | 9.1 | The final files, download and named contact form a clear handover. |
| [19b · Completed on phone](../../claude-r6/19b-client-acabat-mobil.png) | 9.2 | The email gets its own row below the explanation. |

### Team screens

| Screen | Score | Gap to 9 or strength to keep |
| --- | ---: | --- |
| [20 · Project portal](../../claude-r6/20-equip-portal.png) | 8.8 | The queue works. Protect the release when two drafts belong to one item. F1. |
| [20b · Current preview](../../claude-r6/20b-equip-com-ho-veu-ara.png) | 7.8 | Use an eligible reader or show that nobody can enter. F2. |
| [20c · Requested changes](../../claude-r6/20c-equip-canvis-demanats.png) | 9.1 | Both the cover and a new document now open the right replacement. |
| [20d · Preview a review](../../claude-r6/20d-equip-previsio-revisar.png) | 8.6 | Name the correct reviewer after an access change. F2. |
| [20e · Waiting for the team](../../claude-r6/20e-equip-respostes.png) | 9.0 | Text, files and photos each have a clear next action. |
| [20f · Draft v3](../../claude-r6/20f-equip-versio-3-esborrany.png) | 8.7 | The normal draft is clear. Resolve conflicts when the live version is withdrawn. F1. |
| [20g · Paused](../../claude-r6/20g-equip-en-pausa.png) | 8.6 | Keep already sent replies distinct from deferred replies. F7. |
| [20h · Completed work](../../claude-r6/20h-equip-ja-revisat.png) | 8.7 | Reopening works. Preserve the original delivery record. F7. |
| [20i · Preview draft v3](../../claude-r6/20i-equip-previsio-versio-3.png) | 9.1 | The correct proof and comparison open before release. |
| [20j · Never published](../../claude-r6/20j-equip-encara-no-publicat.png) | 9.3 | The locked explanation and direct return to the draft are excellent. |
| [20k · File management](../../claude-r6/20k-equip-fitxers.png) | 8.6 | Show the version alongside the host on website cards. F10. |
| [21 · Publication review](../../claude-r6/21-equip-publica.png) | 8.3 | Keep the owner filter. Require a deliberate choice for a colleague’s sole draft. F11. |
| [21b · History](../../claude-r6/21b-equip-historial.png) | 7.2 | Identify the actual live predecessor before another release. F1. |
| [21c · Publishing a version](../../claude-r6/21c-equip-publica-versio.png) | 7.9 | Match the actual approval mode and predecessor, including after withdrawal. F1, F4. |
| [21d · Inspect draft](../../claude-r6/21d-equip-mira-esborrany.png) | 6.8 | Make the whole proof reachable on desktop and tablet. F3. |
| [21e · No active readers](../../claude-r6/21e-equip-publica-ningu.png) | 9.0 | The review names pending readers and explains the absence of mail. |
| [21f · Withdraw a version](../../claude-r6/21f-equip-retira-versio.png) | 8.1 | The ordinary restore is accurate. Explain or prevent competing drafts. F1. |
| [22 · Ask the client](../../claude-r6/22-equip-demana.png) | 9.1 | The preview reflects the request, date and audience before saving. |
| [23 · Reply](../../claude-r6/23-equip-respon.png) | 7.6 | Identify an excluded author before sending to another reader. F2. |
| [23b · Read a reply](../../claude-r6/23b-equip-llegeix.png) | 9.2 | The exact answer and original question can be reopened after review. |
| [23c · Inspect photos](../../claude-r6/23c-equip-mira-fotos.png) | 9.1 | The count and batch download match the client’s receipt. |
| [23d · Internal note](../../claude-r6/23d-equip-nota.png) | 9.3 | Separate drafts, lock, tint and action label all agree. |
| [23e · Reply without readers](../../claude-r6/23e-equip-respon-ningu.png) | 8.7 | Keep the honest save action and show a pending invitation in the queue. F7. |
| [24 · Prepare a project](../../claude-r6/24-equip-preparar.png) | 9.1 | Selected milestones, link and readers appear in the final review. |
| [24b · First opening](../../claude-r6/24b-equip-obre.png) | 9.1 | Content, audience and timing are legible in a single check. |
| [24c · Initial setup](../../claude-r6/24c-equip-preparar-inici.png) | 9.2 | No milestones or links start selected. Bulk selection is explicit. |
| [25 · Client’s Portal tab](../../claude-r6/25-equip-client.png) | 9.1 | The overdue project, unread work and draft counts are easy to locate. |
| [25b · Paused project row](../../claude-r6/25b-equip-client-en-pausa.png) | 9.1 | The row explains the lack of access and email at a glance. |
| [25c · No-access project row](../../claude-r6/25c-equip-client-sense-acces.png) | 9.1 | The warning replaces the misleading expectation of a reply. |
| [26 · Dark portal](../../claude-r6/26-equip-portal-fosc.png) | 8.8 | Draft edges and selection hold up. Correct the preview identity. F2. |
| [27 · Phone simulator](../../claude-r6/27-equip-previsio-mobil.png) | 9.0 | The embedded tabs stay within the simulated device. |
| [28 · Share file or site](../../claude-r6/28-equip-comparteix.png) | 9.1 | A first release clearly distinguishes approval from reference. |
| [28b · Upload a replacement](../../claude-r6/28b-equip-versio-3.png) | 8.1 | Carry the reference mode through review and release. F4. |
| [29 · Partly published](../../claude-r6/29-equip-publicat.png) | 8.6 | Leave another author’s remaining draft unchecked on reopening. F11. |
| [29b · Everything published](../../claude-r6/29b-equip-tot-publicat.png) | 9.0 | The new client task and empty draft state agree. |
| [30 · Manage item](../../claude-r6/30-equip-gestiona.png) | 8.5 | The version action works. Warn about a waiting successor on withdrawal. F1. |
| [30b · Manage while paused](../../claude-r6/30b-equip-gestiona-en-pausa.png) | 9.1 | The disabled reminder explains why it cannot be sent. |
| [31 · Access list](../../claude-r6/31-equip-acces.png) | 8.4 | Propagate its accurate scope to the reply and preview. F2. |
| [31b · Remove access](../../claude-r6/31b-equip-treu-acces.png) | 9.2 | The scope and alternative for a single project are precise. |
| [32 · Phone queue](../../claude-r6/32-equip-portal-mobil.png) | 8.8 | Make creation tools easier to discover under the work switch. F9. |
| [32b · Full phone queue](../../claude-r6/32b-equip-portal-mobil-sencer.png) | 9.0 | Clear work, creation and waiting groups. History is reachable. |
| [32c · Phone editor](../../claude-r6/32c-equip-el-portal-mobil.png) | 8.0 | Land on the selected preview’s heading. F9. |
| [33 · Phone client record](../../claude-r6/33-equip-client-mobil.png) | 9.0 | Large named buttons and distinct project states survive stacking. |
| [34 · Phone setup](../../claude-r6/34-equip-preparar-mobil.png) | 9.0 | Long, but the choices and review stay in a predictable order. |
| [35 · Phone publication](../../claude-r6/35-equip-publica-mobil.png) | 8.1 | Keep inspection complete and other authors’ drafts opt-in. F3, F11. |
| [36 · Invite from client](../../claude-r6/36-equip-convida.png) | 9.2 | No default scope and a named recap before sending. |
| [36b · Invite from project](../../claude-r6/36b-equip-convida-projecte.png) | 9.2 | Only the originating project is preselected. Future access is explicit. |
| [37 · Dark client record](../../claude-r6/37-equip-client-fosc.png) | 9.1 | Overdue text and the active tab stand out independently of colour. |
| [38 · Tablet queue](../../claude-r6/38-equip-portal-tauleta.png) | 9.0 | The first row of creation labels is legible above the docked bar. |

### Additional journeys

| Journey | Score | Gap to 9 or strength to keep |
| --- | ---: | --- |
| Comment, enlarge, compare and return | 9.3 | Text survives both detours. Escape returns focus to “Amplia”. |
| Switch projects with two unfinished texts | 9.2 | The catalogue and the site each restored their own comment and requested changes. |
| Client website review | 8.4 | Show the version and destination together when comparing. F10. |
| Website or file for reference, second release | 6.9 | Remove the false approval deadline at the final check. F4. |
| Two-file response to a request | 8.9 | The group survives handoff. Use a plural download label. F12. |
| Approve v3 and withdraw it | 9.2 | An unanswered v2 becomes due again. Its own earlier request returns if one existed. |
| Withdraw v2 while preparing v3 | 6.0 | A stale draft can replace the newer release. F1. |
| Edit and inspect a partial publication | 9.1 | Chosen rows survived both detours. The sole remaining draft is a separate case. |
| Permanent link, milestone and contact | 9.0 | The public preview showed my link, the extra date and Anna as contact. |

## Findings by impact

No P0. Four P1s block a 9. File names locate the starting screens. The evidence describes the state reached by clicking.

## F1 — A withdrawn version can silently replace a newer release

- **Severity:** P1 must fix
- **Where:** `20f-equip-versio-3-esborrany.png`, `21b-equip-historial.png` and `21c-equip-publica-versio.png`, the predecessor named in the publication check.
- **Evidence:** At all widths, with v3 in draft, I withdrew live v2 through history and published only v3. “Com ho veu ara” showed v3. Review still offered v2 as a new release that “substitueix la versió 1”. I chose only that row. History marked v3 “substituïda” and Carla was asked to approve v2 again. The check never said that v3 would be displaced.
- **Why it matters:** Marc can roll the site back while believing he is clearing an old draft. Carla gets an older proof and the wrong deadline for the current work.
- **Fix:** Recheck the live predecessor when preparing the batch. If a newer version is live, exclude the older draft from ordinary publication. Offer an explicit restore action naming both versions if restoring it is intended.

## F2 — The reply and live preview still address a removed reader

- **Severity:** P1 must fix
- **Where:** `31b-equip-treu-acces.png` → `23-equip-respon.png`, reply to Carla’s question, and `20b-equip-com-ho-veu-ara.png`, viewer identity.
- **Evidence:** I removed Carla and left Jordi on Web. The access strip correctly said “Hi entra en Jordi”. The empty field said “Escriu a la Carla” above “Ho veurà en Jordi”. Sending moved Carla’s question to “Ja fet”. The live preview still identified Carla, and the review said she could approve. With nobody left, the preview still claimed “És el que veu ara el client”.
- **Why it matters:** Marc can direct a personal answer to the wrong member of the client company and assume the original author received it. The preview also gives him a false way to verify revocation.
- **Fix:** Use the actual current audience throughout. If the author lost access, say “La Carla ja no hi té accés. Només ho veurà en Jordi” above the field and label the action “Envia a en Jordi”. Preview as an eligible reader. With none, label the preview as hypothetical.

## F3 — The final inspection cuts off the proof

- **Severity:** P1 must fix
- **Where:** `21d-equip-mira-esborrany.png`, “Mira” from the publication list, lower part of the document.
- **Evidence:** At 1440 × 900 the cover artwork measured 957 px high inside a 669 px visible area. The product names, prices and footer were inaccessible. At 768 × 1024 the same check hid 64 px of 853. The dialog had no scroll range and the artwork container hid overflow. Scrolling with the pointer over the proof left both at zero. A new product sheet lost 184 px at desktop width. The whole cover fit at 390.
- **Why it matters:** The last check invites Marc to verify an attachment, then hides part of the material he is about to send. He must exit the release flow to check the rest.
- **Fix:** Keep the document at its natural height inside the scrolling dialog. Let the whole proof and return button be reached by touch, wheel and keyboard. Preserve the selected rows on return.

## F4 — Publication promises approval for a reference-only replacement

- **Severity:** P1 must fix
- **Where:** `28-equip-comparteix.png` → `20k-equip-fitxers.png` → `21c-equip-publica-versio.png`, approval line for a new version.
- **Evidence:** I shared a PDF with approval off. Version 1 correctly said “Només per consultar”. I added v2 through its menu. The editor had no deadline field, yet the checked row read “Per aprovar, fins al 15 de gener”. After publishing, Carla saw “No cal que responguis res”, no new task and no approval action. The same sequence reproduced with a website at all three widths.
- **Why it matters:** Marc may wait for a decision Carla has no means of giving. The final review is precisely where he should be able to catch that mistake.
- **Fix:** Repeat the effective approval setting in the replacement editor and confirmation. Show “Només per consultar” and omit the date whenever no decision is requested.

## F5 — Withdrawing one same-name upload removes both entries

- **Severity:** P2 should fix
- **Where:** `08-client-fitxers.png` and `13-client-fitxers-mobil.png`, “Mira” → “Retira-ho” on a standalone upload.
- **Evidence:** I submitted the file picker’s pair twice. Two identical “Tarifes 2027.pdf” rows showed the same sender, size and “avui”. I opened one and withdrew it once. Both PDF rows vanished while the two Word rows remained. The confirmation only said “Retirat”.
- **Why it matters:** A corrected price list often keeps its filename. Carla has no way to distinguish the revision or know which copy Marc still has.
- **Fix:** Give each submission its own withdrawal action. Show the time when names repeat and identify the copy in the receipt. Remove just that row.

## F6 — A reversed change request still looks current in Conversations

- **Severity:** P2 should fix
- **Where:** `06c-client-canvia-resposta.png` → `09-client-converses.png` and `16-client-conversa-mobil.png`, Portada thread.
- **Evidence:** I requested “El botó ha de dir «Compra»” on v2, then changed my answer to approved. The viewer correctly showed “Has aprovat la versió 2”. In Converses, the last event still read “Canvis demanats · versió 2”. There was no indication of the later approval in that thread.
- **Why it matters:** Carla or Jordi returning through the conversation can reasonably conclude that the team still owes a change.
- **Fix:** Retain the original text and add a dated decision event or mark the old request as replaced, with the current state beside it.

## F7 — Changing access rewrites the delivery history

- **Severity:** P2 should fix
- **Where:** `20h-equip-ja-revisat.png`, `20g-equip-en-pausa.png` and `23e-equip-respon-ningu.png`, an existing reply.
- **Evidence:** With both readers present, I sent “Sí” and received “Resposta enviada”. Pausing and reopening that answer changed its label to “la veuran quan obriu el portal”. After resuming and removing both people, “Resposta sense entregar” appeared in “Ens toca” for the same answer still filed under “Ja fet”. In a separate zero-reader run, a pending invitation appeared in access management while the queue still proposed “Convida algú”.
- **Why it matters:** Marc can chase an answer he already sent or issue another invitation. He cannot tell what happened at send time from who can open the portal today.
- **Fix:** Keep the original sent or deferred state beside the message. Show current access separately. Only queue a genuinely pending answer, and point to the existing invitation when there is one.

## F8 — Finishing the catalogue sends Carla to the website

- **Severity:** P2 should fix
- **Where:** `11-client-projectes.png` → `03e-client-revisa-coberta.png`, last-job receipt.
- **Evidence:** With Web already approved and photos submitted, I opened the print cover from all projects and approved it. Its header offered “Projectes”. The more prominent “Torna a l’inici” below the receipt opened “Web i botiga en línia” at every width.
- **Why it matters:** Carla entered from a list of projects and now sees a different project after her final decision. She has to check where the approval went.
- **Fix:** Use the same project-aware return destination as the header. For the print cover, show “Torna als projectes”.

## F9 — The phone preview opens partway down the next page

- **Severity:** P2 should fix
- **Where:** `32c-equip-el-portal-mobil.png`, embedded bottom tabs and the review header in `20d-equip-previsio-revisar.png`.
- **Evidence:** At 390, I scrolled to the embedded navigation on the long home page and chose Fitxers. The next viewport started among the client’s uploads, below the incoming proofs and their menus. Opening Portada from the grid could also leave its version, return control and comparison above the viewport. The outer publication bar stays visible. The initial switch into “El portal” itself lands correctly.
- **Why it matters:** Marc follows the sharing form’s direction to Fitxers and can miss the exact menu needed to replace a file. Creation tools are also under “Feina pendent”, away from the preview.
- **Fix:** On an embedded page change, bring the preview heading below the app bar. Restore the previous position on back. Name the other half “Feina i eines” if it continues to contain creation actions.

## F10 — Comparing websites hides the old destination

- **Severity:** P2 should fix
- **Where:** Website variant of `03b-client-versio-antiga.png` and the file cards in `13-client-fitxers-mobil.png`.
- **Evidence:** I published two addresses on one host, ending in “/tria/primera” and “/tria/segona”. The current viewer showed the second path under “Web · l’última”. “Compara-la amb la 1” removed the address but left a generic “Obre el web”. The card only gave the host and date. The old proof was correctly read-only.
- **Why it matters:** Carla cannot verify which destination she is about to open when the host is the same. A version-specific approval needs an identifiable object.
- **Fix:** Put the version number beside the host and show the selected version’s address in both viewer states. Label the old action “Obre la versió 1”. If no earlier destination is available, make that clear.

## F11 — The last remaining colleague draft selects itself

- **Severity:** P2 should fix
- **Where:** `29-equip-publicat.png` → `21-equip-publica.png`, opening a new review after publishing only Marc’s work.
- **Evidence:** “Tria només els meus” correctly selected Marc’s two drafts. After I published them, opening review again automatically checked Anna’s sole remaining request. “Encara no” and another fresh review checked it again. Its own line said “de l’Anna, mira-t’ho abans”. The final publish button was still required.
- **Why it matters:** The only item Marc deliberately left private becomes the default next publication, even after he exits review.
- **Fix:** Do not preselect a colleague’s draft solely because it is the last row. Require an explicit check unless Marc has just chosen that specific item for review.

## F12 — Plurals weaken the publication and download labels

- **Severity:** P3 nit
- **Where:** `21c-equip-publica-versio.png`, review footer, and the multi-file variant of `23c-equip-mira-fotos.png`.
- **Evidence:** With three drafts remaining, the footer said “En quedan 3 en esborrany”. With one it correctly said “En queda 1 en esborrany”. A submitted pair was titled “2 fitxers” with “Mira’l” and “Baixa’l”.
- **Why it matters:** The count protects private work and the download label should tell Marc whether he gets the pair.
- **Fix:** Use “En queden 3 en esborrany”, “Mira’ls” and “Baixa’ls tots”.

## Status of the previous round’s findings

I replayed the [15 original cases](../04-ui-ux/astra.md) at all three widths. **13 solved, 2 partly, 0 not solved.** The status describes the reported sequence. Where a different sequence exposes a remaining risk, I link it to this round’s finding.

| Round 04 finding | Status | Retest evidence |
| --- | --- | --- |
| F1 · Approval follows a withdrawn version | **Solved** | I published and approved v3, then withdrew it. An unanswered v2 returned as “Et toca a tu”. A v2 with changes returned with that request. History retained the withdrawn approval as inactive. An approved first edition disappeared cleanly. New F1 concerns a later, separate publication. |
| F2 · Revision opens the wrong document | **Solved** | I requested changes to a product sheet and a website. Each queue row opened its own v2 with my wording and the appropriate file or URL field. Carla approved both replacements in separate runs. Portada remained at v2. The management menus also offered replacement before any reply. |
| F3 · Current preview shows a private document | **Solved** | From inside new file and web drafts, with approval on and off, switching to current showed “Encara no s’ha publicat”. “Mira l’esborrany” restored the draft. The existing cover switched from v3 to live v2. |
| F4 · Owner filter adds to the selection | **Solved** | I checked Anna’s request, then filtered. Only Marc’s status and news stayed checked. After cancel and save, only the new file was selected. Two subsequent saves selected only the last. A deliberate pair survived inspection and editing. See new F11 for a single remaining row. |
| F5 · Sending to nobody looks successful | **Solved** | With zero readers, I saw “Sense accés”, “Desa la resposta”, a saved receipt and “Resposta sense entregar”. The new request and history named the empty audience. Review included the pending invitee and paused history used future tense. New F2 and F7 concern changed access and the preview. |
| F6 · Removing one project starts empty | **Solved** | Following the revised instructions selected all four existing projects. I removed Web and retained the other three with a warning about future projects. Jordi’s single-project confirmation named his only grant. |
| F7 · Preview marks a reply read | **Solved** | Opening Bizum in the team’s current preview and returning home left one unread marker in both the preview and Carla’s own session. |
| F8 · Cannot leave a note after replying | **Solved** | I sent the client reply first, reopened the same question via “Ja fet” and saved a private note. The public and internal texts remained separate. |
| F9 · Approval-off wording | **Partly** | Both first editions now say “Ho trobarà a Fitxers. No cal que respongui” and “Només per consultar”. The second release falsely announces approval and a date. See F4. |
| F10 · Design URL overflows on phone | **Solved** | A Figma-style path with a long identifier and query wrapped in both reviews. The compact card displayed the host. The document stayed 390 px wide and “Obre el web” remained visible. |
| F11 · One attachment controls the request | **Solved** | I sent two files. Both users saw one group with the original question and both names. A single group withdrawal removed the batch and reopened the request. New F5 concerns separate uploads outside requests. |
| F12 · Comment erased by inspecting art | **Solved** | “Comentari pendent” survived zoom, close, comparison and return. A different change request survived alongside it, including when switching between Web and print. |
| F13 · Warning becomes a column of words | **Solved** | The 390 px warning used one 298 × 23 px line with “Amplia” and “Torna al que escrivies” below. |
| F14 · Touch controls and floating bar | **Solved** | The bar meets bottom navigation in a solid band. All three utility buttons measured 44 × 44 at both touch widths. The tablet reply field was 227 × 48. At 390, Tab placed the bottom of “Mira’l” at y=401, clear of the bar at y=720. The tablet creation labels are legible. |
| F15 · Remainder grammar | **Partly** | The footer names the drafts and the singular is right. I reproduced “En quedan” with two, three and four remaining. See F12. |

## Raises to 9

**Carla**

1. Keep the latest decision and destination clear when she returns through a conversation, compares websites or finishes the last print job.
2. Distinguish repeat uploads and withdraw only the chosen submission.

**Marc**

1. Make the final check show the complete proof, the actual version being replaced and the exact decision requested. Leave a colleague’s remaining draft unchecked.
2. Use the current readers for previews and replies. Preserve the delivery record separately when access changes.
3. Start each mobile preview at the selected page and fix the publication and download labels.
