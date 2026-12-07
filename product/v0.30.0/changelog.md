# Changelog — v0.30.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **en construcció** (OR-1–OR-6 a la branca
`claude/project-health`, en revisió; sense publicar).

## [Unreleased]

### Added

- **Salut dels projectes:** cada projecte en esborrany, actiu o en pausa diu si «Va bé», està «En risc», «Fora de pla»
  o és «No avaluable», amb els motius; vuit senyals amb regles explícites al servidor i l'avanç per estimació feta, mai
  per hores ([brief](../features/project-health.md), [spec](../specs/project-health.md)).
- **Cartera** a Projectes (`?tab=portfolio`, filtres d'estat i responsable a l'adreça), pitjor primer; **insígnia** de
  salut a la llista de Projectes; targeta **Salut** al Resum del projecte, amb els senyals enllaçats on es resolen.
- **Reconèixer un senyal** (el responsable o un admin, només persones) amb motiu i data fins a 30 dies; torna sol si
  caduca o empitjora; «Retira». Auditat sense el motiu.
- **Avís `project_health`** al responsable quan la salut empitjora fins a en risc o fora de pla (un cop al dia per
  projecte com a molt, push per defecte) i activador **`project.health_worsened`** (`params.level`), amb una plantilla
  del catàleg per avisar el responsable.
- **Llindars** a Configuració → Salut dels projectes (admin), amb «Restaura els valors per defecte».
- **Avaluació periòdica** al scheduler: cada projecte com a molt un cop per hora, 200 per tic.
- **API:**
  - `GET /projects/health` (cartera: `level`, `ownerId`/`me`, `limit` ≤ 200, `cursor`).
  - `GET /projects/{id}/health` (detall amb senyals, valor, llindar i fins a 20 elements).
  - `GET /projects/{id}/health/changes` (canvis de nivell de la lectura d'equip).
  - `POST /projects/{id}/health/acknowledgements` (`personOnly`, `Idempotency-Key`) i
    `DELETE /projects/{id}/health/acknowledgements/{signal}` (`personOnly`).
  - Les tres lectures, eines MCP del grup `Projects`; l'assistent les troba amb «com van els projectes?».
  - Errors nous: `signal_not_active`, `already_acknowledged`, `invalid_until`.
- **Dades:** migració 0051 (`project_health`, `project_health_changes`, `project_health_acks`,
  `instance_settings.health_thresholds`, `tasks.status_changed_at`) i 0052 (`instance_settings.version`), additives.

### Changed

- **Respostes ampliades (additiu):**
  - `Today.summary.projectsAtRisk`; `Today.attention[]` amb `kind: 'project_health'` (els meus projectes fora de pla o
    en risc, fins a 5) i el camp `signal` (nul per als altres tipus); l'ordre d'atenció és alta, mitjana, baixa.
  - `WeeklySummary.healthChanges` (canvis de nivell de la setmana, sense la primera lectura).
  - `healthLevel` a cada projecte de `GET /projects` (lectura d'equip desada).
  - `Settings.healthThresholds` i `Settings.version`; `PATCH /settings` accepta `healthThresholds` (null = per defecte)
    i una `version` opcional (antiga → 409 `stale`).
  - `Task.statusChangedAt`.
  - Catàleg d'automatitzacions: `params: 'level'` i el tipus de camp `health_level`.
- Avui: «Necessita atenció» inclou els meus projectes en risc i «Veure'ls tots a la cartera».
- Preferències d'avisos: `project_health` a «La teva feina».
