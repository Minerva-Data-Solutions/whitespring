// The running Whitespring version (v0.31.1): `package.json`'s `version`, bundled at build time. Bumped with every
// release, so Settings and the API say which version an installation runs.
import pkg from '../../package.json'

export const APP_VERSION: string = pkg.version
