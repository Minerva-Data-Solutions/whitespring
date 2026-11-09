import { getTimer } from '../../../services/time'

export default defineActorHandler((_e, actor) => getTimer(actor))
