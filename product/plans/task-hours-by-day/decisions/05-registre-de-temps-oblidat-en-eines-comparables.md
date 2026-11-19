## Question

Com resolen Toggl Track, Clockify, Harvest, Everhour, Timely, Tempo (Jira), Productive.io i Kimai afegir temps passat que no es va cronometrar: entrada en full d'hores (graella setmanal de durades), entrada amb hora d'inici i final, «omple el forat» o hora proposada després de l'última entrada, repartir un total entre diversos dies, i com tracten solapaments, dies sense res, l'hora d'inici per defecte i el redondeig? Com ho fan ràpid amb el teclat?

## Done means

Asset amb la comparativa amb fonts primàries, els patrons de l'hora per defecte i del repartiment entre dies, i una proposta concreta que encaixi amb les sessions de Whitespring (sense solapaments, mai futures).

## Type

research

## Status

closed

## Claimed by

Claude (subagent de recerca, 2026-11-19)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

Asset: [05-registre-de-temps-oblidat-en-eines-comparables](../assets/05-registre-de-temps-oblidat-en-eines-comparables.md)

## Answer

Recerca feta (2026-11-19), vegeu l'asset. Les decisions les pren el propietari als tiquets següents. Resum:

- **Dos models.** Unes eines només guarden durades (Harvest per defecte, Everhour, Tempo); les altres, sessions amb
  inici i final (Toggl, Clockify, Timely, Kimai). Aquestes s'inventen l'hora d'una durada escrita al full setmanal:
  Toggl busca un forat i, si no, les 08:00; Clockify, l'inici de jornada del perfil (09:00); Kimai, una hora fixa.
- **Omplir forats:** només Toggl ho documenta (forat entre entrades, si no a partir de les 8 i mai passant de
  mitjanit). El mode manual de Clockify comença la següent on acaba l'anterior.
- **Repartir un total entre dies:** cap eina fa «6 h → 3/2/1». Tempo posa la mateixa quantitat cada dia d'un
  interval; la resta, una casella per dia.
- **Solapaments:** Kimai els pot prohibir; Toggl els permet i els marca. Cap eina documenta què passa quan una
  durada no hi cap.
- **Teclat:** Tab recorre els dies; durades en format lliure (`2h`, `2:30`, `1.5`); Productive accepta `9-17` i `9-`
  («de 9 fins ara»).
- **Desar:** casella per casella (Kimai, la setmana sencera). Cap eina documenta vista prèvia ni tot o res.
- **Límits i altri:** data de bloqueig que fixa l'admin; per a altri cal ser admin o gestor; només Productive i
  Clockify (Enterprise) documenten auditoria.
- **Marcar «afegit després»:** només Toggl, posant-ho a la descripció (anti-patró).
- **Proposta:** «Afegeix temps fet» a la tasca i a Temps, amb files dia + durada + hora opcional (el total, opcional,
  només ajuda a omplir les files); hora per defecte calculada al servidor: al final de l'última sessió del dia o al
  primer forat on hi càpiga, en un dia buit una hora d'inici de jornada nova a la configuració (09:00), avui mai
  passat de l'hora actual; una fila que no hi cap falla amb un codi (`no_gap`, `crosses_midnight`, `future_interval`,
  `overlap`) sense moure res; ruta en lot amb vista prèvia i tot o res en una transacció; per a altri, mateixes regles
  que ara; `source: 'manual'` sense marca nova; sense data de bloqueig (FUTUR).

