// Exact money arithmetic in integer minor units (cents) with BigInt. Never floats (AGENTS.md invariants).

/** `'45.10'` → `4510n`. Accepts the API format: up to 2 decimals, optional sign. */
export function toCents(amount: string): bigint {
  const m = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim())
  if (!m) throw new Error(`invalid amount: ${amount}`)
  const cents = BigInt(m[2]!) * 100n + BigInt((m[3] ?? '').padEnd(2, '0'))
  return m[1] ? -cents : cents
}

/** `4510n` → `'45.10'`. */
export function fromCents(cents: bigint): string {
  const sign = cents < 0n ? '-' : ''
  const abs = cents < 0n ? -cents : cents
  return `${sign}${abs / 100n}.${(abs % 100n).toString().padStart(2, '0')}`
}

/** Cost of `seconds` at an hourly rate in cents, rounded half up to the cent. */
export function costCents(hourlyCents: bigint, seconds: number): bigint {
  const num = hourlyCents * BigInt(seconds)
  return (num * 2n + 3600n) / 7200n
}
