# Changelog — v0.45.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-23).

## [0.45.0] — 2026-12-23

### Added

- **Qui ha fet cada avís:** a la campana, les inicials de la persona o del client en un cercle, les de l'agent en un
  quadrat, i el logotip de l'empresa quan ho ha fet la instal·lació sola (un venciment, una regla). El nom surt escrit al
  costat de la data; si no és ningú, «Automàtic». Al portal, el client hi veu sempre l'empresa, mai una persona de l'equip.
- `actor` (`name`, `kind`: `person`, `agent` o `client`; `null` si és automàtic) a `GET /api/v1/me/notifications`.
- Migració `0063_notice_actor`, només additiva (`notifications.actor_id`): també omple els avisos que ja hi havia quan el
  registre que tenen al darrere diu qui va ser. Cap variable nova.
- **Canviar el nom d'un agent**, a Configuració › Agents. L'API ja ho permetia; la pantalla, no. El nom nou surt també als
  avisos antics.

### Changed

- **Configuració › Agents:** cada agent és una targeta amb el responsable i els permisos escrits; «Configura» obre el nom,
  el responsable, què pot fer (cada permís, explicat), els tokens i desactivar-lo. Els desactivats van al final, i
  desactivar demana confirmació perquè talla tots els tokens. Crear-ne un és un botó, no un formulari sempre obert.
- **Compilació de la imatge:** Nuxt es compila amb Node en lloc de Bun, sense mapes de codi del servidor i amb prioritat
  baixa. El pic de memòria passa de 6,7 GB a uns 2,5 GB: el 2026-12-23 una compilació va deixar sense resposta el servidor
  uns 12 minuts.

### Animacions

Triades amb les regles d'`animate` i `find-animation-opportunities`: només `opacity` i transformacions, amb les corbes i
durades que l'app ja tenia, i sense moviment si la persona demana moviment reduït.

| On | Què fa | Per què |
|---|---|---|
| Campana | s'obre des del seu botó, com la resta de menús (140 ms) | era l'únic desplegable que apareixia de cop |
| Avís nou amb la pàgina oberta | la campana es gronxa un cop (600 ms) | es nota que ha arribat alguna cosa |
| Avís llegit | el punt s'encongeix i s'esvaeix (180 ms) | es veu què ha canviat |
| Lliscar un avís i deixar-lo a mitges | la fila torna al lloc (180 ms) | abans saltava |
| Missatges emergents | marxen cap a la vora d'on venen (140 ms) | abans desapareixien |
| Configuració d'un agent i menús «Més accions» | es despleguen des del botó (140–180 ms) | es veu d'on surten |
| Bosc de l'equip | els arbres pugen un darrere l'altre (300 ms, 40 ms entre arbres) | s'obre de tant en tant |

**Descartades:** el cercador, les dreceres i moure's entre files (es fan servir contínuament, o amb el teclat), els gràfics i
les xifres (són dades que es llegeixen) i el canvi de pàgina.
