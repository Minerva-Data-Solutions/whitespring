# Cas 04 — Coses ben fetes, després de corregir el cas 03, amb rendiment

- **Abast:** `git diff origin/main...HEAD` (PR #36), amb més atenció al que ha canviat des del [cas 03](../03-security-code-ui/astra.md).
- **Lents:** seguretat i privacitat, **rendiment** (servidor, base de dades, navegador), qualitat del codi, interfície i accessibilitat.
- **Jutge:** un de sol (Codex, Astra). Demanat pel propietari el 2026-12-29, després del límit de tres rondes.
- **Decidit, no és una troballa nova:** el mateix que als casos anteriors i el que expliquen les respostes
  ([01](../01-security-code-ui/response.md), [02](../02-security-code-ui/response.md), [03](../03-security-code-ui/response.md)),
  si no hi ha un dany concret que no s'hi digui.

## Mesures

Build de producció i PostgreSQL 18 al mateix ordinador. Dades fictícies d'uns tres anys amb 30 persones: 26.000 cartes,
25.900 penjades o guardades, 1.916 de qui mira i 1.000 notes seves. 60 peticions seguides per ruta, mil·lisegons.

| Ruta | p50 | p95 | Mida |
|---|---|---|---|
| `GET /today` (amb la carta del dia / amagada) | 34 / 22 | 36 / 26 | 11 KB |
| `GET /well-done` pendents, 50 | 9 | 14 | 18 KB |
| `GET /well-done` col·lecció, 50 · la pàgina següent · 6 | 16 · 18 · 18 | 18 · 26 · 26 | 23 · 23 · 3 KB |
| `GET /projects/{id}/well-done`, 50 | 9 | 15 | 22 KB |
| `GET /users/{id}/well-done`, 6 | 13 | 16 | 3 KB |
| `GET /me/private-notes`, 1.000 notes | 18 | 24 | 366 KB |

Trobat i corregit mesurant: cada consulta llegia tot el que havia penjat l'empresa (`isHung`); ara mira carta per carta
(`offset 0`). L'arbre d'un company ha passat de 21 a 13 ms, i les pendents, de 13 a 9.

Navegador (mida comprimida): notes privades 2,8 KB, arbre amb tires 1,8 KB, formulari 4,7 KB, pàgina 3 KB. Desxifrar
1.000 notes, 8 ms; obrir la clau amb la contrasenya (PBKDF2, 600.000 voltes), uns 100 ms: mesurat amb Node, no al navegador.
