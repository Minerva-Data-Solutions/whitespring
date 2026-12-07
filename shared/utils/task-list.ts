/** The most rows GET /tasks gives, and the rows of each GET /tasks/page the lists read (the rest: «Carrega'n més»). */
export const TASK_LIST_LIMIT = 500

/**
 * Pages read one after another, as one list: a task that moved behind the cursor between two reads (its due date
 * changed) comes twice, and only its newer copy stays, where the newer page puts it.
 */
export function joinPages<R extends { id: string }>(rows: readonly R[], newer: readonly R[]): R[] {
  const again = new Set(newer.map(x => x.id))
  return [...rows.filter(x => !again.has(x.id)), ...newer]
}
