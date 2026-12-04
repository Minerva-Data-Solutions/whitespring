// v0.29.0 accounting-treasury OR-5b: the months the accounting home asks for (each period preset on a given day, across
// year ends), the interval's choices and limit, the civil days a figure's list is filtered by, and the sign of an amount
// read exactly (never through a float).
import { describe, expect, it } from 'vitest'
import { amountSign, dashboardQueryOf, dashboardViewFromQuery, listLink, monthChoices, monthDays, periodMonths, type DashboardPrefs } from '../app/utils/dashboard'
import { formatLongDayRange } from '../app/utils/format'
import { dayPeriod } from '../app/utils/periods'
import { monthCount } from '../shared/utils/tz'

describe('dashboard periods', () => {
  it('works out every preset from today', () => {
    const today = '2026-12-03'
    expect(periodMonths('thisYear', today)).toEqual({ from: '2026-01', to: '2026-12' })
    expect(periodMonths('thisMonth', today)).toEqual({ from: '2026-12', to: '2026-12' })
    expect(periodMonths('thisQuarter', today)).toEqual({ from: '2026-10', to: '2026-12' })
    expect(periodMonths('lastQuarter', today)).toEqual({ from: '2026-07', to: '2026-09' })
    expect(periodMonths('last12', today)).toEqual({ from: '2026-01', to: '2026-12' })
    expect(periodMonths('lastYear', today)).toEqual({ from: '2025-01', to: '2025-12' })
  })

  it('crosses the year at its start', () => {
    const today = '2027-02-10'
    expect(periodMonths('thisYear', today)).toEqual({ from: '2027-01', to: '2027-02' })
    expect(periodMonths('thisQuarter', today)).toEqual({ from: '2027-01', to: '2027-02' })
    expect(periodMonths('lastQuarter', today)).toEqual({ from: '2026-10', to: '2026-12' })
    expect(periodMonths('last12', today)).toEqual({ from: '2026-03', to: '2027-02' })
  })

  it('counts months and offers the interval newest first', () => {
    expect(monthCount('2024-01', '2026-12')).toBe(36)
    expect(monthCount('2026-05', '2026-04')).toBe(0)
    const choices = monthChoices('2026-12-03', 1)
    expect(choices[0]).toBe('2026-12')
    expect(choices.at(-1)).toBe('2025-01')
    expect(choices).toHaveLength(24)
    expect(monthChoices('2026-12-03', 1, ['2019-04', 'nope'])).toContain('2019-04')
    expect(monthChoices('2026-12-03', 1, ['2019-04']).at(-1)).toBe('2019-04')
  })

  it('gives the civil days of a range, leap years included', () => {
    expect(monthDays('2028-01', '2028-02')).toEqual({ from: '2028-01-01', to: '2028-02-29' })
    expect(monthDays('2026-10', '2026-12')).toEqual({ from: '2026-10-01', to: '2026-12-31' })
  })

  it('builds list links without empty filters', () => {
    expect(listLink('/accounting/expenses', { tab: 'expenses', payment: 'overdue', legalEntityId: '' })).toBe('/accounting/expenses?tab=expenses&payment=overdue')
    expect(listLink('/accounting/sales', {})).toBe('/accounting/sales')
  })

  it('reads the sign of an amount exactly', () => {
    expect(amountSign('-0.01')).toBe(-1)
    expect(amountSign('0.00')).toBe(0)
    expect(amountSign('-0.00')).toBe(0)
    expect(amountSign('12.30')).toBe(1)
    expect(amountSign(null)).toBe(0)
  })
})

describe('day periods (exports, an account\'s movements)', () => {
  it('works out every preset from today; quarters cross the year', () => {
    expect(dayPeriod('last90', '2026-12-03')).toEqual({ from: '2026-09-05', to: '2026-12-03' })
    expect(dayPeriod('thisMonth', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(dayPeriod('thisQuarter', '2026-12-03')).toEqual({ from: '2026-10-01', to: '2026-12-31' })
    expect(dayPeriod('lastQuarter', '2026-12-03')).toEqual({ from: '2026-07-01', to: '2026-09-30' })
    expect(dayPeriod('lastQuarter', '2027-02-10')).toEqual({ from: '2026-10-01', to: '2026-12-31' })
    expect(dayPeriod('thisYear', '2026-12-03')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
    expect(dayPeriod('lastYear', '2026-12-03')).toEqual({ from: '2025-01-01', to: '2025-12-31' })
  })
})

describe('a shared view of the home (code review round 3)', () => {
  const stored: DashboardPrefs = { basis: 'cash', period: 'lastYear', from: '', to: '' }

  it('an address without the home\'s parameters keeps what this browser remembered', () => {
    expect(dashboardViewFromQuery({}, stored)).toEqual({ prefs: stored })
    expect(dashboardViewFromQuery({ tab: 'invoices' }, stored)).toEqual({ prefs: stored })
  })

  it('an address with any of them is a whole view: what it leaves out is the default, not the remembered', () => {
    expect(dashboardViewFromQuery({ legalEntityId: 'e1' }, stored)).toEqual({ prefs: { basis: 'accrual', period: 'thisYear', from: '', to: '' }, entity: 'e1', currency: null })
    expect(dashboardViewFromQuery({ basis: 'accrual', period: 'thisYear' }, stored)).toEqual({ prefs: { basis: 'accrual', period: 'thisYear', from: '', to: '' }, entity: null, currency: null })
    expect(dashboardViewFromQuery({ period: 'custom', from: '2025-03', to: '2026-02', currency: 'USD' }, stored)).toEqual({ prefs: { basis: 'accrual', period: 'custom', from: '2025-03', to: '2026-02' }, entity: null, currency: 'USD' })
    // Unknown values fall back to the defaults too.
    expect(dashboardViewFromQuery({ basis: 'x', period: 'nope', currency: 'usd' }, stored)).toEqual({ prefs: { basis: 'accrual', period: 'thisYear', from: '', to: '' }, entity: null, currency: null })
  })

  it('the address the page writes always says the basis, the period and the company', () => {
    expect(dashboardQueryOf({ basis: 'accrual', period: 'thisYear', from: '', to: '' }, 'e1', '')).toEqual({ legalEntityId: 'e1', period: 'thisYear', basis: 'accrual' })
    expect(dashboardQueryOf({ basis: 'cash', period: 'custom', from: '2025-03', to: '2026-02' }, 'e1', 'USD')).toEqual({ legalEntityId: 'e1', period: 'custom', from: '2025-03', to: '2026-02', basis: 'cash', currency: 'USD' })
    // Read back, it is the same view in a browser that remembers another one.
    const q = dashboardQueryOf({ basis: 'accrual', period: 'thisYear', from: '', to: '' }, 'e1', '')
    expect(dashboardViewFromQuery(q, stored)).toEqual({ prefs: { basis: 'accrual', period: 'thisYear', from: '', to: '' }, entity: 'e1', currency: null })
  })
})

describe('the period a linked list shows (UI review round 6)', () => {
  it('says the year once when both ends share it, and both years when the range spans two', () => {
    expect(formatLongDayRange('2026-01-01', '2026-12-31', 'ca')).toBe('1 de gener – 31 de desembre del 2026')
    expect(formatLongDayRange('2025-11-01', '2026-01-31', 'ca')).toBe('1 de novembre del 2025 – 31 de gener del 2026')
    expect(formatLongDayRange('2026-03-05', '2026-03-05', 'ca')).toBe('5 de març del 2026')
  })
})
