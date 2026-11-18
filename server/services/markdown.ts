// Markdown → safe HTML. Raw HTML is escaped, images are disabled (no remote trackers), only http(s)/mailto links survive
// and they open with noopener/noreferrer/nofollow. Task list items (`- [ ]`, `- [x]`) render as disabled checkboxes.
// Two flavours (block-editor 02): with `breaks` (a single newline is a line break; every field written as plain text,
// and descriptions saved before v0.12.0) and without (CommonMark + GFM, what the block editor writes).
import MarkdownIt from 'markdown-it'
import type { DESCRIPTION_FORMATS } from '../database/schema'

export type DescriptionFormat = typeof DESCRIPTION_FORMATS[number]

function make(breaks: boolean) {
  const md = new MarkdownIt({ html: false, linkify: true, breaks, typographer: false })
  md.disable(['image'])
  md.validateLink = url => /^(https?:|mailto:)/i.test(url.trim())
  const defaultLinkOpen = md.renderer.rules.link_open ?? ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))
  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    tokens[idx]!.attrSet('rel', 'noopener noreferrer nofollow')
    tokens[idx]!.attrSet('target', '_blank')
    return defaultLinkOpen(tokens, idx, options, env, self)
  }
  md.core.ruler.after('inline', 'task_lists', (state) => {
    const t = state.tokens
    for (let i = 2; i < t.length; i++) {
      // list_item_open → paragraph_open → inline whose text starts with "[ ] " or "[x] "
      if (t[i]!.type !== 'inline' || t[i - 1]!.type !== 'paragraph_open' || t[i - 2]!.type !== 'list_item_open') continue
      const first = t[i]!.children?.[0]
      const m = first?.type === 'text' ? /^\[([ xX])\] /.exec(first.content) : null
      if (!m) continue
      first!.content = first!.content.slice(4)
      const box = new state.Token('html_inline', '', 0)
      box.content = `<input class="task-list-item-checkbox" type="checkbox"${m[1] === ' ' ? '' : ' checked'} disabled> `
      t[i]!.children!.unshift(box)
      t[i - 2]!.attrJoin('class', 'task-list-item')
      for (let j = i - 3; j >= 0; j--) {
        if ((t[j]!.type === 'bullet_list_open' || t[j]!.type === 'ordered_list_open') && t[j]!.level === t[i - 2]!.level - 1) {
          if (!t[j]!.attrGet('class')) t[j]!.attrSet('class', 'contains-task-list')
          break
        }
      }
    }
  })
  return md
}

const withBreaks = make(true)
const commonmark = make(false)

/** Markdown with `breaks` (notes, comments, goals, portal…). */
export function renderMarkdown(source: string) {
  return withBreaks.render(source)
}

/** A task or project description in its format; null when empty. */
export function renderDescription(source: string | null | undefined, format: DescriptionFormat) {
  if (!source) return null
  return (format === 'plain' ? withBreaks : commonmark).render(source)
}
