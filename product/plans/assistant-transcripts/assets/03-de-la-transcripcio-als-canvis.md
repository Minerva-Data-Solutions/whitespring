# Recerca 03 — De la transcripció als canvis

Data: 2026-11-30. Recerca web sobre com productes comparables converteixen reunions en canvis de CRM/feina. Fonts primàries (ajuda del fabricant) quan n'hi ha; la resta es marca. Cites ≤15 paraules. **UNVERIFIED** = no confirmat en font primària.

## 1. CRMs amb IA pròpia

### HubSpot (Breeze / Notetaker, "smart data capture")
- Font: https://knowledge.hubspot.com/meetings-tool/review-recommended-next-steps-for-deals
- Extreu: resum (plantilles), valors suggerits per a propietats de negoci, trucada i reunió; accions → tasques; esborrany de correu de seguiment.
- Revisió: per propietat, aprovar / editar / rebutjar a la fitxa de trucada o reunió; al negoci, "Approve all" en bloc.
- Per propietat, l'admin marca "Automated" (s'aplica sol) o revisió manual; "Call outcome" i "Meeting outcome" automàtics per defecte.
- Evidència: es pot "view the moment in the transcript that prompted the recommended update".
- Encaix amb registres: la reunió ha d'estar a HubSpot amb almenys un contacte del CRM de domini no genèric; no endevina el client pel nom.
- Límits: gravació ≤3 h; suggeriments de propietats només amb ≥60 s i ≥2 parlants; 40 reunions/dia per usuari.
- Les propietats personalitzades consumeixen crèdits (10 per propietat i execució des del 14-04-2026, segons resum de cerca; **UNVERIFIED** la xifra exacta).

### Salesforce (Einstein Conversation Insights → Agentforce)
- ECI: a la fitxa de la trucada, resum + "next steps" + action items; la persona crea tasques a mà. https://trailhead.salesforce.com/content/learn/modules/set-up-einstein-conversation-insights/set-up-einstein-conversation-insights-for-sales
- Agentforce Pipeline Management: flux "Process Field Update Suggestions" sobre oportunitats; fonts: transcripcions, correus, notes. https://www.salesforce.com/en-us/wp-content/uploads/sites/4/documents/resources/Agentforce-for-Sales-Pipeline-Management_-Implementation-Guide.pdf
- Per defecte només suggereix; l'admin pot canviar-ho a autònom. Inclou Next Steps i etapa.
- Mostra el context font de cada canvi: "Reference source context for every field update".

### Pipedrive (Nova Meetings)
- Font: https://support.pipedrive.com/en/article/nova-meetings
- **Accepta transcripcions pujades** (reunions fora de Nova): .txt, .pdf, .docx. No documenta límit de mida.
- Suggereix camps de negoci (incl. personalitzats i etiquetes), persona (telèfons, correus) i organització. Els propers passos van al "debrief", no com a camps.
- Revisió a la pestanya "CRM update": valor actual al costat del suggerit; es desa canvi a canvi (sincronització selectiva).
- **Detecció de conflicte**: si el camp canvia a Pipedrive després del suggeriment, el marca abans d'aplicar.
- Encaix: la reunió va lligada a negoci/persona/organització pels correus dels assistents; sense registre lligat no hi ha nota.
- No es documenta que creï negocis o persones nous.

### Attio (Call Intelligence + Ask Attio)
- Font: https://attio.com/help/reference/attio-ai/ask-attio/chat-with-ask-attio
- Des del xat: "Suggest updates to the deal record based on this call." Proposa crear registres, actualitzar atributs i tasques de seguiment.
- Cada proposta té botó **Create** / **Update**; si no, no canvia res.
- Canvis relacionats agrupats: "You can't approve only some of them."
- Només fa el que la persona podria fer (mateixos permisos) — igual que l'assistent de Whitespring.

### Close (Chloe / Call Assistant)
- Font: https://help.close.com/docs/playbooks-and-chloe
- Camps personalitzats lligats a un "Playbook"; després de la trucada Chloe els **omple automàticament**. Resum segons guia del Playbook.
- No es documenta revisió prèvia (**UNVERIFIED** que n'hi hagi).

### Folk
- Sense enregistrador propi documentat; "Magic Fields" amb prompt sobre la transcripció; integració Fireflies per correu dels assistents. https://www.folk.app/articles/ai-call-transcripts-folk-crm (contingut de màrqueting).

## 2. Eines de reunions que escriuen al CRM

### Fireflies.ai ("Autofill CRM")
- Fonts: https://guide.fireflies.ai/articles/3882093831-autofill-crm-hubspot-sync-meeting-data-to-contacts-and-companies · https://guide.fireflies.ai/articles/1729159683-autofill-crm-for-salesforce-automatically-extract-and-sync-meeting-data-to-contacts-accounts-and-opportunities
- Camps estàndard i personalitzats de contacte, empresa i negoci; prompt d'extracció propi per camp.
- **Afegir vs sobreescriure** configurable per camp.
- Revisió: assistent pas a pas per tipus de registre (contacte → empresa → negoci), incloure/excloure camps, editar valors. "nothing is sent to HubSpot until you review and approve it".
- Encaix: per correus dels participants; reunions pujades sense participants → la persona els entra. Diversos negocis oberts → la persona tria; cap selecció automàtica.

### Fathom
- https://www.fathom.ai/integrations-crm · https://help.fathom.video/en/articles/448640
- Mapatge de camps a HubSpot; un cop mapat, s'actualitza **automàticament** a cada trucada. Salesforce: sincronització manual (botó) o automàtica; no escriu a Leads.
- No s'ha trobat aprovació camp a camp (**UNVERIFIED** absència).

### tl;dv
- https://tldv.io/integrations/apps/hubspot/ · https://tldv.io/blog/automate-crm-logging-from-sales-calls/
- Prompt per camp; pot crear nota, reunió o tasca. El blog afirma que l'autofill mostra valors per revisar abans d'enviar (font de màrqueting).
- Consell propi: començar amb pocs camps i ampliar quan sigui estable.

### Otter
- https://ecosystem.hubspot.com/marketplace/apps/otter-ai — envia "Sales Insights" i notes a contactes/negocis/reunions. Sense detall de camps ni revisió (**UNVERIFIED**).

### Gong (AI Data Extractor)
- https://help.gong.io/docs/ai-data-extractor
- Preguntes definides per l'admin → tipus (sí/no, text, llista, número, data, rang) → camp del CRM existent.
- **Automàtic**, sense revisió; sobreescriu quan hi ha informació "nova o millor". No crea camps ni registres.
- Encaix: per les trucades ja associades al negoci (no per nom).

### Avoma
- https://help.avoma.com/map-multi-select-crm-fields-properties-with-avoma-categories-to-automate-field-updates
- Mapatge a camps de qualsevol tipus; multiselecció = unió de valors. Afegeix en lloc de sobreescriure (segons comparativa de Claap, **UNVERIFIED** en font primària).

### Sybill
- https://sybill.ai/action/crm-autofill — camps estàndard/personalitzats (text, número, selecció) a HubSpot, Salesforce, Zoho, Dynamics. FAQ: es poden editar abans de desar; flux exacte de revisió **UNVERIFIED**.

### Granola
- https://docs.granola.ai/help-center/sharing/integrations/hub-spot
- Envia la nota com a Meeting o Note a contactes/empreses/negocis existents; **no crea contactes**. No omple propietats.

## 3. Patrons comuns observats

- **Encaix amb el registre**: gairebé tots lliguen per correu dels assistents (calendari), no per nom dins el text. Si no hi ha correus (transcripció pujada), la persona tria el registre (Fireflies, Pipedrive). Ningú documenta *fuzzy matching* de noms; quan hi ha ambigüitat (diversos negocis), es pregunta.
- **Camps acotats**: l'admin tria quins camps són elegibles i amb quin prompt. No s'extreu "tot".
- **Espectre d'autonomia**: automàtic (Gong, Fathom, Close) ↔ suggeriment revisable (HubSpot, Pipedrive, Fireflies, Attio, Agentforce per defecte). Els que toquen etapa/import tendeixen a revisió.
- **UI de revisió**: valor actual vs suggerit (Pipedrive), enllaç al fragment de la transcripció (HubSpot, Agentforce), aprovar un a un + "aprovar-ho tot" (HubSpot), passos per tipus de registre (Fireflies), grups indivisibles (Attio).
- **Conflictes**: Pipedrive avisa si el valor ha canviat des del suggeriment (equivalent al nostre `version` / 409 `stale`).
- **Afegir vs sobreescriure** explícit per camp (Fireflies, Avoma).
- **Formats d'entrada**: només Pipedrive documenta pujada de transcripció (.txt/.pdf/.docx). Cap font trobada sobre VTT/SRT ni límit de mida per a text enganxat (**UNVERIFIED** per a tots).

## 4. Riscos i mitigacions

- **Camps al·lucinats / propietat de tasques inventada**: la literatura defineix "fabricated action items" com a assignar responsables que la transcripció no assigna. https://arxiv.org/pdf/2608.20392 (preprint). Mitigació: exigir cita literal de suport per a cada canvi; "desconegut ≠ zero" (sense import explícit, no proposar import).
- **Mètriques enganyoses**: errors d'al·lucinació de vegades són premiats per mètriques automàtiques de resum. https://arxiv.org/html/2404.11124v2
- **Atribució de parlants**: la diarització confon parlants en solapaments; un pas LLM pot corregir-ne part. https://arxiv.org/pdf/2507.18161 · https://arxiv.org/pdf/2401.03506. Mitigació: tractar "qui ha dit què" com a dada dubtosa; el responsable d'una tasca el confirma la persona.
- **Registre equivocat**: mitigació dels productes = lligar per identificador (correu/registre triat), no per nom; preguntar si hi ha >1 candidat.
- **Injecció de prompt dins la transcripció**: OpenAI recomana passar l'entrada no fiable com a missatge d'usuari, extreure només camps estructurats (enums, JSON validat) i aprovació humana de les eines; ho redueix però no ho elimina. https://developers.openai.com/api/docs/guides/agent-builder-safety · Dissenyar perquè l'impacte quedi acotat encara que l'atac funcioni: https://openai.com/index/designing-agents-to-resist-prompt-injection/
- **Valor sobreescrit sense voler**: diff actual→proposat i avís de conflicte (Pipedrive); afegir per defecte en camps de text llarg.

## 5. Guia LLM per a extracció de documents llargs (OpenAI)

- **Structured Outputs**: limita la sortida (no rebutjada) a l'esquema JSON; l'app ha de gestionar refusals, respostes incompletes i validar regles de negoci que l'esquema no expressa. Subconjunt de JSON Schema. https://developers.openai.com/api/docs/guides/structured-outputs
- Incompatible amb crides d'eines en paral·lel (`parallel_tool_calls: false`) — segons resum de cerca, **UNVERIFIED** si encara és vigent.
- **Context llarg**: posar instruccions al principi i al final del context; si només una vegada, a dalt. GPT-4.1 Prompting Guide (cookbook OpenAI; llegit via mirall, **UNVERIFIED** sobre l'original): https://cookbook.openai.com/examples/gpt4-1_prompting_guide
- Delimitar el contingut amb `###` o `"""`: https://help.openai.com/en/articles/6654000
- **Chunking**: no s'ha trobat guia oficial actual d'OpenAI específica per trossejar transcripcions per a extracció (**UNVERIFIED**). Pràctica raonable: una sola passada si cap al context; si no, per fragments amb solapament i fusió/dedup al servidor.

## 6. Patrons que val la pena copiar per a Whitespring

- **Proposta, no aplicació**: tot el que surt d'una transcripció és un lot de propostes (encaixa amb `server/services/proposals.ts`); res s'aplica sense confirmar, també per a canvis sense `approval` (diferència amb l'assistent normal).
- **Cita de suport per canvi**: cada canvi porta el fragment literal que el justifica; sense cita, no es proposa (contra al·lucinacions i injecció).
- **Encaix per id, no per nom**: el model retorna candidats; el servidor resol noms contra clients/projectes existents i, si n'hi ha 0 o >1, el canvi queda "per resoldre" amb selector, mai creació silenciosa.
- **Diff actual → proposat + `version`**: mostrar el valor vigent i rebutjar amb `stale` si ha canviat (com Pipedrive).
- **Esquema tancat**: tipus de canvi acotats (etapa, entrada d'activitat amb proper pas, projecte plantejat amb import, tasca), validats amb Zod; imports només si hi ha xifra explícita.
- **Començar petit**: poques classes de canvi a la primera versió i ampliar (consell tl;dv, HubSpot ho fa per propietat).

## 7. Opcions d'UX de revisió

- **A. Targeta per canvi** (Attio, Pipedrive): aprovar/editar/rebutjar cadascun. Clar i auditable; lent si n'hi ha 15.
- **B. Lot amb caselles** (Fireflies, "Approve all" d'HubSpot): tot marcat per defecte, desmarcar i confirmar un cop. Ràpid; risc d'aprovar sense llegir.
- **C. Mixt** (recomanat com a INICIAL): llista agrupada per registre amb caselles i "aplicar seleccionats"; canvis d'import, etapa `lost`/visibles pel client o encaixos dubtosos **desmarcats per defecte** i amb targeta expandida (diff + cita); grups dependents (crear projecte + les seves tasques) indivisibles, com Attio.
