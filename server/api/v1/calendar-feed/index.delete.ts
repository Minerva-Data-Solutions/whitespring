import { revokeFeed } from '../../../services/calendar'

export default defineActorHandler(async (_e, actor) => {
  await revokeFeed(actor)
  return { ok: true }
})
