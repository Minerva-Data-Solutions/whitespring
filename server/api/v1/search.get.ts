import { routes } from '../../contracts/routes'
import { search } from '../../services/search'

export default defineApi(routes.search, ({ actor, query }) => search(actor!, query.q))
