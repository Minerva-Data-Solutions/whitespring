import { routes } from '../../../../contracts/routes'
import { createExpenseUploadLink } from '../../../../services/accounting/upload-links'

export default defineApi(routes.createExpenseUploadLink, async ({ actor, params }) => createExpenseUploadLink(actor!, params.id))
