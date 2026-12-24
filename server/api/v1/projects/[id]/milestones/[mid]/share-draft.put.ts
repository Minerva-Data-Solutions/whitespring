import { routes } from '../../../../../../contracts/routes'
import { setMilestoneShareDraft } from '../../../../../../services/publishing'

export default defineApi(routes.setMilestoneShareDraft, ({ actor, params, body }) => setMilestoneShareDraft(actor!, params.id, params.mid, body.shared))
