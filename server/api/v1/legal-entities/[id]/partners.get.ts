import { routes } from '../../../../contracts/routes'
import { listPartners } from '../../../../services/accounting/partners'

export default defineApi(routes.listPartners, ({ actor, params, query }) => listPartners(actor!, params.id, query))
