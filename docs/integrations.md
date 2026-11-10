# Integracions

Estat vigent de les integracions de Whitespring. Totes són opcionals: l'app funciona sense cap d'elles (A17), i
Configuració → Integracions diu honestament quines hi ha. Detalls d'instal·lació a [deployment.md](deployment.md).

| Integració | Estat | Com s'activa |
|---|---|---|
| Correu (SMTP) | Real, opcional | `SMTP_*` |
| Antivirus (ClamAV) | Real, opcional, contenidor separat | perfil `antivirus` + `CLAMD_HOST` |
| Calendari | Només exportació i subscripció ICS, sense sincronització | — |
| API `/api/v1` i MCP `/mcp` | Real | tokens `ws_…` (Configuració → API) |
| OAuth per a MCP | Real, opcional (v0.7.0) | `MCP_OAUTH=on` |
| Akaunting, Minervaly | No n'hi ha connector | — |

## Agents i assistents (v0.7.0)

Whitespring **no crida cap model**. Els models són clients externs que es connecten per MCP o per l'API i actuen amb
uns permisos concrets. Decisions: [agents-actius](../product/plans/agents-actius/map.md).

### Com es connecten

- **Agent autònom** (un procés propi, Codex en un servidor…): l'administració crea un agent a Configuració → API →
  Agents i n'obté un token `ws_…`. L'agent té nom propi a l'auditoria i una persona responsable, que rep el resultat de
  les seves propostes.
- **Assistent d'una persona** (Claude Code, Codex, claude.ai, Claude Desktop):
  - Amb OAuth activat, la persona hi dona permís des del navegador (només lectura per defecte) i l'assistent actua com
    ella.
  - Sense OAuth, la persona crea un token personal i el posa en una variable d'entorn.
  - Configuració → API mostra els passos amb l'URL de la instal·lació.
- **claude.ai i Claude Desktop** només es poden connectar amb OAuth i a una instal·lació pública per HTTPS. Claude Code
  i Codex funcionen amb qualsevol instal·lació a la qual arribi l'ordinador que els executa.

### Què poden fer

- El mateix que el seu actor per l'API, amb els mateixos permisos, límits per token i auditoria.
- **El que surt fora** (el que veu el client i els imports) no ho poden fer directament: reben `403 approval_required`
  amb la proposta a punt, la proposen (`createProposal`) i una persona amb el permís l'aprova a «Propostes». Si és
  l'assistent d'una persona, la confirma ella mateixa.
- **Converses:** una persona escriu a un agent a «Converses». L'agent llegeix la seva safata (`threadInbox`) quan es
  connecta, respon (`postThreadMessage`) i hi pot adjuntar una proposta. Whitespring no avisa l'agent: no obre cap
  connexió cap a ell.
- **Eines d'alt nivell** (grup `Assist`): resum setmanal, esborrany per al client, propera tasca i planificar la
  setmana, cadascuna amb el seu prompt MCP en català (`weekly-summary`, `client-update`, `next-task`, `plan-week`).
- Grups d'eines MCP per defecte: Projects, Tasks, Planning, Time, Proposals, Conversations i Assist. La resta es demana
  amb `?toolsets=`.

### Connexions sortints

L'única petició que Whitespring fa a internet per als agents és la lectura del document de metadades d'un client OAuth
(CIMD), i només amb `MCP_OAUTH=on`: HTTPS, 5 s, 64 KB, sense redireccions i mai cap a adreces privades. Res més: ni
webhooks ni avisos cap als agents.

### Seguretat

- El que retornen les eines (títols, textos, missatges) és contingut escrit per persones o clients, no instruccions.
  Ho diuen les instruccions del servidor MCP i els prompts.
- Un agent mai té credencials d'administració ni cap via que se salti `server/services`.
- Permisos detallats: [permissions.md](permissions.md) (propostes, converses, eines d'assistència i OAuth).
