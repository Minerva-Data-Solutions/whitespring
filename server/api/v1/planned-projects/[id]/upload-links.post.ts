import { routes } from '../../../../contracts/routes'
import { createUploadLink } from '../../../../services/accounting/upload-links'

export default defineApi(routes.createUploadLink, ({ actor, params }) => createUploadLink(actor!, params.id))
