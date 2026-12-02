import { routes } from '../../../contracts/routes'
import { listAccountingProjects } from '../../../services/accounting/expense-direct-costs'

export default defineApi(routes.listAccountingProjects, ({ actor, query }) => listAccountingProjects(actor!, query))
