import { projectsCsv } from '../../../services/exports'

export default defineActorHandler(async (event, actor) => sendFile(event, await projectsCsv(actor), 'text/csv; charset=utf-8', 'projects.csv'))
