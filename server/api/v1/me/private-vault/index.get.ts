import { routes } from '../../../../contracts/routes'
import { getVault } from '../../../../services/well-done/private-notes'

export default defineApi(routes.myPrivateVault, ({ actor }) => getVault(actor!))
