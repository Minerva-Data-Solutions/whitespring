import { routes } from '../../../../contracts/routes'
import { reviewClientDocument } from '../../../../services/client-documents'

export default defineApi(routes.reviewClientDocument, ({ actor, params }) => reviewClientDocument(actor!, params.id))
