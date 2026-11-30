import { routes } from '../../../contracts/routes'
import { updateTemplate } from '../../../services/templates/templates'

export default defineApi(routes.updateProjectTemplate, ({ actor, params, body }) => updateTemplate(actor!, params.id, body))
