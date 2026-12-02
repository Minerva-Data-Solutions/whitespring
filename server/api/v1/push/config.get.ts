import { routes } from '../../../contracts/routes'
import { publicPushConfig } from '../../../services/push/vapid'

export default defineApi(routes.pushConfig, () => publicPushConfig())
