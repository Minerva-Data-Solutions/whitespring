import { getToday } from '../../services/today'

export default defineActorHandler((_e, actor) => getToday(actor))
