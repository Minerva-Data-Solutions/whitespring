// The `template` option of winning a planned project (v0.23.0, project-templates OR-4). Only zod here: the contracts
// import it, and the services behind winning import the contracts (through proposals), so it must not pull them in.
import { z } from 'zod'

export const WinTemplate = z.object({
  id: z.uuid(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish().meta({ description: 'Day 0 of the template; without it the project has no dates' }),
  roles: z.record(z.string().min(1).max(60), z.string().min(1).max(100).nullable()).default({}).meta({ description: 'Template role → user id; null or missing = nobody' }),
}).meta({ description: 'Create the project from this template: its structure, contract and rules (paused); name, client, currency and budget come from the planned project' })
