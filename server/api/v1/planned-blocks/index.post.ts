import { createBlock } from '../../../services/planning'

export default defineActorHandler(async (event, actor) => createBlock(actor, await readValidatedBody(event, BlockBody.parse)))
