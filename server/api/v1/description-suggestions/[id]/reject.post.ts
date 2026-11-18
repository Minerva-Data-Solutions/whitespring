import { routes } from '../../../../contracts/routes'
import { rejectSuggestion } from '../../../../services/description-suggestions'

export default defineApi(routes.rejectDescriptionSuggestion, ({ actor, params, body }) => rejectSuggestion(actor!, params.id, body))
