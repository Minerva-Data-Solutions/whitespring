import { routes } from '../../../../../contracts/routes'
import { submitTranscript } from '../../../../../services/assistant/transcripts'

export default defineApi(routes.sendAssistantTranscript, ({ actor, params, body, key }) => submitTranscript(actor!, params.id, { text: body.text, context: body.context }, { key }))
