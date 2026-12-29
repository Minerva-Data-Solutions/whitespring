# Changelog — v0.49.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-29).

## [0.49.0] — 2026-12-29

### Added

- **Apartat «Coses ben fetes»** (`g b`): el que t'han escrit, el que t'has quedat dels projectes i les teves notes.
- **Cartes per a algú:** qui la rep la penja a l'arbre, se la guarda o la descarta sense que ningú ho sàpiga.
- **Cartes d'un projecte**, a una pestanya nova: les llegeix qui de l'equip el veu, i cadascú se les pot penjar.
- **Notes privades** xifrades al navegador: ni l'administració ni una còpia de la base de dades no les poden llegir.
  S'obren en entrar i es recuperen amb un codi si canvies la contrasenya.
- **Tires a l'arbre**, a Avui i a l'arbre de cada company, que ara s'obre des de «Equip» i des del bosc.
- **Una carta al dia a Avui** i el repàs del divendres. Es poden amagar a Configuració › Temps.
- **API:** `/well-done`, `/well-done/{id}`, `/projects/{id}/well-done`, `/users/{id}/well-done` i `wellDone` a `GET /today`.

### Changed

- **Tancar la sessió, entrar o restablir la contrasenya** en una pestanya torna a carregar les altres, a tota l'app.
- **Si no es pot tancar la sessió**, l'app ho diu; abans semblava que s'havia sortit.
- **Restablir la contrasenya** avisa que les notes privades demanaran el codi de recuperació.
- **API:** `POST /password-resets/peek` diu també si el compte és de l'equip (`isTeam`).

### Fixed

- **Llista ràpida:** en moure un element a un dia plegat amb el teclat, el focus de vegades es perdia. Ja passava abans.
