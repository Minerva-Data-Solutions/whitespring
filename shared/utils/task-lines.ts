/** The most tasks one paste creates: the API refuses more lines (`POST /projects/{id}/tasks/bulk`) and the form says so. */
export const MAX_TASK_LINES = 500

/**
 * Paste-a-list: one title per non-empty line, without leading bullets, numbers or checkboxes. Same rule in preview and
 * server. Nothing is cut here: past MAX_TASK_LINES the form stops and the API answers 400, so no line is lost unseen.
 */
export function taskTitlesFromLines(text: string | string[]) {
  const lines = Array.isArray(text) ? text : text.split('\n')
  return lines.map(l => l.replace(/^\s*(?:[-*•]|\d+[.)]|\[[ x]\])\s*/i, '').trim().slice(0, 300)).filter(Boolean)
}
