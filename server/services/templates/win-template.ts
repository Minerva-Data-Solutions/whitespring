// The `template` option of winning a planned project (v0.23.0, project-templates OR-4) and the structure edited in
// «Prepara el projecte» (v0.37.0). Only zod and the template shapes here: the contracts import it, and the services behind
// winning import the contracts (through proposals), so it must not pull them in.
import { z } from 'zod'
import { TemplatePhase, TemplateTask } from './templates'

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

/** A task as «Prepara el projecte» leaves it (v0.37.0): the template's task shape plus a date set by hand. */
export const EditedTask = TemplateTask.extend({
  dueDate: date.nullish().meta({ description: 'Set by hand: kept as it is (warns outside its lag or on a non-working day); null = computed' }),
  assigneeId: z.string().min(1).max(100).nullish().meta({ description: 'A person for this task instead of its role\'s (null = nobody); omitted = the role\'s' }),
})
/** The structure edited before creating (v0.37.0): it replaces the template's phases and tasks for this project only. */
export const PlanEdits = z.object({
  milestones: z.array(TemplatePhase).max(50).optional().meta({ description: 'The phases, edited (omitted = the template\'s)' }),
  tasks: z.array(EditedTask).max(200).optional().meta({ description: 'Every task, edited: renamed, moved, added (new key) or removed (left out). A task with the key of the template\'s keeps its description when `description` is omitted. Omitted = the template\'s' }),
})

export const WinTemplate = z.object({
  id: z.uuid(),
  startDate: date.nullish().meta({ description: 'Day 0 of the template; without it the project has no dates' }),
  roles: z.record(z.string().min(1).max(60), z.string().min(1).max(100).nullable()).default({}).meta({ description: 'Template role → user id; null or missing = nobody' }),
  ...PlanEdits.shape,
}).meta({ description: 'Create the project from this template: its structure, contract and rules (paused); name, client, currency and budget come from the planned project. `milestones`/`tasks`: the structure edited in «Prepara el projecte» (then, with a start date, the project is born active)' })
