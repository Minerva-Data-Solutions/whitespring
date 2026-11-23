import { routes } from '../../../../../contracts/routes'
import { getHourBank } from '../../../../../services/hour-bank'

export default defineApi(routes.getHourBank, ({ actor, params }) => getHourBank(actor!, params.id))
