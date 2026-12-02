import { requireAdmin, requirePerson, type Actor } from '../access/actor'
import { fail } from '../errors'

/**
 * Accounting module gate (accounting 14): only the `canManageAccounting` flag opens it. `canViewFinance` does not, and
 * neither does being an admin once the flag was taken away. Agents need the flag too.
 */
export function requireAccounting(actor: Actor) {
  if (actor.role === 'client' || !actor.canManageAccounting) fail(403, 'accounting_forbidden')
}

/** Accounting configuration (issuing company, logo, bank accounts): an admin person with the flag. */
export function requireAccountingAdmin(actor: Actor) {
  requireAccounting(actor)
  requireAdmin(actor)
  requirePerson(actor)
}
