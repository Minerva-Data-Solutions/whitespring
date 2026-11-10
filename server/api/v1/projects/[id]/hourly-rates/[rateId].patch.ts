import { routes } from '../../../../../contracts/routes'
import { updateHourlyRate } from '../../../../../services/hourly'

export default defineApi(routes.updateHourlyRate, ({ actor, params, body }) => updateHourlyRate(actor!, params.id, params.rateId, body))
