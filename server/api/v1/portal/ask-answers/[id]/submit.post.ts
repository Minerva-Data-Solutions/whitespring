import { routes } from '../../../../../contracts/routes'
import { portalSubmitAnswer } from '../../../../../services/portal'

export default defineApi(routes.portalSubmitAnswer, ({ actor, params, body, key }) => portalSubmitAnswer(actor!, params.id, key, body.fileIds))
