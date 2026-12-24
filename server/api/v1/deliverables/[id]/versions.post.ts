import { routes } from '../../../../contracts/routes'
import { addVersion, assertCanAddVersion } from '../../../../services/deliverables'
import { readVersionBody } from '../../../../services/version-upload'

export default defineApi(routes.addVersion, async ({ event, actor, params, body }) => {
  await assertCanAddVersion(actor!, params.id)
  const { fields, stored } = await readVersionBody(event, actor!, routes.addVersion.body, body)
  return addVersion(actor!, params.id, { ...fields, stored })
})
