import { routes } from '../../../contracts/routes'
import { pipelineCsv } from '../../../services/pipeline/board'

export default defineApi(routes.exportPipeline, async ({ event, actor }) => sendFile(event, await pipelineCsv(actor!), 'text/csv; charset=utf-8', 'pipeline.csv'))
