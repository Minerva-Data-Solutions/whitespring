import { routes } from '../../../contracts/routes'
import { listCatalogItems } from '../../../services/accounting/catalog'

export default defineApi(routes.listCatalogItems, ({ actor, query }) => listCatalogItems(actor!, query))
