# Client portal · Round 2 · UI and UX

## Verdict

Carla can see both jobs and the current stage on her first phone screen, and Marc can now work from the familiar client and project tabs, but I would hold this design. The team preview can record an approval in Carla’s name, and Marc cannot reliably check a replacement file, limit a new reader’s access or withdraw a partially published update.

## Scores out of 10

| Side | Intuition | UX | UI | Clarity |
| --- | ---: | ---: | ---: | ---: |
| Client · Carla | 8.8 | 7.4 | 8.9 | 8.0 |
| Team · Marc | 8.2 | 6.6 | 8.4 | 7.4 |

A 9 means I would ship the experience with confidence. Scores for each side cover complete journeys, including what happens after the photographed state. A strong individual screen can score 9 even if the next transition fails.

I inspected all 50 [proposed PNGs](../../claude-r3/) and all 12 [current app PNGs](../../claude-r1/abans/). I walked the [interactive mockup](../../claude-r3.html) in headless Chromium at 1440 × 900, 768 × 1024 and 390 × 844, in light and dark, with extra review checks at 621 and 375 px. I also used the mockup’s screen chooser to inspect the other side of a publication in the same session. F1 requires no chooser. I assessed the actions, labels, destinations and outcomes shown here. No real access, files, decisions or email changed. I excluded ordinary unsaved fields and inactive secondary controls. The five-second assessments are design judgments, without a timed user study or physical iPhone test.

**First impression.** “Et toca a tu” answers Carla’s first question, the dated steps answer her second, and the two wide actions remain visible above the navigation. Marc gets a much better starting point in “Ens toca”. He still has to work out why the preview shows three requests beside two live ones, especially on a phone where the mode switch scrolls away. “Lliurament” and “Petició” take more effort to distinguish than “Comparteix” and “Demana”.

**Fit with Whitespring.** The sidebar, timer, project metadata, underlined tabs, DM Sans, warm paper, fine borders and restrained shadows are recognizably the same app as [the real client](../../claude-r1/abans/c-projects-1440.png) and [project](../../claude-r1/abans/p-portal-1440.png). The new Portal tab is in the right place. Sol·licituds remains in the sidebar. The slate primary follows the [default palette](../../../../plans/ui-ux/decisions/02-paleta-de-colors.md) even though some current screenshots use coral. Preserve the real headers at integration, including the project summary above the tabs, outside the client preview. The main visual cost comes from two sets of navigation and editing controls competing inside one long phone page.

### Client screens

| Screen | Score | What would get it to 9, or what to keep |
| --- | ---: | --- |
| [01 · Project home](../../claude-r3/01-client-inici.png) | 9.1 | Keep the two specific actions, dates, named contact and link from the update to the work. |
| [02 · First phone screen](../../claude-r3/02-client-inici-mobil.png) | 9.2 | Keep both 46 px actions and “Ara mateix” in view. |
| [02b · Full phone home](../../claude-r3/02b-client-inici-mobil-sencer.png) | 9.0 | Keep the shop link in its update and the vertical sequence of dates. |
| [03 · Review](../../claude-r3/03-client-revisar.png) | 8.5 | Preserve the file conversation across other messages. At 768 px give a cue to the decision below the artwork. |
| [03b · Previous version](../../claude-r3/03b-client-versio-antiga.png) | 8.4 | Keep the safe return. Label the shared discussion and allow the same enlargement on both versions. |
| [04 · Phone review](../../claude-r3/04-client-revisar-mobil.png) | 9.0 | Keep the explicit version, enlargement, visible consequences and thumb-level choices. |
| [04b · Phone change request](../../claude-r3/04b-client-canvis-mobil.png) | 8.6 | Keep one focused input. Let Carla check the old version and return to her unfinished request. |
| [04c · Phone approval receipt](../../claude-r3/04c-client-aprovat-mobil.png) | 9.1 | Keep the person, time, next step and reversible decision together. |
| [05 · Change request](../../claude-r3/05-client-canvis.png) | 8.7 | Preserve the request during comparison. The required explanation and single submit action work well. |
| [06 · Approval receipt](../../claude-r3/06-client-aprovat.png) | 9.1 | Keep the next real request directly below the receipt. |
| [06b · Changes requested](../../claude-r3/06b-client-canvis-demanats.png) | 8.7 | Carry the dated change note into the linked file conversation and subsequent version. |
| [06c · Replace an answer](../../claude-r3/06c-client-canvia-resposta.png) | 8.5 | Give the phone the desktop’s current decision and “Deixa-la com està”. |
| [07 · Nothing due](../../claude-r3/07-client-tot-fet.png) | 8.5 | Give submitted text the same durable record as photos and approval. Avoid a status still waiting for approval. |
| [08 · Files](../../claude-r3/08-client-fitxers.png) | 7.7 | Open the actual sent material, identify the latest version and separate text answers from attachments. |
| [09 · Conversations](../../claude-r3/09-client-converses.png) | 8.2 | Keep the audience and direct shop link. Preserve the right thread and show closure in the detail pane. |
| [10 · New message](../../claude-r3/10-client-escriu.png) | 9.0 | Keep project and readers visible while writing and open the resulting thread. |
| [11 · All projects](../../claude-r3/11-client-projectes.png) | 7.8 | Reconcile the catalogue’s overdue approval with “Hi treballem”. |
| [12 · Dark home](../../claude-r3/12-client-inici-fosc.png) | 9.0 | Keep the clear primary action, legible dates and double cue for the current stage. |
| [13 · Phone files](../../claude-r3/13-client-fitxers-mobil.png) | 8.0 | Keep the aligned badges. Let Carla inspect the eight photos and remove a single mistaken selection. |
| [14 · Phone conversation list](../../claude-r3/14-client-converses-mobil.png) | 8.6 | The version now fits. Carry “Resolt” into the thread and keep unread counts tied to all unread replies. |
| [15 · Phone message](../../claude-r3/15-client-escriu-mobil.png) | 8.9 | Increase the close target from 40 to 44 px. The categories and readership work. |
| [16 · Phone thread](../../claude-r3/16-client-conversa-mobil.png) | 8.2 | Protect the composer from the preceding notice. Replace it with closure information on resolved threads. |
| [17 · Choose photos](../../claude-r3/17-client-tria-fotos-mobil.png) | 8.6 | Explain limits before selection and remove the repeated “Tria fotos” step where the picker can open directly. |
| [17b · Selected photos](../../claude-r3/17b-client-fotos-triades-mobil.png) | 9.0 | Keep removable thumbnails, the rejected video by name and the exact send count. |
| [17c · Photo receipt](../../claude-r3/17c-client-fotos-rebudes-mobil.png) | 8.6 | Link straight to the inspectable batch and use “Mira-les a Fitxers”. |
| [18 · Text answer](../../claude-r3/18-client-escriu-text-mobil.png) | 7.0 | Let both sides retrieve the text after submission. |
| [19 · Completed project](../../claude-r3/19-client-acabat.png) | 6.4 | Keep the final files and download action. Make the contact route safe for a closed project. |

### Team screens

| Screen | Score | What would get it to 9, or what to keep |
| --- | ---: | --- |
| [20 · Project portal](../../claude-r3/20-equip-portal.png) | 7.7 | Contain the preview, identify the live count and keep published items manageable with drafts present. |
| [20b · Current view](../../claude-r3/20b-equip-com-ho-veu-ara.png) | 7.5 | Separate preview navigation from team controls. Name the existing draft when “Canvia el text” opens it. |
| [20c · Changes and photos received](../../claude-r3/20c-equip-canvis-demanats.png) | 6.8 | Open the right photo batch and retire the version 3 upload prompt when it goes live. |
| [21 · Publication review](../../claude-r3/21-equip-publica.png) | 7.4 | Show the exact attachment or URL and real prior text. Keep the live count and Anna’s draft off by default. |
| [22 · Request](../../claude-r3/22-equip-demana.png) | 8.1 | Include the chosen date in “Així ho veurà” and let Marc correct it in the draft. |
| [23 · Reply](../../claude-r3/23-equip-respon.png) | 8.7 | Keep the lock, distinct note surface, persistent readers and named send action. Enlarge the phone audience tabs. |
| [24 · First setup](../../claude-r3/24-equip-preparar.png) | 7.5 | Inspect and choose individual milestones and destinations before opening. |
| [25 · Client’s Portal tab](../../claude-r3/25-equip-client.png) | 8.4 | Show simultaneous requests, ownership and the nearest due date without opening the project. |
| [26 · Dark project portal](../../claude-r3/26-equip-portal-fosc.png) | 8.3 | Keep the selected outline and draft markers. Keep the preview identity visible deep in the page. |
| [27 · Phone preview on desktop](../../claude-r3/27-equip-previsio-mobil.png) | 7.5 | Keep the bounded scroll area. Contain file links and show a clean client layout without editor buttons. |
| [28 · Share a file or URL](../../claude-r3/28-equip-comparteix.png) | 7.4 | Make file and URL explicit alternatives and carry the chosen one through final review. |
| [28b · Version 3](../../claude-r3/28b-equip-versio-3.png) | 6.3 | Show the chosen file, the superseded decision and the actual client review path. |
| [29 · Partial publication](../../claude-r3/29-equip-publicat.png) | 6.9 | Leave “Què s’ha publicat” and withdrawal available beside the remaining draft. |
| [29b · All published](../../claude-r3/29b-equip-tot-publicat.png) | 8.5 | Preserve this history entry point after the next draft or withdrawal. |
| [30 · Manage an item](../../claude-r3/30-equip-gestiona.png) | 8.1 | Show the current version and make its replacement explicit. Keep the named manual reminder. |
| [31 · Project access](../../claude-r3/31-equip-acces.png) | 7.1 | Make scope, pending invitations and the effects of pausing unambiguous. |
| [32 · Phone project portal](../../claude-r3/32-equip-portal-mobil.png) | 8.2 | Keep the team queue first and persistent review action. Increase the reader and management targets. |
| [32b · Full phone editor](../../claude-r3/32b-equip-portal-mobil-sencer.png) | 7.4 | Keep the preview mode visible and separate the client navigation from the app navigation. |
| [33 · Phone client tab](../../claude-r3/33-equip-client-mobil.png) | 8.1 | Keep the single-column cards. Add a short route to the reader list below all four projects. |
| [34 · Phone setup](../../claude-r3/34-equip-preparar-mobil.png) | 6.9 | Put a review of selected content before the opening action. Increase switch targets. |
| [35 · Phone publication](../../claude-r3/35-equip-publica-mobil.png) | 7.4 | Keep the draft count on fewer lines and the prior save notice clear of the contents and readers. |
| [36 · Invite](../../claude-r3/36-equip-convida.png) | 5.9 | Start with the current project or a deliberate scope choice. Show the actual list before sending. |
| [37 · Dark client tab](../../claude-r3/37-equip-client-fosc.png) | 8.5 | The hierarchy holds in dark. Expose parallel work and the overdue handoff in the same row. |

### Additional states reached by interaction

| State in the [mockup](../../claude-r3.html) | Score | What would get it to 9, or what to keep |
| --- | ---: | --- |
| Enlarged cover and tablet review | 8.2 | Keep horizontal panning. Make both versions inspectable and point to the tablet decision. |
| Account and alerts | 8.6 | Keep sign-out and preferences. Identify the project in each alert before opening it. |
| General upload | 7.9 | Give each selected file a remove action and show progress and retry by file. |
| Client opens the newly published version | 4.5 | Open the actual version with a decision and comparison. |
| Team opens the cover through the preview thread | 3.0 | Contain the view and remove all client decision actions. |
| Reader edit, invitation and pause | 6.4 | Show all-project scope, specific selections, pending access and the paused delivery state. |
| History and withdrawal | 7.5 | Keep history reachable in every draft state and identify the exact revision. |
| Status, news and suggested update | 8.2 | Preserve the distinction between replacement and addition. Show the actual current sentence in the comparison. |
| Milestones, links and contact | 8.0 | Use the same explicit draft and review wording for contact. Distinguish current items from proposed ones. |
| Edit a request draft | 7.0 | Restore type, deadline and preview from creation. |
| Internal note | 8.7 | Retain the lock, lilac background and distinct action. Enlarge the audience control. |

## Findings in order of impact

The [portal permissions](../../../../../docs/permissions.md#què-veu-el-portal) and [decision rules](../../../../plans/portal-client/decisions/01-aprovacio-de-versions.md) define the expected audiences, closed states and latest-version behavior. Severity rates the proposed interaction. A simulated wrong receipt is evidence of a design problem, without establishing a production authorization defect.

## F1 — The team preview can approve as Carla

- **Severity:** P0 blocker
- **Where:** `20-equip-portal.png`, `27-equip-previsio-mobil.png`, `32b-equip-portal-mobil-sencer.png` · embedded Converses → Disseny de la portada → Obre’l.
- **Evidence:** At all three widths, I started as Marc on the project’s Portal tab. Opening the file from the conversation removed Whitespring’s shell and showed the full client review with active choices. I clicked approval and got “Has aprovat la versió 2” with “Carla Pujol · 24 de desembre, 10:42”. Inici now led to the client side. The direct home review button already stays inert in the preview.
- **Why it matters:** Checking a file becomes indistinguishable from deciding on a client’s behalf. Marc has no indication that his role has changed and no clear return to editing.
- **Fix:** Keep every link in the preview inside a clearly labelled client view. Open the file read-only with “Torna a la previsualització”. Omit decision, message and upload actions from this route or visibly disable them. Test the conversation link as well as the home button.

## F2 — A replacement creates a second request without a usable approval

- **Severity:** P1 must fix
- **Where:** `30-equip-gestiona.png`, `28b-equip-versio-3.png`, `20c-equip-canvis-demanats.png`, `03-client-revisar.png` · publication and the next client action.
- **Evidence:** From the pending cover I published only version 3. “Com ho veu ara” and “Esperem el client” kept version 2 due 8 January and added version 3 due 15 January. Fitxers still offered version 2. Starting instead from “Canvis demanats”, the team still had “Puja la versió 3” after publication. Switching to the client in that session and pressing “Revisa’l” opened a writing prompt with “Envia”, no artwork, comparison or decision. A new PDF requiring approval did the same.
- **Why it matters:** Carla cannot tell what to sign off on. Marc can chase the obsolete request or issue the same revision again. The strong version 2 review does not carry through the main revision cycle.
- **Fix:** Replace the actionable version on publication, retain its predecessor and decision in history, and close the matching upload prompt. Route every review request to the same version-specific viewer as the original cover. Show just one current decision, including in Fitxers.

## F3 — Writing from the finished project changes the project and readers

- **Severity:** P1 must fix
- **Where:** `19-client-acabat.png` → `15-client-escriu-mobil.png` · “Et cal res més?” → “Escriu-nos”.
- **Evidence:** From “Rètol i targetes” the sheet names “Web i botiga en línia” and Jordi. His scope in `25-equip-client.png` is “Només Web i botiga”. Sending a request for a copy of the sign opened the web project’s shared conversation at every width.
- **Why it matters:** A contact prompt beside the final files implies a follow-up about those files. Carla could share details with someone outside that project. The closed project itself is read-only.
- **Fix:** Keep the handover read-only. Offer a clearly labelled contact route with the original project as context and the actual recipients visible, or explicitly choose another open project before composing. Never silently select the web project.

## F4 — A project invitation defaults to every present and future project

- **Severity:** P1 must fix
- **Where:** `31-equip-acces.png`, `34-equip-preparar-mobil.png`, `36-equip-convida.png` · invitation scope and person editor.
- **Evidence:** “Convida algú” from Web and “Convida algú més” from Manteniment both preselect “Tots els projectes”, including future ones. Selecting “Només els que triï” shows no list or selected project before “Envia la invitació”. The existing reader editor uses current project checkboxes alone. It cannot express whether all future projects are included. There is no pending invitation row.
- **Why it matters:** Marc can reasonably expect a project invitation to grant that project alone. He cannot verify the narrower choice or readily cancel a mistaken invitation before acceptance.
- **Fix:** Preselect only the originating project. At client level require a scope choice. Use the same explicit all-project option and named checklist for new and existing readers, show the final scope by the send action, and show pending invitations with a revoke action.

## F5 — First opening can share a whole set of uninspected items

- **Severity:** P1 must fix
- **Where:** `24-equip-preparar.png`, `34-equip-preparar-mobil.png` · “Què hi surt” and “Obre’l”.
- **Evidence:** Four project milestones and two links start enabled as groups. The preview shows labels such as “El teu web”, with no visible destination or way to exclude just one link. On the phone the opening button starts at page y=1238, the preview at y=1369. At 768 px the same order applies. Activating the button goes directly to “Portal obert”. The recipients do update correctly when Jordi is included.
- **Why it matters:** Marc can send the opening email before seeing what the two links point to. A single unsuitable milestone or URL forces a choice between sharing the group and removing useful material.
- **Fix:** Reuse the normal publication review for first opening, with expandable, individually selectable milestones and full link destinations. Keep unreviewed project material off until selected. Put the named opening action after the review on narrow screens.

## F6 — Final review omits the file and can compare against stale copy

- **Severity:** P1 must fix
- **Where:** `21-equip-publica.png`, `28-equip-comparteix.png`, `28b-equip-versio-3.png`, `35-equip-publica-mobil.png` · selected rows and replacement text.
- **Evidence:** The delivery form shows “Fitxa-de-producte.pdf · 1,8 MB” alongside an alternative URL field. Final review shows the friendly title, instruction and date, with no filename, preview or destination for that delivery. A new request also arrived checked alongside both older drafts by Marc. In the fully published state I changed the status again. The struck-through line still began “Estem fent el disseny”, although the live line began “Estem acabant el disseny”.
- **Why it matters:** A correct title cannot distinguish a client PDF from a similarly named internal export. Marc must rely on memory to verify the actual replacement and notice unrelated items included in the batch.
- **Fix:** Make file or URL an explicit choice. Show the selected file’s name, version and view action or the exact destination in the review row. Compare against the currently published sentence. Keep unrelated drafts unchecked until chosen, and allow correction from the row.

## F7 — Partial publication hides the way to withdraw an update

- **Severity:** P1 must fix
- **Where:** `29-equip-publicat.png` versus `29b-equip-tot-publicat.png` · publication bar, history and Novetats.
- **Evidence:** With Anna’s request held back, the only publication action is “Revisa i publica”. The live news item has no management menu. With zero drafts, “Què s’ha publicat” exposes “Retira”. Withdrawing one item there and closing history immediately hides its entry point again. Pending requests do have their own menus.
- **Why it matters:** The moment Marc spots a wrong public update, recovery depends on whether anyone has unrelated private work pending. Clearing that work to reach history would be a dangerous workaround.
- **Fix:** Keep “Què s’ha publicat” available alongside draft review in every state. Make the partial receipt link to the published rows with author, audience and withdrawal. Preserve every skipped draft.

## F8 — Returned text and photographs have no dependable handoff

- **Severity:** P1 must fix
- **Where:** `18-client-escriu-text-mobil.png`, `17c-client-fotos-rebudes-mobil.png`, `13-client-fitxers-mobil.png`, `20c-equip-canvis-demanats.png` · sent material and “Ens toca”.
- **Evidence:** After sending the workshop history, Carla sees “Rebut. Gràcies!” and the request disappears. Fitxers lists the question title and “Retira”, with no visible way to read the answer. In the same session Marc’s waiting list clears without an answer in his queue. For a batch of eight workshop photos, “Mira-les” opens Jordi’s single Logo.pdf and “Marca’l com a mirat”. The only inspection state demonstrated is for one file.
- **Why it matters:** Carla has no reliable copy of her wording. Marc cannot verify what arrived against the request or tell which batch he is about to mark reviewed.
- **Fix:** Give each response a dated, reopenable receipt with its request, author and actual text or thumbnails. Reuse it in Marc’s queue with the correct singular or batch review action. Keep text with its request and make any attachments reachable from Fitxers.

## F9 — The client and team disagree about the catalogue deadline

- **Severity:** P2 should fix
- **Where:** `11-client-projectes.png`, `25-equip-client.png`, `33-equip-client-mobil.png` · catalogue card and project counts.
- **Evidence:** In the default views Marc is waiting for cover approval on “Catàleg imprès 2027”, three days overdue. Carla sees “Hi treballem”, a delivery date and only two web jobs. The web row shows one team question, “+1 més” and drafts, omitting the two simultaneous client requests. After clearing the question and logo the row switches to those requests.
- **Why it matters:** Carla can leave thinking the printer has everything. Marc has to open each project to see deadlines whenever his team also owes a response.
- **Fix:** Derive both summaries from the same requests. Put the overdue cover on Carla’s list and show independent team and client counts, the most urgent date and the responsible person on Marc’s row. Keep the existing client tab.

## F10 — The discussion can lose its subject or appear open after closure

- **Severity:** P2 should fix
- **Where:** `09-client-converses.png`, `14-client-converses-mobil.png`, `16-client-conversa-mobil.png`, `03-client-revisar.png` · thread selection, file comments and resolved requests.
- **Evidence:** After I started a new conversation, Fitxers → Portada showed the Bizum thread under “Comentaris” instead of the cover discussion. A change note shown on the version receipt was absent from its linked conversation. On the phone, opening “Canviar el telèfon del peu” dropped the “Resolt” badge and offered an ordinary composer. The mockup displayed my new reply even though resolved requests are closed to client replies.
- **Why it matters:** Carla cannot be sure where her feedback went or whether anyone will receive a follow-up to a closed request.
- **Fix:** Keep the subject, version reference and discussion together across entry points. Carry the resolved state and reason into the thread and replace the composer with a route to a new related request. Keep unread indicators tied to unread threads when a new one is added.

## F11 — Pausing the portal leaves contradictory delivery promises

- **Severity:** P2 should fix
- **Where:** `31-equip-acces.png` → `20-equip-portal.png` → `21-equip-publica.png` · Pausa, reader strip and notification copy.
- **Evidence:** After “Pausa”, the strip says both “En pausa” and “Hi entren Carla i Jordi”. Review still says they will see it and receive an email, and offers publication. The account menu already lets Carla choose email preferences.
- **Why it matters:** Marc cannot predict whether preparing work during a pause will contact the client. Access and email delivery are separate decisions.
- **Fix:** While paused, name the people who will regain access and keep drafts editable. Explain when publishing and notification resume before offering the action. In the open state distinguish who can read from who receives the single email under their preferences.

## F12 — Correcting a draft loses the controls used to create it

- **Severity:** P2 should fix
- **Where:** `22-equip-demana.png`, `20-equip-portal.png`, `28-equip-comparteix.png` · “Així ho veurà” and “Edita”.
- **Evidence:** I chose 22 January. The creation preview omitted the date, while the saved card, review and waiting list correctly showed “Fins al 22 de gener”. Editing the request offered only title and text. Link drafts omit the address on edit. The contact dialog ends in “Desa”, unlike “Desa l’esborrany” for milestones.
- **Why it matters:** Marc cannot correct the two details most likely to cause a bad handoff, the deadline and destination, without starting over. He has to guess when a contact change becomes public.
- **Fix:** Reopen the relevant creation form with its original values and live date preview. Use the same draft wording for all client-visible changes.

## F13 — A previous notice covers the next publication check

- **Severity:** P2 should fix
- **Where:** `35-equip-publica-mobil.png`, `23-equip-respon.png`, `16-client-conversa-mobil.png` · transitions immediately after a save or send.
- **Evidence:** On the phone I saved a fourth draft and opened review immediately. The old “Desat com a esborrany” notice occupied y=603–694 over the selected row and part of the reader box. At 768 px the notice crossed the footer actions. Opening reply immediately after publishing put the prior result over the text field. It passes clicks through but covers text for up to 3.5 seconds.
- **Why it matters:** Marc can activate an obscured action while checking the wrong status. Waiting for a notice to vanish slows repeated work.
- **Fix:** Retire the previous notice on opening another dialog. Place publication feedback in the persistent bar and reserve space for inline client receipts.

## F14 — Important phone controls still fall below 44 px

- **Severity:** P2 should fix
- **Where:** `23-equip-respon.png`, `32b-equip-portal-mobil-sencer.png`, `34-equip-preparar-mobil.png` · audience, access and editing controls.
- **Evidence:** At 390 px, the audience tabs measure 161 × 30 and 143 × 30 px. Setup switches, including Jordi’s, are 42 × 24 with no tappable label. The reader link is 26 px high, waiting-list menus 34 × 34, preview modes 30 px high and inline edit pills about 25 px high. Dialog close is 40 × 40. Photo removal is a genuine 44 × 44 despite the smaller glyph. The publication checklist has tappable rows.
- **Why it matters:** Small targets cluster around the actions that change who sees something. The problem is more acute for Marc than for Carla’s large home and review buttons.
- **Fix:** Make the full switch row operable and expand the actual target of each small control to at least 44 × 44 px, retaining the present glyphs. Give the two audience options equal, full-height tap areas.

## F15 — Comparison interrupts a change request and tablet review hides the next action

- **Severity:** P2 should fix
- **Where:** `03-client-revisar.png`, `03b-client-versio-antiga.png`, `04b-client-canvis-mobil.png`, `06c-client-canvia-resposta.png` · compare, revise and tablet layout.
- **Evidence:** At 768 × 1024 the artwork ends at y=1021 and the first decision section starts at y=1096. The entire first view looks like a document viewer. At 390 px “Canvia la resposta” removes the receipt and shows the approval and changes buttons without saying which answer currently stands or offering the desktop’s “Deixa-la com està”. Comparing while writing and returning exits request mode. Version 1 lacks “Amplia”.
- **Why it matters:** Carla may miss the decision on a tablet or feel she must approve again just to leave. She cannot consult the earlier detail as she explains a change.
- **Fix:** Keep a compact decision prompt whenever the layout stacks. Retain the current answer and cancel route while revising. Treat comparison as a temporary view that returns to the same composer and supports enlargement on both versions.

## F16 — General file selection has no way to remove one item

- **Severity:** P2 should fix
- **Where:** `08-client-fitxers.png`, `13-client-fitxers-mobil.png`, `17b-client-fotos-triades-mobil.png` · Envia fitxers → Tria fitxers.
- **Evidence:** The general sheet lists “Tarifes 2027.pdf” and “Textos de la web.docx” with only “Afegeix-ne” and “Envia 2 fitxers”. The photo picker has a remove control per item and explains a rejected video. Neither journey demonstrates an interrupted transfer or a partial retry.
- **Why it matters:** Carla must abandon the whole selection to avoid sharing one private document. On a poor connection she cannot tell what needs resending.
- **Fix:** Reuse the photo picker’s per-item removal, valid count and named error pattern for documents. Show sent and failed items separately, retry failures only and retain the request until receipt.

## F17 — The preview mixes client and editor controls for several screens

- **Severity:** P2 should fix
- **Where:** `20b-equip-com-ho-veu-ara.png`, `27-equip-previsio-mobil.png`, `32b-equip-portal-mobil-sencer.png` · preview header and inline controls.
- **Evidence:** “Com ho veu ara” includes team ellipses and edit pills. At 390 px the frame begins around y=1184 and is about 2353 px tall. Once the mode selector scrolls away Marc sees Carla’s branding, her navigation, a fixed publication bar and the app navigation. The edit controls also make the preview’s cover title wrap differently from the real phone view. In current mode, “Canvia el text” opens a pending replacement without naming it as such.
- **Why it matters:** Marc has to remember which version he is checking and mentally subtract controls to judge the client layout.
- **Fix:** Make current mode a clean preview, keep a short visible mode label during scrolling and confine editing controls to the proposed view. Name the existing draft when resuming it.

## F18 — A few labels obscure the action or refer to the wrong object

- **Severity:** P3 nit
- **Where:** `17c-client-fotos-rebudes-mobil.png`, `20-equip-portal.png`, `28b-equip-versio-3.png`, `35-equip-publica-mobil.png` · action and status labels.
- **Evidence:** The photo receipt says “Mira’ls a Fitxers” after “8 fotos”. The replacement portada says “Revisa’l”. The creation grid mixes content types with “Assistent”. “1 quedarà en esborrany” wraps over three lines at the left of the phone footer.
- **Why it matters:** These small mismatches make the flow harder to scan and less polished than the main prompts.
- **Fix:** Use “Mira-les a Fitxers”, “Revisa-la”, “Comparteix” and “Demana”. Label the assistant’s actual output and shorten the footer to “1 esborrany”.

## Status of the previous round’s findings

I read the [first report](../01-ui-ux/astra.md) after the independent screenshot review and first interaction passes, then repeated its specific checks. “Solved” applies to the original failure. A separate regression can still affect the same screen.

| Previous finding | Status | Evidence from this round |
| --- | --- | --- |
| F1 · Old version approves the current version | **Solved** | Version 1 had zero visible approval controls at all three widths. Returning to version 2 restored its named receipt. I began changing an approval and left without sending. Fitxers still said “Aprovada”. The replacement flow has a distinct issue in F2 above. |
| F2 · Wrong publication batch | **Partly** | Anna starts unchecked. Full text, author, date, readers and selected count are visible. With zero selected, “Tria què publiques” was disabled. Publishing one of four left three drafts. The exact file and reliable prior sentence are still missing, and an immediate save notice can obscure review. |
| F3 · First setup hides content and readers | **Partly** | “Prepara’l” opens Manteniment from its own row. The preview scrolls to both links. Turning the path off kept the sentence. Opening with and without Jordi produced the matching reader names. Bulk defaults, destination inspection and invitation scope remain unresolved. |
| F4 · Inconsistent turns | **Partly** | With three live requests, approval offered photos next and home counted two. Changes plus photos left the cover marked “Canvis demanats” and put the next step with the team. The catalogue, newly published version 3 and returned text still diverge across views. |
| F5 · General uploads become workshop photos | **Partly** | After the photo receipt, a general upload yielded a separate two-file receipt and distinct rows alongside the eight photos. The rejected video, removal targets, review states and withdrawal are real improvements. Individual document removal and recovery from an interrupted batch are missing. |
| F6 · Cannot revise or withdraw | **Partly** | I reached “Puja la versió 3” from both the cover menu and the change queue. The menu also offers withdrawal. Publication leaves conflicting revision actions, and history vanishes with any draft outstanding. |
| F7 · Team layouts break on phones | **Solved** | Client tab, project editor and setup measured 390 px across at 390 px, with stacked content and reachable review. Setup’s preview measured 358 px there and 736 px at 768. No page-level horizontal scrolling was required. |
| F8 · Mobile approval lacks meaning and enlargement | **Solved** | The phone action names v2, explains the record, reversibility and absence of a signature, and opens a pannable enlarged view. At 621 px I measured 557 px of artwork in the stacked layout. Tablet discoverability remains a separate refinement. |
| F9 · Competing change composers | **Partly** | “Vull canvis” focused one required text area with no comment composer. Empty submit was disabled. The 44 px action fit even at 375 × 667. The separate text request now has a prompt and short acknowledgment, but the answer has no durable review path. |
| F10 · A shared reply seems private | **Partly** | Files, conversations and the normal writing sheet name the project. The audience remains below the input, the team note has a lock and sending opens the thread. The completed project changes readers, and paused publication still promises delivery. |
| F11 · Live and proposed content blur | **Partly** | I switched between two live and three proposed requests. Contact and link controls opened their own dialogs. Desktop phone preview had a 760 px viewport over 2223 px of content. Files and Conversations stayed inside until the linked file escaped to an actionable client view. |
| F12 · Parallel work disappears | **Partly** | The new client tab is the right entry point. The row shows “+1 més” and three drafts, with “Ens toca” above creation tools. Simultaneous client requests and the person handling the next item are still hidden. No new sidebar item is needed. |
| F13 · Small targets and obstructive confirmations | **Partly** | At 390 px the project switcher, compare, download, paperclip, back and photo removal meet 44 px. The receipt no longer intercepts navigation. Team switches, audience tabs and menus fall short, and notices still cover the next interaction. |
| F14 · Keyboard escapes publication review | **Solved** | At all widths focus entered the dialog heading. Tab reached the close button and first checkbox, Space retained the checked row, forward and reverse Tab wrapped inside, and Escape returned to “Revisa i publica”. The client writing sheet also contained and restored focus. |
| F15 · Weak dark selection | **Solved** | The selected option now has a check and 2 px inner stroke. The audience remains visible while typing. I measured the dark writing hint at about 7.95 to 1 after compositing against its field. Sampled contrast checks found no definite text failures, with some elements still requiring visual judgment. |
| F16 · Deadline meaning differs | **Partly** | I chose “22 de gener”. The saved card, review and waiting list agreed on “Fins al 22 de gener”. Delivery now says “Resposta fins al”. The creation preview still omits the date, and the overdue catalogue request is absent on Carla’s side. |
| F17 · Account and recovery actions missing | **Partly** | Carla’s avatar opens email preferences and sign-out. The reader link opens scope editing, removal and pause. Pending invitations and a clear paused state for publication remain missing. |
| F18 · File badges and early truncation | **Solved** | In 13 the two badges share a baseline. In 14 the whole “Ja ho tens a la versió 2” excerpt and “dimarts” fit on the phone. |

## Raises to 9

**Carla**

1. Give every current version the same safe review, comparison and replacement flow, including on tablets. Keep her decision and unfinished explanation visible when she changes views.
2. Reconcile requests, deadlines, discussions and inspectable receipts across home, projects and files. Preserve the intended project and readers when work closes.
3. Make every selected item removable and every failed transfer recoverable. Keep feedback clear of the next action.

**Marc**

1. Keep the preview read-only and contained. Make a new version replace the outstanding decision and show exactly what came back from the client.
2. Apply one review standard to opening, inviting and publishing. Show the named readers, selected items, exact files or destinations and true changes. Keep history and withdrawal available while drafts remain.
3. Surface both sides’ pending work and ownership on the client tab. Preserve the complete draft editor, give sensitive controls 44 px targets and keep the review area free of stale notices.
