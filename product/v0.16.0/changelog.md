# Changelog — v0.16.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **planificada** (2026-11-20).

## [0.16.0] — sense publicar

### Added

- Canviar l'àrea d'un projecte: «Mou a una altra àrea…» a la fitxa del projecte, amb un resum abans de confirmar de qui el deixarà de veure, qui el veurà de nou i què es netejarà; el mateix per API i agents ([brief](../features/project-area.md)).
- Servei i API (OR-1): `POST /api/v1/projects/{id}/move` amb `preview: true` diu qui deixarà de veure el projecte, qui el veurà de nou, què es netejarà i què ho impedeix, sense canviar res. Sense `preview` el mou (amb `version` i `Idempotency-Key`): desassigna les tasques obertes de qui perd l'accés, n'esborra els blocs futurs, en pausa les regles i l'avisa; les hores no es toquen. Un temporitzador en marxa, i cap a l'àrea personal el portal obert o les hores d'altres, ho impedeixen. Tot queda a l'auditoria. Els agents ho proposen i una persona ho aprova. `PATCH /projects/{id}` amb `areaId` segueix les mateixes regles.
- Diàleg a la fitxa (OR-2): a «Edita», la targeta «Àrea» té «Mou a una altra àrea…». Tries l'àrea i el diàleg diu qui el deixarà de veure (i què se'ls neteja), qui el veurà de nou i, si no es pot, per què; «Mou el projecte» queda desactivat fins que es pot.
- Accessibilitat (OR-3): el diàleg, amb el resum i amb el motiu de bloqueig, passa axe sense violacions a escriptori i a mòbil, en clar i en fosc, i tot el recorregut (obrir-lo, Esc, triar l'àrea, moure i tornar al botó) es pot fer només amb el teclat.

### Changed

- `PATCH /api/v1/projects/{id}` amb `areaId` ja no mou el projecte sense comprovar res: segueix les regles de `POST /projects/{id}/move` (pot respondre `409 move_blocked` o `403 area_not_member`, i els agents ho han de proposar). Abans tampoc no quedava a l'auditoria.
- Documentació (OR-4): `docs/` descriu com moure un projecte d'àrea (spec de producte, permisos, integracions, decisions, desplegament i verificació de A04 i A19).
- Proves: els blocs solapats d'avui del seed de l'e2e van a la tarda; en dilluns tapaven el bloc del matí que arrossega la prova tàctil. L'e2e complet, 539 en verd.

### Notes

- Sense migració, variable d'entorn ni dependència noves. Una ruta nova: `POST /api/v1/projects/{id}/move` (227 camins a l'OpenAPI). Un tipus d'avís nou, `project_moved`.
