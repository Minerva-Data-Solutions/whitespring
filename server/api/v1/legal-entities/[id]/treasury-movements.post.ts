import { routes } from '../../../../contracts/routes'
import { createTreasuryMovement } from '../../../../services/accounting/treasury'

export default defineApi(routes.createTreasuryMovement, ({ actor, params, body, key }) => createTreasuryMovement(actor!, params.id, body, key))
