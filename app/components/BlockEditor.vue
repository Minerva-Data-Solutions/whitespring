<script setup lang="ts">
// Block editor for task and project descriptions (block-editor 03): Milkdown kit (MIT) with our own UI. Markdown in
// and out (CommonMark + GFM); a `plain` description is converted on opening and only saved once someone edits it.
// The «/» menu follows the APG combobox pattern on the editable element (aria-controls, aria-activedescendant on a
// listbox); blocks move with Alt+Shift+↑/↓ or from the block button, and dragging the grip is only a mouse shortcut.
import { Editor, defaultValueCtx, editorViewCtx, editorViewOptionsCtx, remarkStringifyOptionsCtx, rootCtx } from '@milkdown/kit/core'
import { block, BlockProvider } from '@milkdown/kit/plugin/block'
import { clipboard } from '@milkdown/kit/plugin/clipboard'
import { history } from '@milkdown/kit/plugin/history'
import { listener, listenerCtx } from '@milkdown/kit/plugin/listener'
import {
  commonmark, createCodeBlockCommand, insertHrCommand, toggleLinkCommand, turnIntoTextCommand, wrapInBlockquoteCommand,
  wrapInBulletListCommand, wrapInHeadingCommand, wrapInOrderedListCommand,
} from '@milkdown/kit/preset/commonmark'
import { gfm, insertTableCommand } from '@milkdown/kit/preset/gfm'
import { Plugin, PluginKey, type EditorState } from '@milkdown/kit/prose/state'
import type { EditorView } from '@milkdown/kit/prose/view'
import { $prose, callCommand, getMarkdown } from '@milkdown/kit/utils'
import { plainToMarkdown } from '../../shared/utils/plain-markdown'

const props = defineProps<{ source: string | null, format: 'plain' | 'markdown', label: string, maxLength?: number }>()
const emit = defineEmits<{ change: [markdown: string | null], commit: [] }>()
const { t } = useI18n()
const uid = useId()
const root = ref<HTMLElement>()
const wrap = ref<HTMLElement>()
const blockBtn = ref<HTMLButtonElement>()
const grip = ref<HTMLElement>()
const linkDialog = ref<HTMLDialogElement>()
const helpDialog = ref<HTMLDialogElement>()
const announce = ref('')
const ready = ref(false)
let editor: Editor | null = null
let baseline = ''
let dirty = false
/** Tell the page what the document is now (the listener is debounced; saving flushes it first). */
function publish(markdown: string) {
  dirty = markdown !== baseline
  // Empty paragraphs come out as raw `<br />`, which the server would show as text: drop them.
  const md = markdown.replace(/^(\s*(?:[-*+]|\d+[.)])(?: \[[ x]\])?) <br \/>$/gm, '$1').replace(/^\s*<br \/>\s*$/gm, '').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '')
  if (dirty) emit('change', md.trim() ? md : null)
}
function commit() {
  if (editor) publish(editor.action(getMarkdown()))
  if (dirty) emit('commit')
}

// ---- «/» menu
type Item = { id: string, label: string, keywords: string, run: () => void }
const slash = reactive({ open: false, from: 0, to: 0, query: '', index: 0, top: 0, left: 0 })
let dismissedAt = -1
const run = (fn: (ctx: Parameters<Parameters<Editor['action']>[0]>[0]) => unknown) => editor?.action(fn)
const cmd = (key: unknown, payload?: unknown) => run(callCommand(key as never, payload as never))
const items = computed<Item[]>(() => [
  { id: 'text', label: t('editor.blocks.text'), keywords: 'paragraf text', run: () => cmd(turnIntoTextCommand.key) },
  { id: 'h1', label: t('editor.blocks.h1'), keywords: 'titol heading h1', run: () => cmd(wrapInHeadingCommand.key, 1) },
  { id: 'h2', label: t('editor.blocks.h2'), keywords: 'titol heading h2', run: () => cmd(wrapInHeadingCommand.key, 2) },
  { id: 'h3', label: t('editor.blocks.h3'), keywords: 'titol heading h3', run: () => cmd(wrapInHeadingCommand.key, 3) },
  { id: 'bullet', label: t('editor.blocks.bullet'), keywords: 'llista pics vinyetes', run: () => cmd(wrapInBulletListCommand.key) },
  { id: 'ordered', label: t('editor.blocks.ordered'), keywords: 'llista numerada', run: () => cmd(wrapInOrderedListCommand.key) },
  { id: 'task', label: t('editor.blocks.task'), keywords: 'llista comprovacio caselles tasques checklist', run: () => { cmd(wrapInBulletListCommand.key); setTask(false) } },
  { id: 'quote', label: t('editor.blocks.quote'), keywords: 'cita', run: () => cmd(wrapInBlockquoteCommand.key) },
  { id: 'code', label: t('editor.blocks.code'), keywords: 'codi', run: () => cmd(createCodeBlockCommand.key) },
  { id: 'divider', label: t('editor.blocks.divider'), keywords: 'separador linia', run: () => cmd(insertHrCommand.key) },
  { id: 'table', label: t('editor.blocks.table'), keywords: 'taula', run: () => cmd(insertTableCommand.key, { row: 3, col: 3 }) },
  { id: 'shortcuts', label: t('editor.shortcuts'), keywords: 'dreceres ajuda teclat', run: () => helpDialog.value?.showModal() },
])
const filtered = computed(() => {
  const q = fold(slash.query)
  return q ? items.value.filter(i => fold(i.label).includes(q) || i.keywords.includes(q)) : items.value
})
const listboxId = `${uid}-slash`
const optionId = (i: number) => `${uid}-opt-${i}`

function view(): EditorView | null {
  try { return editor?.action(ctx => ctx.get(editorViewCtx)) ?? null }
  catch { return null }
}
function syncAria() {
  const v = view()
  if (!v) return
  const open = slash.open && filtered.value.length > 0
  if (open) {
    v.dom.setAttribute('aria-controls', listboxId)
    v.dom.setAttribute('aria-activedescendant', optionId(slash.index))
  }
  else {
    v.dom.removeAttribute('aria-controls')
    v.dom.removeAttribute('aria-activedescendant')
  }
}
watch(() => [slash.open, slash.index, filtered.value.length], syncAria)
watch(() => slash.query, () => { slash.index = 0 })
watch(() => slash.open && filtered.value.length, (n, before) => {
  if (n && !before) announce.value = t('editor.slashOpen', { n })
})

function updateSlash(state: EditorState, v: EditorView) {
  const m = slashAt(state)
  if (!m || m.from === dismissedAt) { slash.open = false; return }
  if (dismissedAt !== -1 && m.from !== dismissedAt) dismissedAt = -1
  const box = wrap.value!.getBoundingClientRect()
  const at = v.coordsAtPos(m.from)
  Object.assign(slash, { open: true, from: m.from, to: m.to, query: m.query, top: at.bottom - box.top + 4, left: Math.max(0, Math.min(at.left - box.left, box.width - 256)) })
}
function choose(i: number) {
  const item = filtered.value[i]
  const v = view()
  if (!item || !v) return
  v.dispatch(v.state.tr.delete(slash.from, slash.to))
  slash.open = false
  item.run()
  v.focus()
  announce.value = t('editor.inserted', { what: item.label })
}

// ---- blocks
const blockPos = reactive({ top: 0, show: false, canUp: false, canDown: false })
const menuOpen = ref(false)
function updateBlock(state: EditorState, v: EditorView) {
  const b = blockAt(state.selection.$from)
  if (!b) { blockPos.show = false; return }
  const dom = v.nodeDOM(b.start) as HTMLElement | null
  const box = wrap.value!.getBoundingClientRect()
  const top = dom?.getBoundingClientRect ? dom.getBoundingClientRect().top : v.coordsAtPos(b.start + 1).top
  Object.assign(blockPos, { top: top - box.top, show: true, canUp: b.index > 0, canDown: b.index < b.count - 1 })
}
function act(make: (s: EditorState) => ReturnType<typeof moveBlock>, said: string) {
  const v = view()
  if (!v) return false
  const tr = make(v.state)
  if (!tr) { announce.value = t('editor.cannotMove'); return true }
  v.dispatch(tr)
  const b = blockAt(v.state.selection.$from)
  announce.value = b ? `${said} ${t('editor.position', { n: b.index + 1, of: b.count })}` : said
  return true
}
const up = () => act(s => moveBlock(s, -1), t('editor.movedUp'))
const down = () => act(s => moveBlock(s, 1), t('editor.movedDown'))
function fromMenu(fn: () => unknown) {
  menuOpen.value = false
  view()?.focus()
  fn()
}

// ---- task items
function setTask(checked: boolean | 'toggle') {
  const v = view()
  if (!v) return false
  const { $from } = v.state.selection
  for (let d = $from.depth; d > 0; d--) {
    const n = $from.node(d)
    if (n.type.name !== 'list_item') continue
    if (checked === 'toggle' && n.attrs.checked == null) return false
    const value = checked === 'toggle' ? !n.attrs.checked : checked
    v.dispatch(v.state.tr.setNodeMarkup($from.before(d), undefined, { ...n.attrs, checked: value }))
    if (checked === 'toggle') announce.value = value ? t('editor.checked') : t('editor.unchecked')
    return true
  }
  return false
}

// ---- links (Ctrl/⌘+K)
const linkUrl = ref('')
function openLink() {
  linkUrl.value = ''
  linkDialog.value?.showModal()
}
function applyLink() {
  const href = linkUrl.value.trim()
  linkDialog.value?.close()
  const v = view()
  if (!v) return
  v.focus()
  if (!/^(https?:\/\/|mailto:)/i.test(href)) return
  if (v.state.selection.empty) {
    const mark = v.state.schema.marks.link!.create({ href })
    v.dispatch(v.state.tr.insertText(href).addMark(v.state.selection.from, v.state.selection.from + href.length, mark))
  }
  else cmd(toggleLinkCommand.key, { href })
}

// ---- keyboard, before the presets' keymaps
const keys = $prose(() => new Plugin({
  key: new PluginKey('ws-keys'),
  props: {
    handleKeyDown(v, ev) {
      if (slash.open && filtered.value.length) {
        const n = filtered.value.length
        if (ev.key === 'ArrowDown') { slash.index = (slash.index + 1) % n; return true }
        if (ev.key === 'ArrowUp') { slash.index = (slash.index - 1 + n) % n; return true }
        if (ev.key === 'Enter' || ev.key === 'Tab') { choose(slash.index); return true }
        if (ev.key === 'Escape') { dismissedAt = slash.from; slash.open = false; return true }
      }
      const mod = ev.metaKey || ev.ctrlKey
      if (ev.altKey && ev.shiftKey && !mod && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) return ev.key === 'ArrowUp' ? up() : down()
      if (mod && !ev.altKey && ev.key.toLowerCase() === 's') { ev.preventDefault(); commit(); return true }
      if (mod && !ev.altKey && ev.key.toLowerCase() === 'k') { openLink(); return true }
      if (mod && ev.key === 'Enter') return setTask('toggle')
      // Esc leaves the editor (Tab indents inside lists and tables): the block button is next in the tab order.
      if (ev.key === 'Escape') { blockBtn.value?.focus(); return true }
      return false
    },
    handleDOMEvents: {
      // A click on the box of a task item (drawn before the text) checks it.
      mousedown(v, ev) {
        const li = (ev.target as HTMLElement).closest?.('li[data-item-type="task"]') as HTMLElement | null
        if (!li || ev.clientX > li.getBoundingClientRect().left + 4) return false
        const pos = v.posAtDOM(li, 0)
        const $pos = v.state.doc.resolve(pos)
        for (let d = $pos.depth; d > 0; d--) {
          const n = $pos.node(d)
          if (n.type.name === 'list_item' && n.attrs.checked != null) {
            v.dispatch(v.state.tr.setNodeMarkup($pos.before(d), undefined, { ...n.attrs, checked: !n.attrs.checked }))
            ev.preventDefault()
            return true
          }
        }
        return false
      },
    },
  },
  view: () => ({ update: (v) => { updateSlash(v.state, v); updateBlock(v.state, v) } }),
}))

onMounted(async () => {
  const start = props.source ? (props.format === 'plain' ? plainToMarkdown(props.source) : props.source) : ''
  editor = await Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, root.value!)
      ctx.set(defaultValueCtx, start)
      ctx.update(editorViewOptionsCtx, prev => ({
        ...prev,
        attributes: { 'role': 'textbox', 'aria-multiline': 'true', 'aria-label': props.label, 'aria-describedby': `${uid}-help`, 'class': 'be-doc md-body text-sm focus:outline-none' },
      }))
      ctx.update(remarkStringifyOptionsCtx, prev => ({ ...prev, bullet: '-' as const, rule: '-' as const }))
      ctx.get(listenerCtx).markdownUpdated((_ctx, markdown) => publish(markdown))
      ctx.set(block.key, { view: () => {
        const p = new BlockProvider({ ctx, content: grip.value!, getPlacement: () => 'left-start', getOffset: () => 4 })
        return { update: () => p.update(), destroy: () => p.destroy() }
      } })
    })
    .use(keys)
    .use(commonmark)
    .use(gfm)
    .use(history)
    .use(listener)
    .use(clipboard)
    .use(block)
    .create()
  baseline = editor.action(getMarkdown())
  ready.value = true
})
onBeforeUnmount(() => { editor?.destroy(); editor = null })

/** Leaving the editor (and its menus) commits the change. */
function onFocusOut(ev: FocusEvent) {
  const to = ev.relatedTarget as Node | null
  if (to && wrap.value?.contains(to)) return
  if (to && (linkDialog.value?.contains(to) || helpDialog.value?.contains(to))) return
  slash.open = false
  commit()
}
defineExpose({ focus: () => view()?.focus(), isDirty: () => dirty })
</script>

<template>
  <div ref="wrap" class="be-wrap relative rounded-field border border-[var(--field-line)] bg-base-100 pl-7 pr-10 py-2" @focusout="onFocusOut">
    <div ref="root" class="min-h-32" />
    <p v-if="!ready" class="text-sm muted">{{ t('editor.loading') }}</p>
    <p :id="`${uid}-help`" class="sr-only">{{ t('editor.help') }}</p>

    <!-- Mouse shortcut to drag a block; keyboard and touch use the block button. -->
    <span ref="grip" class="be-grip absolute cursor-grab select-none muted text-sm leading-none px-0.5" aria-hidden="true" :title="t('editor.drag')">⠿</span>

    <div v-if="blockPos.show" class="absolute right-1" :style="{ top: `${blockPos.top}px` }">
      <button
        ref="blockBtn" type="button" class="be-blockbtn btn btn-ghost btn-xs btn-square" :aria-label="t('editor.blockMenu')" :title="t('editor.blockMenu')"
        aria-haspopup="menu" :aria-expanded="menuOpen" :aria-controls="`${uid}-blockmenu`" @click="menuOpen = !menuOpen"
      >
        <AppIcon name="more" :size="16" />
      </button>
      <BlockMenu
        v-if="menuOpen" :id="`${uid}-blockmenu`" :can-up="blockPos.canUp" :can-down="blockPos.canDown" :items="items.filter(i => i.id !== 'shortcuts' && i.id !== 'divider' && i.id !== 'table')"
        @up="fromMenu(up)" @down="fromMenu(down)" @duplicate="fromMenu(() => act(duplicateBlock, t('editor.duplicated')))"
        @remove="fromMenu(() => act(deleteBlock, t('editor.removed')))" @turn="item => fromMenu(item.run)" @close="menuOpen = false; blockBtn?.focus()"
      />
    </div>

    <ul
      v-show="slash.open && filtered.length" :id="listboxId" role="listbox" :aria-label="t('editor.slashLabel')"
      class="absolute z-20 w-64 max-h-72 overflow-y-auto rounded-box border border-base-300 bg-base-100 shadow-lg p-1 text-sm"
      :style="{ top: `${slash.top}px`, left: `${slash.left}px` }"
    >
      <li
        v-for="(item, i) in filtered" :id="optionId(i)" :key="item.id" role="option" :aria-selected="i === slash.index"
        class="px-2 py-1.5 rounded-field cursor-pointer min-h-6" :class="i === slash.index ? 'bg-base-200 font-semibold' : ''"
        @mousedown.prevent="choose(i)"
      >
        {{ item.label }}
      </li>
    </ul>
    <p class="sr-only" role="status" aria-live="polite">{{ announce }}</p>

    <dialog ref="linkDialog" class="modal" :aria-label="t('editor.link')">
      <form class="modal-box flex flex-col gap-3" @submit.prevent="applyLink">
        <h2 class="section-title">{{ t('editor.link') }}</h2>
        <label class="form-control"><span class="label">{{ t('editor.linkUrl') }}</span><input v-model="linkUrl" type="url" required placeholder="https://" class="input input-sm w-full"></label>
        <div class="modal-action">
          <button type="button" class="btn btn-sm" @click="linkDialog?.close(); view()?.focus()">{{ t('common.cancel') }}</button>
          <button class="btn btn-sm btn-primary">{{ t('editor.linkApply') }}</button>
        </div>
      </form>
    </dialog>

    <dialog ref="helpDialog" class="modal" :aria-label="t('editor.shortcuts')" @close="view()?.focus()">
      <div class="modal-box flex flex-col gap-3">
        <h2 class="section-title">{{ t('editor.shortcuts') }}</h2>
        <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <template v-for="k in ['slash', 'move', 'menu', 'leave', 'save', 'bold', 'italic', 'link', 'check', 'undo', 'md']" :key="k">
            <dt class="font-mono whitespace-nowrap">{{ t(`editor.keys.${k}.keys`) }}</dt><dd>{{ t(`editor.keys.${k}.what`) }}</dd>
          </template>
        </dl>
        <div class="modal-action"><form method="dialog"><button class="btn btn-sm">{{ t('common.close') }}</button></form></div>
      </div>
    </dialog>
  </div>
</template>

<style>
.be-wrap:focus-within { outline: 2px solid var(--color-primary); outline-offset: 1px }
.be-wrap .be-blockbtn { opacity: 0 }
.be-wrap:focus-within .be-blockbtn, .be-wrap .be-blockbtn[aria-expanded="true"] { opacity: 1 }
.be-grip[data-show="false"] { display: none }
@media (pointer: coarse) {
  .be-wrap .be-blockbtn { opacity: 1 }
  .be-grip { display: none }
}
.be-doc li[data-item-type="task"] { list-style: none; position: relative }
.be-doc li[data-item-type="task"]::before {
  content: ''; position: absolute; left: -1.4em; top: .35em; width: 1em; height: 1em;
  border: 1.5px solid currentColor; border-radius: .2em; cursor: pointer;
}
.be-doc li[data-item-type="task"][data-checked="true"]::before {
  content: '✓'; font-size: .8em; line-height: 1.1em; text-align: center; background: var(--color-base-content); color: var(--color-base-100);
}
.be-doc li[data-item-type="task"][data-checked="true"] > p { text-decoration: line-through; opacity: .75 }
</style>
