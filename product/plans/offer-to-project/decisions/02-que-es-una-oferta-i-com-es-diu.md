## Question

Quin objecte és l'«oferta» comercial (el projecte plantejat, el pressupost o tots dos), com es diu a la UI sense xocar amb «Propostes» dels agents, i des d'on es veu el fil oferta ↔ pressupost ↔ projecte ↔ client.

## Done means

Està decidit l'objecte, el nom visible i on es mostra l'origen d'un projecte.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-11)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer
CONFIRMAT pel propietari (2026-12-11), pregunta del nom; la resta, CONFIRMAT pel propietari (2026-12-11: «agafar les de per defecte»):

- **Objecte:** l'oferta és el **projecte plantejat** (`planned_projects`); el pressupost de comptabilitat n'és el
  document amb imports, opcional, i ja s'hi lliga (`quotes.planned_project_id`). Cap objecte nou.
- **Nom:** «Projecte plantejat» passa a **«Oferta»** a tota la UI (pipeline, fitxa del client, diàlegs, avisos, ajuda).
  L'API no canvia (`/api/v1/planned-projects`): el contracte v1 no es trenca. «Propostes» continua sent la safata
  d'aprovació dels agents.
- **Tipus d'oferta:** és la plantilla triada (Formació, Desenvolupament…); cap camp «tipus». Filtre per plantilla al
  pipeline.
- **Fil visible:** la fitxa del projecte té un bloc «Origen» (oferta, client, plantilla i, només amb la marca de
  comptabilitat, els pressupostos); l'oferta guanyada enllaça al projecte.
