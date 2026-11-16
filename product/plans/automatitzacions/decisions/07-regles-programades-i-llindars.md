## Question

Regles programades i llindars decidits, sense ambigüitat de fus horari ni de dades desconegudes.

## Done means



## Type

- Forma d'una regla

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-16)

## Blocked by

Com funcionen les regles programades i els llindars: freqüències (dia, setmana, mes, hora), fus horari de la instal·lació o de l'autor, què passa amb una execució perduda (servidor aturat), com es calcula «hores sobre un % del pressupost» (pressupost revisat, sense pressupost = mai) i qui pot fer servir llindars que depenen de dades financeres?

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-16): dia 29–31 = **últim dia del mes**; **una sola execució de recuperació** si
s'ha perdut en les últimes 24 h; venciment proper = **N dies (0–14), avaluat cada matí**; el llindar d'hores torna a
disparar **un cop per revisió de pressupost**. La resta és INICIAL.

### Regles programades (`schedule.fired`)

- Freqüències: **cada dia**, **cada setmana** (un o més dies de la setmana) o **cada mes** (un dia de l'1 al 31), a
  una hora `HH:MM`. Sense cron lliure ni «cada hora».
- Sempre en el **fus horari de la instal·lació** (Configuració → General); `scheduledFor` és la data i hora local.
- Dia 29, 30 o 31 en un mes que no en té: l'**últim dia** del mes.
- Canvi d'hora: una hora local que no existeix (primavera) s'executa al primer minut vàlid; una que es repeteix
  (tardor), només la primera vegada.
- Execucions perdudes (servidor aturat, planificador apagat): en tornar, **com a molt una** de recuperació si la que
  tocava és de les últimes 24 h; les més antigues se salten i el registre ho diu. Mai una ràfega.
- Una programada d'àmbit de projecte porta el `projectId` de la regla; una d'instal·lació, cap. Accions que necessiten
  una tasca de l'esdeveniment (`task.update`, `assignee: event`) no es poden fer servir amb una programada (400 en
  desar).

### Venciments (`task.due_soon`, `task.overdue`)

- Paràmetre de la regla `days` de **0 a 14** per a `task.due_soon` (0 = venç avui).
- El planificador els avalua **un cop al dia a les 08:00** de la instal·lació (amb la mateixa recuperació de 24 h).
- `task.due_soon`: tasques no fetes ni cancel·lades amb `dueDate` = avui + `days`. `task.overdue`: `dueDate` < avui.
- **Un sol cop per regla, tasca i data de venciment**: si la data canvia, la tasca torna a poder disparar amb la data
  nova; si no canvia, no es repeteix cada dia.

### Llindar d'hores (`project.hours_threshold_crossed`)

- Paràmetre `percent`: enter de **1 a 200**.
- Càlcul: minuts de **sessions tancades** del projecte (totes les persones) sobre `budgetMinutes` de la **revisió de
  pressupost vigent**. Sense pressupost en hores, no hi ha percentatge i no dispara mai (desconegut ≠ zero). Mai fa
  servir imports.
- S'avalua quan es tanca, es crea, s'edita o s'esborra una sessió del projecte i quan es crea una revisió de
  pressupost.
- Dispara quan el percentatge **passa de sota a igual o per sobre** del llindar, **un cop per regla, llindar i
  revisió**: si una revisió amplia el pressupost i es torna a creuar, avisa de nou; si una revisió el redueix i el
  projecte ja hi és per sobre, dispara en aquella revisió. Pujar i baixar per edicions dins de la mateixa revisió no
  repeteix l'avís.
