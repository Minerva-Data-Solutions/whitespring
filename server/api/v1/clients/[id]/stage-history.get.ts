import { routes } from '../../../../contracts/routes'
import { stageHistory } from '../../../../services/pipeline/activities'

export default defineApi(routes.clientStageHistory, ({ actor, params }) => stageHistory(actor!, params.id))
