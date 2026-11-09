import { routes } from '../../../contracts/routes'
import { createRate } from '../../../services/rates'

export default defineApi(routes.createRate, ({ actor, body, key }) => createRate(actor!, body, key))
