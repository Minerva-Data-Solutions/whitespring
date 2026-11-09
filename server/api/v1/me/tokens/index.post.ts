import { routes } from '../../../../contracts/routes'
import { createOwnToken } from '../../../../services/access/tokens'

// Returns the secret once (`token`); it is never readable again.
export default defineApi(routes.createOwnToken, ({ actor, body }) => createOwnToken(actor!, body))
