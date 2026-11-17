## Question

Què és un projecte plantejat: camps (nom, descripció, import estimat i moneda, probabilitat?, data prevista, estat), com se suma el valor per columna (només amb permís d'imports, desconegut ≠ 0), què passa quan es guanya (conversió a projecte real) o es perd, i si el client canvia d'etapa sol quan se'n guanya un?

## Done means

Model dels projectes plantejats, del valor del pipeline i de la conversió a projecte decidit.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-16)

## Blocked by

- Etapes i moviment al kanban

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-16): estats **Idea · Enviada · Guanyada · Perduda**; camps **import estimat, hores
estimades i data prevista** (sense probabilitat); valor del pipeline com a **suma per columna** (només amb permís
d'imports); enviar una proposta **no mou** el client sol, només ho **suggereix**. La resta és INICIAL.

### Un projecte plantejat

| Camp | Notes |
|---|---|
| `clientId`, `name`, `description` | Nom obligatori; descripció en Markdown, interna |
| `status` | `idea` · `sent` · `won` · `lost` |
| `estimatedAmount`, `currency` | Import net (decimal, mai float) i moneda (per defecte la de la instal·lació); **només amb permís d'imports**: sense permís, ni es veu ni s'envia a l'API ni a les exportacions; desconegut = buit, no 0 |
| `estimatedMinutes` | Hores estimades (es mostren en hores); opcional |
| `expectedOn` | Data prevista (decidir o començar); opcional |
| `sentOn` | Data en què es va enviar (en passar a `sent`) |
| `lostReason`, `lostNote` | En perdre'l: motiu de la llista curta del tiquet 02 i text opcional |
| `projectId` | En guanyar-lo: el projecte real creat |
| `version` | Concurrència optimista |

- Qualsevol persona de l'equip en crea i edita el text, les hores i les dates; l'import, només qui té permís d'imports.
- Arxivar en lloc d'esborrar. Canvis d'estat i d'import a l'auditoria.

### Guanyar-lo (conversió)

- Botó «Guanyat: crea el projecte»: crea el projecte real en **esborrany** amb el client, el nom, la descripció, la
  moneda, l'àrea que triï la persona i el responsable (per defecte el comercial); amb permís d'imports, l'import estimat
  passa a ser l'**import acordat inicial**, i les hores estimades, el **pressupost en hores** inicial. Sense permís
  d'imports es pot convertir igual, però sense import (desconegut).
- El plantejat queda `won` amb l'enllaç al projecte, i el client passa a «Client actiu» (tiquet 02). Tot en una sola
  transacció i auditat.
- Crear un projecte amb import ja demana permís d'imports avui (i proposta per als agents): la conversió segueix la
  mateixa regla.

### Enviar-lo i perdre'l

- Passar a `sent` desa `sentOn`. Si el client és a Potencial o En conversa, la UI ofereix «Mou el client a Proposta
  enviada» amb un botó; no el mou sola.
- Perdre'l demana motiu; no mou el client (si totes les propostes s'han perdut, la persona decideix si el client passa a
  Perdut).

### Valor del pipeline (només amb permís d'imports)

- **A la targeta:** la suma dels plantejats oberts (`idea` i `sent`) del client, per moneda.
- **A cada columna:** el total per moneda dels clients de la columna i, si n'hi ha, «N sense import» (mai comptats com
  a 0). Sense ponderar (no hi ha probabilitat).
- Sense permís d'imports, cap xifra: només el nombre de propostes obertes.
