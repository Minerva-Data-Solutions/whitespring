import { routes } from '../../../../contracts/routes'
import { listComments } from '../../../../services/comments'

export default defineApi(routes.listComments, ({ actor, params, query }) => listComments(actor!, params.id, query.audience))
