// Project health thresholds (v0.30.0, project-health 02): one set per installation, defaults the admin can change.
// Pure (no database): the contracts import the schema.
import { z } from 'zod'
import type { HealthThresholds as Stored } from '../../database/schema/core'

export type HealthThresholds = Stored

/** The defaults of ticket 02 (INICIAL): consumption ahead of progress by 15 points; due in 7 days with more than 20 %
 * of the estimate pending; no activity for 14 days; requests waiting more than 3 working days; blocked more than 5. */
export const DEFAULT_HEALTH_THRESHOLDS: HealthThresholds = {
  budgetMarginPoints: 15, dueSoonDays: 7, dueSoonPendingPercent: 20, inactiveDays: 14, requestWorkdays: 3, blockedWorkdays: 5,
}

const int = (min: number, max: number, description: string) => z.number().int().min(min).max(max).meta({ description })
export const HealthThresholdsSchema = z.object({
  budgetMarginPoints: int(0, 100, 'Budget ahead: consumption (%) at or over progress (%) plus these points'),
  dueSoonDays: int(0, 365, 'Project due: days before the due date when pending work starts to count'),
  dueSoonPendingPercent: int(0, 100, 'Project due: share of the estimate still pending (%) that puts it at risk within those days'),
  inactiveDays: int(1, 365, 'Inactive: days without team activity on an active project'),
  requestWorkdays: int(0, 60, 'Requests unanswered: working days waiting for the team'),
  blockedWorkdays: int(0, 60, 'Tasks blocked: working days blocked'),
}).meta({ id: 'HealthThresholds' })

/** The stored value over the defaults: a key the admin never set (or an older installation) takes its default. */
export function healthThresholds(stored: Partial<HealthThresholds> | null | undefined): HealthThresholds {
  const out = { ...DEFAULT_HEALTH_THRESHOLDS }
  for (const k of Object.keys(out) as (keyof HealthThresholds)[]) {
    const v = stored?.[k]
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0) out[k] = v
  }
  return out
}
