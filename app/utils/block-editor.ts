// ProseMirror helpers for the block editor (block-editor 03). Framework-free so they can be reasoned about alone.
import type { Node as PmNode, ResolvedPos } from '@milkdown/kit/prose/model'
import { TextSelection, type EditorState, type Transaction } from '@milkdown/kit/prose/state'

/** A «block» is what the menu moves: a direct child of the document, or one item of a list. */
export interface BlockAt { depth: number, node: PmNode, index: number, count: number, start: number, end: number, parent: PmNode }

const LISTS = new Set(['bullet_list', 'ordered_list'])

export function blockAt($pos: ResolvedPos): BlockAt | null {
  for (let d = $pos.depth; d >= 1; d--) {
    const parent = $pos.node(d - 1)
    if (d === 1 || LISTS.has(parent.type.name)) {
      return { depth: d, node: $pos.node(d), index: $pos.index(d - 1), count: parent.childCount, start: $pos.before(d), end: $pos.after(d), parent }
    }
  }
  return null
}

/** Swap the block at the cursor with its neighbour; the cursor stays inside the moved block. */
export function moveBlock(state: EditorState, dir: -1 | 1): Transaction | null {
  const { $from } = state.selection
  const b = blockAt($from)
  if (!b) return null
  const other = b.index + dir
  if (other < 0 || other >= b.count) return null
  const sibling = b.parent.child(other)
  const tr = state.tr.delete(b.start, b.end)
  const at = dir < 0 ? b.start - sibling.nodeSize : b.start + sibling.nodeSize
  tr.insert(at, b.node)
  const offset = $from.pos - b.start
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(at + offset, tr.doc.content.size))))
  return tr.scrollIntoView()
}

export function duplicateBlock(state: EditorState): Transaction | null {
  const b = blockAt(state.selection.$from)
  if (!b) return null
  const tr = state.tr.insert(b.end, b.node.copy(b.node.content))
  tr.setSelection(TextSelection.near(tr.doc.resolve(b.end + 1)))
  return tr.scrollIntoView()
}

export function deleteBlock(state: EditorState): Transaction | null {
  const b = blockAt(state.selection.$from)
  if (!b) return null
  const tr = state.tr
  if (b.depth === 1 && b.count === 1) tr.replaceWith(b.start, b.end, state.schema.nodes.paragraph!.create())
  else tr.delete(b.start, b.end)
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(b.start, tr.doc.content.size)), -1))
  return tr.scrollIntoView()
}

/** The `/` being typed: `/` at the start of a paragraph or after a space, then letters. */
export interface SlashMatch { from: number, to: number, query: string }
export function slashAt(state: EditorState): SlashMatch | null {
  const { selection } = state
  if (!selection.empty) return null
  const $from = selection.$from
  if ($from.parent.type.name !== 'paragraph') return null
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼')
  const m = /(?:^|\s)\/([\p{L}\p{N}]{0,20})$/u.exec(before)
  if (!m) return null
  return { from: $from.pos - m[1]!.length - 1, to: $from.pos, query: m[1]! }
}

/** Accent- and case-insensitive match for the menu filter. */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
