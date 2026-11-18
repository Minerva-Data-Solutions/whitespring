import { routes } from '../../../../contracts/routes'
import { acceptSuggestion } from '../../../../services/description-suggestions'

export default defineApi(routes.acceptDescriptionSuggestion, ({ actor, params, body }) => acceptSuggestion(actor!, params.id, { description: body.description ?? null, version: body.version }))
