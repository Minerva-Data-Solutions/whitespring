# Inici de sessió i connexió amb la instal·lació

## Question

Com es connecta l'app a la instal·lació de cada empresa i com entra la persona: adreça de la instal·lació en obrir-la
la primera vegada; OAuth amb PKCE i redirecció de loopback (`ASWebAuthenticationSession` o navegador) contra el servidor
OAuth que ja existeix, o un token personal enganxat; on viu el document de client (CIMD) perquè no depengui d'un
servei extern; on es desa el token (Clauer); i què implica que un client OAuth es tracti com un assistent.

## Done means

Hi ha un recorregut d'inici de sessió triat, compatible amb `server/services/oauth.ts` (o amb el canvi mínim que
caldria), i el propietari l'ha aprovat.

## Type

research

## Status

closed

## Claimed by

none

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-04). L'app demana l'adreça de la instal·lació i entra amb l'OAuth que ja existeix
(PKCE, `ASWebAuthenticationSession`, esquema privat `app.whitespring.desktop:`). Canvis al servidor: (a) cada
instal·lació serveix el document del client oficial de l'app (`/oauth/clients/mac`) i el resol en memòria, sense cap
servei extern; (b) `redirectAllowed` accepta un esquema privat només si coincideix exactament amb un de declarat i
porta un punt; (c) `APP_URL/api/v1` com a segon recurs; (d) proves i docs. L'app es tracta com un assistent (el que
surt fora va a proposta), cosa que no afecta la v1. Un sol interruptor (`MCP_OAUTH=on`, encès a Minerva). Pla B: token
personal enganxat, només si una instal·lació té l'OAuth apagat. Tokens al Clauer (data protection, no sincronitzat);
tancar sessió = `POST /oauth/revoke`; una sola renovació alhora ([recerca](../assets/03-inici-de-sessio.md)).
