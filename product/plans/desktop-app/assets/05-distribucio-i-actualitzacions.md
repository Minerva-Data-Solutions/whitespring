# 05 — Distribució i actualitzacions de l'app del Mac

> **Nota.** Recerca feta el 4 de desembre de 2026 per al [tiquet 05](../decisions/05-distribucio-i-actualitzacions.md),
> contra fonts primàries: documentació i suport d'Apple (developer.apple.com, support.apple.com), documentació i codi
> de Sparkle, documentació de GitHub i de Gitea. Complementa la [recerca 04 d'installable-app](../../installable-app/assets/04-widgets-i-apps-natives.md)
> (§4, costos de botiga), que no es repeteix. Els **fets** porten enllaç; les **estimacions i recomanacions** són meves i
> ho diuen. El que no he pogut confirmar és **UNVERIFIED** i es recull a §8.

## Resum

- **Camí recomanat (proposta INICIAL):** DMG signat amb **Developer ID Application**, *hardened runtime*, notaritzat
  amb `notarytool` i amb el tiquet grapat (*stapled*); actualitzacions amb **Sparkle 2** (EdDSA, sense sandbox a l'app
  principal); binaris i *appcast* en un **lloc públic únic** per a totes les instal·lacions. Cost fix: **99 USD l'any**
  (Apple). D-U-N-S gratuït; compilació al Mac del propietari, 0 €.
- **Sense signar no és viable més enllà d'una prova:** des de macOS 15 el clic secundari → Obre ja no salta Gatekeeper;
  cal anar a Configuració del Sistema → Privacitat i seguretat → **Obre igualment** (visible només ~1 h, amb contrasenya)
  a **cada versió baixada**. A més, una signatura *ad hoc* canvia d'identitat a cada compilació (el clauer i els permisos
  tornen a preguntar) i no permet App Groups amb Team ID (el widget).
- **Feina del propietari (Account Holder), no automatitzable:** D-U-N-S, alta d'organització, pagament i crear el
  certificat Developer ID. **Automatitzable:** signar (certificat exportat al clauer o a un secret de CI), notaritzar (clau
  d'API d'App Store Connect d'equip), grapar, generar l'*appcast* i publicar.
- **On viu la baixada:** no dins la imatge Docker de cada instal·lació (lliga la compilació de Linux a una de macOS i
  infla la imatge). Millor un lloc públic (GitHub Releases d'un repositori públic o `whitespring.app`) i que cada
  instal·lació només hi enllaci. Un repositori privat no serveix: els *releases* només els veu qui té accés.
- **Compilar:** al Mac del propietari amb Xcode per començar (avui aquest Mac només té les Command Line Tools, no
  Xcode). CI de GitHub més endavant: macOS a 0,062 USD/min en repositori privat, gratis en un de públic.

## 1. Passos i costos per a un DMG signat i notaritzat fora de la botiga

| # | Pas | Qui | Font |
|---|-----|-----|------|
| 1 | Buscar o demanar el **D-U-N-S** de Minerva Data Solutions (gratuït; fins a 5 dies hàbils de D&B + 2 perquè arribi a Apple; cal el nom legal de l'entitat, no un nom comercial) | Propietari | [D-U-N-S](https://developer.apple.com/help/account/membership/D-U-N-S/) |
| 2 | Apple Account amb 2FA i nom legal (recomanat amb correu `@minerva-ds.com`); inscripció com a **organització**: entitat legal, autoritat per obligar-la, web pública amb el domini i correu del domini. Qui s'inscriu és l'**Account Holder** | Propietari | [Enroll](https://developer.apple.com/programs/enroll/), [Enrollment support](https://developer.apple.com/support/enrollment/) |
| 3 | Pagar **99 USD l'any** (en moneda local on n'hi ha) un cop Apple ha verificat l'organització | Propietari | [Enrollment support](https://developer.apple.com/support/enrollment/) |
| 4 | Crear el certificat **Developer ID Application** (rol requerit: Account Holder; fins a 5 per equip). El certificat i la clau privada queden al clauer del Mac on es crea | Propietari | [Create Developer ID certificates](https://developer.apple.com/help/account/certificates/create-developer-id-certificates/), [Developer ID](https://developer.apple.com/developer-id/) |
| 5 | Crear una **clau d'API d'equip** d'App Store Connect per a `notarytool` (cal ser Admin; la `.p8` es baixa **una sola vegada**; les claus individuals no poden fer servir `notaryTool`) | Propietari (un cop) | [Creating API keys](https://developer.apple.com/documentation/appstoreconnectapi/creating-api-keys-for-app-store-connect-api) |
| 6 | Signar cada executable amb `codesign --timestamp -o runtime` (hardened runtime + segell de temps; sense `get-task-allow`) | Automàtic | [Notarizing macOS software](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution), [Creating distribution-signed code](https://developer.apple.com/documentation/xcode/creating-distribution-signed-code-for-the-mac) |
| 7 | Crear el DMG (format UDIF; evitar compressió extrema), signar-lo, enviar-lo amb `xcrun notarytool submit … --key … --key-id … --issuer … --wait` | Automàtic | [Customizing the notarization workflow](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow) |
| 8 | `xcrun stapler staple` sobre el DMG (no es pot grapar un ZIP) i verificar | Automàtic | ídem |

- La notarització **no és App Review**: és un escaneig automàtic; la majoria acaba en 5 min i el 98 % en 15; límit
  recomanat de 75 enviaments al dia ([ídem](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow)).
  Sense grapar, Gatekeeper busca el tiquet en línia; grapat, també funciona sense xarxa.
- Si el certificat Developer ID caduca, el que ja s'ha signat continua obrint-se; cal un certificat nou per signar
  versions noves ([Create Developer ID certificates](https://developer.apple.com/help/account/certificates/create-developer-id-certificates/)).
- Notaritzar també protegeix si la clau de signatura s'exposa: Apple pot revocar els tiquets de versions no autoritzades
  ([Notarizing](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution)).
- Alternativa a l'organització: inscripció **individual** del propietari (sense D-U-N-S), però el certificat portaria el
  seu nom, no el de Minerva. No la recomano per a un producte que han d'instal·lar altres empreses (opinió).

## 2. Sense signar o sense notaritzar, en el macOS actual

- **macOS 15 Sequoia:** Apple ho va anunciar el 6-8-2024: ja no es pot fer Control-clic per saltar Gatekeeper amb
  programari mal signat o no notaritzat; cal anar a Configuració del Sistema → Privacitat i seguretat
  ([Updates to runtime protection in macOS Sequoia](https://developer.apple.com/news/?id=saqachfa)).
- **Procediment vigent** (suport d'Apple, captures de Sequoia): intentar obrir l'app, veure l'avís («Apple no pot
  verificar…»), anar a Privacitat i seguretat → **Obre igualment** → confirmar Obre. L'app queda com a excepció i
  després s'obre amb doble clic ([Safely open apps on your Mac](https://support.apple.com/en-us/102445)).
- **macOS 26 Tahoe:** la guia d'usuari descriu el mateix camí; el botó «Obre igualment» només hi és **una hora** després
  de l'intent i demana la contrasenya d'inici de sessió; Apple avisa que és la via més habitual d'infecció
  ([Open an app by overriding security settings, macOS 26](https://support.apple.com/guide/mac-help/mh40617/26/mac/26)).
  La configuració només ofereix «App Store» o «App Store i desenvolupadors identificats»
  ([Gatekeeper and runtime protection](https://support.apple.com/guide/platform-support/gatekeeper-and-runtime-protection-supbb8762b42/web)).
  Una prova independent a Tahoe 26.6 diu que ni `spctl --master-disable` desactiva Gatekeeper
  ([Eclectic Light, 6-8-2026](https://eclecticlight.co/2026/08/06/can-you-disable-gatekeeper-and-xprotect/); font no
  d'Apple).
- **«Sense signar» vol dir *ad hoc*:** en Apple silicon tot executable ha d'anar signat; n'hi ha prou amb una signatura
  *ad hoc*, que Xcode posa sola, però no passa Gatekeeper ([Big Sur 11.0.1 release notes](https://developer.apple.com/documentation/macos-release-notes/macos-big-sur-11_0_1-universal-apps-release-notes)).
- **Costos amagats:** el codi *ad hoc* té un requisit designat lligat a aquella versió concreta, i macOS no pot seguir
  la identitat de l'app entre versions: els permisos tornen a preguntar a cada versió
  ([TN3127](https://developer.apple.com/documentation/technotes/tn3127-inside-code-signing-requirements)). El token al
  clauer ([tiquet 03](../decisions/03-inici-de-sessio.md)) probablement també (**UNVERIFIED** per al clauer).
  Els App Groups del Mac amb format `<team id>.<nom>` necessiten un Team ID
  ([App Groups entitlement](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.security.application-groups)),
  i el widget comparteix dades amb l'app per un App Group: sense equip de pagament, el widget queda en l'aire (**UNVERIFIED**
  si un widget *ad hoc* funciona).

**És acceptable per a 3–4 persones de l'equip?** Per a una **prova curta**, sí (opinió): cada persona fa «Obre
igualment» un cop per versió i té contrasenya d'administrador. Com a forma de distribuir-la, no: es repeteix a cada
actualització, Sparkle no ho evita (la versió nova també és *ad hoc*), ensenya a l'equip a saltar avisos de seguretat i
no serveix per a les altres empreses que instal·lin Whitespring.

## 3. Actualitzacions

### Sparkle 2

- **Llicència:** codi principal MIT; inclou bsdiff/bspatch (BSD-2), sais (MIT), ed25519 (zlib) i un fitxer BSD-2
  ([LICENSE](https://github.com/sparkle-project/Sparkle/blob/2.x/LICENSE)). Compatibles amb Apache-2.0; cal afegir-ne
  els avisos a `NOTICE`/a l'app. Darrera versió: **2.10.1** (25-10-2026,
  [releases](https://github.com/sparkle-project/Sparkle/releases)).
- **Requisits:** macOS 12 o posterior a la branca `2.x`; servidor **HTTPS**; Xcode actual
  ([README](https://github.com/sparkle-project/Sparkle/blob/2.x/README.markdown)).
- **Signatura EdDSA:** `generate_keys` crea el parell i desa la clau privada al clauer; la pública va a `SUPublicEDKey`
  de l'`Info.plist`; `-x`/`-f` exporten i importen la privada; `generate_appcast` signa arxius i genera l'*appcast*
  ([Documentation](https://sparkle-project.org/documentation/)). Per a CI, `generate_appcast --ed-key-file -` llegeix la
  clau de l'entrada estàndard des d'un secret ([main.swift](https://github.com/sparkle-project/Sparkle/blob/2.x/generate_appcast/main.swift)).
- **Proteccions a activar:** `SUVerifyUpdateBeforeExtraction` (verifica abans de descomprimir, 2.7.3+) i
  `SURequireSignedFeed` (l'*appcast* i les notes també signades, 2.9+); comprovació automàtica cada 24 h per defecte
  (`SUScheduledCheckInterval`); `SUEnableAutomaticChecks=YES` evita la pregunta del segon inici
  ([Customization](https://sparkle-project.org/documentation/customization/)).
- **Rotació de claus:** si es perd una de les dues (EdDSA o Developer ID) es pot canviar l'altra en una versió, mai les
  dues alhora; només amb app signada amb Developer ID **i** clau EdDSA ([Documentation](https://sparkle-project.org/documentation/)).
- **Sandbox:** una app **sense sandbox** no necessita res més (fins i tot es poden treure els serveis XPC). Amb sandbox
  cal `SUEnableInstallerLauncherService` i excepcions temporals de `mach-lookup` ([Sandboxing](https://sparkle-project.org/documentation/sandboxing/)).
  La decisió de sandbox és del [tiquet 02](../decisions/02-tecnologia-i-rendiment.md); fora de la botiga no és obligatori.
- **URL de l'*appcast*:** `SUFeedURL` a l'`Info.plist`, o dinàmica amb `feedURLStringForUpdater:`
  ([SPUUpdaterDelegate.h](https://github.com/sparkle-project/Sparkle/blob/2.x/Sparkle/SPUUpdaterDelegate.h)).

### «Hi ha una versió nova» contra l'API de la instal·lació

L'app llegiria, per exemple, `GET /api/v1/settings/public` amb la versió mínima i la darrera de l'app del Mac, ensenyaria
un avís i obriria la pàgina de baixada; la persona arrossega el DMG nou a Aplicacions. Zero dependències, però la
instal·lació és a mà, cada instal·lació hauria de saber quina és la darrera versió (una dada més per mantenir a cada
desplegament) i no hi ha verificació criptogràfica pròpia (només Gatekeeper). **Reinstal·lar a mà sense avís** és el
mateix sense l'avís: per a l'equip, la gent es queda en versions velles.

### Configuració mínima i segura per a una app de codi obert (proposta INICIAL)

1. Sparkle 2 a l'app principal, sense sandbox; `SUPublicEDKey` (pública, pot anar al repositori),
   `SUVerifyUpdateBeforeExtraction=YES`, `SURequireSignedFeed=YES`, `SUEnableAutomaticChecks=YES`, sense
   `SUAutomaticallyUpdate` (la persona decideix quan reinicia).
2. **Un sol *appcast* del publicador**, no un per instal·lació: l'app és la mateixa per a totes les instal·lacions i
   l'API `/api/v1` no es trenca. Les instal·lacions no tenen cap paper en l'actualització.
3. Opcional i separat: `settings/public` pot exposar una **versió mínima de l'app** que la instal·lació necessita; l'app
   només ho diu («actualitza l'app») i Sparkle fa la resta.
4. Les claus privades (EdDSA i Developer ID) mai al repositori. Un *fork* compila amb les seves pròpies claus i no pot
   actualitzar les còpies de Minerva (la clau pública ho impedeix).
5. Notes de versió en text pla o Markdown (Sparkle 2 les accepta en Markdown a partir de macOS 12, segons la
   [documentació](https://sparkle-project.org/documentation/)).

## 4. On viu la baixada

| Opció | A favor | En contra |
|---|---|---|
| **Servida per cada instal·lació** (fitxer estàtic o ruta Nuxt) | «Baixa l'app» al costat del web, sense dependre de ningú | El DMG ha d'entrar a la imatge Docker (Linux) des d'una compilació de macOS: lliga les dues cadenes. Cada versió de l'app obliga a una imatge nova. Infla la imatge (mida d'una app SwiftUI + Sparkle: pocs MB, **UNVERIFIED**). Cada instal·lació seria un *appcast* diferent per a la mateixa app |
| **Web del producte** (`whitespring.app`, avui servit per la mateixa app via `LANDING_HOSTS`) | Adreça neta i de la marca | Si es serveix des de la imatge, mateix problema; caldria un contenidor estàtic a part a Dokploy (feina d'operació) |
| **GitHub Releases d'un repositori públic** | Gratis, sense límit d'amplada de banda, fitxers fins a 2 GiB, enllaç estable `/releases/latest/download/<fitxer>` ([About releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases), [Linking to releases](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases)); runners estàndard gratis | El codi (o almenys el de l'app del Mac) ha de ser públic: decisió del propietari ([tiquet 06](../decisions/06-on-viu-el-codi.md)). Amb el repositori privat, els *releases* només els veu qui té accés de lectura |
| **Gitea releases** | Ja el teniu; adjunts de *release* fins a 2048 MB per defecte ([config cheat sheet](https://docs.gitea.com/administration/config-cheat-sheet)) | Només serveix si el Gitea i el repositori són públics a internet (**UNVERIFIED** com està configurat); més càrrega i disponibilitat a càrrec vostre |

**Recomanació (INICIAL):** el DMG i l'*appcast* en un lloc públic únic; cada instal·lació ensenya «Baixa l'app per al
Mac» amb un enllaç a aquest lloc (constant al codi o variable d'entorn). Si el propietari obre el codi, GitHub Releases
del repositori públic; si no, un repositori públic només amb els binaris i l'*appcast*, o fitxers estàtics a
`whitespring.app` fora de la imatge de Whitespring. Mai dins la imatge de cada instal·lació.

## 5. Compilar i signar

- **Al Mac del propietari amb Xcode** (recomanat per començar): el certificat Developer ID es crea en aquest Mac i ja
  hi queda; `xcrun notarytool store-credentials` desa la credencial al clauer
  ([Customizing the notarization workflow](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow));
  la clau EdDSA de Sparkle també queda al clauer. Un script del repositori (`xcodebuild archive` → `-exportArchive` →
  DMG → `notarytool` → `stapler` → `generate_appcast`) fa una versió en minuts (estimació). Cal **instal·lar Xcode**:
  aquest Mac (macOS 26.5.2) només té les Command Line Tools.
- **GitHub Actions (allotjat):** macOS de 3–4 nuclis a **0,062 USD/min** en repositori privat; gratis en un de públic.
  El pla Free inclou 12 USD de càlcul al mes ([runner pricing](https://docs.github.com/en/billing/reference/actions-runner-pricing),
  [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)); l'organització és al
  pla Free. Una versió de ~15 min costaria ~0,93 USD en privat (estimació). GitHub documenta posar el `.p12` en base64 i
  la contrasenya com a secrets i importar-los a un clauer temporal
  ([Sign Xcode applications](https://docs.github.com/en/actions/how-tos/deploy/deploy-to-third-party-platforms/sign-xcode-applications)).
- **Runner propi al Mac:** gratis ([self-hosted runners](https://docs.github.com/en/actions/concepts/runners/self-hosted-runners)),
  però GitHub diu que gairebé mai s'han de fer servir amb repositoris públics, perquè qualsevol PR pot comprometre la
  màquina ([Secure use](https://docs.github.com/en/actions/reference/security/secure-use)); i el clauer queda al Mac si
  no s'esborra.
- **Secrets fora del repositori:** certificat Developer ID (`.p12`) i clau `.p8` al gestor de contrasenyes de Minerva
  com a còpia; al CI, secrets d'un *environment* protegit, mai a `.env` del repositori. La clau EdDSA, exportada amb
  `generate_keys -x` al gestor de contrasenyes (si es perd i no hi ha Developer ID, no hi ha manera d'actualitzar).
  Apple: no deseu les claus d'API en un repositori i revoqueu-les si es comprometen
  ([Creating API keys](https://developer.apple.com/documentation/appstoreconnectapi/creating-api-keys-for-app-store-connect-api)).

## 6. Recomanació

1. **Signat + notaritzat des de la primera versió que surti de l'equip.** Les compilacions *ad hoc* només per provar
   mentre Apple verifica l'organització.
2. **Sparkle 2** amb EdDSA i *appcast* signat, un sol *appcast* del publicador.
3. **Baixada en un lloc públic únic**, enllaçat des de cada instal·lació i des de `whitespring.app`.
4. **Compilació local** amb un script de versió al repositori; CI quan el codi de l'app sigui públic (minuts gratis) o
   quan hi hagi més d'una persona que publiqui.

**Cost anual:** 99 USD (Apple Developer Program, moneda local). D-U-N-S, Sparkle, Xcode i GitHub Releases públics: 0.
CI privat opcional: ~1 USD per versió dins dels 12 USD mensuals inclosos (estimació).

## 7. Llista del propietari (en ordre)

1. Buscar el D-U-N-S de Minerva Data Solutions a [la cerca d'Apple](https://developer.apple.com/help/account/membership/D-U-N-S/)
   i, si no en té, demanar-lo amb el nom legal i els documents de registre a mà (≈1 setmana i mitja).
2. Tenir una Apple Account amb 2FA, nom legal i correu `@minerva-ds.com`; comprovar que `minerva-ds.com` és una web
   pública amb contingut.
3. Inscriure Minerva com a organització (serà l'Account Holder) i pagar els 99 USD quan Apple ho demani. Confirmar que
   Andorra hi és admesa (**UNVERIFIED**).
4. Instal·lar Xcode des de la Mac App Store.
5. Crear el certificat **Developer ID Application** a Xcode; exportar-ne una còpia `.p12` al gestor de contrasenyes.
6. Crear una **clau d'API d'equip** d'App Store Connect per a la notarització; desar la `.p8`, el Key ID i l'Issuer ID
   al gestor de contrasenyes i fer `notarytool store-credentials`.
7. Generar la clau EdDSA de Sparkle i exportar-ne una còpia al gestor de contrasenyes.
8. Decidir on es publica (repositori públic, repositori públic només de binaris o `whitespring.app`) — lligat al
   [tiquet 06](../decisions/06-on-viu-el-codi.md).
9. Aprovar la primera versió notaritzada abans de passar l'enllaç a l'equip.

## 8. UNVERIFIED

- Si Apple admet la inscripció d'organitzacions d'Andorra: Apple no publica la llista de regions per
  al programa, i avisa que algunes regions no hi són ([Apple Developer app](https://developer.apple.com/support/app-account)).
- Validesa exacta del certificat Developer ID (la pàgina d'Apple no la diu).
- Quin rol mínim ha de tenir una clau d'API d'equip per notaritzar (Admin la pot crear; si n'hi ha prou amb Developer,
  no ho he trobat escrit).
- Si els certificats gestionats al núvol (Xcode Organizer) inclouen Developer ID i si funcionen des de `xcodebuild` en
  CI ([Cloud-managed certificates](https://developer.apple.com/help/account/certificates/cloud-managed-certificates)).
- Si el clauer torna a demanar permís després de cada actualització d'una app *ad hoc*, i si un widget amb signatura
  *ad hoc* funciona.
- Mida final del DMG (SwiftUI + Sparkle).
- Si el Gitea de Minerva és accessible des d'internet per a baixades anònimes.
