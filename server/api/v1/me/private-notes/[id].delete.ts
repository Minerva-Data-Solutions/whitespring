import { routes } from '../../../../contracts/routes'
import { deleteNote } from '../../../../services/well-done/private-notes'

export default defineApi(routes.deletePrivateNote, ({ actor, params }) => deleteNote(actor!, params.id))
