// block-editor 02: a description saved before v0.12.0 (`plain`) renders with `breaks` — a single newline inside a
// paragraph is a line break. Before the block editor opens it as CommonMark, each such newline becomes an explicit hard
// break (`\` at the end of the line), so the text looks the same once saved as `markdown`. Fenced code is left alone.
const BLOCK_START = /^\s{0,3}([-*+]\s|\d+[.)]\s|>|#{1,6}\s|```|~~~|\||(-{3,}|\*{3,}|_{3,})\s*$)/

export function plainToMarkdown(text: string) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  let fenced = false
  return lines.map((line, i) => {
    if (/^\s{0,3}(```|~~~)/.test(line)) { fenced = !fenced; return line }
    const next = lines[i + 1]
    if (fenced || next === undefined || !line.trim() || !next.trim()) return line
    if (/^\s{0,3}(#{1,6}\s|\|)/.test(line) || /^\s{0,3}(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) return line
    if (BLOCK_START.test(next) || /\\$|\s{2,}$/.test(line)) return line
    return `${line}\\`
  }).join('\n')
}
