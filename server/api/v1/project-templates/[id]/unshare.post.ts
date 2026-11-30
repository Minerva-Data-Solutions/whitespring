import { routes } from '../../../../contracts/routes'
import { setTemplateShared } from '../../../../services/templates/templates'

export default defineApi(routes.unshareProjectTemplate, ({ actor, params }) => setTemplateShared(actor!, params.id, false))
