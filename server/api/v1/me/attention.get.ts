import { routes } from '../../../contracts/routes'
import { attention } from '../../../services/attention'

export default defineApi(routes.myAttention, ({ actor }) => attention(actor!))
