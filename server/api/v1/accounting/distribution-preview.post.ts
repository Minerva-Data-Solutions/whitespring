import { routes } from '../../../contracts/routes'
import { previewDistribution } from '../../../services/accounting/distributions'

export default defineApi(routes.previewDistribution, ({ actor, body }) => previewDistribution(actor!, body))
