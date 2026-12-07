import { routes } from '../../../contracts/routes'
import { exportTheme, getTheme } from '../../../services/themes/themes'

export default defineApi(routes.getTheme, async ({ actor, params, query, event }) => {
  if (query.format !== 'export') return getTheme(actor!, params.id)
  const out = await exportTheme(actor!, params.id)
  // Still JSON (agents read it as such); the header lets a browser link save it as a file.
  setHeader(event, 'Content-Disposition', `attachment; filename="whitespring-theme-${params.id.replace(/[^a-z0-9-]/gi, '')}.json"`)
  return out
})
