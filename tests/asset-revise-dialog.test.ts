// v0.28.0 accounting-assets, nasty judge r3: the «Revisa la vida útil» dialog starts from the life and residual in force
// in the month the revision applies (the last revision, maybe one still to come, or the initial values: what the server
// applies), not today's, and always sends both, so going back to an earlier value is a change like any other.
import { describe, expect, it } from 'vitest'
import { revisionBase, revisionBody, type Asset } from '../app/utils/assets'

const asset = (over: Partial<Asset> = {}) => ({
  lifeMonths: 48, residualValue: '0.00', currentLifeMonths: 48, currentResidualValue: '0.00', version: 3, revisions: [], ...over,
}) as unknown as Asset
const revision = (effectiveMonth: string, lifeMonths: number, residualValue: string) =>
  ({ id: effectiveMonth, effectiveMonth, lifeMonths, residualValue, reason: 'x', createdBy: 'u', createdAt: '2026-01-01T00:00:00Z' })

describe('revise dialog', () => {
  it('starts from the values of the last revision (one still to come included), else the initial ones', () => {
    expect(revisionBase(asset())).toEqual({ lifeMonths: 48, residualValue: '0.00' })
    // Today 48 months and 0 are in force; from 2027-06 a revision says 36 and 100: a new one (after it) starts there.
    const future = asset({ revisions: [revision('2027-06-01', 36, '100.00')] })
    expect(revisionBase(future)).toEqual({ lifeMonths: 36, residualValue: '100.00' })
  })
  it('sends both fields; going back to today\'s values is a change; the values in force are not', () => {
    const future = asset({ revisions: [revision('2027-06-01', 36, '100.00')] })
    expect(revisionBody(future, { effectiveMonth: '2027-08', lifeMonths: '48', residualValue: '0' }))
      .toEqual({ effectiveMonth: '2027-08', lifeMonths: 48, residualValue: '0', version: 3 })
    expect(revisionBody(future, { effectiveMonth: '2027-08', lifeMonths: '36', residualValue: '' }))
      .toEqual({ effectiveMonth: '2027-08', lifeMonths: 36, residualValue: '0', version: 3 })
    expect(revisionBody(future, { effectiveMonth: '2027-08', lifeMonths: '36', residualValue: '100' })).toBeNull()
    expect(revisionBody(asset(), { effectiveMonth: '2027-08', lifeMonths: '48', residualValue: '' })).toBeNull()
  })
})
