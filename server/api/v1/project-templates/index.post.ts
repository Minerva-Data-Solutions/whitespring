import { routes } from '../../../contracts/routes'
import { createTemplate } from '../../../services/templates/templates'

export default defineApi(routes.createProjectTemplate, ({ actor, body, key }) => createTemplate(actor!, body, key))
