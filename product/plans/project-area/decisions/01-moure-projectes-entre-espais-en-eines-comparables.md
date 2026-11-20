## Question

Com resolen eines comparables (Asana, Linear, ClickUp, Jira, Notion, Basecamp, Monday, Teamwork) moure un projecte d'un
espai, equip o carpeta a un altre: qui ho pot fer, què avisen abans de confirmar, què passa amb els membres, els
permisos, les tasques assignades a persones que perden l'accés, el temps registrat i els clients externs?

## Done means

Hi ha una nota a `assets/` amb fonts primàries que respon les preguntes per a cada eina i en treu una recomanació per a
Whitespring.

## Type

research

## Status

closed

## Claimed by

subagent de recerca (2026-11-20)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Recerca feta (2026-11-20), vegeu l'[asset](../assets/01-moure-projectes-entre-espais-en-eines-comparables.md). Les
decisions les pren el propietari als tiquets següents. Resum:

- **Permisos:** la majoria demanen drets als dos costats. Jira demana poder moure a l'origen i crear al destí;
  monday.com, ser propietari del tauler o admin i membre del destí; Asana, ser membre de l'equip de destí.
- **Previsualització:** només Jira ensenya les conseqüències abans de confirmar (assistent amb resum). Linear avisa si
  qui té la tasca no és de l'equip privat de destí. La resta no ho documenta.
- **Qui perd l'accés:** Teamwork reassigna les tasques a «Qualsevol»; Linear les desassigna; Notion simplement treu
  l'accés a tothom en passar a Privat.
- **Hores:** es mouen amb la feina (Teamwork); Harvest les conserva, però les factures vinculades bloquegen el canvi.
- **Desfer i auditoria:** gairebé cap té desfer de debò, i Jira no registra els moviments a l'auditoria.
- **API:** Jira, monday.com, Notion i Teamwork ho permeten; l'API d'Asana no pot canviar l'equip d'un projecte.
- **Proposta per a Whitespring** (per decidir als tiquets 02–04):
  - pot moure qui gestiona el projecte i és membre de l'àrea de destí; a una àrea personal, només el seu propietari;
  - una vista prèvia obligatòria calculada pel servidor (`dryRun`), la mateixa per a la UI i els agents: qui perd
    l'accés, les seves tasques, blocs i hores, el portal i les automatitzacions;
  - bloquejar el pas a una àrea personal si té client, portal actiu, contingut publicat o hores d'altres persones, o si
    algú que perdria l'accés té el temporitzador en marxa;
  - netejar i avisar: desassignar tasques, treure els blocs futurs i els participants que no són de l'àrea de destí;
    les hores es queden; les automatitzacions es pausen, no s'esborren;
  - `version`, `Idempotency-Key` i un registre a l'auditoria; sense desfer automàtic.
- No verificat: Productive.io i l'API de Linear. Asana, ClickUp i monday.com, per resums del cercador de les pàgines
  oficials (no deixaven llegir-les directament).

