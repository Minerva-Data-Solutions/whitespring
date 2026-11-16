# Menú i Configuració

## Question

Com han de funcionar el menú principal (barra lateral i menú del mòbil) i la pàgina de Configuració perquè siguin tan còmodes com la resta de l'app? El propietari demana repetir-hi el procés d'auditoria, millora i revisió amb el `nasty-judge` fins a 9,2.

## Done means

Auditoria, canvis aplicats, proves executades (tipus, comportament, e2e amb axe i teclat) i nota del jutge de 9,2 o més per al menú i per a Configuració.

## Type

design

## Status

closed

## Claimed by

Claude (sessió 2026-11-16)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Estat: **CONFIRMAT** pel propietari (2026-11-16: «revisat»). Aplicat i verificat.

### Què fallava (auditoria, nota pròpia 6,5)

- El menú no deia què esperava resposta: calia entrar a Sol·licituds, Propostes i Converses per saber-ho.
- Les dreceres «g + lletra» existien però no es podien descobrir.
- No es podia guanyar amplada per a Planificació o el tauler.
- Al mòbil, el calaix quedava per sota de la barra de pestanyes: el compte i «Tanca la sessió» no s'hi podien tocar; el calaix no gestionava el teclat.
- Configuració eren deu pestanyes planes que barrejaven el que és de cada persona, el que és de l'empresa i el que és per a qui programa, sense cap explicació; no tenien adreça pròpia.
- Persones era una taula que desbordava; Entitats, un formulari sense etiquetes; Avisos, catorze interruptors seguits que no deien que la instal·lació no té correu; Integracions, l'estat en prosa.
- Els canvis immediats (permisos, avisos) tornaven al valor antic mentre es desaven; una llista que no carregava passava per «no n'hi ha».

### Menú

- **Comptadors del que espera**: sol·licituds noves, propostes per decidir i converses sense llegir, comptats pel servidor (`GET /api/v1/me/attention`, cada comptador s'atura a 200). Es refresquen en canviar de pàgina i cada minut amb la pestanya a la vista. Si no es poden refrescar es retiren: cap número és millor que un número vell.
- **Dreceres a la vista**: en passar per un element o enfocar-lo, surt la seva drecera.
- **Rail**: el menú es pot reduir a icones (es recorda per navegador). Cada enllaç conserva el nom per als lectors de pantalla i una etiqueta al costat en passar-hi o enfocar-lo (amb el comptador); un punt a la icona fa de comptador.
- **Compte**: el nom porta als ajustos propis; «Tanca la sessió» és al costat.
- **Mòbil**: el calaix acaba sobre la barra de pestanyes; «Més» passa a «Tanca» i avisa amb un punt si hi ha res pendent a dins. En obrir-lo el focus hi entra, la pàgina de sota queda fora de l'abast, i Esc el tanca i torna el focus a «Més».

### Configuració

- **Dos grups de seccions**, segons el rol: «El meu compte» (Avisos, Calendari, Accés per API) i «Empresa» (General, Àrees, Persones, Entitats de facturació, Tarifes, Agents, Importació, Integracions). Agents surt d'«Accés per API» i té secció pròpia.
- **Navegació pròpia** al costat quan hi ha lloc i un selector quan no (segons l'amplada real de la pàgina, no de la finestra). Cada secció té títol, una frase i **adreça** (`/settings?tab=…`); entrar-hi sense adreça obre l'última secció usada i completa l'adreça, de manera que «enrere» i «endavant» recorren les seccions vistes. L'estat actual és contornejat, per no competir amb el farcit del menú principal.
- **Persones**: «Convida algú» explicat, l'equip com a files amb cada permís etiquetat, «Tu» a la pròpia fila i confirmació abans de desactivar algú (diu què passa: sessions, tokens i calendari).
- **Àrees**: membres com a xips, afegir un membre, «Nova àrea», i l'àrea personal explicada.
- **Avisos**: interruptors agrupats per tema, i un avís quan la instal·lació no té correu (si no se sap, no es diu res).
- **Integracions**: estat com a insígnia amb text (Configurat, Parcial, No configurat).
- **Canvis immediats** (`useAsked`): mentre es desa, el control mostra el que s'ha demanat, no n'accepta un altre, i en acabar mostra el que diu el servidor; «S'està desant…» i «Desat» al costat i per a lectors de pantalla. Els canvis de calendari s'envien un darrere l'altre.
- **Errors de càrrega**: cada llista de Configuració diu que no s'ha pogut carregar i ofereix tornar-ho a provar; mai «no n'hi ha».

### Regles que es mantenen

- Cap regla de negoci al navegador: els comptadors són de l'API i passen pels mateixos permisos que les llistes (un client del portal rep 403; una conversa aliena no compta).
- Tot el text per i18n; res de Minerva al codi.

### Revisió del jutge

Tres rondes: 8,2 → 9,1 → **9,2** (menú 9,3 · Configuració 9,2; cap P0/P1/P2). L'únic P3 de l'última ronda (el calendari de destinació fora de la cua de canvis) també s'ha resolt.

Captures (dades fictícies): abans — [Persones](../assets/captures/03-abans-persones.png), [calaix del mòbil](../assets/captures/03-abans-calaix-mobil.png); després — [Persones](../assets/captures/03-persones.png), [Avisos](../assets/captures/03-avisos.png), [rail](../assets/captures/03-rail.png), [calaix del mòbil](../assets/captures/03-calaix-mobil.png), [Entitats a 1024 px](../assets/captures/03-entitats-1024.png).

Verificació: vegeu `docs/verification.md`.
