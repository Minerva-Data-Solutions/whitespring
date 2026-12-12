import { routes } from '../../../../contracts/routes'
import { clientFeed } from '../../../../services/pipeline/feed'

export default defineApi(routes.getClientFeed, ({ actor, params, query }) => clientFeed(actor!, params.id, query))
