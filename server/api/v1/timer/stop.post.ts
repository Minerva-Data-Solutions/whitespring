import { stopTimer } from '../../../services/time'

// Pause and stop are the same operation: close the open session. Resume = start on the last task.
export default defineActorHandler((event, actor) => stopTimer(actor, idempotencyKey(event)))
