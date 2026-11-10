import { routes } from '../../../contracts/routes'
import { clientUpdateDraft } from '../../../services/assist/client-update-draft'

export default defineApi(routes.clientUpdateDraft, ({ actor, query }) => clientUpdateDraft(actor!, query.projectId))
