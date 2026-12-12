import { routes } from '../../../../contracts/routes'
import { previewOfferPlan } from '../../../../services/chain'

export default defineApi(routes.planPlannedProject, ({ actor, params, body }) => previewOfferPlan(actor!, params.id, body))
