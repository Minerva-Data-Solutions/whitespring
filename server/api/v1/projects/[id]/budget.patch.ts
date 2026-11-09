import { routes } from '../../../../contracts/routes'
import { setInitialBudget } from '../../../../services/projects'

export default defineApi(routes.setBudget, async ({ actor, params, body: { version, ...input } }) => {
  await setInitialBudget(actor!, params.id, version, input)
  return { ok: true }
})
