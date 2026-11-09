## Question

Què pot veure i fer l'administrador de negoci sobre (a) àrees de treball privades d'empresa de les quals no és membre i (b) l'àrea personal d'un altre usuari? Pot gestionar-ne la pertinença sense veure'n el contingut? Com es concreta la «funció d'administració documentada» del §5.1?

## Done means

Regla escrita com a files de la matriu de permisos (veure llista, veure contingut, gestionar membres, arxivar) per a àrees privades i personals, confirmada pel propietari.

## Type

grilling

## Status

closed

## Claimed by

none

## Blocked by

- none

## Forge

- Gitea: TBD (sense repo)
- GitHub: TBD (sense repo)

## Answer

CONFIRMAT pel propietari (2026-11-09).

| Acció de l'administrador de negoci | Àrea d'empresa (no n'és membre) | Àrea personal d'un altre |
|---|---|---|
| Saber que existeix (nom, membres) | Sí | **No** (ni llistes, ni resums, ni comptadors, ni exportacions) |
| Veure projectes, tasques, blocs, hores, fitxers | No, fins que s'hi afegeix | **Mai** |
| Afegir-hi / treure'n membres (inclòs ell mateix) | Sí — **auditat** i visible als membres de l'àrea | No (l'àrea personal no admet altres membres) |
| Arxivar | Sí, auditat | No |
| En desactivar el propietari | — | Es congela intacta i invisible; es recupera si es reactiva |
| Esborrar | Segons política d'arxiu (fase B) | Només el mateix usuari; l'operador del servidor fora de l'app (documentat) |

- Cada usuari intern té com a molt **una** àrea personal; l'usuari la pot exportar.
- La restricció de temps continua sent global: un temporitzador obert i cap solapament per usuari a tota la instal·lació, incloent-hi l'àrea personal. Els forats al full d'hores d'una altra persona no revelen què hi ha.
- La confidencialitat no cobreix l'operador del servidor (BD, còpies); es documenta a `docs/permissions.md`.
