import { routes } from '../../../contracts/routes'
import { getSuggestion } from '../../../services/description-suggestions'

export default defineApi(routes.getDescriptionSuggestion, ({ actor, params }) => getSuggestion(actor!, params.id))
