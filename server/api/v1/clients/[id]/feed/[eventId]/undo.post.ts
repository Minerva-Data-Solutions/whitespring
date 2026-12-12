import { routes } from '../../../../../../contracts/routes'
import { undoEvent } from '../../../../../../services/pipeline/feed'

export default defineApi(routes.undoClientFeedEntry, ({ actor, params }) => undoEvent(actor!, params.id, params.eventId))
