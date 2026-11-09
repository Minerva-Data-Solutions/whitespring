import { getClient } from '../../../services/clients'

export default defineActorHandler((event, actor) => getClient(actor, id.parse(getRouterParam(event, 'id'))))
