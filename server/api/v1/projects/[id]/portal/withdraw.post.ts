import { routes } from '../../../../../contracts/routes'
import { withdrawPortalItem } from '../../../../../services/portal/publications'

export default defineApi(routes.withdrawPortalItem, ({ actor, params, body }) => withdrawPortalItem(actor!, params.id, { kind: body.kind, id: body.itemId, publicationId: body.publicationId }))
