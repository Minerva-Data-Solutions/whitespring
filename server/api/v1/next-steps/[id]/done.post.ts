import { routes } from '../../../../contracts/routes'
import { completeStep } from '../../../../services/pipeline/next-steps'

export default defineApi(routes.completeNextStep, ({ actor, params, body }) => completeStep(actor!, params.id, body))
