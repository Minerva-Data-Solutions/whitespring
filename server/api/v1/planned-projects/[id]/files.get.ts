import { routes } from '../../../../contracts/routes'
import { listPlannedFiles } from '../../../../services/accounting/upload-links'

export default defineApi(routes.listPlannedProjectFiles, ({ actor, params }) => listPlannedFiles(actor!, params.id))
