// Service templates and offers (v0.37.0, offer-to-project): the closed lists the server and the UI share.

/** Phase colours: the app's `--tone-*` tokens. A phase without one takes the tone of its position. */
export const PHASE_TONES = ['sky', 'sage', 'sand', 'rose', 'lilac', 'teal'] as const
export type PhaseTone = typeof PHASE_TONES[number]
export const toneAt = (tone: string | null | undefined, index: number): PhaseTone =>
  (PHASE_TONES as readonly string[]).includes(tone ?? '') ? tone as PhaseTone : PHASE_TONES[index % PHASE_TONES.length]!

/** When a share of the payment plan is due: on winning, at the end of a phase, at the end of the project, on a date. */
export const PAYMENT_MOMENTS = ['on_win', 'phase_end', 'project_end', 'date'] as const
export type PaymentMoment = typeof PAYMENT_MOMENTS[number]

export const PAYMENT_STATUSES = ['pending', 'ready'] as const

/** Why a task has no date in a chain: its lag is open, or the task it follows has no date. */
export const UNSCHEDULED_REASONS = ['open_lag', 'after_unscheduled'] as const
export type UnscheduledReason = typeof UNSCHEDULED_REASONS[number]
