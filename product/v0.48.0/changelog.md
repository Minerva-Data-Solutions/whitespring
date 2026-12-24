# Changelog — v0.48.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-24).

## [0.48.0] — 2026-12-24

### Added

- **Inici del client:** «Et toca a tu» amb la data, com va en una frase, camí de fites, novetats, enllaços i persona de contacte.
- **Peticions al client:** fitxers, fotos, un text o una resposta curta, amb data; el client les envia des del mòbil i les pot retirar fins que l'equip les mira.
- **Versions que són una web**, aprovació opcional, data de resposta, comparar amb l'anterior i veure imatges a pantalla completa.
- **Fitxers i Converses** al portal, amb «Baixa-ho tot» (ZIP), missatges no llegits i «Torna'n a parlar».
- **Recordatoris** manuals, com a molt un al dia per element.
- **Previsualització** del portal tal com el veu el client, i tal com quedarà.
- **Pausar el portal:** el que es publica mentrestant s'entrega un sol cop en reobrir.
- **Pestanya «Portal» del client:** qui hi entra, invitacions pendents i de qui és el torn a cada projecte (`GET /clients/{id}/portal`).
- **Correu d'ajuda** a Configuració, per als projectes acabats sense persona de contacte.

### Changed

- **Publicar:** l'equip tria els esborranys i els publica junts; el client rep un sol correu.
- **Una sola pestanya «Portal» al projecte** en lloc de les cinc de «Client»; els enllaços antics hi porten.
- **Primera obertura en un pas:** què feu, què hi surt i qui ho veurà.
- **Convidar una adreça ja convidada** substitueix la invitació anterior.
- **Pestanyes de projecte i Configuració:** el contingut fa servir tota l'amplada de la pàgina.
- **API:** descartar un esborrany i publicar des de l'app diuen quina `revision` s'ha mirat; una de canviada respon `409`.

### Security

- El client d'un projecte amb portal ja no es pot canviar (`409 portal_in_use`): el de l'empresa nova hauria vist el de l'anterior.
- Els avisos i correus de client només arriben a qui encara veu el projecte, i ja no porten les primeres paraules d'un missatge sense títol.
- Allò que el client retira no se li pot tornar a ensenyar (`409 file_withdrawn`).
- Les escriptures del client es tornen a comprovar en desar-se.
- Una proposta d'un agent publica exactament el que hi havia quan es va fer, o res.
- Una resposta entregada en reobrir tampoc porta les primeres paraules d'una sol·licitud sense títol.
- Una invitació substituïda, revocada o caducada ja no s'envia per correu.
- En un projecte canviat de client abans d'aquesta versió, el client nou ja no veu qui havia aprovat una versió ni quan: l'aprovació torna a ser pendent.

### Fixed

- Enviar una resposta envia exactament els fitxers de la pantalla (`409 answer_changed`), i treure'n un mentre puja el treu de debò.
- Una resposta mirada continua mirada; una de retirada no es pot tornar a enviar; repetir una resposta de l'equip no torna a avisar ningú.
- Si falla un avís, no es perd cap fitxer ni queda mig enviat.
- Cap bloqueig creuat entre publicar, retirar i les escriptures del client.
- Un text desat des d'una altra pestanya ja no s'envia en lloc del que es veu (`revision`, `409 answer_changed`).
- Passar algú de «tots els projectes» a una llista no li treu els projectes que qui ho canvia no veu.
- Descartar l'esborrany de «Com va» o del contacte fa que un editor obert d'abans rebi `409 stale`.
- Recuperar un fitxer arxivat entrega la resposta que hi esperava.
- «No cal resposta» d'un missatge vell ja no torna a obrir el que s'havia tancat després.
- El número de la versió «que es prepara» és el que tindrà de debò.
- Repetir la creació d'una petició ja descartada respon `404`.
- La pestanya «Portal» del client fa menys consultes amb molts projectes.
- Els diàlegs de publicar i d'obrir avisen quan hi ha més de 50 canvis triats.
- L'ajuda de dreceres (`?`) ja no fa saltar un avís intern en carregar les pàgines de l'equip.
- Un projecte sense portal (sense client o personal) conserva a la vista els esborranys i el que s'havia publicat.
- «Què s'ha publicat» deixa llegir sencera una novetat llarga, també si s'ha retirat.
- Un esborrany que algú altre canvia mentre revises perd la marca i t'ho diu: no es publica sense haver-lo mirat.
- Respondre en un fitxer mentre algú l'arxiva ja no perd l'avís: surt quan el fitxer torna.
- La llista de converses diu si la versió aprovada s'ha retirat, i els missatges i les decisions s'ordenen amb un sol rellotge.
- **Teclat (ja passava a la v0.46.0):** moure una cosa de la llista ràpida a un altre dia no perd el focus, i les fases de «Prepara el projecte» es poden recórrer amb el teclat al mòbil.
