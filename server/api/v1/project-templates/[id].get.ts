import { routes } from '../../../contracts/routes'
import { getTemplate } from '../../../services/templates/templates'

export default defineApi(routes.getProjectTemplate, ({ actor, params }) => getTemplate(actor!, params.id))
