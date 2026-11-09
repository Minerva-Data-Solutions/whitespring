import { routes } from '../../../contracts/routes'
import { listLegalEntities } from '../../../services/settings'

export default defineApi(routes.listLegalEntities, ({ actor }) => listLegalEntities(actor!))
