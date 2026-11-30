import { routes } from '../../../../contracts/routes'
import { archiveTemplate } from '../../../../services/templates/templates'

export default defineApi(routes.archiveProjectTemplate, ({ actor, params, body }) => archiveTemplate(actor!, params.id, body.archived))
