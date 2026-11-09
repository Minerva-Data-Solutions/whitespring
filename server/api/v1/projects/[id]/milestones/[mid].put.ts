import { saveMilestone } from '../../../../../services/projects'

export default defineActorHandler(async (event, actor) =>
  saveMilestone(actor, id.parse(getRouterParam(event, 'id')), await readValidatedBody(event, MilestoneBody.parse), id.parse(getRouterParam(event, 'mid'))))
