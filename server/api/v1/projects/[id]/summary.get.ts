import { projectHoursSummary } from '../../../../services/reports'

export default defineActorHandler((event, actor) => projectHoursSummary(actor, id.parse(getRouterParam(event, 'id'))))
