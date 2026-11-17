import { routes } from '../../../contracts/routes'
import { updateStep } from '../../../services/pipeline/next-steps'

export default defineApi(routes.updateNextStep, ({ actor, params, body }) => updateStep(actor!, params.id, body))
