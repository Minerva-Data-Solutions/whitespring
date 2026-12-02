import { routes } from '../../../contracts/routes'
import { updateWithholdingType } from '../../../services/accounting/withholdings'

export default defineApi(routes.updateWithholdingType, ({ actor, params, body }) => updateWithholdingType(actor!, params.id, body))
