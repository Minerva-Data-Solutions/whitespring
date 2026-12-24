import { routes } from '../../../../../../../../contracts/routes'
import { markThreadHandled } from '../../../../../../../../services/portal/threads'

export default defineApi(routes.markThreadHandled, ({ actor, params, body }) => markThreadHandled(actor!, params.id, params.type, params.rid, body.through))
