import { listAreas } from '../../../services/areas'

export default defineActorHandler((_e, actor) => listAreas(actor))
