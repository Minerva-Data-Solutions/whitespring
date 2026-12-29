import { routes } from '../../../../contracts/routes'
import { listNotes } from '../../../../services/well-done/private-notes'

export default defineApi(routes.listPrivateNotes, ({ actor, query }) => listNotes(actor!, query.vaultId))
