import { routes } from '../../../contracts/routes'
import { updateRate } from '../../../services/rates'

export default defineApi(routes.updateRate, ({ actor, params, body }) => updateRate(actor!, params.id, body))
