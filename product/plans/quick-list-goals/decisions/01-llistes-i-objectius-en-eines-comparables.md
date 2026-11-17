## Question

Com resolen les eines de llista diària i d'objectius (Things 3, Todoist, Microsoft To Do «El meu dia», Sunsama, Akiflow,
Linear cycles, Asana Goals, Notion, Basecamp) la llista per dies, l'arrossegament del que no s'ha fet, l'ordre dins
del dia, la separació entre llista personal i feina de projecte, i els objectius setmanals o mensuals (propietari,
període, mesura del progrés, desglossament, què passa en acabar el període)? I com ho fan accessible (reordenar i
moure de dia sense ratolí)?

## Done means

Asset amb els patrons comuns, les trampes conegudes (p. ex. llistes que s'acumulen sense fi) i una proposta de model
per a Whitespring, a punt per decidir els tiquets següents.

## Type

research

## Status

closed

## Claimed by

Claude (subagent de recerca, 2026-11-17)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

Asset: [01-llistes-i-objectius-en-eines-comparables](../assets/01-llistes-i-objectius-en-eines-comparables.md)

## Answer

Recerca feta (2026-11-17), vegeu l'asset. Les decisions les pren el propietari als tiquets següents. Resum:

- Dues famílies d'arrossegament: Things, Todoist i Microsoft To Do **no mouen la data** (el vençut es queda a Today, surt a «Overdue» amb un botó per reprogramar-ho tot, o només es suggereix l'endemà); Sunsama, Akiflow i Linear **la mouen sols** (Sunsama a mitjanit, amb un cercle amb els dies seguits arrossegats; Akiflow amb «2d ago» en vermell).
- Trampa principal: la llista que creix sense fi. Sunsama arxiva sol el que porta més de 4 dies arrossegant (configurable 1–14), Todoist reprograma en bloc, To Do comença cada dia de zero, Things demana revisar-ho cada matí.
- L'ordre dins del dia és manual a totes; Todoist i Akiflow permeten ordenar per prioritat, projecte o data. La llista del dia és una vista personal; la feina de projecte continua vivint al projecte.
- Objectius: tres mesures (binari a Sunsama; comptador amb meta a Todoist i Asana; fets/totals a To Do, Linear i Asana automàtic). Basecamp rebutja fets/totals perquè les llistes creixen. En acabar el període ningú infereix l'èxit: Sunsama ofereix «Carry over» o «Extend», Asana tanca amb achieved / partial / missed / dropped. La setmana comença on digui la configuració.
- Accessibilitat: dreceres semàntiques per moure (Things `⌘T`/`⌃]`, Sunsama `D`) i amunt/avall per reordenar; l'APG proposa botons Amunt/Avall amb `Alt ↑↓`, focus a l'element mogut i regió *live*.
- Proposta inicial (secció 6): element privat del propietari amb `day` (o sense dia), `plannedOn`, ordre manual, `doneOn` i `goalId` opcional; **arrossegament calculat a la lectura** (dia civil de la zona de l'empresa, grup «D'abans» amb «arrossegat N dies», «Porta-ho tot a avui», «Cal decidir» a partir de 5 dies, mai arxivat sol); objectiu `company` o `personal`, setmana ISO o mes, mesura `items` / `counter` / `binary` («sense mesura», mai 0 %), tancament explícit i «Portar al període següent».

