## Question

Com modelen les regles d'automatització eines comparables (Linear, Asana, ClickUp, Jira Automation, GitHub Actions, n8n): forma disparador–condicions–accions, com eviten bucles i cascades, límits d'execució, registre d'execucions visible, regles programades i fusos horaris, què passa quan l'autor perd permisos, i quines plantilles fan servir més els equips de serveis?

## Done means

Asset amb els patrons comuns, els riscos coneguts (bucles, tempestes, permisos) i una proposta de model mínim, a punt per decidir la forma de les regles.

## Type

research

## Status

closed

## Claimed by

Claude (subagent de recerca, 2026-11-16)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

Asset: [02-models-de-regles-en-eines-comparables](../assets/02-models-de-regles-en-eines-comparables.md)

## Answer

Recerca feta (2026-11-16), vegeu l'asset. Les decisions les pren el propietari als tiquets següents. Resum:

- Forma comuna: disparador → condicions → accions, amb abast per projecte/equip (Asana, Linear) o configurable fins a global només per a l'admin (Jira); Asana i Jira tenen branques, Linear només automatismes fixos i triage rules.
- Cascades: Jira i GitHub les tallen per defecte (*Allow rule trigger* opt-in; `GITHUB_TOKEN` no dispara workflows) i hi afegeixen frens (Jira atura amb `LOOP` a les 10 repeticions; `workflow_run` màxim 3 nivells). Asana permet encadenar per defecte i hi ha bucles reportats.
- Identitat: Jira separa propietari i actor (per defecte l'app *Automation for Jira*); Asana passa a permisos en temps real del propietari i permet «Become owner»; ClickUp signa com a ClickBot en nom del creador.
- Quotes: Jira 150–1.000 steps/usuari/mes; ClickUp 100–250.000 accions/mes i pausa global en superar-les; Asana sense xifres oficials verificables.
- Registre: Jira 90 dies amb estats `SUCCESS`/`FAILURE`/`LOOP`/`THROTTLED`… i correu al propietari; n8n 14 dies; Jira desactiva una regla programada després de 10 fallides seguides.
- Programades: cron en UTC (Jira, GitHub per defecte) amb problemes d'horari d'estiu; n8n fa explícit el fus i què fer amb les execucions perdudes.
- Proposta mínima (INICIAL): llista tancada de disparadors, condicions AND, accions ordenades sense branques, actor = creador revalidat a cada execució (pausa si perd permisos), sense cascades, cua idempotent a PostgreSQL, registre per regla, programació en la zona de la instal·lació i prova amb `dryRun`.
