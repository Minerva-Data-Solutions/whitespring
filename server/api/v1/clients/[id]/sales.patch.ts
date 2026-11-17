import { routes } from '../../../../contracts/routes'
import { updateSales } from '../../../../services/pipeline/board'

export default defineApi(routes.updateClientSales, ({ actor, params, body }) => updateSales(actor!, params.id, body))
