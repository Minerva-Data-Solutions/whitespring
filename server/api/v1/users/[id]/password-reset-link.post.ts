import { routes } from '../../../../contracts/routes'
import { createResetLink } from '../../../../services/password-reset'

export default defineApi(routes.createResetLink, ({ actor, params }) => createResetLink(actor!, params.id))
