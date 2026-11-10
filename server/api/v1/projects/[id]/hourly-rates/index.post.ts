import { routes } from '../../../../../contracts/routes'
import { createHourlyRate } from '../../../../../services/hourly'

export default defineApi(routes.createHourlyRate, ({ actor, params, body, key }) => createHourlyRate(actor!, params.id, body, key))
