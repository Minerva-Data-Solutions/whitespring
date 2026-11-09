import { listLegalEntities } from '../../../services/settings'

export default defineActorHandler((_e, actor) => listLegalEntities(actor))
