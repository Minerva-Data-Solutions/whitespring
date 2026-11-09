import { listUsers } from '../../../services/users'

export default defineActorHandler((_e, actor) => listUsers(actor))
