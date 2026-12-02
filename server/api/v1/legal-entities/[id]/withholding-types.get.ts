import { routes } from '../../../../contracts/routes'
import { listWithholdingTypes } from '../../../../services/accounting/withholdings'

export default defineApi(routes.listWithholdingTypes, ({ actor, params, query }) => listWithholdingTypes(actor!, params.id, query))
