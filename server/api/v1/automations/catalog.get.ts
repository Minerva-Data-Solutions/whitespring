import { routes } from '../../../contracts/routes'
import { catalog } from '../../../services/automations/catalog'

export default defineApi(routes.automationCatalog, () => catalog())
