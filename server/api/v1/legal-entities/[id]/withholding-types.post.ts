import { routes } from '../../../../contracts/routes'
import { createWithholdingType } from '../../../../services/accounting/withholdings'

export default defineApi(routes.createWithholdingType, ({ actor, params, body, key }) => createWithholdingType(actor!, params.id, body, key))
