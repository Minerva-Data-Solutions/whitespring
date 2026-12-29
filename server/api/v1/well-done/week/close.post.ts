import { routes } from '../../../../contracts/routes'
import { closeWeek } from '../../../../services/well-done/today'

export default defineApi(routes.closeWellDoneWeek, ({ actor }) => closeWeek(actor!))
