import { routes } from '../../../contracts/routes'
import { listProjects } from '../../../services/projects'

// The reader's health, evaluated now: the same level as the portfolio (GET /projects/health).
export default defineApi(routes.listProjects, ({ actor, query }) => listProjects(actor!, query, { health: 'reader' }))
