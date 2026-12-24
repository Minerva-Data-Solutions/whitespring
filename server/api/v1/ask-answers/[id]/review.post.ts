import { routes } from '../../../../contracts/routes'
import { reviewAskAnswer } from '../../../../services/portal/asks'

export default defineApi(routes.reviewAskAnswer, ({ actor, params }) => reviewAskAnswer(actor!, params.id))
