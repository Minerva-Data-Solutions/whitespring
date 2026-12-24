import { routes } from '../../../../contracts/routes'
import { withdrawProjectLink } from '../../../../services/portal/links'

export default defineApi(routes.withdrawProjectLink, ({ actor, params }) => withdrawProjectLink(actor!, params.id))
