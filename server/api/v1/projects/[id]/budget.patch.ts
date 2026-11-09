import { z } from 'zod'
import { setInitialBudget } from '../../../../services/projects'

const Body = z.object({ agreedAmount: money.nullable(), budgetMinutes: minutes.nullable() }).partial().extend(version.shape)
export default defineActorHandler(async (event, actor) => {
  const { version: v, ...input } = await readValidatedBody(event, Body.parse)
  await setInitialBudget(actor, id.parse(getRouterParam(event, 'id')), v, input)
  return { ok: true }
})
