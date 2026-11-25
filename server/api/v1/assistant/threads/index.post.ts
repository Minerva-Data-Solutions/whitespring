import { routes } from '../../../../contracts/routes'
import { createThread } from '../../../../services/assistant/threads'

export default defineApi(routes.createAssistantThread, ({ actor, body }) => createThread(actor!, { context: body.context, via: body.via, title: body.title ?? undefined }))
