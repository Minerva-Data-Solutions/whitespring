import { routes } from '../../../../../contracts/routes'
import { setTerms } from '../../../../../services/hour-bank'

export default defineApi(routes.setHourBankTerms, ({ actor, params, body, key }) => setTerms(actor!, params.id, body, key))
