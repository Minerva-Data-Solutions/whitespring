import { routes } from '../../../contracts/routes'
import { listSuggestions } from '../../../services/description-suggestions'

export default defineApi(routes.listDescriptionSuggestions, ({ actor, query }) => listSuggestions(actor!, query))
