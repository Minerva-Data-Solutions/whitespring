import { routes } from '../../../../contracts/routes'
import { cancelStep } from '../../../../services/pipeline/next-steps'

export default defineApi(routes.cancelNextStep, ({ actor, params, body }) => cancelStep(actor!, params.id, body))
