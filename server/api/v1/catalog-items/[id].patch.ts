import { routes } from '../../../contracts/routes'
import { updateCatalogItem } from '../../../services/accounting/catalog'

export default defineApi(routes.updateCatalogItem, ({ actor, params, body }) => updateCatalogItem(actor!, params.id, body))
