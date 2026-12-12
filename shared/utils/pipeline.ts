// The light CRM's closed lists (clients-pipeline, visual-redesign OR-11/12), shared by the database schema, the services
// and the Clients screens.

export const CLIENT_STAGES = ['prospect', 'talking', 'proposal_sent', 'active', 'on_hold', 'lost'] as const
export type PipelineStage = typeof CLIENT_STAGES[number]
export const LOST_REASONS = ['price', 'timing', 'competitor', 'no_response', 'other'] as const
/** The stages where a client is expected to have a next step: not on hold (it shows when to resume), not lost. */
export const STEP_STAGES: readonly PipelineStage[] = ['prospect', 'talking', 'proposal_sent', 'active']
