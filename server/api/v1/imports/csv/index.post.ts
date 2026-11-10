import { routes } from '../../../../contracts/routes'
import { onceByKey } from '../../../../services/idempotency'
import { importCsv } from '../../../../services/imports'

// A dry run is free to repeat; a real import with the same Idempotency-Key returns the first report.
export default defineApi(routes.importCsv, ({ actor, body, key }) => (body.preview || !key ? importCsv(actor!, body) : onceByKey(actor!.userId, key, 'imports.csv', () => importCsv(actor!, body))))
