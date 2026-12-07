import { routes } from '../../../contracts/routes'
import { searchSuggestions } from '../../../services/search'

export default defineApi(routes.searchSuggestions, ({ actor }) => searchSuggestions(actor!))
