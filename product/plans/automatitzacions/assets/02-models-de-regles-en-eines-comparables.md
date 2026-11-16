# 02 · Models de regles d'automatització en eines comparables

Recerca feta el 2026-11-16 per al tiquet
[02-models-de-regles-en-eines-comparables](../decisions/02-models-de-regles-en-eines-comparables.md).
Fonts primàries (documentació oficial). On només hi ha fòrums o tercers, es diu; el que no s'ha pogut comprovar
porta **NO VERIFICAT**. Nota: les pàgines d'ajuda d'Asana (help.asana.com) i de ClickUp (help.clickup.com) no es
deixen llegir automàticament (renderitzat al client / 403); en aquests casos la citació ve de l'extracte que el
cercador mostra de la pàgina oficial, i es marca *(extracte)*.

Nota de terminologia: Atlassian ha rebatejat les *rules* com a *flows* i les execucions es facturen per *steps*.

## 1. Estructura: disparador → condicions → accions

| Eina | Forma | Abast | Accions per regla | Branques |
|------|-------|-------|-------------------|----------|
| Linear | Automatismes fixos per equip (auto-close, auto-archive, PR/commit → estat) i *triage rules* (condició sobre propietats → canviar equip, estat, responsable, etiqueta, projecte o prioritat). Cap constructor general. | Equip | Fixes / poques | No; les triage rules s'avaluen de dalt a baix |
| Asana | «Quan [disparador], si [condició], llavors [acció]» | Projecte (també portfolis i *rule bundles* reutilitzables) | Diverses | Sí: branques amb «No other path is matching» com a *else* |
| ClickUp | Disparador + condicions + accions; executa ClickBot | Workspace / Space / Folder / List *(extracte)* | Diverses *(extracte)* | NO VERIFICAT |
| Jira Automation | Disparador → condicions → accions, amb branques; *scope* de flow | Un espai, multiespai, tipus d'espai o global (global només l'admin) | Fins a 65 *steps* per flow (500 en *advanced*) | Sí (branques i bucles) |
| GitHub Actions | Esdeveniment → workflow (codi YAML) | Repositori | Arbitràries (codi) | Codi |
| n8n | Graf de nodes: un o més disparadors → nodes (IF/Switch, codi, HTTP…) | Workflow | Arbitràries | Sí (graf lliure, codi) |

Fonts:
- Linear auto-close/auto-archive per equip a *Team settings > Workflows & automations*: https://linear.app/docs/configuring-workflows · PR/commit automations per equip («it must be configured for each team»): https://linear.app/docs/github · Triage rules (Business/Enterprise, ordre de dalt a baix, accions llistades, conflictes visibles): https://linear.app/docs/triage
- Asana: regles a nivell de projecte, diverses accions, llibreria de plantilles, *rule bundles*, pausar sense esborrar: https://asana.com/features/workflow-automation/rules · Branques i *else*: https://help.asana.com/s/article/conditions-and-branching-in-rules *(extracte)*; forma «when/if/then»: https://forum.asana.com/t/introducing-conditions-and-branching-in-rules/520062 (anunci oficial al fòrum)
- ClickUp: pàgina general d'automatitzacions https://help.clickup.com/hc/en-us/articles/30241682127127-Create-an-Automation *(no llegible; abast i multiples accions NO VERIFICAT al detall)*
- Jira: detalls i *scope* del flow (global només admin): https://support.atlassian.com/cloud-automation/docs/what-are-rule-details-in-atlassian-automation/ · Límit de 65/500 steps: https://support.atlassian.com/cloud-automation/docs/automation-service-limits/
- n8n: disparadors i nodes; diverses *Trigger Rules* al Schedule node: https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.scheduletrigger/

## 2. Bucles i cascades

| Eina | Una acció d'automatització dispara altres regles? | Protecció |
|------|------------------------------------------|-----------|
| Jira | **No per defecte.** Cal marcar *Allow rule trigger* / *Allow flow trigger* a la regla receptora. | Detecció de bucle: un flow que es dispara a si mateix o a d'altres **10 vegades** seguides s'atura amb estat `LOOP`. Estat `THROTTLED` si se superen límits de servei. |
| Asana | Sí si la regla receptora té «Allow this rule to be triggered by other rules» (actiu per defecte a les regles noves; desactivat a les antigues quan es va introduir) | Cap límit documentat trobat; usuaris reporten bucles (p. ex. 19 còpies d'una tasca) — NO VERIFICAT oficialment |
| ClickUp | NO VERIFICAT (sense doc oficial llegible) | Usuaris de tercers reporten bucles «comentari → task updated» |
| GitHub Actions | **No**: els esdeveniments creats amb `GITHUB_TOKEN` no creen noves execucions, excepte `workflow_dispatch` i `repository_dispatch` (i PR en estat *approval-required*) | `workflow_run` no encadena més de **3 nivells** |
| n8n | Un workflow en pot cridar un altre (Execute Workflow, webhooks) | Cap protecció de bucle documentada — NO VERIFICAT |
| Linear | Les triage rules d'un altre equip s'apliquen si una regla hi mou la incidència | Conflictes entre regles es mostren a la UI |

Fonts:
- Jira, comportament per defecte: https://support.atlassian.com/automation/kb/rules-dont-get-triggered-if-the-trigger-came-from-another-rule/ (cita: «By default, automation rules won't be triggered by other automation rules») · Nom actual *Allow flow trigger*: https://support.atlassian.com/cloud-automation/docs/what-are-rule-details-in-atlassian-automation/ · Bucle de 10 i `THROTTLED`: https://support.atlassian.com/cloud-automation/docs/automation-service-limits/
- Asana, *rule chaining*: https://forum.asana.com/t/new-automation-rule-chaining/133517 (anunci d'Asana al fòrum) · bucle reportat: https://forum.asana.com/t/rule-malfunctioning-rule-keeps-actioning-itself-over-and-over-instead-of-once/988089
- GitHub `GITHUB_TOKEN`: https://docs.github.com/en/actions/concepts/security/github_token · 3 nivells de `workflow_run`: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
- Linear entre equips: https://linear.app/docs/triage

## 3. Límits i quotes

- **Jira** (per mes, compartit a l'organització, comptat en *steps*: cada disparador, condició, acció, branca i iteració que s'executa): Free 150 per subscripció; Standard 400/usuari; Premium 750/usuari; Enterprise 1.000/usuari. No compten: *steps* de sistema (log, variables), execucions avortades o `THROTTLED`, errors d'Atlassian i, des del 5-11-2026, `NO_ACTIONS_PERFORMED`. https://support.atlassian.com/cloud-automation/docs/how-is-my-usage-calculated/
- **Jira, límits de servei:** 60 min de processament per cada 12 h; 50.000 elements a la cua global; flows simultanis Free 5 / Standard 10 / Premium 20 / Enterprise 30; un flow programat cada 5 min que triga més de 5 min només té 1 execució concurrent. https://support.atlassian.com/cloud-automation/docs/automation-service-limits/
- **ClickUp** (accions/mes): Free 100 (5 automatitzacions actives), Unlimited 1.000 (500 actives), Business 5.000, Business Plus 25.000, Enterprise 250.000; es reinicia el dia 1 (hora del Pacífic); en superar-ho, **totes les automatitzacions del workspace es pausen** fins al mes següent; avís per correu al 90 % i 100 %. https://help.clickup.com/hc/en-us/articles/23477062949911-Automations-feature-availability-and-limits *(extracte)*
- **Asana:** xifres (250 accions/mes a Starter, 20 o 50 regles per projecte) només a fòrums i tercers — **NO VERIFICAT**. https://forum.asana.com/t/number-of-rules-and-rule-actions-per-month-limit-on-starter/1153721
- **n8n** (autoallotjat): sense quota d'execucions documentada; el límit és la infraestructura pròpia.

## 4. Registre d'execucions visible

- **Jira:** *audit log* per flow amb data, ID, flow, estat i temps total; desplegant, cada *step* i la seva durada. **Retenció 90 dies**, després s'esborra sense recuperació. https://support.atlassian.com/cloud-automation/docs/what-is-the-automation-audit-log/ · Estats citats a la doc: `SUCCESS`, `SOME_ERRORS`, `FAILURE`, `LOOP`, `THROTTLED`, `NO_ACTIONS_PERFORMED` (https://support.atlassian.com/cloud-automation/docs/how-is-my-usage-calculated/, …/automation-service-limits/). El propietari rep un correu en cas d'error, amb freqüència configurable (*Notify on error*). https://support.atlassian.com/cloud-automation/docs/what-are-rule-details-in-atlassian-automation/
- **Asana:** pestanya *Activity* de cada regla: quan va córrer, quina tasca la va disparar, quines accions va fer, crèdits d'IA; més recent primer. https://help.asana.com/s/article/rule-history *(extracte)*. Activitat també al feed de la tasca: https://asana.com/features/workflow-automation/rules. Retenció: NO VERIFICAT.
- **ClickUp:** *Audit Log* d'automatitzacions al workspace i pestanya *Activity* per automatització, filtrable per estat (ok, *skipped*, fallida); el feed de la tasca mostra ClickBot com a autor. https://help.clickup.com/hc/en-us/articles/30953763592087-Track-your-Automations-activity *(extracte)*. L'historial d'**edicions** de les regles encara és una petició oberta: https://feedback.clickup.com/feature-requests/p/audit-log-for-automations. Retenció: NO VERIFICAT.
- **n8n:** llista d'execucions; *pruning* actiu per defecte, 336 h (14 dies) i màxim 10.000 execucions. https://docs.n8n.io/hosting/scaling/execution-data/ · *Error workflow* amb *Error Trigger* per avisar quan falla: https://docs.n8n.io/flow-logic/error-handling/

## 5. Regles programades

- **Jira:** taxa fixa (p. ex. cada 7 dies) o cron, opcionalment amb JQL per decidir sobre quins elements actua. Un flow programat amb **10 fallides consecutives es desactiva sol**. https://support.atlassian.com/cloud-automation/docs/jira-automation-triggers/ · Fus horari: el cron de Jira Cloud corre en **UTC** sense opció de zona (petició oberta AUTO-1712, canvis d'horari d'estiu a mà) — font no oficial / petició: https://jira.atlassian.com/browse/AUTO-1712 (**NO VERIFICAT** a la doc).
- **n8n:** segons, minuts, hores, dies, setmanes (dies de la setmana + hora), mesos (dia del mes; els dies inexistents se salten) o cron. Fus: el del workflow si en té; si no, el de la instància (per defecte America/New_York en autoallotjat). **Execucions perdudes** (des de 2.45.0, planificador durador): per defecte no s'executen; opcions «la més recent» o «la més recent per regla»; marge de gràcia (`N8N_SCHEDULER_MISFIRE_GRACE`, 60 s). https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.scheduletrigger/
- **GitHub Actions:** cron per defecte en UTC; es pot endarrerir en hores de molta càrrega i, si la càrrega és prou alta, **es poden perdre** feines; en repos públics es desactiva després de 60 dies sense activitat. https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
- **Linear:** auto-archive corre aproximadament cada 24 h (https://linear.app/docs/configuring-workflows). **Asana / ClickUp:** disparadors de data (venciment proper o passat) en lloc de cron (https://asana.com/features/workflow-automation/rules); detall de freqüències i fus NO VERIFICAT.

## 6. Identitat de l'actor

- **Jira:** cada flow té *Owner* (per defecte qui el crea; rep els correus d'error) i *Actor* («Changes performed by your flow will be seen as being made by the flow actor»). https://support.atlassian.com/cloud-automation/docs/what-are-rule-details-in-atlassian-automation/ · L'actor per defecte és l'usuari de l'app *Automation for Jira*, amb permisos del rol `atlassian-addons-project-access`; si li falten, la regla falla («Actor does not have permission»). https://support.atlassian.com/jira/kb/automation-error-actor-does-not-have-permission-to-view/ · Un admin de projecte només pot posar-se ell mateix com a actor; l'admin global, qualsevol — font: article de la comunitat d'Atlassian, https://community.atlassian.com/forums/Automation-articles/You-can-now-run-automation-rules-as-a-human-in-Jira-Cloud/ba-p/1498916 (**NO VERIFICAT** a la doc). Habilitar una regla falla si qui l'habilita o l'actor no tenen *Edit Issues* a tot l'abast: https://support.atlassian.com/automation/kb/unable-to-save-the-automation-rule-due-to-error-either-you-or-the-rule-actor
- **Asana:** la regla té propietari; si perd accés o marxa, qualsevol editor pot fer «Become owner». Asana anuncia que les regles passaran a fer servir els **permisos en temps real del propietari** (avui algunes continuen corrent encara que el propietari hagi perdut accés). Les regles amb accions externes (correu, Slack…) usen les credencials del creador i només ell les pot editar. https://help.asana.com/s/article/automation-permission-update-faq *(extracte)*. Si es dona de baixa el creador, el propietari del projecte hereta la regla sense avís (fòrum, NO VERIFICAT): https://forum.asana.com/t/rule-permissions-when-rule-owner-leaves-the-company/1099913
- **ClickUp:** les accions les signa el perfil **ClickBot** «on your behalf» de qui la va configurar; el resultat depèn de l'accés del creador a la llista de destinació. https://help.clickup.com/hc/en-us/articles/6311154533783-ClickBot *(extracte)*. Què passa si el creador marxa: NO VERIFICAT.
- **GitHub Actions:** el `schedule` corre com l'`actor` associat (qui va canviar la branca per defecte o va editar el cron d'un workflow desactivat); els avisos van a qui va tocar el cron per últim cop. https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
- **n8n:** credencials guardades al workflow (no un actor de l'app destí). Fora d'abast del detall.

## 7. Plantilles habituals (agències i equips de servei)

Exemples que les fonts oficials destaquen (no hi ha rànquing públic d'ús — **NO VERIFICAT** quines són «les més usades»):
- Assignar la tasca quan arriba una sol·licitud per formulari; recordatori quan el venciment s'acosta o ha passat; avisar per correu/Slack quan una tasca canvia; moure la tasca quan s'acosta el venciment. https://asana.com/features/workflow-automation/rules
- Moure la incidència a *In Progress* en obrir una PR i a *Done* en fusionar; tancar incidències inactives; arxivar les tancades. https://linear.app/docs/github, https://linear.app/docs/configuring-workflows
- Encaminar entrades noves (de Slack/Asks) a l'equip o responsable segons client o etiqueta. https://linear.app/docs/triage
- Tasca o flow programat sobre una consulta (p. ex. resum setmanal de pendents). https://support.atlassian.com/cloud-automation/docs/jira-automation-triggers/

Equivalents a Whitespring (inferència, no font): client aprova → tasca següent / avís al responsable; client demana canvis → tasca de revisió; sol·licitud nova → tasca a triatge + avís; venciment proper → avís al responsable; hores > 80 % → avís al propietari del projecte; dilluns 9:00 → resum per a un agent.

## 8. Provar abans d'activar

- **Jira:** *Manual trigger* per provar i depurar sobre un element; si es cancel·la el formulari no consumeix quota. https://support.atlassian.com/cloud-automation/docs/jira-automation-triggers/ · Un mode *dry run* oficial: NO VERIFICAT (no trobat).
- **n8n:** execucions de prova manuals amb *data pinning* (reutilitzar la sortida d'un node sense tornar a cridar serveis externs); no s'aplica a producció. https://docs.n8n.io/data/data-pinning/
- **GitHub Actions:** `workflow_dispatch` per llançar a mà. https://docs.github.com/en/actions/concepts/security/github_token
- **Asana / ClickUp / Linear:** cap prova en sec documentada trobada (NO VERIFICAT); Asana permet pausar regles. https://asana.com/features/workflow-automation/rules

## Taula comparativa

| | Linear | Asana | ClickUp | Jira | GitHub Actions | n8n |
|---|---|---|---|---|---|---|
| Constructor general | No | Sí | Sí | Sí | Codi | Graf + codi |
| Abast | Equip | Projecte | Jerarquia | Espai…global | Repo | Workflow |
| Branques | No | Sí | NV | Sí | Codi | Sí |
| Cascada per defecte | — | Sí (regles noves) | NV | **No** (opt-in) | **No** (`GITHUB_TOKEN`) | Sí |
| Fre de bucles | — | NV | NV | 10 → `LOOP` | 3 nivells `workflow_run` | NV |
| Quota | — | NV | 100–250k accions/mes, pausa global | 150–1.000 steps/usuari/mes | minuts de runner | Infra pròpia |
| Registre | — | Activity per regla | Audit log + Activity | Audit log 90 dies | Runs | 14 dies / 10k |
| Actor | NV | Propietari (permisos en temps real, anunciat) | ClickBot en nom del creador | Actor configurable (per defecte app) | `actor` del workflow | Credencials |
| Auto-desactivar | — | NV | Pausa per quota | 10 fallides programades | 60 dies inactiu (públic) | NV |
| Prova | — | NV | NV | Manual trigger | `workflow_dispatch` | Pinning |

NV = NO VERIFICAT.

## Riscos coneguts

1. **Bucles i tempestes.** Una acció que torna a disparar la mateixa o una altra regla (Asana: 19 tasques duplicades; ClickUp: comentari → *task updated*). Les eines que ho resolen bé tallen la cascada **per defecte** (Jira, GitHub) i, a més, tenen un comptador de profunditat/repetició (Jira 10, GitHub 3).
2. **Escriptures sense canvi.** Escriure un valor igual al que ja hi ha genera un esdeveniment fals; la mitigació habitual és no emetre esdeveniment si no hi ha canvi real (tercers; NO VERIFICAT oficialment).
3. **Permisos que es queden enrere.** Asana reconeix que regles han continuat corrent sense que el propietari tingués accés; ho està canviant a permisos en temps real. Jira falla en execució si l'actor perd permisos.
4. **Actor «superusuari».** L'actor per defecte de Jira és una app amb el seu rol propi: tot sembla fet per «Automation for Jira» i pot fer més que la persona que va crear la regla.
5. **Regles orfes.** Quan el creador marxa, la regla canvia de propietari en silenci (Asana, fòrum) o deixa de funcionar.
6. **Quota que ho atura tot.** ClickUp pausa totes les automatitzacions del workspace en superar la quota mensual.
7. **Programació i fus horari.** Cron en UTC sense zona (Jira, GitHub per defecte) → desfasaments amb l'horari d'estiu; execucions perdudes o endarrerides (GitHub); cal decidir què fer amb les perdudes (n8n ho fa explícit).
8. **Registre curt o incomplet.** Retenció limitada (Jira 90 dies, n8n 14 dies) i sense historial d'edicions de la regla (ClickUp).
9. **Fallades repetides invisibles.** Sense avís ni autodesactivació, una regla trencada pot fallar indefinidament (Jira desactiva després de 10 fallides programades i avisa el propietari).

## Proposta de model mínim per a Whitespring

Coherent amb el que el propietari ha CONFIRMAT (disparadors, accions, qui, identitat) i amb els invariants (tot per
`server/services` i `/api/v1`, sense codi arbitrari ni crides a IA, cua sobre PostgreSQL). Tot és INICIAL i es decideix
als tiquets 03–07.

- **Regla** = `trigger` (un tipus d'esdeveniment d'una llista tancada, o una programació) + `conditions` (llista
  plana amb AND sobre camps del catàleg d'esdeveniments: projecte, estat, responsable, llindar %) + `actions`
  (llista ordenada, màxim petit, p. ex. 5; sense branques al MVP: dues regles en lloc d'un *if/else*).
- **Abast:** `project_id` (responsable de projecte) o tota la instal·lació (només admin). La regla mai veu fora del
  que el seu creador veu.
- **Actor = creador**, revalidat **a cada execució** (com el model nou d'Asana, no com l'actor-app de Jira). Si el
  creador perd el permís, és desactivat o deixa de ser responsable, la regla passa a `paused` amb motiu, i s'avisa el
  creador i els admins. Cap traspàs silenciós de propietat: un admin la pot reassignar explícitament (auditat).
  Les accions es fan cridant els mateixos serveis amb un `Actor` marcat `via: automation` + `rule_id`, que queda a
  `audit_events`.
- **Sense cascades per defecte** (com Jira i GitHub): els esdeveniments produïts per una acció d'automatització porten
  `origin = automation` i no disparen regles. Si més endavant cal encadenar, opt-in per regla amb profunditat màxima
  (p. ex. 3) i detector de repetició (p. ex. mateixa regla + mateix objecte més de N cops en M minuts → `LOOP` i pausa).
  Les escriptures sense canvi real no emeten esdeveniment.
- **Execució asíncrona** en una cua a PostgreSQL (`automation_runs`, com `email_outbox`/`calendar_jobs`), amb clau
  d'idempotència (`rule_id` + `event_id`) perquè un esdeveniment no executi dues vegades la mateixa regla; límit de
  ritme per regla (p. ex. execucions/hora) amb estat `throttled`; mai bloquejar l'acció original de l'usuari.
- **Registre visible** per regla: instant, esdeveniment que la va disparar, resultat per acció (`succeeded`,
  `skipped` per condicions, `failed` amb codi estable, `throttled`, `loop`), retenció configurable (p. ex. 90 dies) i
  per API. Les edicions de la regla, a `audit_events`. N fallides seguides (p. ex. 10, com Jira) → `paused` + avís.
- **Programades:** cada dia / setmana (dia) / mes (dia), a una hora local en la **zona horària de la instal·lació**
  (Configuració → General), no cron lliure; dies inexistents (31 de febrer) → últim dia del mes o se salta (decidir al
  tiquet 07); execucions perdudes: com a molt una de recuperació, mai una ràfega. Llindars d'hores: s'avaluen en
  registrar temps i només disparen en creuar el llindar (un cop per llindar); sense pressupost no hi ha % (desconegut ≠
  zero).
- **Accions** només sobre serveis existents: crear/canviar tasca, avís (campana + correu per `email_outbox`), missatge a
  una conversa d'agent, webhook signat (tiquet 01) via `safeFetch`. Res que el client vegi sense passar per publicar
  (proposta si cal).
- **Provar abans d'activar:** `POST …/rules/{id}/test` amb `dryRun` sobre un esdeveniment de mostra o l'últim
  esdeveniment real: retorna condicions avaluades i accions que *faria*, sense efectes (encaixa amb el «proposar ≠
  executar» d'AGENTS.md). Regla nova neix `disabled`.
- **Plantilles** (dades, no codi): les 5–6 equivalents de la secció 7, com a punts de partida a la UI i a l'API.
