import { openApiDocument } from '../../contracts/openapi'
import { routes } from '../../contracts/routes'

// Public by design (acces-api ticket 06): describes the contract only, never installation data.
export default defineApi(routes.openapi, () => openApiDocument(process.env.APP_URL ?? 'http://localhost:3000'))
