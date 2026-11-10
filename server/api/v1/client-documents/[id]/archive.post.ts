import { routes } from '../../../../contracts/routes'
import { archiveClientDocument } from '../../../../services/client-documents'

export default defineApi(routes.archiveClientDocument, ({ actor, params, body }) => archiveClientDocument(actor!, params.id, body.archived))
