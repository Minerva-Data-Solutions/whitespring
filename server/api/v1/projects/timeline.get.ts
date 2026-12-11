import { routes } from '../../../contracts/routes'
import { getProjectsTimeline } from '../../../services/timeline'

export default defineApi(routes.getProjectsTimeline, ({ actor }) => getProjectsTimeline(actor!))
