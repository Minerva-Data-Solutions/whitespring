import { routes } from '../../../contracts/routes'
import { listTemplates } from '../../../services/templates/templates'

export default defineApi(routes.listProjectTemplates, ({ actor, query }) => listTemplates(actor!, query))
