# Finestra amb l'app web i un sol inici de sessió

## Question

Després de provar la 0.1 (només barra de menús), el propietari esperava «una app d'escriptori»: Whitespring sencer en
una finestra pròpia, amb icona al Dock. Quina forma té, què passa amb la barra de menús i com s'hi entra?

## Done means

Està decidit què ensenya l'app (finestra i/o barra), com s'hi entra i en quina versió va, i canvia el que deia la
[decisió 01](./01-que-fa-l-app.md) («sense finestra web»).

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-08)

## Blocked by

- [Què fa l'app](./01-que-fa-l-app.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-08, «Sí, per defecte»). Substitueix el «No: finestra amb tota la web» de la
[decisió 01](./01-que-fa-l-app.md).

- **Forma:** l'app de Mac obre una finestra amb l'app web de la instal·lació (`WKWebView`), amb icona al Dock i ⌘Tab.
  Tot el que s'afegeix a la web hi surt sense feina a l'app. No es refan pantalles en SwiftUI.
- **Barra de menús:** es manté a la mateixa app (temporitzador, «Ara toca», drecera ⌃⌥Espai per apuntar).
- **Un sol inici de sessió:** la persona entra a la finestra (la pàgina d'inici de sessió de la web). Després, la barra
  de menús demana el seu accés amb la pàgina de consentiment OAuth de la instal·lació, a la mateixa finestra; la
  resposta torna per l'esquema privat de l'app i mai surt de l'app. Ja no s'obre el navegador per defecte.
- **Versió:** `whitespring-mac` 0.2.0. El servidor no canvia (client OAuth i consentiment de la v0.32.0).

INICIAL (ajustable):

- Les pàgines de la instal·lació s'obren a la finestra; qualsevol altra adreça, al navegador per defecte. Les finestres
  que obre la pàgina (la vista prèvia del PDF) són finestres de l'app; les baixades van a Baixades, com en un navegador.
- «Tanca la sessió» (Configuració de l'app) surt de tot: revoca el token de la barra, tanca la sessió web, esborra les
  galetes de l'app i torna a demanar l'adreça.
- La barra de menús demana el seu accés sola només just després de triar la instal·lació. Si la persona no ho aprova,
  ho pot tornar a fer des del menú o des de Configuració («Connecta la barra de menús…»).
- Pes: una finestra web fa servir més memòria que la barra sola (la recerca 02 en mesurava 93 MB contra 14 MB).
  S'accepta per tenir l'app sencera; la barra sola continua sent lleugera.
- Avisos push dins l'app: `WKWebView` no rep push web; els avisos continuen arribant per la PWA o el correu.
