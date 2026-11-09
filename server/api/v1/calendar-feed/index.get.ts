import { feedStatus } from '../../../services/calendar'

export default defineActorHandler((_e, actor) => feedStatus(actor))
