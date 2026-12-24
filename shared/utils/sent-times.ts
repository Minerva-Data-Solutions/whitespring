// Files a client sent with one name within the same minute are told apart: by their seconds, then by a number.

/** When each file arrived, said finely enough that no two files of one name read alike. */
export function sentTimes(files: { id: string, name: string, createdAt: string }[], minute: (at: string) => string, second: (at: string) => string) {
  const inOrder = [...files].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
  return new Map(files.map((f) => {
    const twins = inOrder.filter(o => o.name === f.name && minute(o.createdAt) === minute(f.createdAt))
    if (twins.length === 1) return [f.id, minute(f.createdAt)]
    const same = twins.filter(o => second(o.createdAt) === second(f.createdAt))
    return [f.id, same.length === 1 ? second(f.createdAt) : `${second(f.createdAt)} (${same.indexOf(f) + 1})`]
  }))
}
