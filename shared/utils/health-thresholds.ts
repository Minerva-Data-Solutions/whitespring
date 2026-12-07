// The default project health thresholds (v0.30.0, project-health 02), shared so Settings can show them next to each
// field. The server owns them: `server/services/health/thresholds.ts` validates and applies them.
export interface HealthThresholdValues { budgetMarginPoints: number, dueSoonDays: number, dueSoonPendingPercent: number, inactiveDays: number, requestWorkdays: number, blockedWorkdays: number }

/** Consumption ahead of progress by 15 points; due in 7 days with more than 20 % of the estimate pending; no activity
 * for 14 days; requests waiting more than 3 working days; blocked more than 5 (ticket 02, INICIAL). */
export const DEFAULT_HEALTH_THRESHOLDS: HealthThresholdValues = {
  budgetMarginPoints: 15, dueSoonDays: 7, dueSoonPendingPercent: 20, inactiveDays: 14, requestWorkdays: 3, blockedWorkdays: 5,
}
