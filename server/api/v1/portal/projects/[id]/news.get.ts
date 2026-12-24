import { routes } from '../../../../../contracts/routes'
import { portalNews } from '../../../../../services/portal'

export default defineApi(routes.portalNews, ({ actor, params }) => portalNews(actor!, params.id))
