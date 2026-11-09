import { saveClient } from '../../../services/clients'

export default defineActorHandler(async (event, actor) =>
  saveClient(actor, await readValidatedBody(event, ClientBody.parse), id.parse(getRouterParam(event, 'id'))))
