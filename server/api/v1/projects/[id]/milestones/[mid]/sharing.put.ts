import { routes } from '../../../../../../contracts/routes'
import { setMilestoneSharing } from '../../../../../../services/publishing'

export default defineApi(routes.setMilestoneSharing, ({ actor, params, body }) => setMilestoneSharing(actor!, params.id, params.mid, body.shared, body.revision))
