import { routes } from '../../../../../contracts/routes'
import { portalWithdrawAnswer } from '../../../../../services/portal'

export default defineApi(routes.portalWithdrawAnswer, ({ actor, params }) => portalWithdrawAnswer(actor!, params.id))
