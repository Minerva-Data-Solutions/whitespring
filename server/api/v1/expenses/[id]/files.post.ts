import { routes } from '../../../../contracts/routes'
import { receiveExpenseFile } from '../../../../services/accounting/expense-files'

// multipart/form-data with one `file` part and an optional `origin`; checked before the body is read, streamed to disk.
export default defineApi(routes.uploadExpenseFile, async ({ event, actor, params }) => receiveExpenseFile(actor!, params.id, event))
