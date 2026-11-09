import { deleteContact } from '../../../../../services/clients'

export default defineActorHandler(async (event, actor) => {
  await deleteContact(actor, id.parse(getRouterParam(event, 'id')), id.parse(getRouterParam(event, 'contactId')))
  return { ok: true }
})
