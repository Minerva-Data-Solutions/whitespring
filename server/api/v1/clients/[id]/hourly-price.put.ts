import { routes } from '../../../../contracts/routes'
import { setClientPrice } from '../../../../services/prices'

export default defineApi(routes.setClientPrice, ({ actor, params, body, key }) => setClientPrice(actor!, params.id, body, key))
