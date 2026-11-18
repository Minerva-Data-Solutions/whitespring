import { routes } from '../../../contracts/routes'
import { requestDescription } from '../../../services/description-suggestions'

export default defineApi(routes.requestDescription, ({ actor, body, key }) => requestDescription(actor!, body, key))
