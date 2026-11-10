import { routes } from '../../../../contracts/routes'
import { listClientDocuments } from '../../../../services/client-documents'

export default defineApi(routes.listClientDocuments, ({ actor, params, query }) => listClientDocuments(actor!, params.id, query))
