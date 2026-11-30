import { routes } from '../../../../contracts/routes'
import { getChangeSet } from '../../../../services/assistant/transcripts'

export default defineApi(routes.getAssistantChangeSet, ({ actor, params }) => getChangeSet(actor!, params.id))
