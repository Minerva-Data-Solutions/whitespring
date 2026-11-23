import { routes } from '../../../contracts/routes'
import { setFixedAmount } from '../../../services/month-close'

export default defineApi(routes.setMonthFixedAmount, ({ actor, body, key }) => setFixedAmount(actor!, body, key))
