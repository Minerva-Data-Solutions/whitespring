# Changelog — v0.21.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-30).

## [0.21.0] — 2026-11-30

### Added

- Xat amb l'assistent: un panell a qualsevol pàgina per demanar coses en llenguatge natural («crea'm aquest projecte»,
  «hem gastat 300 € en X», «com va el client Y») que l'assistent fa amb les eines de Whitespring, com la persona i amb
  els seus permisos; imports, el que veu el client i les accions destructives es confirmen al fil. Opcional: un
  proveïdor compatible amb OpenAI configurat per l'operador o el ChatGPT de cada persona per Codex
  ([brief](../features/agent-chat.md)).
- Pàgina «Assistent» (`/assistant`) amb l'historial; Configuració → Integracions → «Assistent» (interruptor amb avís,
  límits mensuals, retenció, ús per persona i CSV) i Configuració → Assistent (el meu ús i el meu ChatGPT).
- API: `/api/v1/assistant/*`, `/api/v1/me/assistant/codex`, `/api/v1/exports/assistant-usage.csv`; errors
  `assistant_*` i `action_expired`. Marca `confirm: 'destructive'` als contractes.
- Migració 0041 (taules `assistant_*`); el CLI de Codex fixat a la imatge; variables `AI_*` i `CODEX_ENABLED`.

### Changed

- Whitespring pot cridar un model des del servidor quan l'operador ho configura (abans, mai; decisió del 2026-11-10
  substituïda pel [tiquet 01](../plans/agent-chat/decisions/01-on-viu-el-model.md)).
