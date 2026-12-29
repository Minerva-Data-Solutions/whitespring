import { routes } from '../../../../contracts/routes'
import { deleteVault } from '../../../../services/well-done/private-notes'

export default defineApi(routes.deletePrivateVault, ({ actor }) => deleteVault(actor!))
