import { getProject } from '../../../services/projects'

export default defineActorHandler((event, actor) => getProject(actor, id.parse(getRouterParam(event, 'id'))))
