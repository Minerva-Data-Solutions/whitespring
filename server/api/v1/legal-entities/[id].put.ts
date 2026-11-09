import { saveLegalEntity } from '../../../services/settings'


export default defineActorHandler(async (event, actor) =>
  saveLegalEntity(actor, await readValidatedBody(event, LegalEntityBody.parse), id.parse(getRouterParam(event, 'id'))))
