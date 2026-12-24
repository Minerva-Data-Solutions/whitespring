import { routes } from '../../../../../contracts/routes'
import { publishPortal } from '../../../../../services/portal/publications'

export default defineApi(routes.publishPortal, ({ actor, params, body, key }) => publishPortal(actor!, params.id, body.items, key, body.open))
