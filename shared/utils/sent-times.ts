// Files a client sent with one name within the same minute are told apart: by their seconds, then by a number.

interface Sent { id: string, name: string, createdAt: string }

/** The files that read alike with their moment said this way. Each moment is written once: formatting a date is slow. */
function alike(files: Sent[], time: (at: string) => string) {
  const groups = new Map<string, { at: string, files: Sent[] }>()
  for (const file of files) {
    const at = time(file.createdAt)
    const key = JSON.stringify([file.name, at])
    if (!groups.has(key)) groups.set(key, { at, files: [] })
    groups.get(key)!.files.push(file)
  }
  return [...groups.values()]
}

/** When each file arrived, said finely enough that no two files of one name read alike. */
export function sentTimes(files: Sent[], minute: (at: string) => string, second: (at: string) => string) {
  const times = new Map<string, string>()
  const inOrder = [...files].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
  for (const twins of alike(inOrder, minute)) {
    if (twins.files.length === 1) times.set(twins.files[0]!.id, twins.at)
    else for (const same of alike(twins.files, second)) same.files.forEach((f, i) => times.set(f.id, same.files.length === 1 ? same.at : `${same.at} (${i + 1})`))
  }
  return times
}
