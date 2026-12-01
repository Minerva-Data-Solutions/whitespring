import { routes } from '../../../../contracts/routes'
import { logoFile } from '../../../../services/accounting/config'

export default defineApi(routes.getLegalEntityLogo, async ({ event, actor, params }) => sendStoredFile(event, await logoFile(actor!, params.id)))
