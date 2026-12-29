import { routes } from '../../../../contracts/routes'
import { updateNote } from '../../../../services/well-done/private-notes'

export default defineApi(routes.updatePrivateNote, ({ actor, params, body }) => updateNote(actor!, params.id, body))
