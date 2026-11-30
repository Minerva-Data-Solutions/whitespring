import { routes } from '../../../../contracts/routes'
import { saveAsTemplate } from '../../../../services/templates/snapshot'

export default defineApi(routes.saveProjectAsTemplate, ({ actor, params, body, key }) => saveAsTemplate(actor!, params.id, body, key))
