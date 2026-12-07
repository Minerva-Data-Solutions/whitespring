// Project health thresholds (v0.30.0, project-health 02): one set per installation, defaults the admin can change.
// Pure (no database): the contracts import the schema.
import { z } from 'zod'
import type { HealthThresholds as Stored } from '../../database/schema/core'
import { DEFAULT_HEALTH_THRESHOLDS } from '../../../shared/utils/health-thresholds'

export type HealthThresholds = Stored

/** The defaults of ticket 02 (INICIAL), shared with Settings. */
export { DEFAULT_HEALTH_THRESHOLDS }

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
