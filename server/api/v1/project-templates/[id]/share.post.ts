import { routes } from '../../../../contracts/routes'
import { setTemplateShared } from '../../../../services/templates/templates'

export default defineApi(routes.shareProjectTemplate, ({ actor, params }) => setTemplateShared(actor!, params.id, true))
