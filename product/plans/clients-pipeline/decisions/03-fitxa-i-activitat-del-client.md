## Question

Què guarda la fitxa comercial d'un client i cada entrada d'activitat (reunió, trucada, nota, correu enganxat): camps (data, assistents de l'equip i del client, resum, acords), si es poden editar o només afegir, si porten adjunts, qui veu què (tot l'equip; àrea personal i privacitat dels contactes) i com es busca?

## Done means

Model de la fitxa i de les entrades d'activitat decidit, amb les regles d'edició i de visibilitat.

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

CONFIRMAT pel propietari (2026-11-16): les entrades d'activitat les poden **editar l'autor i l'administració**
(auditat, i s'arxiven en lloc d'esborrar-les); assistents = **persones de l'equip i contactes del client** (amb alta
ràpida de contacte); **adjunts més endavant**; fitxa comercial **mínima**, que s'anirà ampliant. La resta és INICIAL.

### Fitxa comercial del client (sobre el `client_accounts` actual)

| Camp | Notes |
|---|---|
| `stage`, `stageChangedAt`, `lostReason`, `lostNote` | Tiquet 02 |
| `salesOwnerId` | Responsable comercial: una persona de l'equip (mai un agent); pot quedar buit i la fitxa ho assenyala |
| `source` | Origen, d'una llista curta: `referral` (recomanació), `website`, `social` (xarxes), `event`, `other`; opcional |
| `website` | Una URL opcional (es mostra com a enllaç extern) |

Es manté tot el que ja té el client (nom, raó social, NIF, correu, telèfon, notes, contactes, enllaços externs).
Sector, mida, xarxes i etiquetes: FUTUR, quan calguin.

### Entrada d'activitat

| Camp | Notes |
|---|---|
| `kind` | `meeting` (reunió), `call` (trucada), `note` (nota), `email` (correu enganxat) |
| `occurredAt` | Instant (UTC); per defecte ara; es pot posar enrere |
| `subject` | Opcional: títol de la reunió o assumpte del correu |
| `body` | Text en Markdown (HTML cru i imatges desactivats, com al portal); per als correus, el text enganxat |
| `emailDirection` | Només als correus: `received` o `sent` |
| `userIds`, `contactIds` | Assistents: persones de l'equip i contactes del client (el formulari permet crear-ne un de nou al moment) |
| `plannedProjectId` | Opcional: si parla d'un projecte plantejat concret (tiquet 05) |
| autor, `createdAt`, `version` | Automàtics |

- **Editar:** l'autor i l'administració, amb `version` (409 `stale`); cada edició queda a `audit_events` (quins camps,
  no el text). **Arxivar** en lloc d'esborrar: deixa de sortir a la línia de temps però es conserva.
- **Ordre i vista:** línia de temps del client, la més recent a dalt, barrejada amb els canvis d'etapa i els propers
  passos fets (tiquet 04), amb filtre per tipus.
- **Cerca:** la paleta ⌘K troba clients pel nom (com ara); dins la fitxa, filtre per text i tipus. Cercar dins de totes
  les activitats de tots els clients: FUTUR.
- **Qui ho veu:** tot l'equip intern (mapa). Mai el portal ni cap usuari de client, ni per API amb un token de client.
  Els agents: tiquet 06.
- **Adjunts:** FUTUR; mentrestant, enllaços dins del text.
