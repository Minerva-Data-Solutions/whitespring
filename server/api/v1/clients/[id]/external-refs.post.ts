import { addExternalRef } from '../../../../services/projects'

export default defineActorHandler(async (event, actor) =>
  addExternalRef(actor, 'client', id.parse(getRouterParam(event, 'id')), await readValidatedBody(event, ExternalRefBody.parse)))
