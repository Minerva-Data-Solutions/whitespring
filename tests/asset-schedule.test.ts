// v0.28.0 accounting-assets OR-2: the depreciation schedule (pure, BigInt cents). Each case states the rule of the spec
// («Quadre») it checks; the last block checks, over many generated assets, that the sum is always exact and never negative.
import { describe, expect, it } from 'vitest'
import { assetSchedule, isMonthEnd, lifeConsumedThrough, roundDiv, type AssetScheduleInput } from '../server/services/accounting/asset-schedule'

const c = (amount: string) => BigInt(Math.round(Number(amount) * 100)) // test inputs only: whole cents
const base = (over: Partial<AssetScheduleInput> = {}): AssetScheduleInput => ({ cost: c('1200'), residualValue: 0n, lifeMonths: 48, inServiceOn: '2026-01-01', proration: 'daily', ...over })
const quotas = (s: ReturnType<typeof assetSchedule>) => s.rows.map(r => r.quota)
const total = (s: ReturnType<typeof assetSchedule>) => s.rows.reduce((a, r) => a + r.quota, 0n)

describe('rounding', () => {
  it('rounds half away from zero', () => {
    expect([roundDiv(5n, 2n), roundDiv(-5n, 2n), roundDiv(4n, 3n), roundDiv(5n, 3n), roundDiv(-4n, 3n), roundDiv(0n, 7n)]).toEqual([3n, -3n, 1n, 2n, -1n, 0n])
    expect([isMonthEnd('2028-02-29'), isMonthEnd('2027-02-28'), isMonthEnd('2028-02-28'), isMonthEnd('2026-12-31'), isMonthEnd('2026-11-30'), isMonthEnd('2026-11-29')]).toEqual([true, true, false, true, true, false])
  })
})

describe('fractions and the cumulative target', () => {
  // [name, input, rows, first quotas, last quota, end month]
  const cases: [string, AssetScheduleInput, number, bigint[], bigint, string][] = [
    // 1.200 € over 48 months starting the 15th of January: January counts 17/31, then 25 € a month, and the 49th month
    // takes what is left (L + 1 months with a quota).
    ['mid-month start, daily', base({ inServiceOn: '2026-01-15' }), 49, [1371n, 2500n, 2500n], 1129n, '2030-01'],
    // The same with whole months: January counts whole, 48 quotas of 25 €.
    ['mid-month start, whole_month', base({ inServiceOn: '2026-01-15', proration: 'whole_month' }), 48, [2500n, 2500n], 2500n, '2029-12'],
    // Starting on the 1st, daily is a whole month.
    ['start on the 1st, daily', base(), 48, [2500n, 2500n], 2500n, '2029-12'],
    // 1-month life: by days, the rest goes to the second month; whole, all in one.
    ['1-month life, daily', base({ cost: c('100'), lifeMonths: 1, inServiceOn: '2026-01-15' }), 2, [5484n], 4516n, '2026-02'],
    ['1-month life, whole_month', base({ cost: c('100'), lifeMonths: 1, inServiceOn: '2026-01-15', proration: 'whole_month' }), 1, [10000n], 10000n, '2026-01'],
    // A residual stays undepreciated.
    ['residual', base({ cost: c('1000'), residualValue: c('100'), lifeMonths: 36, inServiceOn: '2026-03-01', proration: 'whole_month' }), 36, [2500n, 2500n], 2500n, '2029-02'],
    // Cents that do not divide: the target rounds, the quotas alternate, the sum is exact.
    ['indivisible', base({ cost: c('1000'), lifeMonths: 3, proration: 'whole_month' }), 3, [33333n, 33334n, 33333n], 33333n, '2026-03'],
    // Leap February: the 10th counts 20 days of 29; in a common year, 19 of 28.
    ['leap February', base({ cost: c('290'), lifeMonths: 12, inServiceOn: '2028-02-10' }), 13, [1667n, 2416n, 2417n], 750n, '2029-02'],
    ['common February', base({ cost: c('290'), lifeMonths: 12, inServiceOn: '2027-02-10' }), 13, [1640n, 2417n, 2416n], 777n, '2028-02'],
  ]
  it.each(cases)('%s', (_name, input, rows, first, last, end) => {
    const s = assetSchedule(input)
    expect(s.rows.length).toBe(rows)
    expect(quotas(s).slice(0, first.length)).toEqual(first)
    expect(s.rows.at(-1)!.quota).toBe(last)
    expect(s.endMonth).toBe(end)
    expect(total(s)).toBe(input.cost - input.residualValue)
    expect(s.rows.at(-1)!.accumulated).toBe(input.cost - input.residualValue)
    expect(s.rows.at(-1)!.netBookValue).toBe(input.residualValue)
    expect(quotas(s).every(x => x >= 0n)).toBe(true)
  })

  it('rows carry the accumulated and the net book value; the nominal monthly quota is the whole-month one', () => {
    const s = assetSchedule(base({ inServiceOn: '2026-01-15' }))
    expect(s.rows.slice(0, 2)).toEqual([
      { month: '2026-01', quota: 1371n, accumulated: 1371n, netBookValue: 118629n },
      { month: '2026-02', quota: 2500n, accumulated: 3871n, netBookValue: 116129n },
    ])
    expect(s.nominalMonthlyQuota).toBe(2500n)
    expect(assetSchedule(base({ cost: c('1000'), lifeMonths: 3 })).nominalMonthlyQuota).toBe(33333n)
  })
})

describe('values at a date and status', () => {
  const s = assetSchedule(base({ inServiceOn: '2026-01-15' }))
  it('accumulated and net book value up to the month of the date (the whole month counts); before the start, nothing', () => {
    expect([s.accumulatedAt('2025-12'), s.accumulatedAt('2026-01'), s.accumulatedAt('2026-02-03'), s.accumulatedAt('2031-06')]).toEqual([0n, 1371n, 3871n, 120000n])
    expect([s.netBookValueAt('2026-01-01'), s.netBookValueAt('2026-01-20'), s.netBookValueAt('2035-01-01')]).toEqual([118629n, 118629n, 0n])
    expect(s.netBookValueAt('2025-12-31')).toBe(120000n)
    expect([s.quotaIn('2026-02'), s.quotaIn('2025-01'), s.quotaIn('2030-02')]).toEqual([2500n, 0n, 0n])
    // A year: from the accumulated at its start to the one at its end.
    expect(s.depreciationBetween('2027-01', '2027-12')).toBe(s.accumulatedAt('2027-12')! - s.accumulatedAt('2026-12')!)
    expect(s.depreciationBetween('2026-01', '2026-12')).toBe(1371n + 11n * 2500n)
  })
  it('active until the accumulated reaches cost − residual, then fully depreciated; no disposal → no result', () => {
    expect([s.statusAt('2029-12-31'), s.statusAt('2030-01-01'), s.statusAt('2040-01-01')]).toEqual(['active', 'fully_depreciated', 'fully_depreciated'])
    expect(s.disposalResult(100n)).toBeNull()
  })
})

describe('revisions', () => {
  const start = base({ proration: 'whole_month' }) // 25 € a month from January 2026
  it('a shorter life from a month on: what was accumulated stays, the rest is spread over the months left', () => {
    const s = assetSchedule({ ...start, revisions: [{ effectiveMonth: '2027-01', lifeMonths: 36, residualValue: 0n }] })
    // The life in force: the initial one before the revision, the revised one from its month.
    expect([s.lifeAt('2026-12'), s.lifeAt('2027-01'), s.lifeAt('2030-06-15')]).toEqual([48, 36, 36])
    expect(s.rows.length).toBe(36)
    expect(quotas(s).slice(10, 14)).toEqual([2500n, 2500n, 3750n, 3750n])
    expect(s.endMonth).toBe('2028-12')
    expect(total(s)).toBe(120000n)
    // The months before the revision are those of the original schedule.
    expect(assetSchedule(start).rows.slice(0, 12)).toEqual(s.rows.slice(0, 12))
  })
  it('a revision that leaves no months: everything left goes to its month', () => {
    const s = assetSchedule({ ...start, revisions: [{ effectiveMonth: '2027-01-01', lifeMonths: 12, residualValue: 0n }] })
    expect(s.rows.length).toBe(13)
    expect(s.rows.at(-1)).toEqual({ month: '2027-01', quota: 90000n, accumulated: 120000n, netBookValue: 0n })
    // Even a life shorter than what was consumed.
    expect(assetSchedule({ ...start, revisions: [{ effectiveMonth: '2027-01', lifeMonths: 6, residualValue: 0n }] }).rows.at(-1)!.quota).toBe(90000n)
  })
  it('a residual raised above the net value: quota 0 from then on, never negative; it counts as fully depreciated', () => {
    const s = assetSchedule({ ...start, revisions: [{ effectiveMonth: '2027-01', lifeMonths: 48, residualValue: c('950') }] })
    expect(s.rows.length).toBe(13)
    expect(s.rows.at(-1)).toEqual({ month: '2027-01', quota: 0n, accumulated: 30000n, netBookValue: 90000n })
    expect(s.residualAt('2027-01')).toBe(95000n)
    expect(s.residualAt('2026-12')).toBe(0n)
    expect(s.statusAt('2027-01-31')).toBe('fully_depreciated')
    expect(s.statusAt('2026-12-31')).toBe('active')
  })
  it('a residual raised but still below the net value: smaller quotas; two revisions apply in order', () => {
    const s = assetSchedule({ ...start, revisions: [
      { effectiveMonth: '2028-01', lifeMonths: 60, residualValue: 0n },
      { effectiveMonth: '2027-01', lifeMonths: 48, residualValue: c('120') },
    ] })
    // 2027: (1200 − 120 − 300) / 36 = 21.67 €; 2028: (1200 − 0 − 300 − 12 × 21.67) / (60 − 24) a month.
    expect(quotas(s).slice(12, 15)).toEqual([2167n, 2166n, 2167n])
    expect(s.accumulatedAt('2027-12')).toBe(30000n + 26000n)
    expect(s.rows.length).toBe(60)
    expect(total(s)).toBe(120000n)
  })
  it('a revision fully depreciated assets get after their end opens a new stretch', () => {
    const s = assetSchedule({ ...start, residualValue: c('120'), revisions: [{ effectiveMonth: '2030-06', lifeMonths: 60, residualValue: 0n }] })
    expect(s.quotaIn('2029-12')).toBe(2250n)
    expect([s.quotaIn('2030-01'), s.quotaIn('2030-05')]).toEqual([0n, 0n])
    // 12 € left over the 7 months up to the 60th (June–December 2030).
    expect(quotas(s).slice(-7)).toEqual([1714n, 1715n, 1714n, 1714n, 1714n, 1715n, 1714n])
    expect(s.endMonth).toBe('2030-12')
  })
  it('a revision not after the start or the previous one is refused', () => {
    expect(() => assetSchedule({ ...start, revisions: [{ effectiveMonth: '2026-01', lifeMonths: 12, residualValue: 0n }] })).toThrow(RangeError)
    expect(() => assetSchedule({ ...start, revisions: [{ effectiveMonth: '2026-05', lifeMonths: 12, residualValue: 0n }, { effectiveMonth: '2026-05-01', lifeMonths: 24, residualValue: 0n }] })).toThrow(RangeError)
  })
})

describe('assets already in use (opening)', () => {
  it('from the month after the opening date, what is left is spread over the life left as if it had depreciated from the start', () => {
    const s = assetSchedule(base({ inServiceOn: '2024-01-01', proration: 'whole_month', openingAccumulated: c('800'), openingAsOf: '2026-12-31' }))
    expect(s.rows[0]!.month).toBe('2027-01')
    expect(s.rows.length).toBe(12)
    expect(quotas(s).slice(0, 3)).toEqual([3333n, 3334n, 3333n])
    expect(total(s)).toBe(40000n)
    expect(s.endMonth).toBe('2027-12')
    // Before the opening date Whitespring does not know: unknown, not 0.
    expect([s.accumulatedAt('2026-06'), s.accumulatedAt('2026-12'), s.netBookValueAt('2026-12-31'), s.netBookValueAt('2026-05-01')]).toEqual([null, 80000n, 40000n, null])
    expect(s.statusAt('2026-06-30')).toBe('active')
  })
  it('a mid-month start counts its days in the life consumed: one month more with a quota', () => {
    const s = assetSchedule(base({ inServiceOn: '2024-01-15', openingAccumulated: c('850'), openingAsOf: '2026-12-31' }))
    expect(s.rows.length).toBe(13)
    expect(s.endMonth).toBe('2028-01')
    expect(total(s)).toBe(35000n)
    expect(quotas(s).every(x => x >= 0n)).toBe(true)
  })
  it('an opening at the end of the start month, nothing accumulated yet, is the original schedule', () => {
    const plain = assetSchedule(base({ inServiceOn: '2026-01-15' }))
    const s = assetSchedule(base({ inServiceOn: '2026-01-15', openingAccumulated: c('13.71'), openingAsOf: '2026-01-31' }))
    expect(s.rows).toEqual(plain.rows.slice(1))
  })
  it('the life already consumed: everything left goes to the first month; a revision must come after the opening date', () => {
    const s = assetSchedule(base({ inServiceOn: '2020-01-01', openingAccumulated: c('1000'), openingAsOf: '2026-12-31' }))
    expect(s.rows).toEqual([{ month: '2027-01', quota: 20000n, accumulated: 120000n, netBookValue: 0n }])
    expect(() => assetSchedule(base({ inServiceOn: '2024-01-01', openingAccumulated: 0n, openingAsOf: '2026-12-31', revisions: [{ effectiveMonth: '2026-12', lifeMonths: 60, residualValue: 0n }] }))).toThrow(RangeError)
    const revised = assetSchedule(base({ inServiceOn: '2024-01-01', openingAccumulated: c('800'), openingAsOf: '2026-12-31', revisions: [{ effectiveMonth: '2027-01', lifeMonths: 60, residualValue: 0n }] }))
    expect(revised.rows.length).toBe(24)
    expect(total(revised)).toBe(40000n)
  })
})

describe('disposal', () => {
  it('daily: the disposal month counts the days up to the disposal; the result is proceeds − net value; after it, off the books', () => {
    const s = assetSchedule(base({ disposedOn: '2026-06-15' }))
    expect(s.rows.length).toBe(6)
    expect(s.rows.at(-1)).toEqual({ month: '2026-06', quota: 1250n, accumulated: 13750n, netBookValue: 106250n })
    expect(s.netBookValueAt('2026-06-15')).toBe(106250n)
    expect(s.netBookValueAt('2026-06-16')).toBe(0n)
    expect(s.disposalResult(c('1000'))).toBe(-6250n)
    expect(s.disposalResult(null)).toBe(-106250n)
    expect(s.disposalResult(c('1100'))).toBe(3750n)
    expect([s.statusAt('2026-06-14'), s.statusAt('2026-06-15')]).toEqual(['active', 'disposed'])
    expect(s.accumulatedAt('2027-01')).toBe(13750n)
    expect(s.quotaIn('2026-07')).toBe(0n)
  })
  it('whole_month: the disposal month counts whole', () => {
    const s = assetSchedule(base({ proration: 'whole_month', disposedOn: '2026-06-15' }))
    expect(s.rows.at(-1)).toEqual({ month: '2026-06', quota: 2500n, accumulated: 15000n, netBookValue: 105000n })
    expect(s.disposalResult(c('1000'))).toBe(-5000n)
  })
  it('in the start month, daily counts the days between both dates', () => {
    const s = assetSchedule(base({ inServiceOn: '2026-01-10', disposedOn: '2026-01-20' }))
    expect(s.rows).toEqual([{ month: '2026-01', quota: 887n, accumulated: 887n, netBookValue: 119113n }])
  })
  it('after the end of the life: no quota, the residual is the value; disposed on the opening date: the opening value', () => {
    const s = assetSchedule(base({ cost: c('1000'), residualValue: c('100'), lifeMonths: 12, proration: 'whole_month', disposedOn: '2028-03-10' }))
    expect(s.endMonth).toBe('2026-12')
    expect(s.disposalResult(c('150'))).toBe(5000n)
    const o = assetSchedule(base({ inServiceOn: '2024-01-01', openingAccumulated: c('800'), openingAsOf: '2026-12-31', disposedOn: '2026-12-31' }))
    expect(o.rows).toEqual([])
    expect(o.endMonth).toBeNull()
    expect(o.disposalResult(c('500'))).toBe(10000n)
  })
})

describe('the sum is always exact', () => {
  it('over generated assets (both prorations, residuals, mid-month starts, openings, revisions and disposals)', () => {
    let seed = 42
    const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n }
    for (let k = 0; k < 400; k++) {
      const cost = BigInt(1 + rnd(5_000_000))
      const residualValue = rnd(3) === 0 ? BigInt(rnd(Number(cost))) : 0n
      const lifeMonths = 1 + rnd(120)
      const year = 2020 + rnd(8)
      const month = 1 + rnd(12)
      const inServiceOn = `${year}-${String(month).padStart(2, '0')}-${String(1 + rnd(28)).padStart(2, '0')}`
      const proration = rnd(2) ? 'daily' as const : 'whole_month' as const
      const startI = year * 12 + month - 1
      const revisionI = startI + 1 + rnd(lifeMonths + 6)
      const revisions = rnd(2) ? [{ effectiveMonth: `${Math.floor(revisionI / 12)}-${String((revisionI % 12) + 1).padStart(2, '0')}`, lifeMonths: 1 + rnd(150), residualValue: BigInt(rnd(Number(cost))) }] : []
      const disposalI = startI + rnd(lifeMonths + 12)
      const disposedOn = rnd(3) === 0 ? `${Math.floor(disposalI / 12)}-${String((disposalI % 12) + 1).padStart(2, '0')}-28` : null
      const input: AssetScheduleInput = { cost, residualValue, lifeMonths, inServiceOn, proration, revisions, disposedOn: disposedOn && disposedOn >= inServiceOn ? disposedOn : null }
      const s = assetSchedule(input)
      const label = JSON.stringify(input, (_k, v) => (typeof v === 'bigint' ? String(v) : v))
      expect(s.rows.every(r => r.quota >= 0n), label).toBe(true)
      expect(s.rows.every((r, i) => r.accumulated === (i ? s.rows[i - 1]!.accumulated : 0n) + r.quota && r.netBookValue === cost - r.accumulated), label).toBe(true)
      const last = s.rows.at(-1)!
      const residualAtEnd = s.residualAt(last.month)
      if (!input.disposedOn) expect(last.accumulated, label).toBe(cost - residualAtEnd > last.accumulated - last.quota ? cost - residualAtEnd : last.accumulated)
      expect(last.accumulated <= cost, label).toBe(true)
    }
  })
})

// Nasty judge r3: the life consumed at an opening date was a loop over every month since the start, with fractions that
// were never reduced (1900 → 9999 took seconds). It is computed directly now; a brute-force sum is the reference.
describe('the life consumed at an opening date (nasty judge r3)', () => {
  const days = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
  /** Month by month, as the schedule used to: whole months 1, the start and disposal months by days with `daily`. */
  function bruteForce(inServiceOn: string, through: string, proration: 'daily' | 'whole_month', disposedOn: string | null) {
    let n = 0n
    let d = 1n
    let y = Number(inServiceOn.slice(0, 4))
    let m = Number(inServiceOn.slice(5, 7))
    for (;;) {
      const ym = `${y}-${String(m).padStart(2, '0')}`
      if (ym > through.slice(0, 7)) break
      const dm = days(y, m)
      const from = ym === inServiceOn.slice(0, 7) ? Number(inServiceOn.slice(8, 10)) : 1
      const to = disposedOn && ym === disposedOn.slice(0, 7) ? Number(disposedOn.slice(8, 10)) : dm
      const [fn, fd] = proration === 'whole_month' ? [1n, 1n] : [BigInt(Math.max(0, to - from + 1)), BigInt(dm)]
      n = n * fd + fn * d
      d = d * fd
      if (++m > 12) { m = 1; y++ }
    }
    return { n, d }
  }
  it('equals the month-by-month sum over generated short ranges', () => {
    let seed = 7
    const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n }
    const pad = (x: number) => String(x).padStart(2, '0')
    for (let k = 0; k < 500; k++) {
      const y = 1990 + rnd(40)
      const m = 1 + rnd(12)
      const inServiceOn = `${y}-${pad(m)}-${pad(1 + rnd(days(y, m)))}`
      const endI = y * 12 + m - 1 + rnd(40)
      const ey = Math.floor(endI / 12)
      const em = (endI % 12) + 1
      const through = `${ey}-${pad(em)}-${pad(days(ey, em))}`
      const disI = y * 12 + m - 1 + rnd(50)
      const dy = Math.floor(disI / 12)
      const dm = (disI % 12) + 1
      const disposedOn = rnd(3) === 0 ? `${dy}-${pad(dm)}-${pad(1 + rnd(days(dy, dm)))}` : null
      const proration = rnd(2) ? 'daily' as const : 'whole_month' as const
      const label = JSON.stringify({ inServiceOn, through, proration, disposedOn })
      const got = lifeConsumedThrough(inServiceOn, through, proration, disposedOn && disposedOn >= inServiceOn ? disposedOn : null)
      const want = bruteForce(inServiceOn, through, proration, disposedOn && disposedOn >= inServiceOn ? disposedOn : null)
      expect(got.n * want.d, label).toBe(want.n * got.d)
    }
  })
  it('an asset in use since 1900 with its opening in 2199 is computed at once', () => {
    const t0 = performance.now()
    const s = assetSchedule(base({ inServiceOn: '1900-01-15', openingAccumulated: c('100'), openingAsOf: '2199-11-30', disposedOn: '2199-12-20' }))
    const t1 = performance.now()
    // A 1200-month life by days with a mid-month start: 1201 rows whose fractions stay small.
    const long = assetSchedule(base({ inServiceOn: '1900-01-15', lifeMonths: 1200 }))
    const t2 = performance.now()
    // Without the API's bounds (pure function): the year 9999 is no slower.
    const far = assetSchedule(base({ inServiceOn: '1900-01-15', openingAccumulated: c('100'), openingAsOf: '9999-11-30' }))
    const t3 = performance.now()
    expect(t1 - t0).toBeLessThan(100)
    expect(t2 - t1).toBeLessThan(100)
    expect(t3 - t2).toBeLessThan(100)
    expect(s.rows).toEqual([{ month: '2199-12', quota: 110000n, accumulated: 120000n, netBookValue: 0n }])
    expect([long.rows.length, long.rows.reduce((a, r) => a + r.quota, 0n)]).toEqual([1201, 120000n])
    expect(far.rows).toEqual([{ month: '9999-12', quota: 110000n, accumulated: 120000n, netBookValue: 0n }])
  })
})
