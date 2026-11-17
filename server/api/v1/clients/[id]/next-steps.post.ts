import { routes } from '../../../../contracts/routes'
import { createStep } from '../../../../services/pipeline/next-steps'

export default defineApi(routes.createNextStep, ({ actor, params, body, key }) => createStep(actor!, params.id, body, key))
