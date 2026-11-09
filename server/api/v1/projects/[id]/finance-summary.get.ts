import { routes } from '../../../../contracts/routes'
import { projectFinance } from '../../../../services/finance'

export default defineApi(routes.projectFinance, ({ actor, params }) => projectFinance(actor!, params.id))
