# Client portal · Design review 04

## Verdict

I would hold this design because withdrawing the approved third version makes the second look approved, and a request to revise a new product sheet can publish a different document. Carla can identify her next job at a glance and Marc can manage it inside Whitespring, but neither can yet rely on every version, audience and publication summary.

## Scores out of 10

| Side | Intuition | UX | UI | Clarity |
| --- | ---: | ---: | ---: | ---: |
| Client · Carla | 9.2 | 8.4 | 9.0 | 8.7 |
| Team · Marc | 8.7 | 7.8 | 8.9 | 8.1 |

The scores judge the full journey. A screen can clear 9 on its own while a later transition blocks release. A 9 means I would be proud to ship that experience.

**Carla’s first five seconds.** On a 390 px phone the first screen gives her both actions, both deadlines, Marc’s sentence and the current design stage. “Revisa”, “Vull canvis” and “Tria fotos” work without an explanation. The next job names its project when she crosses into print. Comparison is a quick switch with a clear way back. The decision receipt scrolls into view. Keep these choices.

**Marc’s first five seconds.** The client tab separates work his team owes, work the client owes and unpublished material. The late catalogue stands out. The project keeps the queue and the preview together, with dashed edges, words and editing actions identifying drafts. “Com quedarà” and “Com ho veu ara” explain why counts may differ. On a phone the control for changing the preview sits above a long page, while the publication bar stays under the thumb. This makes its wording especially important.

**Fit with Whitespring.** I compared the [client record](../../claude-r1/abans/c-projects-1440.png), [project shell](../../claude-r1/abans/p-portal-1440.png), [internal documents](../../claude-r1/abans/team-clientDocs.png) and [phone portal](../../claude-r1/abans/client-project-phone.png). The hierarchy, DM Sans, paper surfaces, underlined tabs, outlined controls and selective hard shadows fit the [approved style](../../../../plans/ui-ux/decisions/01-estil-visual.md) and [slate default action](../../../../plans/ui-ux/decisions/02-paleta-de-colors.md). The route through Clients preserves Sol·licituds and adds no sidebar entry. Keep the actual surrounding controls when integrating. The mockup abbreviates the client stage strip, project summary and sidebar footer. Dark mode retains legible text, selection checks, draft outlines and the original artwork. I would keep the visual language.

**Basis.** I viewed all 81 [proposed PNGs](../../claude-r5/) and all 12 [current-app PNGs](../../claude-r1/abans/), then clicked through the [local mockup](../../claude-r5.html) in headless Chromium at 1440 × 900, 768 × 1024 and 390 × 844. I enabled touch at the two smaller widths and used the mockup’s role selector to check handoffs in one session. I measured 45 layout states in both themes at each width. Sampled axe text-contrast checks at 390 and 1440 flagged no definite failures. I also tested keyboard navigation, changed audience and publication states, and tried a long URL. These are design observations, without a timed user study or a physical iPhone test. No production action or access was tested. I ignored inert secondary controls and ordinary unsaved sample fields. I included contradictions where an interaction changes the meaning of the next action. I read the [previous report](../03-ui-ux/astra.md) after the independent pass and reran its cases.

### Client screens

| Screen | Score | Gap to 9 or strength to keep |
| --- | ---: | --- |
| [01 · Project home](../../claude-r5/01-client-inici.png) | 9.3 | Keep the two dated asks above the short progress update. |
| [02 · Phone home](../../claude-r5/02-client-inici-mobil.png) | 9.4 | Both jobs and the current stage fit above the thumb navigation. |
| [02b · Full phone home](../../claude-r5/02b-client-inici-mobil-sencer.png) | 9.1 | The dated path, news, contact and links form a readable sequence. |
| [03 · Review](../../claude-r5/03-client-revisar.png) | 8.8 | Keep the adjacent decision and comment areas. Carry comments through enlargement. |
| [03b · Previous version](../../claude-r5/03b-client-versio-antiga.png) | 8.7 | It is safely read-only. Give the phone warning enough room when returning to a draft. |
| [03c · Published v3](../../claude-r5/03c-client-versio-3.png) | 9.2 | The lighter image, “Compra”, previous request and new decision agree. |
| [03d · Tablet review](../../claude-r5/03d-client-revisar-tauleta.png) | 9.1 | The 44 px comparison actions and fixed decision row are easy to reach. |
| [03e · Catalogue cover](../../claude-r5/03e-client-revisa-coberta.png) | 9.2 | The art, print instruction, separate readers and route back agree. |
| [04 · Phone review](../../claude-r5/04-client-revisar-mobil.png) | 8.9 | Keep the thumb-level action pair. Preserve an unfinished comment through comparison. |
| [04b · Phone changes](../../claude-r5/04b-client-canvis-mobil.png) | 9.2 | One writing area. Its text survives comparison and stays with this version. |
| [04c · Phone receipt](../../claude-r5/04c-client-aprovat-mobil.png) | 9.2 | The named, dated decision comes into view with reversal and the next job. |
| [05 · Request changes](../../claude-r5/05-client-canvis.png) | 9.1 | The artwork and a single explicit request stay together. |
| [06 · Approved](../../claude-r5/06-client-aprovat.png) | 8.6 | The ordinary receipt works. Tie it to the visible version after withdrawal. |
| [06b · Changes requested](../../claude-r5/06b-client-canvis-demanats.png) | 9.2 | Shows the exact request, who goes next and the expected version. |
| [06c · Change decision](../../claude-r5/06c-client-canvia-resposta.png) | 9.0 | Current status remains explicit until a replacement is submitted. |
| [06d · Change decision on phone](../../claude-r5/06d-client-canvia-resposta-mobil.png) | 9.0 | “Deixa-la com està” provides a clear way out. |
| [07 · Nothing due](../../claude-r5/07-client-tot-fet.png) | 9.2 | Reassurance and the recent receipts remain available together. |
| [08 · Files](../../claude-r5/08-client-fitxers.png) | 8.1 | Restore the correct badge when a later version is withdrawn. |
| [08b · Reopen text](../../claude-r5/08b-client-mira-text.png) | 9.2 | Question, exact reply, review status and withdrawal are together. |
| [08c · Reopen photos](../../claude-r5/08c-client-mira-fotos-mobil.png) | 9.1 | All eight pictures, their review state and batch withdrawal are clear. |
| [08d · Interrupted upload](../../claude-r5/08d-client-fitxer-no-arriba-mobil.png) | 9.1 | The good file can go ahead. Retry brings back only the failed document. |
| [09 · Conversations](../../claude-r5/09-client-converses.png) | 8.8 | Keep project isolation. A team preview must leave Carla’s unread marker alone. |
| [09b · Resolved thread](../../claude-r5/09b-client-conversa-resolta.png) | 9.2 | The reason and related follow-up replace the ordinary reply area. |
| [09c · Tablet conversations](../../claude-r5/09c-client-converses-tauleta.png) | 8.8 | The two panes fit. Give the reply field the last 2 px and isolate preview reads. |
| [10 · Write to the team](../../claude-r5/10-client-escriu.png) | 9.1 | Three plain choices, one field, project and readers in view. |
| [11 · All projects](../../claude-r5/11-client-projectes.png) | 9.3 | Late print work comes first. Each action has a project and a date. |
| [12 · Dark home](../../claude-r5/12-client-inici-fosc.png) | 9.2 | Stage, dates and the main action retain their visual order. |
| [13 · Phone files](../../claude-r5/13-client-fitxers-mobil.png) | 8.3 | Keep the aligned badges. Contain long addresses and correct restored versions. |
| [14 · Phone thread list](../../claude-r5/14-client-converses-mobil.png) | 9.0 | The unread, resolved and file-related states are distinguishable. |
| [15 · Phone message](../../claude-r5/15-client-escriu-mobil.png) | 9.2 | Large choices, named readers and a clean transition into the thread. |
| [16 · Phone conversation](../../claude-r5/16-client-conversa-mobil.png) | 9.1 | The new bubble confirms sending and leaves the next reply clear. |
| [17 · Photo chooser](../../claude-r5/17-client-tria-fotos-mobil.png) | 9.0 | The home action already states the restriction and goes straight to the simulated selection. |
| [17b · Selected photos](../../claude-r5/17b-client-fotos-triades-mobil.png) | 9.2 | Named video exclusion, valid count and 44 × 44 removal areas work. |
| [17c · Photo receipt](../../claude-r5/17c-client-fotos-rebudes-mobil.png) | 9.2 | The count, review expectation and direct path to Files answer the next questions. |
| [18 · Text request](../../claude-r5/18-client-escriu-text-mobil.png) | 9.2 | Deadline, example and readers lead to a retrievable answer. |
| [19 · Closed project](../../claude-r5/19-client-acabat.png) | 9.1 | Final materials and a named contact make the handover self-contained. |
| [19b · Closed project on phone](../../claude-r5/19b-client-acabat-mobil.png) | 9.2 | The mail button gets its own row. The question stays readable. |

### Team screens

| Screen | Score | Gap to 9 or strength to keep |
| --- | ---: | --- |
| [20 · Project portal](../../claude-r5/20-equip-portal.png) | 8.8 | Strong queue and editor. Keep the publication bar accurate after several saves. |
| [20b · Current preview](../../claude-r5/20b-equip-com-ho-veu-ara.png) | 7.3 | Exclude unpublished detail views and preserve the client’s unread status. |
| [20c · Changes requested](../../claude-r5/20c-equip-canvis-demanats.png) | 8.1 | The cover works. Route every other request to its own replacement. |
| [20d · Preview a review](../../claude-r5/20d-equip-previsio-revisar.png) | 8.6 | The old-version explanation is right. Prevent new draft detail from surviving the live switch. |
| [20e · Responses waiting](../../claude-r5/20e-equip-respostes.png) | 8.7 | Retain the answered question as reliably as the reviewed files. |
| [20f · Draft v3](../../claude-r5/20f-equip-versio-3-esborrany.png) | 9.1 | The draft row, Files and the full artwork now agree before publication. |
| [20g · Paused portal](../../claude-r5/20g-equip-en-pausa.png) | 8.6 | Reminders and replies respect pause. Carry the same wording into history. |
| [20h · Already reviewed](../../claude-r5/20h-equip-ja-revisat.png) | 9.1 | The disclosure reopens the exact text, batch and documents without crowding the queue. |
| [20i · Draft v3 preview](../../claude-r5/20i-equip-previsio-versio-3.png) | 9.2 | “Compra”, v3, the earlier request and comparison with v2 all agree. |
| [21 · Review publication](../../claude-r5/21-equip-publica.png) | 7.7 | Make the selected set deliberate after cancellation, multiple saves and “Tria els meus”. |
| [21b · Publication history](../../claude-r5/21b-equip-historial.png) | 6.8 | Explain the restored version and keep its decision and audience accurate. |
| [21c · Publish v3](../../claude-r5/21c-equip-publica-versio.png) | 8.7 | Inspection is separate from selection. State the approval consequence and fix the remainder label. |
| [21d · Inspect draft](../../claude-r5/21d-equip-mira-esborrany.png) | 9.1 | The filename, size, artwork and return to the same selection work. |
| [21e · Publish without readers](../../claude-r5/21e-equip-publica-ningu.png) | 8.3 | The no-mail warning works. Include pending readers and keep this truth after publishing. |
| [22 · Ask the client](../../claude-r5/22-equip-demana.png) | 8.6 | Preserve the mirrored wording and date. Replace empty reader copy and retain grouped responses. |
| [23 · Reply](../../claude-r5/23-equip-respon.png) | 8.4 | Public and private text stay separate. Keep a route back after sending and handle zero readers. |
| [23b · Read text](../../claude-r5/23b-equip-llegeix.png) | 9.1 | The exact question and answer can be copied and reopened after review. |
| [23c · Inspect photos](../../claude-r5/23c-equip-mira-fotos.png) | 9.1 | The full batch can be inspected, downloaded and found again after review. |
| [23d · Internal note](../../claude-r5/23d-equip-nota.png) | 9.2 | Lock, lilac background, audience and save label agree. The public text remains separate. |
| [24 · Setup](../../claude-r5/24-equip-preparar.png) | 9.1 | Selections and audience are reflected in the preview and final check. |
| [24b · First opening](../../claude-r5/24b-equip-obre.png) | 9.1 | The selected dates, host, contact, current readers and pending invitation are distinguishable. |
| [24c · Initial setup](../../claude-r5/24c-equip-preparar-inici.png) | 9.3 | Zero shared milestones and links with an explicit option to select all. |
| [25 · Client’s Portal tab](../../claude-r5/25-equip-client.png) | 8.8 | Keep the correct totals and due order. Flag work waiting on a project with no readers. |
| [25b · Paused client record](../../claude-r5/25b-equip-client-en-pausa.png) | 9.1 | The project row immediately explains why the client cannot act. |
| [26 · Dark project portal](../../claude-r5/26-equip-portal-fosc.png) | 8.9 | Strong draft and mode cues. The live detail contradiction remains. |
| [27 · Phone preview on desktop](../../claude-r5/27-equip-previsio-mobil.png) | 8.8 | Navigation stays inside the device. Keep the selected mode truthful on new files. |
| [28 · Share a file or site](../../claude-r5/28-equip-comparteix.png) | 7.9 | Explain the off state, identify the approval choice at publication and offer a real replacement path. |
| [28b · Upload a version](../../claude-r5/28b-equip-versio-3.png) | 7.4 | The cover sequence is good. Derive title, source and next number from the selected document. |
| [29 · Partial publication](../../claude-r5/29-equip-publicat.png) | 9.0 | The saved result, remaining drafts and history stay accessible. |
| [29b · All published](../../claude-r5/29b-equip-tot-publicat.png) | 9.1 | The empty draft state and new client action agree. |
| [30 · Manage a request](../../claude-r5/30-equip-gestiona.png) | 8.2 | Make replacement available for new documents as well as the example cover. |
| [30b · Paused management](../../claude-r5/30b-equip-gestiona-en-pausa.png) | 9.1 | The disabled reminder names the reason. |
| [31 · Manage access](../../claude-r5/31-equip-acces.png) | 8.7 | Keep scoped invitations. Make narrowing an all-project grant match the instructions. |
| [31b · Revoke access](../../claude-r5/31b-equip-treu-acces.png) | 8.4 | Full removal is explicit. The single-project alternative needs accurate instructions. |
| [32 · Phone queue](../../claude-r5/32-equip-portal-mobil.png) | 8.6 | Keyboard focus is safe. The floating bar still bisects the second row at rest. |
| [32b · Full phone queue](../../claude-r5/32b-equip-portal-mobil-sencer.png) | 9.0 | The work, creation and waiting groups read in order. History is reachable. |
| [32c · Phone editor](../../claude-r5/32c-equip-el-portal-mobil.png) | 8.7 | The switch scrolls into position. Keep the mode and actual contents in sync. |
| [33 · Phone client record](../../claude-r5/33-equip-client-mobil.png) | 8.8 | The named return is tappable. Surface the no-reader state in the project row. |
| [34 · Phone setup](../../claude-r5/34-equip-preparar-mobil.png) | 9.0 | Long but orderly. The final review repeats the selections before opening. |
| [35 · Phone publication](../../claude-r5/35-equip-publica-mobil.png) | 7.7 | Selections made earlier can be off screen. Make the batch explicit and contain long URLs. |
| [36 · Invite from client](../../claude-r5/36-equip-convida.png) | 9.2 | Scope starts undecided. Choosing projects produces a named recap. |
| [36b · Invite from project](../../claude-r5/36b-equip-convida-projecte.png) | 9.1 | The originating project alone starts selected. The future-project option is explicit. |
| [37 · Dark client record](../../claude-r5/37-equip-client-fosc.png) | 9.0 | The overdue wording and corrected total stand apart from the pastel badges. |
| [38 · Tablet portal](../../claude-r5/38-equip-portal-tauleta.png) | 8.6 | Focus moves clear of the bar. The initial overlap still hides creation labels. |

### Additional interactive states

| Screen or transition | Score | Gap to 9 or strength to keep |
| --- | ---: | --- |
| Enlarged art | 8.7 | Focus stays on “Tanca” and returns to “Amplia”. Retain an ordinary comment through this detour. |
| New file or site in the current preview | 7.1 | Return to the published list when the item has no public version. |
| Client review of a website | 8.3 | The address and “Obre el web” are present. Keep long paths inside the screen. |
| Multi-file request | 8.0 | Keep all responding files under the same question when one is withdrawn. |
| Edited status and publication history | 9.1 | The second edit strikes the actual previous sentence. History distinguishes both extracts. |
| Permanent link, milestone and contact | 9.0 | The editor preserves the destination. The named link, additional date and Anna appeared in the published preview. |
| First opening without readers | 9.0 | It names the empty audience, absence of mail and any pending invitee. |
| Existing portal without readers | 7.0 | Carry that first-opening clarity through the reply, request, overview and history. |
| Restored document after withdrawal | 5.5 | Only show the decision for the version that is now visible. |

## Findings by impact

The PNG names locate the starting screens. The steps describe what happened after interacting with the [prototype](../../claude-r5.html). Severity concerns the proposed experience. In particular, seeing private content in a team preview is evidence of a misleading preview. It does not establish that a real client received it.

## F1 — Withdrawing v3 marks an undecided v2 as approved

- **Severity:** P0 blocker
- **Where:** `30-equip-gestiona.png` → `28b-equip-versio-3.png` → `21b-equip-historial.png` → `08-client-fitxers.png` and `06-client-aprovat.png`, restored cover.
- **Evidence:** At all three widths I started with the unanswered v2, published v3 alone, approved v3 as Carla, then used “Retira” on v3 as Marc. Carla’s Files card now read “Versió 2 · dimarts · Aprovada”. Its viewer showed “Versió 2 · l’última” and the old “Mira la botiga” art alongside “Has aprovat la versió 3”. The v2 question did not return. In a second case, withdrawing a newly approved first edition left the history dialog on screen with no usable result.
- **Why it matters:** Carla has given the go-ahead for different artwork. Marc could send the old version to production on the strength of a green badge. This breaks the fixed promise that each version earns its own decision.
- **Fix:** Before withdrawal, say which version will return, or that the item will disappear. Restore only that version’s own decision. With no decision, show “Et toca a tu” again. Keep the removed decision in history and handle the case with no prior version.

## F2 — Revising a product sheet or website replaces the cover instead

- **Severity:** P1 must fix
- **Where:** `28-equip-comparteix.png` → `20c-equip-canvis-demanats.png` → `28b-equip-versio-3.png`, “Puja la versió 2”.
- **Evidence:** I published Fitxa de producte v1 with approval. Carla requested a change. Marc’s row quoted her words correctly and offered v2. Clicking that action opened “Portada, versió 3”, named Portada-v3.pdf and said it replaced v2. I saved and published that one change. Carla’s Files now showed Portada v3 awaiting her answer and Fitxa de producte v1 still marked “Canvis demanats”. The website request opened the same cover form. All widths reproduced the mismatch. Before a response, the new item’s menu also lacked the version action promised by the sharing form.
- **Why it matters:** Following the right queue row changes another deliverable. This goes beyond sample artwork in a mockup because both resulting client states change.
- **Fix:** Carry the selected file or site through replacement, preview and publication. Show its current and next version, source and request in the form. Offer a revised URL for a site. Make the same replacement action available in that item’s management menu.

## F3 — The current client preview can show an unpublished document

- **Severity:** P1 must fix
- **Where:** `20b-equip-com-ho-veu-ara.png`, `20d-equip-previsio-revisar.png` and `32c-equip-el-portal-mobil.png`, mode switch inside a newly shared item.
- **Evidence:** I saved a new file, opened it in “Com quedarà” and switched to “Com ho veu ara” without leaving the detail. The green bar said “Només mirar. És el que veu ara el client.” The page still showed “Versió 1 · Esborrany”, the image and the proposed approval. Returning to the current Files list made the very same item disappear. I reproduced this with files and sites, with approval on and off, at all three widths. The existing cover correctly switches between draft v3 and live v2.
- **Why it matters:** Marc cannot tell whether he has exposed material, or whether Carla already has the file he is waiting for her to review.
- **Fix:** Reopen only a published counterpart in the current view. When there is none, show “Encara no s’ha publicat” with a way back to the current list and the draft.

## F4 — “Tria els meus” can still publish Anna’s draft

- **Severity:** P1 must fix
- **Where:** `21-equip-publica.png`, `21c-equip-publica-versio.png` and `35-equip-publica-mobil.png`, selection and “Encara no”.
- **Evidence:** General review starts empty. I checked Anna’s request and pressed “Tria els meus (2)”. All three stayed checked. “Publica 3 canvis” put Anna’s request on Carla’s home. In a fresh run I checked Anna’s draft, chose “Encara no”, saved a different PDF and reopened review. Both were preselected. Saving two new items in sequence also selected both. The count is accurate and publication still requires the final button.
- **Why it matters:** A control that sounds like a scope choice adds to a previous selection. Marc can carry an unfinished item into the next email, especially when the earlier row is above the phone viewport.
- **Fix:** Make “Tria només els meus” replace the selection, or label an additive action “Afegeix els meus”. Start a new review with no selection or only the item that opened it. Preserve deliberate choices through “Mira” and “Edita” within that review.

## F5 — A reply is reported as sent when nobody can receive it

- **Severity:** P1 must fix
- **Where:** `21e-equip-publica-ningu.png`, `23-equip-respon.png`, `22-equip-demana.png`, `25-equip-client.png` and `21b-equip-historial.png`, Web with no readers.
- **Evidence:** With `st=zero`, the access sheet and publication warning correctly said nobody could enter. The reply area stated no mail would go out, yet offered “Envia al client”. On submit it said “✓ Resposta enviada” and removed the question from the queue. The overview still said “Esperem · 2”. A new request said “La poden respondre .” and history ended at “Ho veuen”. With a pending Web invitation, the access sheet named it but the ordinary publication recap omitted it. While paused, history still said “Ho veuen la Carla” after the review had correctly deferred visibility.
- **Why it matters:** Marc can close a customer question without anyone able to read the reply. He also lacks a reliable account of who can see the material later.
- **Fix:** Use the same reader summary as first opening across these surfaces. With no readers, offer an invitation or “Desa la resposta”, keep a visible undelivered state and flag the access problem in the overview. List pending readers separately and use future tense during pause.

## F6 — The single-project removal instructions lead to an empty list

- **Severity:** P2 should fix
- **Where:** `31-equip-acces.png` and `31b-equip-treu-acces.png`, Carla → remove all → “Enrere”.
- **Evidence:** The broad removal now names its reach and requires confirmation. It advises “Si només vols treure-li un projecte, torna enrere i desmarca’l.” Back shows “Tots els projectes” and no individual boxes. Switching to “Només els projectes que triï” showed zero of four checked and a disabled save. For Jordi, who has just one project, the prompt also suggested deselecting that one, which leaves no valid selection.
- **Why it matters:** To remove Web alone Marc must reconstruct every project Carla should retain, including completed work. One omission silently narrows her access further.
- **Fix:** When narrowing all-project access, start with the current projects selected. Keep the existing warning that future projects will be excluded. For a sole grant, describe removal of that named grant directly.

## F7 — A team preview clears Carla’s unread indicator

- **Severity:** P2 should fix
- **Where:** `20b-equip-com-ho-veu-ara.png` → embedded Converses → `01-client-inici.png` and `09c-client-converses-tauleta.png`.
- **Evidence:** Starting with one unread answer, I opened only the team’s current preview, chose Converses, then Inici. At 1440 and 768 the count went from one to zero. Switching to Carla’s home in that session showed zero before she had opened the discussion herself. At 390 the marker survived the same preview journey.
- **Why it matters:** A preview presented as “Només mirar” seems to acknowledge an answer on Carla’s behalf. She can miss the only prompt to read it.
- **Fix:** Keep the preview’s open thread and navigation separate from the client’s read state. A preview should never mark a response as read.

## F8 — Sending a reply removes the route to add an internal note

- **Severity:** P2 should fix
- **Where:** `23-equip-respon.png` → `20h-equip-ja-revisat.png`, the menu-order question.
- **Evidence:** A note first, followed by a reply, works well. Sending the reply first closes the dialog and removes the question. “Ja revisat” then showed documents only. I could find no way back to that conversation from the project page. Sol·licituds is present in the app shell, with no direct route from the receipt to the answered thread.
- **Why it matters:** Marc often needs to record who will carry out what he just promised. The order of two ordinary actions determines whether he can finish here.
- **Fix:** Add “Obre la conversa” to the reply receipt or include recently answered questions in “Ja revisat”. Reuse the existing thread in Sol·licituds.

## F9 — Turning off approval still promises a client task

- **Severity:** P2 should fix
- **Where:** `28-equip-comparteix.png`, “Demana-li que l’aprovi”, and `21-equip-publica.png`, file and website rows.
- **Evidence:** Turning the switch off removed the deadline but kept “Li sortirà a «Et toca a tu»”. The final list differentiates the two outcomes only by the presence of a date. In both file and site trials the actual client card correctly showed “Perquè ho tinguis” with no decision when approval was off.
- **Why it matters:** Marc cannot confidently predict whether sharing a reference will add work for Carla. A deadline is a weak proxy for a request to approve.
- **Fix:** Change the off-state hint to “Ho trobarà a Fitxers. No cal resposta.” Repeat “Per aprovar” or “Només per consultar” in the final review.

## F10 — A normal design link overflows the phone review

- **Severity:** P2 should fix
- **Where:** `35-equip-publica-mobil.png`, `13-client-fitxers-mobil.png` and `04-client-revisar-mobil.png`, after sharing a URL.
- **Evidence:** I entered a 118-character example Figma design URL with a document identifier and query parameters. At 390 the publication sheet measured 444 px of content inside 388 px. The client card cut the address at its right edge and the client review page grew to 457 px across. The same address fit at 768 and 1440.
- **Why it matters:** The host and destination are evidence of what Marc is sending and Carla is approving. Both lose part of that evidence on the device most likely to be used.
- **Fix:** Allow the address column to shrink and break long segments anywhere. Use the host on compact cards and wrap the full URL in both reviews, keeping “Obre el web” visible.

## F11 — One file decides whether a whole request is answered

- **Severity:** P2 should fix
- **Where:** `22-equip-demana.png` → `08-client-fitxers.png` → `20-equip-portal.png`, a new file request with multiple attachments.
- **Evidence:** I published a file request and sent the picker’s two sample files together. Carla saw “Hem rebut 2 fitxers”. Withdrawing only the first brought the original request back to “Et toca a tu”. The second was still present as a standalone file in Marc’s queue while he was also waiting for a response to the original question. The dedicated workshop photo batch stays together.
- **Why it matters:** Carla cannot tell which part is missing. Marc must guess which request the remaining file satisfies and may chase material he already has.
- **Fix:** Retain the request title and submission group on every file. Show the remaining files against that request. Reopen it when the last response is removed or clearly identify an incomplete submission.

## F12 — Checking the artwork can erase an ordinary comment

- **Severity:** P2 should fix
- **Where:** `03-client-revisar.png`, `03b-client-versio-antiga.png` and `04-client-revisar-mobil.png`, “Escriu un comentari”.
- **Evidence:** I wrote an ordinary comment on v2, used “Amplia” to check the picture and closed it. The same composer was empty. A comparison and return had the same effect. In “Vull canvis” the text survives both detours. This happens during one review, without leaving the document or asking for persistence across sessions.
- **Why it matters:** Carla has to retype her observation after the exact check she needs to finish it. The two ways of writing about the same image behave differently.
- **Fix:** Keep separate in-memory comment and change-request text per document and version. Restore the comment when returning to that version. Clear it after sending.

## F13 — The phone comparison warning breaks into a column of words

- **Severity:** P3 nit
- **Where:** `04b-client-canvis-mobil.png` → compare with v1 while writing, the equivalent of `03b-client-versio-antiga.png` at 390.
- **Evidence:** “Amplia” and “Torna al que escrivies” leave the warning in five short lines, with “Mires”, “la”, “versió”, “1,” and “l’antiga.” stacked separately. The old-version controls themselves work.
- **Why it matters:** The most important fact on this screen is difficult to scan while comparing.
- **Fix:** Put “Versió 1 · anterior” on its own line and place both actions together underneath.

## F14 — Fixed controls still crowd the first view on touch screens

- **Severity:** P3 nit
- **Where:** `32-equip-portal-mobil.png`, `38-equip-portal-tauleta.png` and `09c-client-converses-tauleta.png`.
- **Evidence:** At first paint the floating bar crosses Logo.pdf at 390 and the creation labels at 768. Scrolling and Tab reveal them. Search, assistant and alerts measured 42 × 44 on both touch widths. The tablet reply field measured about 227 × 42. Main actions, photo removal, client return, comparison and preview menus met 44 px, including the extended hit areas on inline edits.
- **Why it matters:** Marc first sees a partial next item and Carla’s tablet reply target is slightly below the requested size. No action was permanently covered.
- **Fix:** Give the bar a solid reserved band above navigation so rows disappear cleanly under it. Use 44 px minimums in both dimensions on the remaining controls.

## F15 — The count left in draft is ungrammatical and underspecified

- **Severity:** P3 nit
- **Where:** `21c-equip-publica-versio.png` and `35-equip-publica-mobil.png`, lower-left count.
- **Evidence:** Selecting only the replacement showed “Quedan 3”. With one left the footer said “Queda 1”.
- **Why it matters:** The small safeguard next to the publication action should identify exactly what stays private.
- **Fix:** Use “3 esborranys” or “En queden 3 en esborrany”, with the corresponding singular.

## Status of the previous round’s findings

I repeated the [round 3 cases](../03-ui-ux/astra.md) after the independent review. Fourteen original failures are solved and four are partly solved. The status refers to the original failure. A different failure later in a journey has its own entry above.

| Round 3 finding | Status | Evidence from this round |
| --- | --- | --- |
| F1 · Catalogue feedback in the Web discussion | **Solved** | I sent “Per a impremta: més clar.” on catalogue v1. Its readers excluded Jordi. Neither Carla’s Web thread list nor Marc’s Web preview contained the catalogue. Reopening the catalogue showed the request. |
| F2 · Private note becomes a client reply | **Solved** | From a private-only draft the public field opened empty and send was disabled. With both drafts populated, each tab restored its own text. Saving a note returned the public draft unchanged. |
| F3 · Change request follows Carla into another project | **Solved** | I left Web v2 unfinished. Catalogue v1 opened empty with submit disabled. After entering distinct text in both, each restored only its own wording. Comparison also retained the request. |
| F4 · Draft v3 opens v2 | **Solved** | “Revisa” and Fitxers opened the proposed v3 with “Compra”. The current view showed v2. Comparing inside the preview described the older version as read-only. “Mira” opened the PDF and returned with exactly one selection. F2 and F3 above concern other documents. |
| F5 · Project removal can revoke everything | **Partly** | The full-scope button, explicit confirmation, named projects and future-access warning work. I removed Jordi and Carla retained Web. The offered route for excluding just one of Carla’s projects starts with none selected. See F6. |
| F6 · Paused portal promises immediate contact | **Partly** | The reminder was disabled, the reply was deferred, review promised no mail, the preview described reopening and the overview said “En pausa”. History still named current viewers while access was suspended. See F5. |
| F7 · Setup or publication promises delivery to nobody | **Partly** | Restricting Carla to Web left maintenance setup empty with a no-mail message. A pending maintenance invitation appeared separately and stayed out of Web access. Empty publication also warns correctly. Replies, history, the ordinary pending-reader recap and waiting queue still disagree. See F5. |
| F8 · Unrelated personal drafts selected | **Partly** | Fresh review had no checks. Saving one new item selected just that item among the starting drafts. Saving two new items selected both, and an abandoned selection survived “Encara no”. See F4. |
| F9 · Comment from v1 attributed to v2 | **Solved** | The old viewer had zero comment inputs. “Comenta la versió 2” returned to current art before I could send. My comment then carried the v2 label. |
| F10 · Files and sites lose their destination | **Solved** | Both formats appeared in Fitxers with and without approval. Sites showed the address and “Obre el web”. Reference material showed “Perquè ho tinguis”. The tiles now distinguish “Fitxer o web” and “Enllaç fix”. F9–F10 cover remaining wording and long addresses. |
| F11 · Reviewed material disappears | **Solved** | I marked the text and photos reviewed, expanded “Ja revisat” and reopened the original words and eight thumbnails. This also worked after a new client submission in the same session. |
| F12 · Wrong total and nearest due date | **Solved** | Web owed two and print one. The desktop tab read “3 ens toquen”. After v3 replaced v2, the overview highlighted 12 January photos ahead of the 15 January review. |
| F13 · Every milestone initially shared | **Solved** | The initial four milestone and two link boxes were clear. I chose all milestones, removed Renovació and selected one link. The opening check listed three dates and one host. |
| F14 · Completed-project contact collapses | **Solved** | At 390 the copy measured 260 × 90 and the mail button occupied its own 320 × 44 row. No overlap. |
| F15 · Focus hidden by bars and zoom | **Solved** | At 390, Tab scrolled “Mira’l” to centre y=379, above the bar at y=708. At 768, Fita, Enllaç fix and Contacte reached y=489 above y=888. Tab and Shift+Tab stayed on “Tanca” in zoom and Escape returned to “Amplia”. |
| F16 · Small tablet controls and phone return | **Solved** | The cited comparison, file and editing actions now measure 44 px high at 768 and preview menus are 44 × 44. At 390 the underlined return link is about 91 × 44 and the comment input is 44 px high. The inline editing area reaches about 47 px with its extended target. F14 lists different residual controls. |
| F17 · Unread reply survives answering | **Solved** | I replied directly in the automatically displayed thread at 1440 and 768. “Tu: Perfecte, gràcies!”, “ara” and “Enviat” appeared with zero unread badges. Explicit phone opening also worked. See F7 for the separate preview issue. |
| F18 · Sent notice covers phone composer | **Solved** | After a new message at 390, “Ara · enviat” appeared inside the bubble. There was no toast over the reply field. |

## Raises to 9

**Carla**

1. Show a decision only beside the exact version she approved, including after a withdrawal. Keep comments through comparison and zoom.
2. Keep her unread count independent of the team preview and keep each file response linked to its request.
3. Contain long site addresses and put the old-version warning above the phone controls.

**Marc**

1. Connect every revision to the selected document and show only the published counterpart in the current preview. Explain what withdrawal restores.
2. Make each publication selection deliberate. Show whether approval is requested, who can read now, who may gain access later and whether any message was actually delivered.
3. Make single-project removal match the instructions and leave a route back to answered threads. Finish the small touch and copy corrections in F13–F15.
