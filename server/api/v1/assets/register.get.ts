import { routes } from '../../../contracts/routes'
import { assetRegister, assetRegisterCsv } from '../../../services/accounting/asset-exports'

export default defineApi(routes.exportAssetRegister, async ({ event, actor, query }) => {
  const { format, ...q } = query
  const rows = await assetRegister(actor!, q)
  return format === 'json' ? rows : sendFile(event, assetRegisterCsv(rows), 'text/csv; charset=utf-8', `asset-register-${q.year}.csv`)
})
