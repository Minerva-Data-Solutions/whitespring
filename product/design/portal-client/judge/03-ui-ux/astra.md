# Client portal · Round 3 · UI and UX

## Verdict

I would hold this design because the catalogue discussion appears in the web project with a reader whose access excludes the catalogue, and a private team draft can become a client reply in one tap. Carla’s home screen already clears 9 and Marc’s new workspace fits Whitespring, but the project, audience and version need to stay correct all the way through review and sending.

## Scores out of 10

| Side | Intuition | UX | UI | Clarity |
| --- | ---: | ---: | ---: | ---: |
| Client · Carla | 9.0 | 8.1 | 8.8 | 8.2 |
| Team · Marc | 8.5 | 7.5 | 8.6 | 7.8 |

A 9 means I would ship that experience with pride. The side scores judge complete journeys. A strong screen can precede a bad transition. The five-second impressions below are my assessment, without a timed user study.

**What works in five seconds.** At 390 px Carla sees both jobs, both dates, Marc’s sentence and “Disseny · Ara mateix” before the bottom navigation. The artwork is recognizable, “Vull canvis” is plain and the named receipt makes a reversible decision feel safe. The photo sheet excludes the video by name and counts the valid images. Marc can see who owes what, who can enter and which projects need attention from the existing client tab. The six creation choices are easy to scan. “Fitxer” and “Enllaç” need a clearer distinction when both can publish a URL.

**Fit with the app.** Compare [today’s client](../../claude-r1/abans/c-projects-1440.png), [project](../../claude-r1/abans/p-portal-1440.png) and [phone portal](../../claude-r1/abans/client-project-phone.png). The timer, sidebar including Sol·licituds, underlined tabs, DM Sans, paper surfaces, outlines and restrained hard shadows are convincing. The slate primary fits the [approved default palette](../../../../plans/ui-ux/decisions/02-paleta-de-colors.md). Keep the real project summary and client-stage controls in the surrounding app when integrating. The mockup abbreviates both. The long phone preview and fixed bars cause more friction than the visual style does. The dark selection checks, borders, draft dashes and legible muted text survive the theme change.

**Evidence.** I viewed all 71 [proposed PNGs](../../claude-r4/) and all 12 [current-app PNGs](../../claude-r1/abans/). I used headless Chromium with Playwright at 1440 × 900, 768 × 1024 and 390 × 844, with touch enabled at the two smaller widths. I clicked both journeys at each width, used the [mockup’s](../../claude-r4.html) role chooser to check handoffs in the same session, and repeated the earlier cases after the independent review. I measured layout and touch targets in 37 screen and dialog states at each width in both themes. Sampled axe text-contrast checks at 390 and 1440 reported no definite violations. This does not establish full accessibility or physical iPhone behavior. The findings describe what the mockup presents and allows. No real access, files, messages or emails changed. I excluded unsaved sample fields and inert secondary actions unless they obscured the intended journey.

### Client screens

| Screen | Score | Gap to 9 or strength to preserve |
| --- | ---: | --- |
| [01 · Project home](../../claude-r4/01-client-inici.png) | 9.2 | Keep the action card, short status, dated path and named contact in that order. |
| [02 · Phone home](../../claude-r4/02-client-inici-mobil.png) | 9.4 | Both actions and the current stage fit. Keep the broad buttons. |
| [02b · Full phone home](../../claude-r4/02b-client-inici-mobil-sencer.png) | 9.1 | Keep the direct shop link and the short vertical sequence. |
| [03 · Review](../../claude-r4/03-client-revisar.png) | 8.7 | Keep the decision beside the art. Identify where a comment goes when comparing. |
| [03b · Older version](../../claude-r4/03b-client-versio-antiga.png) | 7.6 | Make “Només es pot mirar” accurate for the composer as well as the decision. |
| [03c · Published v3](../../claude-r4/03c-client-versio-3.png) | 9.2 | The changed button, v2 request, comparison and fresh decision agree. |
| [03d · Tablet review](../../claude-r4/03d-client-revisar-tauleta.png) | 8.6 | Keep the visible decision bar. Enlarge the two 23 px links above the artwork. |
| [03e · Catalogue](../../claude-r4/03e-client-revisa-coberta.png) | 7.0 | Keep its comments, audience and drafts inside this project. |
| [04 · Phone review](../../claude-r4/04-client-revisar-mobil.png) | 9.1 | A thumb-level choice, version and consequence are visible together. |
| [04b · Phone changes](../../claude-r4/04b-client-canvis-mobil.png) | 8.2 | Restore unfinished wording only for this file and version. |
| [04c · Phone receipt](../../claude-r4/04c-client-aprovat-mobil.png) | 9.3 | Approval brought the signed-in person, time, reversal and next job into view. |
| [05 · Changes](../../claude-r4/05-client-canvis.png) | 8.2 | Keep the single composer through comparison. Isolate drafts across jobs. |
| [06 · Approved](../../claude-r4/06-client-aprovat.png) | 9.2 | The next item identifies its other project explicitly. |
| [06b · Changes sent](../../claude-r4/06b-client-canvis-demanats.png) | 9.1 | Keeps the actual request and names the next version and responsible side. |
| [06c · Revise](../../claude-r4/06c-client-canvia-resposta.png) | 9.0 | The existing decision stands until another is submitted. |
| [06d · Revise on phone](../../claude-r4/06d-client-canvia-resposta-mobil.png) | 9.1 | “Deixa-la com està” is clear and reachable. |
| [07 · Nothing due](../../claude-r4/07-client-tot-fet.png) | 9.1 | Clear project-level reassurance, with receipts still accessible. |
| [08 · Files](../../claude-r4/08-client-fitxers.png) | 8.1 | Include published documents shared without an approval. |
| [08b · Sent text](../../claude-r4/08b-client-mira-text.png) | 9.1 | The original question, answer, review state and withdrawal belong together. |
| [08c · Sent photos](../../claude-r4/08c-client-mira-fotos-mobil.png) | 9.0 | The exact batch and the condition for withdrawal are visible. |
| [08d · Interrupted upload](../../claude-r4/08d-client-fitxer-no-arriba-mobil.png) | 9.0 | Keep the named failure and retry of just the failed file. |
| [09 · Conversations](../../claude-r4/09-client-converses.png) | 7.0 | Enforce the project audience and clear unread state on an answered thread. |
| [09b · Resolved](../../claude-r4/09b-client-conversa-resolta.png) | 9.2 | A clearly related new request replaces the reply box. |
| [09c · Tablet conversations](../../claude-r4/09c-client-converses-tauleta.png) | 8.3 | The two panes fit. Correct the read state and enlarge the shop link. |
| [10 · Write](../../claude-r4/10-client-escriu.png) | 9.0 | Specific choices, visible recipients and a single text field. |
| [11 · All projects](../../claude-r4/11-client-projectes.png) | 9.1 | The overdue job comes first and every row names its project. |
| [12 · Dark home](../../claude-r4/12-client-inici-fosc.png) | 9.2 | Current stage and primary action remain easy to identify. |
| [13 · Phone files](../../claude-r4/13-client-fitxers-mobil.png) | 8.2 | Keep the aligned badges and add the missing shared documents. |
| [14 · Phone thread list](../../claude-r4/14-client-converses-mobil.png) | 7.3 | Only list conversations permitted in this project. |
| [15 · Phone message](../../claude-r4/15-client-escriu-mobil.png) | 9.1 | Good project label, recipients, category targets and 44 px close control. |
| [16 · Phone thread](../../claude-r4/16-client-conversa-mobil.png) | 8.1 | Keep the reply field clear of the send notice and scope its reader line. |
| [17 · Choose photos](../../claude-r4/17-client-tria-fotos-mobil.png) | 8.7 | Put the video restriction at the first choice and avoid asking twice. |
| [17b · Selected photos](../../claude-r4/17b-client-fotos-triades-mobil.png) | 9.2 | Each small cross really has a 44 × 44 target. Keep the explicit count. |
| [17c · Photo receipt](../../claude-r4/17c-client-fotos-rebudes-mobil.png) | 9.0 | Names the count, where to find it and when removal is possible. |
| [18 · Answer in writing](../../claude-r4/18-client-escriu-text-mobil.png) | 9.2 | Deadline, plain example, readership and exact receipt make this easy. |
| [19 · Completed project](../../claude-r4/19-client-acabat.png) | 8.0 | Preserve the closed handover. Stack the broken phone contact card. |

### Team screens

| Screen | Score | Gap to 9 or strength to preserve |
| --- | ---: | --- |
| [20 · Project portal](../../claude-r4/20-equip-portal.png) | 8.6 | The queue and dashed drafts work. Label the proposed view more directly when two live requests become three in the editor. |
| [20b · Current preview](../../claude-r4/20b-equip-com-ho-veu-ara.png) | 9.0 | Clean, contained and clearly read-only in the open state. |
| [20c · Changes requested](../../claude-r4/20c-equip-canvis-demanats.png) | 9.1 | The client’s words lead directly to the right next version. |
| [20d · Review in preview](../../claude-r4/20d-equip-previsio-revisar.png) | 8.2 | Keep the explicit return. Make the explanation and version match the selected file. |
| [20e · Responses](../../claude-r4/20e-equip-respostes.png) | 8.2 | Preserve retrieval after the queue clears. |
| [20f · Draft v3](../../claude-r4/20f-equip-versio-3-esborrany.png) | 6.9 | “Revisa” must open the proposed v3 shown in the row. |
| [20g · Paused](../../claude-r4/20g-equip-en-pausa.png) | 7.2 | Carry pause through reminders, replies, preview and the client overview. |
| [21 · Publication review](../../claude-r4/21-equip-publica.png) | 8.2 | Preserve the real diff and unchecked colleague’s draft. Avoid selecting unrelated work by default. |
| [21b · History](../../claude-r4/21b-equip-historial.png) | 8.6 | Keep withdrawal reachable. Distinguish repeated “Com va el projecte” entries by a short excerpt. |
| [21c · Publish v3](../../claude-r4/21c-equip-publica-versio.png) | 7.5 | Give the file a distinct inspection target outside the checkbox label. |
| [22 · Ask](../../claude-r4/22-equip-demana.png) | 9.1 | The chosen type, wording, deadline and readers are present together. |
| [23 · Reply](../../claude-r4/23-equip-respon.png) | 7.0 | Keep the clear audience tabs and separate their text. |
| [23b · Read text](../../claude-r4/23b-equip-llegeix.png) | 8.4 | The exact answer opens. Provide a route back once read. |
| [23c · Review photos](../../claude-r4/23c-equip-mira-fotos.png) | 8.5 | Preserve the batch action and make it reachable after review. |
| [24 · Setup](../../claude-r4/24-equip-preparar.png) | 8.2 | Individual choices are clear. Start with private milestones excluded and derive readers from current access. |
| [24b · First opening](../../claude-r4/24b-equip-obre.png) | 8.0 | Include pending invitations separately and handle zero current readers. |
| [25 · Client tab](../../claude-r4/25-equip-client.png) | 8.5 | Keep both queues and owners. Count all projects and show the nearest deadline. |
| [26 · Dark editor](../../claude-r4/26-equip-portal-fosc.png) | 8.9 | The contrast and selection marks hold. Name the preview mode while scrolling. |
| [27 · Phone preview on desktop](../../claude-r4/27-equip-previsio-mobil.png) | 8.6 | Clean current mode is available. Keep the checked file version consistent in edit mode. |
| [28 · File or URL](../../claude-r4/28-equip-comparteix.png) | 7.8 | Distinguish a link for review from a permanent link and retain the destination on Carla’s side. |
| [28b · Upload v3](../../claude-r4/28b-equip-versio-3.png) | 8.6 | Strong explanation of what changes. Open this exact file before publishing it. |
| [29 · Partial publication](../../claude-r4/29-equip-publicat.png) | 9.1 | The remaining draft, publication history and next action coexist. |
| [29b · All published](../../claude-r4/29b-equip-tot-publicat.png) | 9.0 | Keep the explicit result, history and private-by-default next edit. |
| [30 · Manage](../../claude-r4/30-equip-gestiona.png) | 8.0 | The current version and date are clear. Respect pause before offering a reminder. |
| [31 · Access](../../claude-r4/31-equip-acces.png) | 7.3 | Distinguish project access from account-wide removal and scope pending invitations. |
| [32 · Phone queue](../../claude-r4/32-equip-portal-mobil.png) | 8.1 | The queue comes first. Keep keyboard focus above the two fixed bars. |
| [32b · Full phone queue](../../claude-r4/32b-equip-portal-mobil-sencer.png) | 8.8 | The compact switch works. Preserve those rows when the real fixed bar is present. |
| [32c · Phone editor](../../claude-r4/32c-equip-el-portal-mobil.png) | 8.1 | Only the preview header and breadcrumb fit above the bar. Scroll the preview into view on selection. |
| [33 · Phone client tab](../../claude-r4/33-equip-client-mobil.png) | 8.7 | Readers are easy to find. Make the “Fusteria Pujol” route back as easy to tap. |
| [34 · Phone setup](../../claude-r4/34-equip-preparar-mobil.png) | 8.3 | The final review helps. Correct the initial milestone and audience state. |
| [35 · Phone publication](../../claude-r4/35-equip-publica-mobil.png) | 8.4 | Compact the three-line draft count and keep unrelated drafts out of the initial selection. |
| [36 · Invite from client](../../claude-r4/36-equip-convida.png) | 9.1 | Scope requires a deliberate choice and shows the named projects. |
| [36b · Invite from project](../../claude-r4/36b-equip-convida-projecte.png) | 9.1 | Only the originating project starts selected. Preserve the scope recap. |
| [37 · Dark client tab](../../claude-r4/37-equip-client-fosc.png) | 8.7 | The overdue text and badges read well. Correct the aggregate count. |
| [38 · Tablet portal](../../claude-r4/38-equip-portal-tauleta.png) | 8.0 | The publication bar obscures the second row of creation tools at first paint and during keyboard traversal. |

## Findings in order of impact

The screen links above point to the starting states. Where a failure appears after a click, the steps below reproduce it in [the interactive design](../../claude-r4.html). Severity applies to the proposed interaction, using the [project and audience rules](../../../../../docs/permissions.md#què-veu-el-portal).

## F1 — Catalogue feedback appears in the web project with the wrong readers

- **Severity:** P0 blocker
- **Where:** `11-client-projectes.png` → `03e-client-revisa-coberta.png` → `09-client-converses.png`, also `25-equip-client.png` and `20b-equip-com-ho-veu-ara.png`.
- **Evidence:** At each width I started fresh, requested “Per a impremta: més clar.” on the catalogue, returned to Projectes and opened Web i botiga en línia → Converses. “Coberta del catàleg” contained that request, “Obre el fitxer” and “Ho veieu tu, en Jordi i l'equip d'Estudi Nord”. Marc’s current web preview repeated it. Jordi’s access says “Només Web i botiga en línia”. I verified the displayed audience, without logging in as Jordi.
- **Why it matters:** Carla is told a web-only collaborator can read and open the print job. Marc’s own preview confirms the same contradiction. That defeats the purpose of choosing projects when inviting someone.
- **Fix:** Keep each file thread under its owning project. Use that project’s readers in the viewer, reply box and preview. Give the catalogue its own route back to the discussion. Test with one web-only reader and one reader of both projects.

## F2 — A private note becomes a sendable client reply

- **Severity:** P1 must fix
- **Where:** `23-equip-respon.png` · “Nota de l’equip” → “Resposta al client”.
- **Evidence:** I entered a private note, switched to the client tab and saw the entire note under the new audience. “Envia al client” produced “Resposta enviada” with no further edit. Repeated at all three widths. The lock, lilac surface and recipient names change correctly.
- **Why it matters:** Marc might consult the other tab while drafting. The next send can include an internal estimate or comment. Clear tab styling cannot protect the text after it moves.
- **Fix:** Keep separate unsent text for each audience in the same conversation. Switching back restores that audience’s text. Leave send disabled for a blank reply.

## F3 — An unfinished change request follows Carla into another project

- **Severity:** P1 must fix
- **Where:** `04b-client-canvis-mobil.png`, `05-client-canvis.png` → `03e-client-revisa-coberta.png` · “Vull canvis”.
- **Evidence:** On web v2 I typed “A la web, canvieu la foto de dalt”, chose Enrere, then Inici → Els teus projectes → catalogue v1 → Vull canvis. That exact text was already in the field and submission was enabled. I submitted it and got “Canvis demanats · versió 1” on the catalogue. This works without the demo chooser at all three widths.
- **Why it matters:** Carla can send the printer instructions intended for the web designer. The useful ability to resume after comparison extends too far.
- **Fix:** Remember text only for the same project, file and version. Restore it on returning from comparison. A different job must open its own field.

## F4 — Reviewing the v3 draft opens the published v2

- **Severity:** P1 must fix
- **Where:** `20f-equip-versio-3-esborrany.png` → `20d-equip-previsio-revisar.png` and `21c-equip-publica-versio.png` · draft “Revisa”, Fitxers and thumbnail.
- **Evidence:** After “Puja la versió 3” and save, Edita showed a v3 thumbnail with “Compra” and “Substituirà la versió 2”. Revisa opened “Versió 2 · l’última”, the old “Mira la botiga” button and Carla’s previous response. Fitxers also showed v2. In final review tapping the thumbnail changed the selected set from three items to two. After publishing v3 alone, Carla could correctly compare and approve it.
- **Why it matters:** Marc can check the wrong artwork or deselect the replacement while trying to inspect it. The final filename cannot settle whether the correction is in the PDF.
- **Fix:** Open the draft read-only from its row and the review thumbnail, clearly labelled “Versió 3 · Esborrany”. Keep the thumbnail outside the selection label. Use v2 in “Com ho veu ara” until publication. In comparison, remove the preview’s misleading “Aquí la Carla podrà aprovar-la” on an older version.

## F5 — Removing access from one project can remove it everywhere

- **Severity:** P1 must fix
- **Where:** `31-equip-acces.png` · Carla’s menu → “Treu-li l’accés”, then `25-equip-client.png`.
- **Evidence:** From the web project I opened Carla’s person sheet. It shows her all-project scope, but the removal action never names its reach. One tap produced “Ja no hi entra”. Back on Fusteria Pujol only Jordi remained. There was no chance to check the affected projects or undo.
- **Why it matters:** Marc can intend to remove one reader from the web and lock the owner out of print and past files as well.
- **Fix:** Label the broad action “Treu-li l’accés a tot el client” and confirm the affected scope. Keep the existing project checklist for narrowing access. Explain the effect on future projects before saving.

## F6 — Paused portals still offer immediate contact

- **Severity:** P1 must fix
- **Where:** `20g-equip-en-pausa.png`, `30-equip-gestiona.png`, `23-equip-respon.png` and `20b-equip-com-ho-veu-ara.png`.
- **Evidence:** Pausa promises no access or mail. Publication review correctly says “Ara no s’envia cap correu”. In that same state the cover menu offers a mail “ara” and returns “Recordatori enviat”. Reply promises “de seguida”. Current preview says “És el que veu ara el client”. The client overview still shows an ordinary waiting row.
- **Why it matters:** Marc may chase a client who cannot act or believe a message has arrived while access is suspended.
- **Fix:** Carry the paused state into the overview, preview and every outbound action. Disable immediate reminders, keep private notes available, and state what happens to a reply before Marc sends it. Label the preview “Quan el tornis a obrir”.

## F7 — Setup and publication can promise delivery to nobody

- **Severity:** P1 must fix
- **Where:** `24-equip-preparar.png`, `24b-equip-obre.png`, `31-equip-acces.png` and `21-equip-publica.png` · reader summaries.
- **Evidence:** I restricted Carla to Web and opened Manteniment setup. Step 3 still said “Ja entra a tots els projectes · Sí”, the bar ended “ho veurà .” and final review showed “Ho veuran” with a blank list and “Un sol correu, ara”. Removing both readers from Web also left an active “Publica 2 canvis” and a successful publication receipt. A catalogue-only pending invitation appeared in Web’s access sheet.
- **Why it matters:** Marc can finish onboarding believing Carla was notified. A pending invitation for a different project also makes the list unsafe to manage from here.
- **Fix:** Derive setup, publication and access lists from the same project scope. Separate pending invitations. With no active readers show “Encara no hi entra ningú”, offer to add someone and say explicitly that no email will go out. Keep private preparation available.

## F8 — Publication includes unrelated personal drafts by default

- **Severity:** P2 should fix
- **Where:** `21-equip-publica.png`, `21c-equip-publica-versio.png`, `35-equip-publica-mobil.png` · initial selection.
- **Evidence:** Saving one new request, PDF or URL and opening review selected Marc’s earlier status and payment news as well. The button said “Publica 3 canvis”. Anna’s request was correctly off. The count, recipients and opt-out are real safeguards. I deselected both older changes, edited the new one and published just that one.
- **Why it matters:** Marc must remember to exclude his older work every time he comes in to send a single correction. On the phone some selected rows scroll out of sight.
- **Fix:** From a specific draft select that draft alone. For general review start with an explicit selection or offer “Tria els meus”. Preserve deliberate choices through edits. Shorten “1 es queda en esborrany” to “1 esborrany”.

## F9 — A comment written on v1 is labelled v2

- **Severity:** P2 should fix
- **Where:** `03b-client-versio-antiga.png` · comment field below the older artwork.
- **Evidence:** With “Mires la versió 1, l’antiga” visible, I sent “Aquí és en gris?” underneath it. The new bubble said “Ara · versió 2”. Approval was correctly absent. The desktop panel even says “Només es pot mirar”.
- **Why it matters:** Marc may change a detail already fixed. Carla cannot trust the version beside her words.
- **Fix:** Make the old view read-only and offer “Comenta la versió 2” back on the current version, or explicitly attach the comment to the viewed version. Preserve the shared history.

## F10 — Shared files and URLs lose their destination

- **Severity:** P2 should fix
- **Where:** `28-equip-comparteix.png` → `08-client-fitxers.png` and `03-client-revisar.png`.
- **Evidence:** I turned off “Demana-li que l’aprovi” for Fitxa de producte. The published PDF appeared in Novetats and was absent from Fitxers. In a separate run I published a web address for approval. Final review showed the exact URL. Carla got “Baixa el fitxer”, Amplia and an approval, with no visible address or “Obre el web”. The missing destination matters even if the sample artwork is a placeholder.
- **Why it matters:** When Carla comes back for the PDF, Fitxers is the natural place to look. She also needs to open a working site to judge navigation or checkout.
- **Fix:** List all shared documents in Fitxers and add “Et toca a tu” only when a decision is needed. For web reviews show the host and a clear open action beside the version. In the creation grid distinguish “Per revisar” from a permanent “Enllaç”.

## F11 — Reviewed material disappears from Marc’s working view

- **Severity:** P2 should fix
- **Where:** `20e-equip-respostes.png`, `23b-equip-llegeix.png`, `23c-equip-mira-fotos.png` · after marking read.
- **Evidence:** The correct text and eight thumbnails opened from “Ens toca”. Marking them read removed both rows. I found the titles again only in the client preview, where “Mira” is explicitly disabled. “Què s’ha publicat” lists outbound material. [Today’s document list](../../claude-r1/abans/team-clientDocs.png) has an independent retrieval path.
- **Why it matters:** Anna cannot find the exact material Marc already reviewed. Marking an answer read should not require copying or downloading it first.
- **Fix:** Add a compact “Ja revisat” disclosure under the queue that reopens the same text and batch sheets. Keep the client preview read-only.

## F12 — The overview misses a project and can surface the later deadline

- **Severity:** P2 should fix
- **Where:** `25-equip-client.png`, `37-equip-client-fosc.png`, `33-equip-client-mobil.png` · Portal count and “Esperem”.
- **Evidence:** After Carla requested catalogue changes, the desktop tab still said “2 ens toquen” above Web’s two and the catalogue’s one. After replacing the web cover with v3, the overview foregrounded 15 January while the outstanding photos were due 12 January.
- **Why it matters:** A quick pass across clients misses a job or gives Marc the wrong order for his manual reminders.
- **Fix:** Add the visible projects’ team counts and use the earliest outstanding date per project. Preserve the separate team, client and draft rows.

## F13 — First setup includes all milestones before Marc chooses any

- **Severity:** P2 should fix
- **Where:** `24-equip-preparar.png`, `34-equip-preparar-mobil.png` and `24b-equip-obre.png` · “Què hi surt”.
- **Evidence:** Four of four milestones, including “Renovació”, start checked. The two named links start unchecked despite their group switch being on. I excluded one milestone and included one link. Both changes appeared correctly in the final review.
- **Why it matters:** The final review is a good safeguard. Still, the two groups give opposite answers to whether existing project material is ready to share. An internal milestone can survive a quick first opening.
- **Fix:** Start unreviewed milestones unselected like links. Offer “Tria-les totes” for the common case. Show an empty group as “0 de 2” until something is chosen.

## F14 — The completed project’s contact card breaks on the phone

- **Severity:** P2 should fix
- **Where:** `19-client-acabat.png` · open `?s=c-done&shot=1` at 390 × 844 and scroll below the final files.
- **Evidence:** The avatar and full email button leave a 34 px text column about 405 px tall. The question wraps one word per line and the email button covers the end of “targetes?”. The desktop handover reads well.
- **Why it matters:** The only help route after closure looks broken on Carla’s primary device.
- **Fix:** Keep avatar and copy in the first row and put the full-width mail action below on narrow screens.

## F15 — Keyboard focus disappears behind the fixed bars and enlarged artwork

- **Severity:** P2 should fix
- **Where:** `32-equip-portal-mobil.png`, `38-equip-portal-tauleta.png` · queue and creation controls. `03-client-revisar.png` · Amplia.
- **Evidence:** Tabbing from the start at 390 px focused “Mira’l” at y=722, underneath the publication bar at roughly y=674–768. At 768 px the centres of Fita, Enllaç and Contacte also landed under it. With enlarged art open at all widths, the next Tab focused “Compara-la amb la 1” behind the overlay. Escape worked.
- **Why it matters:** Marc loses track of the active action. Carla can operate controls behind the document she is inspecting.
- **Fix:** Reserve the combined height of the fixed bars when scrolling focused items into view. On enlargement, move focus to Tanca, contain it there and return to Amplia on dismissal.

## F16 — Tablet controls and the phone return route miss 44 px

- **Severity:** P2 should fix
- **Where:** `03d-client-revisar-tauleta.png`, `09c-client-converses-tauleta.png`, `38-equip-portal-tauleta.png`, `32-equip-portal-mobil.png`.
- **Evidence:** At 768 px Amplia and Compara measured 71 × 23 and 149 × 23, “Mira” in Files 54 × 34, the review-row Edita 60 × 34 and preview menus 36 × 36. At 390 px the Fusteria Pujol button back to the client was 91 × 21 and styled like metadata. The comment field was 41 px tall. The inline Afegeix and Canvia targets extend beyond their visible outlines to 42.75 px high. The improved audience tabs, access row and queue menus meet 44 px on the phone.
- **Why it matters:** The easiest way back to the client is hard to recognize or tap. Tablet users need precision for comparison and editing.
- **Fix:** Apply the existing phone target spacing to tablet touch controls as well. Give the client name a visible link cue and a 44 px hit area. Keep the glyphs small.

## F17 — A thread still claims an unread answer after Carla replies

- **Severity:** P2 should fix
- **Where:** `09-client-converses.png`, `09c-client-converses-tauleta.png` · automatically displayed Bizum conversation.
- **Evidence:** At 768 and 1440 I replied straight from the visible detail pane without first clicking its already highlighted row. The row then showed “Tu: Perfecte, gràcies!” alongside “T’hem respost”, the old time and “1” on both row and tab. Explicitly opening a phone thread cleared its count.
- **Why it matters:** Carla returns to the same conversation looking for a reply that has not arrived.
- **Fix:** Clear the unread marker when the displayed thread is read, at latest when sending a reply. Update its time and last-speaker state together.

## F18 — The sent notice covers the next phone reply

- **Severity:** P3 nit
- **Where:** `15-client-escriu-mobil.png` → `16-client-conversa-mobil.png` · immediately after Envia.
- **Evidence:** At 390 px “Enviat a Estudi Nord” occupied approximately y=692–760 across the reply field at y=671–715 for 3.5 seconds. Taps still passed through. Team draft notices now stay in the publication bar.
- **Why it matters:** Carla cannot see the first words of an immediate follow-up.
- **Fix:** Put a short sent state beside the new bubble, or rely on the visible message and time.

### Other interactive states

| State in the [mockup](../../claude-r4.html) | Score | Gap to 9 or strength to preserve |
| --- | ---: | --- |
| Enlarged artwork | 8.2 | Keep panning and the visible close action. Contain focus. |
| Account and alerts | 9.0 | Keep the named account, preferences and project names on each alert. |
| Partial retry | 9.0 | The successful document stayed put. Only the failed document returned to the picker. |
| Private note | 7.0 | Preserve the lock and tinted surface. Isolate text by audience. |
| Person editor and removal | 7.1 | Name account-wide consequences explicitly. |
| First opening with zero readers | 6.5 | Show an empty audience and offer a way to add someone. |
| Edit a request or link | 9.1 | Keeps the request type, live due date, URL and previous selection. |
| Status, news and suggested update | 8.9 | The diff is accurate. Keep separate drafts out of the initial selection. |
| Milestones, links and contact | 8.6 | Keep private save wording. Make initial sharing choices consistent. |
| Client review of a URL | 7.1 | Show the exact destination and a web action. |

## Status of the previous round’s findings

I checked each original failure from the [round 2 report](../02-ui-ux/astra.md). “Solved” refers to that failure. Where a different step now fails, the reference points to this round’s finding.

| Round 2 finding | Status | Evidence in this build |
| --- | --- | --- |
| F1 · Team preview decides as Carla | **Solved** | From the embedded conversation I opened the cover at all three widths. The app shell remained, there were zero visible approval buttons and “Torna a la previsualització” returned inside the frame. |
| F2 · Replacement creates two jobs and no review | **Solved** | Publishing v3 alone replaced v2 in the waiting list and Fitxers. The upload prompt cleared. Carla compared v3 to v2 and approved v3. A fresh PDF also opened its own v1 approval. The pre-publication check is still wrong in F4. |
| F3 · Finished project writes to the web project | **Solved** | Rètol i targetes now offers a named email contact and no new project conversation. The phone layout needs F14. |
| F4 · Invite defaults to all projects | **Solved** | Client-level send starts disabled with neither scope selected. Web and Manteniment each preselect only themselves. I chose specific projects, saw the recap, changed Jordi’s scope and found a pending row with Anul·la. Removal and filtering issues are in F5 and F7. |
| F5 · Uninspected first opening | **Partly** | I excluded Renovació, included El teu web and added Jordi. Final review showed exactly three dates, the host and both readers. Milestones still start fully selected and changed access can invalidate setup, F7 and F13. |
| F6 · Final review omits files and uses stale copy | **Partly** | File and URL are alternatives. The PDF row showed its filename and size, the URL row its exact destination. A second status edit correctly struck out “Estem acabant el disseny”. The thumbnail toggles selection and two older drafts accompany the new item, F4 and F8. |
| F7 · Partial publication hides withdrawal | **Solved** | With Anna’s request held back I opened history, withdrew the payment news and reopened history. The status remained and the withdrawn row returned to drafts. |
| F8 · No dependable handoff for text and photos | **Solved** | In one session Carla reopened her exact wording and batch. Marc saw both in Ens toca, opened the same wording and eight thumbnails, and marked them independently. F11 covers finding them again later. |
| F9 · Catalogue deadline and simultaneous turns disagree | **Partly** | The overdue cover now comes first on Carla’s list and both sides agree. Web shows both queues, drafts and owner together. A second project owing work still leaves the total wrong and a later deadline can displace the nearer one, F12. |
| F10 · Conversation loses its subject or stays writable after resolution | **Partly** | A new question no longer displaces the cover discussion. The v2 request remains in both views. Resolt has no reply box and “Torna’n a parlar” names the original subject. Project scope, version attribution and read state still fail in F1, F9 and F17. |
| F11 · Pause promises contradictory delivery | **Partly** | The strip names returning readers and the publication review promises no mail while paused. I could still obtain “Recordatori enviat” and a promise of an immediate client reply, F6. |
| F12 · Draft correction loses controls | **Solved** | I picked “Una resposta” and 22 January. The live preview and editor retained both. Link editing restored the full destination and Contacte says “Desa l’esborrany”. |
| F13 · Prior notice covers the next check | **Partly** | Saving then immediately reviewing kept the team checklist and audience clear. The client send notice still covers the next reply, F18. |
| F14 · Small phone controls | **Partly** | At 390 px both audience tabs measured 177 × 44, readers and mode were 44 px tall, menus and close 44 × 44, and Jordi’s whole row was tappable at 268 × 86.5. The inline editing pills now reach 42.75 px including the extended target, still just short of 44. See F16. |
| F15 · Comparison loses a draft and tablet hides decisions | **Solved** | The 768 px approval action was visible at y=932 with 48 px height. I enlarged v1 and returned to my exact unfinished wording. The phone displays the standing choice and “Deixa-la com està”. See F3 for crossing projects. |
| F16 · Cannot remove one general upload | **Solved** | Removing Tarifes left Textos alone with “Envia 1 fitxer”. In the interrupted state I sent the good file, retried only the failed one and found one copy of each in Fitxers. |
| F17 · Current preview mixes team and client controls | **Solved** | “Com ho veu ara” contained zero visible team controls. “Només mirar” stayed in the bar while scrolling. The phone separates Feina pendent and El portal. The wrong draft version is a separate issue in F4. |
| F18 · Ambiguous labels and wrapping | **Partly** | “Mira-les a Fitxers”, “Revisa” and “Escriu-me la novetat de la setmana” are clearer. The single retained draft still takes three lines on the phone, and the two URL paths overlap, F8 and F10. |

## Raises to 9

**Carla**

1. Keep drafts, comments and readers with the right project, file and version, including when comparing or leaving a review.
2. Make every shared file and site retrievable. Keep the thread’s unread state and confirmation accurate and unobtrusive.
3. Stack the final contact card, enlarge the remaining touch targets and contain keyboard focus in the viewer.

**Marc**

1. Keep internal and client text separate. Use the actual project audience everywhere, including removal, invitations, zero readers and pause.
2. Let Marc inspect the exact proposed file and deliberately choose the outgoing batch and first milestones.
3. Reconcile counts and deadlines, retain a way back to reviewed material and keep focused controls clear of the fixed bars.
