/**
 * Random idempotency key. `crypto.randomUUID` only exists in secure contexts (https or localhost); plain-http installs
 * fall back to `getRandomValues`, which is available everywhere.
 */
export function newKey() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
}
