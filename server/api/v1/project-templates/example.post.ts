import { routes } from '../../../contracts/routes'
import { createExampleTemplate } from '../../../services/templates/example'

export default defineApi(routes.createExampleTemplate, ({ actor, key }) => createExampleTemplate(actor!, key))
