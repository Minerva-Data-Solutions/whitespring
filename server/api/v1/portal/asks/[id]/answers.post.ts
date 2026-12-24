import { routes } from '../../../../../contracts/routes'
import { portalOpenAnswer } from '../../../../../services/portal'

export default defineApi(routes.portalOpenAnswer, ({ actor, params, body, key }) => portalOpenAnswer(actor!, params.id, body, key))
