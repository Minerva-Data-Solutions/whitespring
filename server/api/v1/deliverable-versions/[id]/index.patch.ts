import { routes } from '../../../../contracts/routes'
import { assertCanEditVersion, updateVersion } from '../../../../services/deliverables'
import { readVersionBody } from '../../../../services/version-upload'

export default defineApi(routes.updateVersion, async ({ event, actor, params, body }) => {
  await assertCanEditVersion(actor!, params.id)
  const { fields, stored } = await readVersionBody(event, actor!, routes.updateVersion.body, body)
  return updateVersion(actor!, params.id, { ...fields, stored })
})
