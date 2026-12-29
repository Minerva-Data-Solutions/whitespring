import { routes } from '../../../../contracts/routes'
import { deleteNote } from '../../../../services/well-done/private-notes'

export default defineApi(routes.deletePrivateNote, ({ actor, params, query }) => deleteNote(actor!, params.id, query))
