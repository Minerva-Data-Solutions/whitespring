import { routes } from '../../../contracts/routes'
import { listProjects } from '../../../services/projects'

// `health=mine`: the reader's health, evaluated now (the same level as the portfolio, GET /projects/health), for the
// projects page; by default the team's stored reading, cheap for pickers, agents and exports.
export default defineApi(routes.listProjects, ({ actor, query: { health, ...f } }) => listProjects(actor!, f, { health: health === 'mine' ? 'reader' : 'stored' }))
