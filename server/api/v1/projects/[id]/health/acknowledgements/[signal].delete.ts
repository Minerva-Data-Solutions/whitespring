import { routes } from '../../../../../../contracts/routes'
import { withdrawAcknowledgement } from '../../../../../../services/health/acks'

export default defineApi(routes.withdrawHealthAcknowledgement, ({ actor, params }) => withdrawAcknowledgement(actor!, params.id, params.signal))
