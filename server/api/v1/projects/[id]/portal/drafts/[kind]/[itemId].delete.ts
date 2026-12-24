import { routes } from '../../../../../../../contracts/routes'
import { discardPortalDraft } from '../../../../../../../services/portal/publications'

export default defineApi(routes.discardPortalDraft, ({ actor, params, query }) => discardPortalDraft(actor!, params.id, { kind: params.kind, id: params.itemId, revision: query.revision }))
