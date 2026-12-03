// Turning an expense into assets (accounting-assets OR-4, spec «Des d'una despesa», preg. 2–6): three laptops on one
// invoice become three assets of the expense's company, acquired on its document date, each linked to it (its receipts
// stay with the expense). One transaction for all of them, with `Idempotency-Key`. The expense row is held `FOR UPDATE`
// while its capitalized cost is read and the assets are inserted, so two conversions at once never pass its cost
// (`asset-links.ts` holds the rule for the other writes). The expense must be recorded (409 expense_not_recorded), not
// archived (409 expense_archived), complete (409 expense_incomplete: without an exchange rate its cost is unknown) and
// without a project (409 expense_has_project: a project's direct cost is not an investment). Converting moves its cost
// into the `investments` of the summary of the period it is dated in, so an expense dated on or before the company's
// closed date answers 409 period_closed even when the assets start later (OR-6 addendum). Direct for agents with the
// accounting flag, like registering an asset (it moves no money).
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { expenses } from '../../database/schema'
import type { Actor } from '../access/actor'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { fromCents, toCents } from '../../../shared/utils/money'
import { requireAccounting } from './access'
import { capitalizedCents } from './asset-links'
import { AssetInput, insertAsset } from './assets'
import { expenseView } from './expenses'
import { assertPeriodOpen, closedUntilOf } from './expenses-period'

const row = AssetInput.pick({ name: true, categoryId: true, cost: true, inServiceOn: true, lifeMonths: true, residualValue: true, assignedUserId: true, serialNumber: true, location: true })
  .extend({
    cost: AssetInput.shape.cost.optional().meta({ description: 'Its cost in the company\'s currency, a decimal string (part of the expense\'s cost: base + non-deductible tax). Omitted with a single asset: what is left of the expense\'s cost; required with several' }),
    inServiceOn: AssetInput.shape.inServiceOn.meta({ description: 'Start of use: depreciation starts that day. Default the expense\'s document date' }),
  })

export const ExpenseAssetsInput = z.object({
  assets: z.array(row).min(1).max(20).meta({ description: 'One row per asset (1–20), e.g. three laptops of one invoice. They inherit the company, the acquisition date (the expense\'s document date) and the link to the expense' }),
})

/** POST /expenses/{id}/assets: the assets made, numbered in order, and the expense as it now is. */
export async function convertExpenseToAssets(actor: Actor, expenseId: string, input: z.output<typeof ExpenseAssetsInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'expenses.assets', async (tx) => {
    const [e] = await tx.select().from(expenses).where(eq(expenses.id, expenseId)).for('update')
    if (!e) notFound()
    if (e!.archivedAt) fail(409, 'expense_archived')
    if (e!.status !== 'recorded') fail(409, 'expense_not_recorded')
    if (e!.cost === null) fail(409, 'expense_incomplete')
    if (e!.projectId) fail(409, 'expense_has_project')
    // Its cost leaves the period's costs for its investments: not in a closed period (company row FOR SHARE).
    assertPeriodOpen(await closedUntilOf(tx, e!.legalEntityId), e!.issueDate)
    const available = toCents(e!.cost!) - await capitalizedCents(tx, e!.id)
    if (input.assets.length > 1 && input.assets.some(a => a.cost === undefined)) fail(400, 'asset_cost_required')
    const costs = input.assets.map(a => (a.cost === undefined ? available : toCents(a.cost)))
    if (available <= 0n || costs.reduce((x, y) => x + y, 0n) > available) fail(409, 'asset_cost_exceeds_expense', { available: fromCents(available > 0n ? available : 0n) })
    const made = []
    for (const [i, a] of input.assets.entries()) {
      made.push(await insertAsset(tx, actor, {
        legalEntityId: e!.legalEntityId, name: a.name, categoryId: a.categoryId, acquiredOn: e!.issueDate, inServiceOn: a.inServiceOn ?? e!.issueDate,
        cost: fromCents(costs[i]!), residualValue: a.residualValue, lifeMonths: a.lifeMonths, assignedUserId: a.assignedUserId,
        serialNumber: a.serialNumber, location: a.location,
      }, { expenseId: e!.id }))
    }
    return { expense: await expenseView(tx, actor, e!), assets: made }
  })
}
