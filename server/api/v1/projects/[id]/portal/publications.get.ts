import { routes } from '../../../../../contracts/routes'
import { listPortalPublications } from '../../../../../services/portal/publications'

export default defineApi(routes.listPortalPublications, ({ actor, params }) => listPortalPublications(actor!, params.id))
