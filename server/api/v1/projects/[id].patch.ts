import { updateProject } from '../../../services/projects'

const Body = ProjectBody.omit({ agreedAmount: true, budgetMinutes: true }).partial().extend(version.shape)
export default defineActorHandler(async (event, actor) => {
  const { version: v, ...patch } = await readValidatedBody(event, Body.parse)
  return updateProject(actor, id.parse(getRouterParam(event, 'id')), v, patch)
})
