/**
 * A board with one card taken to another column, at its top: what the person sees while the server is told. The board's
 * next reading puts it where it belongs, or back where it was if the move was refused.
 */
export function moveBetween<C, T extends { id: string }>(columns: readonly C[], at: { key: (c: C) => string, items: (c: C) => T[], with: (c: C, items: T[]) => C }, id: string, to: string, change: Partial<T>): C[] {
  const card = columns.flatMap(at.items).find(x => x.id === id)
  if (!card || !columns.some(c => at.key(c) === to)) return [...columns]
  return columns.map((c) => {
    const rest = at.items(c).filter(x => x.id !== id)
    if (at.key(c) === to) return at.with(c, [{ ...card, ...change }, ...rest])
    return rest.length === at.items(c).length ? c : at.with(c, rest)
  })
}
