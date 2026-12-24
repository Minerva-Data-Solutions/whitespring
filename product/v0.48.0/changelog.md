# Changelog — v0.48.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **planificada**.

## [0.48.0] — sense publicar

### Changed

- **Pestanyes de projecte i Configuració:** el contingut fa servir tota l'amplada de la pàgina.

### Security

- El client d'un projecte amb portal ja no es pot canviar (`409 portal_in_use`).
- Els avisos i correus de client només arriben a qui encara veu el projecte, i ja no porten les primeres paraules d'un missatge sense títol.
- Allò que el client retira no se li pot tornar a ensenyar (`409 file_withdrawn`).
- Les escriptures del client es tornen a comprovar en desar-se.

### Fixed

- Enviar una resposta envia exactament els fitxers de la pantalla (`409 answer_changed`), i treure'n un mentre puja el treu de debò.
- Una resposta mirada continua mirada; una de retirada no es pot tornar a enviar; repetir una resposta de l'equip no torna a avisar ningú.
- Si falla un avís, no es perd cap fitxer ni queda mig enviat.
- Cap bloqueig creuat entre publicar, retirar i les escriptures del client.
- El comptador de converses no llegides surt d'una sola consulta; cada fitxer d'una resposta diu quan es va pujar; «Torna-ho a provar» d'un enllaç de sol·licitud porta a la conversa.
