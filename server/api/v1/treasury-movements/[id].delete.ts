import { routes } from '../../../contracts/routes'
import { deleteTreasuryMovement } from '../../../services/accounting/treasury'

export default defineApi(routes.deleteTreasuryMovement, ({ actor, params }) => deleteTreasuryMovement(actor!, params.id))
