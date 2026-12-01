// VAPID key pair for push notifications (installable-app 06). Prints the two environment lines once, on standard
// output, and stores nothing: copy them into the environment of the installation and restart it.
// Usage (in the image, any folder): whitespring-vapid          Same as: node /app/dist/vapid.mjs
// Do not run it again once people have turned notifications on: a new pair makes every device subscribe again.
import { generateVapidKeys } from '../server/services/push/vapid'

const { publicKey, privateKey } = generateVapidKeys()
console.log([
  '# Push notifications (VAPID). Keep the private key secret; changing the pair later makes everyone turn',
  '# notifications on again on every device. VAPID_SUBJECT (optional): a contact for the push services,',
  '# `mailto:ops@example.com` or the https address of the installation (default: APP_URL).',
  `VAPID_PUBLIC_KEY=${publicKey}`,
  `VAPID_PRIVATE_KEY=${privateKey}`,
].join('\n'))
