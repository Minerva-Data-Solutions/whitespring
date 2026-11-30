import { routes } from '../../../../contracts/routes'
import { instantiateTemplate } from '../../../../services/templates/instantiate'

export default defineApi(routes.instantiateProjectTemplate, ({ actor, params, body, key }) => instantiateTemplate(actor!, params.id, body, key))
