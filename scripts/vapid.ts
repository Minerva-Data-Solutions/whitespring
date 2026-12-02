// VAPID key pair for push notifications (installable-app 06). Prints the two environment lines once, on standard
// output, and stores nothing: copy them into the environment of the installation and restart it.
// Usage (in the image, any folder): whitespring-vapid          Same as: node /app/dist/vapid.mjs
// Do not run it again once people have turned notifications on: with a new pair no device receives anything until
// its person opens the app there again (it then subscribes again by itself).
import { generateVapidKeys } from '../server/services/push/vapid'

const { publicKey, privateKey } = generateVapidKeys()
console.log([
  '# Push notifications (VAPID). Keep the private key secret; after changing the pair no device receives',
  '# anything until its person opens the app there again. VAPID_SUBJECT (optional): a contact for the push services,',
  '# `mailto:ops@example.com` or the https address of the installation (default: APP_URL).',
  `VAPID_PUBLIC_KEY=${publicKey}`,
  `VAPID_PRIVATE_KEY=${privateKey}`,
].join('\n'))
