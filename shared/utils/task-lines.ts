/** Paste-a-list: one title per non-empty line, without leading bullets, numbers or checkboxes. Same rule in preview and server. */
export function taskTitlesFromLines(text: string | string[]) {
  const lines = Array.isArray(text) ? text : text.split('\n')
  return lines.map(l => l.replace(/^\s*(?:[-*•]|\d+[.)]|\[[ x]\])\s*/i, '').trim().slice(0, 300)).filter(Boolean).slice(0, 200)
}
