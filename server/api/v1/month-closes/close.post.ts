import { routes } from '../../../contracts/routes'
import { closeGroup } from '../../../services/month-close'

export default defineApi(routes.closeMonthGroup, ({ actor, body, key }) => closeGroup(actor!, { ...body, legalEntityId: body.legalEntityId ?? null }, key))
