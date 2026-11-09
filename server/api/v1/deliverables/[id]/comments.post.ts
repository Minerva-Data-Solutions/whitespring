import { routes } from '../../../../contracts/routes'
import { createComment } from '../../../../services/comments'

export default defineApi(routes.createComment, ({ actor, params, body, key }) => createComment(actor!, params.id, body, key))
