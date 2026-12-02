// Document totals (accounting-invoicing OR-3, spec «Càlcul»): pure functions on integer cents (BigInt), never floats.
// Shared by invoices, credit notes and quotes. Rounding is half away from zero at every step, so negating every
// quantity negates every result (credit notes carry signed amounts).
//
//   line      amount = round(quantity × unit price); net = amount − round(amount × line discount %)
//   document  subtotal = Σ net; global discount = round(subtotal × %) or the amount given (with the subtotal's sign),
//             spread over the lines in proportion to their net; the cents the split leaves go to the largest line
//   tax       per rate: round(Σ bases × %), spread back over that rate's lines the same way; «no tax» lines are
//             grouped by their reason and have no tax; a line with neither is «missing» and the document incomplete
//   total     Σ bases + Σ taxes; unknown (null) while the document is incomplete — never 0
import { toCents } from '../../../shared/utils/money'

export type LineTax = { kind: 'rate', key: string, percent: string } | { kind: 'exempt', key: string } | null
export interface TotalsLine {
  /** Decimal string, up to 3 decimals, signed. */
  quantity: string
  /** Decimal string, up to 2 decimals, signed. */
  unitPrice: string
  /** Decimal string 0–100, up to 3 decimals; null/undefined = none. */
  discountPercent?: string | null
  tax: LineTax
}
export interface GlobalDiscount { kind: 'percent' | 'amount', value: string }

export interface LineTotals { amount: bigint, net: bigint, discount: bigint, base: bigint, tax: bigint | null }
export type TaxGroup =
  | { kind: 'rate', key: string, percent: string, base: bigint, tax: bigint }
  | { kind: 'exempt', key: string, base: bigint, tax: null }
  | { kind: 'missing', key: null, base: bigint, tax: null }
export interface Totals {
  lines: LineTotals[]
  groups: TaxGroup[]
  subtotal: bigint
  discount: bigint
  net: bigint
  tax: bigint | null
  total: bigint | null
  complete: boolean
}

/** A domain refusal of the input (the service maps it to a 400 with this code). */
export class TotalsError extends Error {
  constructor(readonly code: 'discount_too_large') { super(code) }
}

const abs = (n: bigint) => (n < 0n ? -n : n)

/** n / d rounded half away from zero (d > 0). */
export function divRound(n: bigint, d: bigint): bigint {
  const q = n / d
  const r = n % d
  if (2n * abs(r) >= d) return q + (n < 0n ? -1n : 1n)
  return q
}

/** A signed decimal string as an integer scaled by 10^scale: ('1.5', 3) → 1500n. */
export function scaled(value: string, scale: number): bigint {
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(value.trim())
  if (!m || (m[3]?.length ?? 0) > scale) throw new Error(`invalid decimal: ${value}`)
  const n = BigInt(m[2]!) * 10n ** BigInt(scale) + BigInt((m[3] ?? '').padEnd(scale, '0') || '0')
  return m[1] ? -n : n
}

/** An integer scaled by 10^scale as a decimal string with exactly `scale` decimals: (1500n, 3) → '1.500'. */
export function unscaled(n: bigint, scale: number): string {
  const p = 10n ** BigInt(scale)
  const sign = n < 0n ? '-' : ''
  return `${sign}${abs(n) / p}.${(abs(n) % p).toString().padStart(scale, '0')}`
}

/** `total` × percent (scaled by 1000) / 100, rounded. */
const percentOf = (total: bigint, percentMilli: bigint) => divRound(total * percentMilli, 100_000n)

/**
 * Split `total` over `weights` proportionally (each share truncated towards zero); whatever the truncation leaves goes
 * to the weight with the largest absolute value (the first one on a tie). The shares always add up to `total`.
 */
export function spread(total: bigint, weights: bigint[]): bigint[] {
  const sum = weights.reduce((a, w) => a + w, 0n)
  if (!weights.length || sum === 0n) return weights.map(() => 0n)
  const shares = weights.map(w => (total * w) / sum)
  const left = total - shares.reduce((a, s) => a + s, 0n)
  let largest = 0
  weights.forEach((w, i) => { if (abs(w) > abs(weights[largest]!)) largest = i })
  shares[largest]! += left
  return shares
}

export function computeTotals(input: TotalsLine[], discount?: GlobalDiscount | null): Totals {
  const nets = input.map((l) => {
    const amount = divRound(scaled(l.quantity, 3) * toCents(l.unitPrice), 1000n)
    const lineDiscount = l.discountPercent ? percentOf(amount, scaled(l.discountPercent, 3)) : 0n
    return { amount, net: amount - lineDiscount }
  })
  const subtotal = nets.reduce((a, l) => a + l.net, 0n)

  let globalDiscount = 0n
  if (discount?.kind === 'percent') globalDiscount = percentOf(subtotal, scaled(discount.value, 3))
  else if (discount?.kind === 'amount') {
    const amount = abs(toCents(discount.value))
    if (amount > abs(subtotal)) throw new TotalsError('discount_too_large')
    globalDiscount = subtotal < 0n ? -amount : amount
  }
  const shares = spread(globalDiscount, nets.map(l => l.net))
  const lines: LineTotals[] = nets.map((l, i) => ({ ...l, discount: shares[i]!, base: l.net - shares[i]!, tax: null }))

  // Groups in the order they first appear; each rate's tax is computed once on the sum of its bases.
  const groups: TaxGroup[] = []
  const members = new Map<TaxGroup, number[]>()
  input.forEach((l, i) => {
    const key = l.tax === null ? null : l.tax.kind === 'rate' ? `${l.tax.key}\u0000${l.tax.percent}` : l.tax.key
    let g = groups.find(x => x.kind === (l.tax?.kind ?? 'missing') && (x.kind === 'rate' ? `${x.key}\u0000${x.percent}` : x.key) === key)
    if (!g) {
      g = l.tax === null ? { kind: 'missing', key: null, base: 0n, tax: null }
        : l.tax.kind === 'rate' ? { kind: 'rate', key: l.tax.key, percent: l.tax.percent, base: 0n, tax: 0n }
        : { kind: 'exempt', key: l.tax.key, base: 0n, tax: null }
      groups.push(g)
      members.set(g, [])
    }
    g.base += lines[i]!.base
    members.get(g)!.push(i)
  })
  for (const g of groups) {
    if (g.kind !== 'rate') continue
    g.tax = percentOf(g.base, scaled(g.percent, 3))
    const idx = members.get(g)!
    spread(g.tax, idx.map(i => lines[i]!.base)).forEach((t, k) => { lines[idx[k]!]!.tax = t })
  }

  const net = subtotal - globalDiscount
  const complete = input.every(l => l.tax !== null)
  const tax = complete ? groups.reduce((a, g) => a + (g.kind === 'rate' ? g.tax : 0n), 0n) : null
  return { lines, groups, subtotal, discount: globalDiscount, net, tax, total: tax === null ? null : net + tax, complete }
}
