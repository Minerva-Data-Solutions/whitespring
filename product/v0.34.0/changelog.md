# Changelog — v0.34.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **en construcció** (construïda a `feature/themes`, en
revisió; sense publicar).

## [Unreleased]

### Added

- **Temes** ([brief](../features/themes.md)): sis predeterminats —Automàtic, Whitespring clar, Whitespring fosc,
  Dracula, Nord i Solarized clar— a Configuració › El meu compte › Aparença. La tria es desa al compte i segueix la
  persona a tots els dispositius; la pàgina ja surt del servidor amb el tema, sense parpelleig.
- **Tema per defecte de la instal·lació** a Configuració › General (admin): un predeterminat o un tema compartit.
- **Temes propis:** editor amb selector i camp hex per a cada un dels 17 colors, vista prèvia en viu i informe de
  contrast calculat pel servidor; importar el JSON propi o un tema de DaisyUI 5 (CSS o JSON, hex o `oklch`); exportar
  (`whitespring-theme/1`); compartir amb l'equip; arxivar i recuperar. Privats per defecte.
- **Contrast al servidor:** un tema amb el text o el text del botó per sota de 4,5:1 no es desa (`theme_contrast`); línies,
  focus i text sobre els tons, només avís.
- **API i MCP:** `/api/v1/themes` (`listThemes`, `getTheme` amb `format=export`, `createTheme`, `importTheme`,
  `updateTheme`, `archiveTheme`, `restoreTheme`; `preview: true` per comprovar sense desar), grup d'eines `Themes`;
  `theme` a `PATCH /me/preferences` i `GET /me` (amb `activeTheme`), `defaultTheme` a `PATCH /settings`, `GET /settings`
  i `GET /settings/public`. Errors nous: `invalid_theme`, `theme_contrast`, `theme_not_found`, `theme_not_shared`.
- `NOTICE`: atribució de les paletes de Dracula, Nord i Solarized (MIT).

### Changed

- El color de marca de Configuració només mou el primari del Whitespring clar (i d'Automàtic amb el sistema clar);
  Dracula, Nord i Solarized porten el seu.
- La finestra de l'app instal·lada i la barra del navegador (`theme-color`) prenen la superfície del tema triat.
- Les proves d'accessibilitat (axe) passen per Avui, Tasques, un projecte i Aparença amb cada predeterminat, i per
  l'editor de temes.

### Upgrade notes

- Migració additiva 0054: la taula `themes`, `user.theme` (nul·la) i `instance_settings.default_theme` (`'auto'`). Res
  manual, cap variable d'entorn nova. Vegeu [deployment](../../docs/deployment.md#upgrading-to-v0340-themes).
