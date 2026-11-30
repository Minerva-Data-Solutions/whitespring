import { routes } from '../../../../../contracts/routes'
import { applyChangeSet } from '../../../../../services/assistant/transcripts'
import { httpExecutor } from '../../../../../utils/proposal-executor'

export default defineApi(routes.applyAssistantChangeSet, ({ actor, params, body }) => applyChangeSet(actor!, params.id, body, httpExecutor))
