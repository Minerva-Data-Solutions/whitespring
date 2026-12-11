import { routes } from '../../../contracts/routes'
import { setCompanyPrice } from '../../../services/prices'

export default defineApi(routes.setCompanyPrice, ({ actor, body, key }) => setCompanyPrice(actor!, body, key))
