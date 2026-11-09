## Question

Quina caducitat tenen els tokens per defecte i com a màxim (o si n'hi ha de sense caducitat), qui en pot crear (cada persona els seus; l'administració els dels comptes de servei), i què passa quan es desactiva la persona o el compte de servei que en és propietari?

## Done means

Política de cicle de vida confirmada: caducitat per defecte i màxima, qui crea i revoca, i efecte de desactivar el propietari, escrita com a regles verificables.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-09)

## Blocked by

- [Encaix del plugin apiKey de Better Auth](./04-encaix-del-plugin-apikey-de-better-auth.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-09).

- **Caducitat:** per defecte 90 dies; qui el crea pot triar entre 1 i 365 dies o, **només per a tokens d'agent creats per l'admin**, cap caducitat. Els tokens personals sempre caduquen (màxim 365 dies).
- **Qui crea i revoca:** cada persona crea, llista i revoca els seus tokens. L'admin crea i revoca els dels agents i pot revocar (mai veure ni crear) el token d'una persona; la revocació aliena queda auditada.
- **Un token no gestiona tokens:** crear o revocar tokens només es pot fer amb sessió de navegador o, per als agents, per l'admin. Així un token filtrat no es pot perpetuar.
- **Desactivar el propietari** (persona o agent) talla tots els seus tokens a l'instant. Reactivar-lo **no** els ressuscita si s'han revocat; els no revocats tornen a funcionar només si no han caducat. INICIAL: en desactivar es revoquen explícitament (`revoked_at`), així reactivar mai els recupera.
- El valor es mostra un sol cop; a la BD només el hash SHA-256 i un prefix visible. Es registra `last_used_at`. Revocar no esborra la fila.
