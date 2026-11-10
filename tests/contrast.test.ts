import { describe, expect, it } from 'vitest'
import { contrastRatio, readableOn } from '../shared/utils/contrast'

describe('brand colour text (A19)', () => {
  it('picks the readable text colour for any brand colour', () => {
    expect(readableOn('#4d5575')).toBe('#f8f5ef') // default slate: light text
    expect(readableOn('#e16c50')).toBe('#1b1917') // an orange brand: dark text (light would be 2.99:1)
    expect(contrastRatio(readableOn('#e16c50'), '#e16c50')).toBeGreaterThan(4.5)
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5)
  })
})
