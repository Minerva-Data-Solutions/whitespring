import { routes } from '../../../../contracts/routes'
import { importTemplate } from '../../../../services/imports'

export default defineApi(routes.importTemplate, ({ event }) => sendFile(event, importTemplate(), 'text/csv; charset=utf-8', 'whitespring-import.csv'))
