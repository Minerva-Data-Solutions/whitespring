## Question

Com resolen un CRM lleuger les eines que fan servir els equips de serveis (Pipedrive, HubSpot CRM gratuït, Folk, Attio, Notion com a CRM): etapes per defecte d'un pipeline de clients, què guarda una reunió o una trucada, com es gestionen els propers passos i els recordatoris, què passa amb els clients perduts o en pausa, com es mostra el valor del pipeline, i com fan accessible el kanban (alternativa al drag-and-drop, teclat, lectors de pantalla)?

## Done means

Asset amb els patrons comuns, els camps mínims i les trampes conegudes, i una proposta d'etapes i de fitxa per a Whitespring, a punt per decidir els tiquets següents.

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

Asset: [01-crm-lleuger-en-eines-comparables](../assets/01-crm-lleuger-en-eines-comparables.md)

## Answer

Recerca feta (2026-11-16), vegeu l'asset. Les decisions les pren el propietari als tiquets següents. Resum:

- Pipedrive, HubSpot, Folk i Attio posen l'**oportunitat** a la targeta; només el CRM fet amb Notion (guia oficial) posa el **client**, com Whitespring. Per tant les etapes han de descriure la relació i el guanyat/perdut viu als projectes plantejats.
- Etapes per defecte: HubSpot en té 7 amb probabilitat (20–100 %), Attio 4 (Lead, In Progress, Won, Lost), Pipedrive un exemple de 5 (noms NO VERIFICATS a l'ajuda oficial), Notion Lead/Prospect/Active/Inactive.
- Perduts: Pipedrive i HubSpot demanen motiu, lliure per defecte o d'una llista; HubSpot el pot fer obligatori a l'etapa. L'historial d'etapes és de pagament a HubSpot i Attio.
- Activitat: el mínim comú és tipus + data(-hora) + text + persones; resultat, durada i adjunts són opcionals o depenen del pla.
- Propers passos: tasca futura amb data, responsable i enllaç; Pipedrive marca a la targeta endarrerit / avui / **sense activitat**; recordatoris per correu o app (HubSpot: a l'hora o 1 h abans; resum diari). Trampa: a HubSpot una tasca vençuda deixa de comptar com a propera activitat, i Attio no avisa de tasques creades per API.
- Valor: el ponderat només té sentit amb previsió (fora d'abast); cap eina documenta com separa «sense import» de 0. Proposta: suma sense ponderar per moneda, amb «N sense import».
- Accessibilitat: cap eina documenta alternativa de teclat al kanban; Atlassian recomana un botó-menú «Moure…» per targeta, diàleg si cal més dades, regió live amb origen i destinació, focus restaurat i evitar fletxes.
- Proposta inicial: 6 etapes (Potencial, En conversa, Proposta enviada, Client actiu, En pausa, Perdut amb motiu de llista), camps mínims de targeta, activitat i proper pas a la secció 8 de l'asset.
