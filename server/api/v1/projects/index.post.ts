import { createProject } from '../../../services/projects'

export default defineActorHandler(async (event, actor) => createProject(actor, await readValidatedBody(event, ProjectBody.parse)))
