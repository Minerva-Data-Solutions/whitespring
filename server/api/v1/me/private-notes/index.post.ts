import { routes } from '../../../../contracts/routes'
import { createNote } from '../../../../services/well-done/private-notes'

export default defineApi(routes.createPrivateNote, ({ actor, body }) => createNote(actor!, body))
