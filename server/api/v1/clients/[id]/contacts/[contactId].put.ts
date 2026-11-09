import { saveContact } from '../../../../../services/clients'

export default defineActorHandler(async (event, actor) =>
  saveContact(actor, id.parse(getRouterParam(event, 'id')), await readValidatedBody(event, ContactBody.parse), id.parse(getRouterParam(event, 'contactId'))))
