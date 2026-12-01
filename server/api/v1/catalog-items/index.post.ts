import { routes } from '../../../contracts/routes'
import { createCatalogItem } from '../../../services/accounting/catalog'

export default defineApi(routes.createCatalogItem, ({ actor, body, key }) => createCatalogItem(actor!, body, key))
