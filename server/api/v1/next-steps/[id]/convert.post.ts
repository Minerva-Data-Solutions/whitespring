import { routes } from '../../../../contracts/routes'
import { convertStep } from '../../../../services/pipeline/next-steps'

export default defineApi(routes.convertNextStep, ({ actor, params, body }) => convertStep(actor!, params.id, body))
