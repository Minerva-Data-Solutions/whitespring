# Client portal · Round 1 · UI and UX

## Verdict

Carla can see both jobs and the current phase in one phone screen, but the portal can credit her approval to the wrong version and contradict itself about what is left. Marc gets a useful shared page and a single publication step, yet he cannot reliably check the audience, inspect everything going out or recover the drafts he held back, so I would hold this design.

## Scores out of 10

| Side | Intuition | UX | UI | Clarity |
| --- | ---: | ---: | ---: | ---: |
| Client · Carla | 8.5 | 6.6 | 8.4 | 7.1 |
| Team · Marc | 7.5 | 6.0 | 7.7 | 6.5 |

These are design judgments across each journey. A 9 means I would ship that experience with confidence. The first five seconds are a heuristic assessment, without a timed user study.

I inspected all 29 proposed PNGs, all 10 [before screens](../../claude-r1/abans/) and the [interactive mockup](../../claude-r1.html). In headless Chromium I walked approval, reversal, changes, photo submission, writing and replying, drafting, full and partial publication, and first setup. I checked light and dark, 390 × 844 and 1440 × 900, plus widths from 320 to 1366 CSS pixels. These are simulated screens. No files or messages were actually sent. I excluded ordinary unsaved fields and inert secondary controls.

### Client screens

| Screen | Score | What would get it to 9 |
| --- | ---: | --- |
| [01 · Project home](../../claude-r1/01-client-inici.png) | 8.8 | Keep the two specific requests. Say the cover needs approval, and link its news item to that version. |
| [02 · Phone, first view](../../claude-r1/02-client-inici-mobil.png) | 8.8 | Keep both 46 px actions in reach. Give the project switcher a full tap area. |
| [02b · Phone, full page](../../claude-r1/02b-client-inici-mobil-sencer.png) | 8.5 | Put the useful next link beside the update that mentions it. Keep Marc's contact easy to reach. |
| [03 · Review](../../claude-r1/03-client-revisar.png) | 5.9 | Make old versions read-only and label the decision with its version. |
| [04 · Phone review](../../claude-r1/04-client-revisar-mobil.png) | 5.5 | Restore the meaning of approval at the point of action and offer a legible enlarged view. |
| [04b · Phone review, full page](../../claude-r1/04b-client-revisar-mobil-sencer.png) | 5.7 | Keep the version visible when reading comments. Explain whether sending a comment changes the decision. |
| [05 · Request changes](../../claude-r1/05-client-canvis.png) | 6.6 | Give Carla one place to type and one way to submit, with the required explanation visible. |
| [06 · Approved](../../claude-r1/06-client-aprovat.png) | 7.1 | Show version, person and date. Keep the decision until a replacement is sent. |
| [07 · All done](../../claude-r1/07-client-tot-fet.png) | 7.9 | Keep the calm green summary. Give both actions receipts and reconcile the other screens. |
| [08 · Files](../../claude-r1/08-client-fitxers.png) | 6.4 | Identify the project, separate general uploads from a request and show review status. |
| [09 · Conversations](../../claude-r1/09-client-converses.png) | 8.0 | Show project and readership. Put the test shop link inside Marc's reply. |
| [10 · Write](../../claude-r1/10-client-escriu.png) | 7.8 | State where the message goes and take Carla to the resulting thread. |
| [11 · All projects](../../claude-r1/11-client-projectes.png) | 7.2 | Name the project on each request and agree with the project cards on who goes next. |
| [12 · Dark home](../../claude-r1/12-client-inici-fosc.png) | 8.7 | Keep the text contrast. Give unread counts a clear meaning and the same links as light mode. |
| [13 · Phone files](../../claude-r1/13-client-fitxers-mobil.png) | 6.3 | Lead with picking files, line up the badges and let Carla check or withdraw her own upload. |
| [14 · Phone conversations](../../claude-r1/14-client-converses-mobil.png) | 7.9 | Show last activity and the version on the file thread. Spend the spare width on the reply excerpt. |
| [15 · Phone write](../../claude-r1/15-client-escriu-mobil.png) | 7.6 | Confirm the project and audience in the sheet. Keep the sent message above the navigation. |
| [16 · Phone thread](../../claude-r1/16-client-conversa-mobil.png) | 7.6 | Enlarge the paperclip and back button. Make the test shop one tap away. |
| [17 · Phone photos](../../claude-r1/17-client-enviar-fotos.png) | 5.8 | Show the selected photos, count, failures and receipt before clearing the request. |

### Team screens

| Screen | Score | What would get it to 9 |
| --- | ---: | --- |
| [20 · Portal editor](../../claude-r1/20-equip-portal.png) | 7.0 | Separate current and proposed views, let Marc edit each draft and put his queue first. |
| [21 · Review and publish](../../claude-r1/21-equip-publica.png) | 5.3 | Show complete changes, accurate selection and recipients. Keep skipped drafts available. |
| [22 · Ask the client](../../claude-r1/22-equip-demana.png) | 7.3 | Show who may respond, make the date unambiguous and carry the deadline into publication. |
| [23 · Reply](../../claude-r1/23-equip-respon.png) | 7.2 | Keep the named send button. Distinguish who can read from who gets email, even while typing. |
| [24 · First setup](../../claude-r1/24-equip-preparar.png) | 5.8 | Verify the project, readers and all included content before inviting. Keep the opening sentence independent. |
| [25 · All portals](../../claude-r1/25-equip-tots.png) | 7.4 | Keep the three lanes. Expose concurrent requests, outstanding drafts and who is handling each project. |
| [26 · Dark editor](../../claude-r1/26-equip-portal-fosc.png) | 7.1 | Retain dashed draft outlines. Reinforce selected controls and make the preview boundary explicit. |
| [27 · Phone preview on desktop](../../claude-r1/27-equip-previsio-mobil.png) | 6.5 | Show the real first viewport and keep preview navigation inside it. |
| [28 · Deliver](../../claude-r1/28-equip-lliura.png) | 6.1 | Distinguish new work from a revision, identify the exact file or link and label the approval date. |
| [29 · Published](../../claude-r1/29-equip-publicat.png) | 6.0 | Retain who published what, what remains private and how to withdraw a mistake. Sync the waiting list. |

### Additional states tested in the mockup

| State | Score | What would get it to 9 |
| --- | ---: | --- |
| [Previous version](../../claude-r1.html?s=c-review&shot=1) · select version 1 | 3.0 | Give comparison a clear way back to the current decision, with no approval controls on the old version. |
| [Changes sent](../../claude-r1.html?s=c-review&st=changes&shot=1) | 6.2 | Show the actual request, its version and the next actor across all views. |
| [Published text request](../../claude-r1.html?s=c-home&st=published&shot=1) | 5.5 | Show a complete response and receipt tied to this request. |
| [Status](../../claude-r1.html?s=t-portal&dlg=edit&shot=1) and [news](../../claude-r1.html?s=t-portal&dlg=news&shot=1) | 7.5 | Explain which replaces the current sentence and which adds a dated entry. |
| [Milestones](../../claude-r1.html?s=t-portal&dlg=mile&shot=1) | 7.4 | Identify already shared milestones and distinguish newly selected ones. |
| [Link](../../claude-r1.html?s=t-portal&dlg=link&shot=1) | 7.6 | Make the inline add button open this form and show the destination at review. |
| [Suggested update](../../claude-r1.html?s=t-portal&dlg=agent&shot=1) | 7.5 | Keep the explicit read-through and allow a full final check of the generated text. |
| [Team editor on a phone](../../claude-r1.html?s=t-portal&shot=1) · 390 px | 2.5 | Reflow navigation, queue, editor and preview so the publishing action fits on screen. |

## Findings

The [current portal rules](../../../../../docs/permissions.md#què-veu-el-portal) supply the baseline for version decisions, shared readership and file review. Severity applies to the design demonstrated here. No finding establishes a production data leak or a lost database record.

## F1 — Reviewing version 1 can approve version 2
- **Severity:** P0 blocker
- **Where:** `03-client-revisar.png`, `04-client-revisar-mobil.png`, `06-client-aprovat.png` · version selector, decision and receipt.
- **Evidence:** I selected “Versió 1”, saw the grey design, tapped “Aprova-la” and went straight to Inici. The news said “Has aprovat el disseny de la portada · Versió 2” and Fitxers marked version 2 approved. Switching versions also carries the same green result across. “Canvia la resposta” followed by leaving without submitting restores a pending request.
- **Why it matters:** Marc can start building a design Carla never accepted. Even exploring a change of mind appears to revoke her decision.
- **Fix:** Make past versions comparison-only with “Torna a la versió 2”. Name the current action “Aprova la v2”. Show the version, decision, person and date together. Retain the last answer until its replacement succeeds.

## F2 — The publish dialog can confirm the wrong batch
- **Severity:** P1 must fix
- **Where:** `21-equip-publica.png` and `29-equip-publicat.png` · checklist, final action and result.
- **Evidence:** All three drafts start checked. The status stops at “Quan ens donis…”, news and request show titles alone, and there is no way to inspect the bodies here. With one checked the heading still says three. With none checked, “Publica 0 canvis” gives “Publicat. La Carla ja ho veu.” After publishing one, both skipped drafts and the review bar disappear from view.
- **Why it matters:** Marc can include a colleague's unfinished text, mistake a skipped update for a published one or lose track of private work. The single email makes a final check especially valuable.
- **Fix:** Give each row a full expandable preview, author, attachment or destination, and an edit action. Require an explicit choice for unreviewed drafts. Use one live count, disable zero, keep excluded drafts marked and show “1 canvi publicat · 2 en esborrany” with the readers.

## F3 — First setup hides content and leaves access uncertain
- **Severity:** P1 must fix
- **Where:** `25-equip-tots.png` → `24-equip-preparar.png` → `20-equip-portal.png` · project choice, preview and invitation.
- **Evidence:** “Prepara'n un” sits beside two unconfigured projects with no choice between them. It opens a third, already listed project in the sample. All four sections are on. At 1440 px the preview has 1,042 px of content in 898 px with overflow hidden. Both link labels are cut off. Turning off “El camí del projecte” also removes step 1's sentence. The button names Carla alone, then the open page lists Carla and Jordi.
- **Why it matters:** Marc has one click to open the portal without being able to verify every destination or tell new invitees from existing readers. The sample transition leaves the audience unclear even if those names are fixtures.
- **Fix:** Start setup from the chosen project row. Separate existing access from invitations and list the resulting readers beside the action. Let Marc scroll through all explicitly shared items and inspect links. Keep the opening sentence when he hides milestones.

## F4 — The portal disagrees about whose turn it is
- **Severity:** P1 must fix
- **Where:** `07-client-tot-fet.png`, `08-client-fitxers.png`, `11-client-projectes.png`, `29-equip-publicat.png` · outstanding requests and status badges.
- **Evidence:** After I asked for changes and submitted photos, Inici said “No et cal fer res”, Fitxers still said “Et toca a tu” on the cover and the all-projects page showed both messages together. After full publication the preview shows three requests but “Esperem la Carla” lists two. Approving in that state says “Et queda 1 cosa” while Inici shows two.
- **Why it matters:** Carla may submit twice or miss the workshop text. Marc may chase work already returned.
- **Fix:** Derive every list, badge and next-action count from the same open requests. Show “Canvis demanats · ara ens toca a nosaltres” on the file, with a link to the response. On success offer the actual next request.

## F5 — General uploads turn into workshop photos without a selection check
- **Severity:** P1 must fix
- **Where:** `08-client-fitxers.png`, `13-client-fitxers-mobil.png`, `17-client-enviar-fotos.png` · picker, submit and receipt.
- **Evidence:** “Tria'ls” under PDF, Word and Excel opens “Envia'ns fotos del taller”, even after completing that request. Both mobile views lead with drag instructions. The empty sheet emphasizes “Envia les fotos”. The next designed state jumps to “10 fotos · avui · Rebut”. The [previous phone view](../../claude-r1/abans/client-project-phone.png) distinguished pending review and let the sender withdraw a file.
- **Why it matters:** Carla cannot check for a private photo, see which files failed or tell whether a general upload answered a specific request. The case assumes an iPhone. The [accepted formats](../../../../plans/portal-client/decisions/03-pujades-del-client.md) omit HEIC if that format reaches the portal.
- **Fix:** Keep the general picker neutral. Preselect a request only when opened from it. Lead with “Tria fotos”, show removable thumbnails, format and size errors, and enable “Envia 8 fotos” only with valid selections. Retain successful files on retry. Show the actual count, review state and withdrawal action.

## F6 — Marc cannot deliver a revision or withdraw a mistake from the shared page
- **Severity:** P1 must fix
- **Where:** `20-equip-portal.png`, `28-equip-lliura.png`, `29-equip-publicat.png` · delivery form and management of published items.
- **Evidence:** The form offers a name, review note, approval switch and date. There is no existing delivery or version to select and no visible URL field for the promised paste action. The editor shows client buttons, “Nova” and “Afegeix”, with no management action on the published cover. The [previous delivery view](../../claude-r1/abans/team-deliverables.png) had “Puja una versió” and “Retira”.
- **Why it matters:** When Carla requests changes Marc needs to issue version 3 with the same history. A duplicate item would leave two decisions in circulation. A wrong file needs a fast recovery.
- **Fix:** Add “Puja una versió” and “Retira del portal” to the existing item's team menu. Show the resulting name, version and exact file or URL before publication. Label the review deadline and offer “Nou lliurament” for separate work.

## F7 — The team editor and board break on a phone
- **Severity:** P1 must fix
- **Where:** `20-equip-portal.png`, `24-equip-preparar.png`, `25-equip-tots.png` · the same screens opened at 390 × 844. `27-equip-previsio-mobil.png` shows Marc's desktop.
- **Evidence:** At 390 px the 232 px sidebar remains. The editor document measures 791 px across, setup 749 px and the board 491 px. Titles overlap, the three lanes overprint and the editor preview collapses to a 2 px border. At 768 px the setup preview is still only 30 px wide.
- **Why it matters:** Marc cannot check the project and its preview together before publishing from a small device.
- **Fix:** Collapse the sidebar, stack lanes and put the queue, authoring and preview in one column. Allow a full-width preview and keep review reachable without sideways scrolling.

## F8 — Mobile approval loses the explanation and shrinks the work
- **Severity:** P2 should fix
- **Where:** `03-client-revisar.png`, `04-client-revisar-mobil.png`, `04b-client-revisar-mobil-sencer.png` · document and fixed decision bar.
- **Evidence:** The desktop copy about the recorded name, date, reversibility and absence of a signature is hidden on mobile, including at the end of the page. The 800-unit design fits about 356 px, leaving product text at 7–8 px. There is a download action but no visible enlarge control. At 621 px the two-column layout squeezes the artwork to about 177 px.
- **Why it matters:** The decision is much easier to reach than the details Carla is deciding on. “Digue'ns si t'agrada” sounds like a preference, yet the success message says construction starts.
- **Fix:** Say “Revisa i aprova la portada” on home. Put “En queda constància. Pots canviar la resposta. No és una signatura.” by the mobile actions. Offer tap to enlarge and keep the stacked layout until both columns fit.

## F9 — A change request competes with a second composer
- **Severity:** P2 should fix
- **Where:** `05-client-canvis.png` and `04b-client-revisar-mobil-sencer.png` · “Què hi canviaries?” and “Comentaris”.
- **Evidence:** “Envia els canvis” and a separate “Escriu un comentari / Envia” coexist. An empty request reaches “Rebut, hi treballem”. After tapping “Vull canvis” at 390 × 844, the submit button starts at y=858 and focus remains on the page. At 375 × 667 only the first 15 px of the field show. The published “Escriu-ho” request has a primary action but no designed response or result to inspect.
- **Why it matters:** Carla can describe her change in the wrong place or believe the team received a request without an explanation.
- **Fix:** Keep the thread readable and use its one composer in request mode. Focus it, label the target version, require text and show the submitted request in the thread. Use the same pattern for “Escriu-ho” and “Respon”, with the original prompt and a receipt.

## F10 — A named recipient can imply a private conversation
- **Severity:** P2 should fix
- **Where:** `09-client-converses.png`, `10-client-escriu.png`, `15-client-escriu-mobil.png`, `22-equip-demana.png`, `23-equip-respon.png` · project, readers and email.
- **Evidence:** Files, conversations and the new message sheet omit the project, although Carla has two. “Respon a la Carla” and “Demana una cosa a la Carla” name one person. The portal lists two readers. Project conversations are shared with people who can see the project, while email depends on participation, settings and availability. The sheet promises an email unconditionally.
- **Why it matters:** Marc may assume only Carla can read a reply. Carla may attach a document to the wrong project or wait for a disabled email.
- **Fix:** Put the current project in the section header and show “Ho veuen les persones amb accés al projecte” while composing. Keep the lock, the internal note styling and audience-specific action. State separately who will be notified. Offer a direct “Ves a la conversa” after sending.

## F11 — The editor blurs the live portal and the proposed one
- **Severity:** P2 should fix
- **Where:** `20-equip-portal.png`, `26-equip-portal-fosc.png`, `27-equip-previsio-mobil.png` · preview title, inline edit controls and embedded navigation.
- **Evidence:** “Així ho veu la Carla” sits above “La Carla encara no els veu”. Dashed outlines help identify drafts, but there is no view of the current sentence alongside its replacement. “Afegeix” on links and “Contacte” both open “Com va el projecte”. The phone frame is 2,136 px tall with navigation at its end. Selecting Fitxers there replaces the entire editor.
- **Why it matters:** Marc cannot answer “What does Carla see right now?” or check her first phone screen. He can end up editing the wrong content.
- **Fix:** Switch between “Publicat” and “Amb els canvis” in place. Match each inline action to its section. Bound the phone preview to a scrollable viewport, keep its navigation inside and make client decisions inert in preview.

## F12 — Eight portals need a queue that preserves parallel work
- **Severity:** P2 should fix
- **Where:** `25-equip-tots.png` and `20-equip-portal.png` · lane headings, project cards and “Ens toca”.
- **Evidence:** “Ens toca 2” means two projects on the board and two items inside one of them. The web card shows only the menu question. Its new logo, two client requests and three drafts disappear from the overview. “Tot al dia” includes a three-week silence and “Explica'ls com va”.
- **Why it matters:** Marc must open projects to find the rest of the work and check whether Anna is already handling it.
- **Fix:** Keep one card per project. Label the count “2 projectes”, show the next action, owner, remaining count and drafts when present. Surface overdue or stale follow-ups first. Put “Ens toca” above the six creation tiles on the project page.

## F13 — Small controls and temporary messages get in the thumb's way
- **Severity:** P2 should fix
- **Where:** `02-client-inici-mobil.png`, `04-client-revisar-mobil.png`, `16-client-conversa-mobil.png`, `17-client-enviar-fotos.png` · secondary actions and confirmation.
- **Evidence:** At 390 px, the project switcher is 21 px tall, version buttons 30, download 34 and picker 40. The paperclip shrinks to 25 × 40. After sending photos from home, the confirmation spans y=749–818 across the middle tab at y=778–834. Playwright's tap on Fitxers was intercepted. The notice lasts 2.6 seconds.
- **Why it matters:** Carla is likely to check the received files immediately. The interface briefly appears unresponsive.
- **Fix:** Give touch controls at least 44 × 44 px, prevent icon buttons from shrinking and place status notices above the bottom bar without intercepting taps. Keep the existing 46–48 px primary actions.

## F14 — Keyboard focus escapes the publication check
- **Severity:** P2 should fix
- **Where:** `21-equip-publica.png`, `10-client-escriu.png` · modal focus and selection changes.
- **Evidence:** On opening review, Tab went to “Avui” behind the overlay. After toggling a checkbox, focus returned to the document and Tab again went to “Avui”. The phone writing sheet sent Tab to the bell behind it.
- **Why it matters:** A keyboard user loses their position while choosing what becomes public and can act on the obscured page.
- **Fix:** Focus the dialog on entry, contain Tab, preserve the active checkbox when counts change and return focus to the opener on close.

## F15 — Dark selection is subtle where mistakes matter
- **Severity:** P2 should fix
- **Where:** `26-equip-portal-fosc.png` and dark variants of `04-client-revisar-mobil.png`, `15-client-escriu-mobil.png`, `23-equip-respon.png` · segmented controls and hints.
- **Evidence:** Chromium renders active and inactive fills as #3b3b40 and #24211e, a contrast ratio of 1.44:1, with identical label styling. The reply recipient hint and question prompt measure 3.48:1 against the field. Primary button text measures 6.17:1 in dark and 6.72:1 in light.
- **Why it matters:** Marc must distinguish client reply from team note and Carla must identify the selected version. The hint vanishes as soon as they type.
- **Fix:** Add a persistent check or strong inner stroke to the selection and keep essential audience text outside the input. Use the theme's readable muted text for hints. Keep the primary palette.

## F16 — Deadlines change meaning across the two sides
- **Severity:** P2 should fix
- **Where:** `22-equip-demana.png`, `28-equip-lliura.png`, `20-equip-portal.png`, `02-client-inici-mobil.png` · due dates.
- **Evidence:** The supplied request screenshot shows “01/12/2027” beside “abans del 12 de gener”. Marc's queue says “Fins al 12 de gener”. One phrase includes the 12th and the other suggests the 11th is the last day. The delivery date has no visible label.
- **Why it matters:** Even with the browser date localized correctly, Carla and Marc can plan a day apart.
- **Fix:** Show a month in words and use one inclusive phrase such as “Fins al 12 de gener” in the form preview, queue, review and request. Label the delivery field “Resposta fins al”. Mark overdue requests in words.

## F17 — Important account and recovery actions have no visible home
- **Severity:** P2 should fix
- **Where:** `02-client-inici-mobil.png`, `20-equip-portal.png`, `29-equip-publicat.png` · header and access strip.
- **Evidence:** The phone header has the studio and bell alone. The [old header](../../claude-r1/abans/client-project-phone.png) offered sign-out. The team strip names readers and offers “Convida” but gives no visible route to review access or pause the portal, previously available in [portal settings](../../claude-r1/abans/team-portal.png).
- **Why it matters:** Carla cannot readily sign out on a shared device. Marc has no obvious first move after a wrong invitation.
- **Fix:** Restore a compact account menu with sign-out and notification preferences. Make the reader list open access management with pending invitations, removal and portal pause.

## F18 — File badges move and conversation previews stop early
- **Severity:** P3 nit
- **Where:** `13-client-fitxers-mobil.png` and `14-client-converses-mobil.png` · two-column cards and reply excerpts.
- **Evidence:** The cover title wraps to two lines, leaving its badge a line lower than the adjacent badge. “Marc: I tant! Ja ho tens a la…” ends early with visible room for the version number.
- **Why it matters:** Carla scans two different baselines and has to open the thread to identify the version.
- **Fix:** Align card metadata to the bottom and truncate excerpts according to the available width. Include version and last activity on file threads.

## Content worth keeping, adding and cutting

- Keep “Et toca a tu”, the plain-language milestones with dates, the named contact and the one-email review. They replace the old need to search separate lists.
- For a return after two weeks, lead Novetats with what changed since the last visit. Group the version, requested changes, resulting decision and files under one linked entry. Add the next expected update or handoff date when known.
- Put “Obre la botiga de proves” in the Bizum reply. On completion, offer a read-only handover with final approved files, the live site, concise usage notes and a named contact. Reuse the existing cards.
- Cut the mobile drag instruction, duplicate comment field, repeated “Escriu-nos” inside an open thread and any repeated count without a distinct meaning. Replace “Lliura una cosa” with “Comparteix un fitxer o enllaç”. Keep the action count on home.

## Raises to 9

**Carla**

1. Bind the decision to the visible current version. Make it readable, explained and reversible on a phone.
2. Give each request one response path and a durable receipt. Reconcile pending work across home, files, conversations and project cards.
3. Make mobile selection, upload recovery, project identity and readership clear. Keep controls reachable and feedback clear of navigation.

**Marc**

1. Make first opening and later publication equally inspectable. Verify project, readers, full selected content and the drafts left behind.
2. Let Marc compare live and proposed pages, revise or withdraw an item and manage access in place, with reliable keyboard and phone layouts.
3. Make the board show all outstanding work and its owner at a glance. Keep client requests, deadlines and internal follow-up in sync.
