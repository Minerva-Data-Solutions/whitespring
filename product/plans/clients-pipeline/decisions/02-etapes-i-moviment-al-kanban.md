## Question

Quines etapes inicials té el kanban i què vol dir cadascuna; com es mou un client (a mà, amb teclat o formulari, i si alguna cosa el mou sola, p. ex. tenir un projecte actiu); si perdre o pausar demana motiu; com queda l'historial d'etapes; i on van els clients que ja existeixen (actius amb projecte, inactius)?

## Done means

Etapes, regles de moviment, motius i migració dels clients actuals decidits, sense ambigüitat.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-16)

## Blocked by

- CRM lleuger en eines comparables

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-16): **6 etapes**; només **guanyar un projecte** mou un client sol; **Perdut demana
motiu**; els clients actuals es col·loquen **segons els seus projectes**. La resta és INICIAL, sobre la
[recerca](../assets/01-crm-lleuger-en-eines-comparables.md).

### Etapes (descriuen la relació amb el client)

| Clau | Etapa | Vol dir |
|---|---|---|
| `prospect` | Potencial | Sabem qui és; encara no hi hem parlat |
| `talking` | En conversa | Hi ha hagut una primera reunió o trucada |
| `proposal_sent` | Proposta enviada | Té almenys un projecte plantejat enviat |
| `active` | Client actiu | Té (o ha guanyat) un projecte real |
| `on_hold` | En pausa | Conversa aturada o sense projecte obert, amb intenció de reprendre |
| `lost` | Perdut | No ha anat endavant |

- Ordre fix; noms traduïbles (i18n). «En pausa» i «Perdut» es poden plegar al kanban. Ajustar etapes és FUTUR.
- Un client **inactiu** (`client_accounts.status = inactive`, com ara) no surt al kanban; un filtre «mostra'ls» el
  recupera. Arxivar continua sent la manera de treure'l.

### Moviment

- **A mà**, de quatre maneres equivalents: arrossegar la targeta; el botó **«Mou…»** de cada targeta (menú amb les
  etapes, accessible amb teclat); el camp «Etapa» de la fitxa del client; i la vista de llista. Després de moure,
  anunci a una regió viva («Acme: de Proposta enviada a Client actiu») i el focus torna a la targeta.
- **Sol, només en un cas:** convertir un projecte plantejat en projecte real passa el client a «Client actiu» (si no
  hi era). Cap altre moviment automàtic; les regles d'automatització podran fer-ne més endavant (tiquet 06).
- Cada canvi d'etapa queda a `audit_events` (autor, origen, destinació, motiu) i el client guarda l'instant d'entrada a
  l'etapa actual per mostrar «dies a l'etapa». Concurrència optimista amb `version` (409 `stale`).

### Motius

- **Perdut** demana un motiu d'una llista curta — `price` (preu), `timing` (no és el moment), `competitor` (han triat
  una altra opció), `no_response` (sense resposta), `other` (altres) — i un text opcional. Sortir de Perdut és lliure;
  el motiu antic queda a l'historial.
- **En pausa** admet una data opcional «reprendre el…», que crea un proper pas per al responsable comercial amb aquella
  data (tiquet 04).

### Clients actuals (migració, no destructiva)

| Situació a l'actualització | Etapa |
|---|---|
| Algun projecte `active` o `on_hold` | Client actiu |
| Projectes, però tots `completed` o `archived` | En pausa |
| Només projectes `draft` | En conversa |
| Cap projecte | Potencial |
| Client `inactive` | L'etapa que li toqui pels projectes, però fora del kanban (filtre) |

El responsable comercial inicial és el responsable del projecte obert més recent del client, o ningú (i la fitxa ho
demana) quan no n'hi ha.
