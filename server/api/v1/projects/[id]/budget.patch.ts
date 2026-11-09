import { z } from 'zod'
import { setInitialBudget } from '../../../../services/projects'

const Body = z.object({ agreedAmount: money.nullable(), budgetMinutes: minutes.nullable() }).partial()
export default defineActorHandler(async (event, actor) => {
  await setInitialBudget(actor, id.parse(getRouterParam(event, 'id')), await readValidatedBody(event, Body.parse))
  return { ok: true }
})
