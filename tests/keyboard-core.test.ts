// keyboard-first OR-3: the shortcut registry's guard (decisions 03 and 07), the labels (⌘ or Ctrl) and the dates and
// estimates typed in the keyboard pickers. Pure functions: no browser, no database.
import { describe, expect, it } from 'vitest'
import { chordOf, groupRows, helpRows, isSingleKey, keyGroup, resolveShortcut, shortcutMatches, type KeyContext, type KeyFacts, type Shortcut } from '../app/utils/shortcuts'
import { parseDueInput } from '../shared/utils/due-input'
import { parseEstimateInput } from '../shared/utils/estimate-input'
import { ariaKeyshortcuts, keyPlatform, shortcutLabel } from '../shared/utils/shortcut-label'

const key = (k: string, over: Partial<KeyFacts> = {}): KeyFacts => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...over })
const ctx = (over: Partial<KeyContext> = {}): KeyContext => ({ typing: false, singleKey: true, defaultPrevented: false, activatable: false, ...over })
const sc = (name: string, keys: string[], over: Partial<Shortcut> = {}): Shortcut => ({ name, keys, scope: 'global', group: 'general', label: name, run: () => {}, ...over })
const ran = (list: Shortcut[], chord: string | null, c: KeyContext = ctx(), pending: string | null = null) => {
  const r = resolveShortcut(list, chord!, c, pending)
  return r.kind === 'run' ? r.shortcut.name : r.kind
}

describe('chords (decision 07: Caps Lock, / with Shift, ⌘ or Ctrl)', () => {
  it('letters ignore case: Caps Lock and Shift give the same chord', () => {
    expect(chordOf(key('s'))).toBe('s')
    expect(chordOf(key('S'))).toBe('s') // Caps Lock
    expect(chordOf(key('S', { shiftKey: true }))).toBe('s')
  })
  it('/ counts with Shift (Shift+7 on a Catalan Mac) and ? is its own key', () => {
    expect(chordOf(key('/', { code: 'Digit7', shiftKey: true }))).toBe('/')
    expect(chordOf(key('/', { code: 'Slash' }))).toBe('/')
    expect(chordOf(key('?', { code: 'Slash', shiftKey: true }))).toBe('?')
    expect(chordOf(key('?', { code: 'Minus', shiftKey: true }))).toBe('?')
  })
  it('⌘ and Ctrl are both «mod»; Shift counts next to them and for named keys', () => {
    expect(chordOf(key('k', { metaKey: true }))).toBe('mod+k')
    expect(chordOf(key('K', { ctrlKey: true }))).toBe('mod+k')
    expect(chordOf(key('z', { metaKey: true, shiftKey: true }))).toBe('mod+shift+z')
    expect(chordOf(key('ArrowDown', { shiftKey: true }))).toBe('shift+arrowdown')
    expect(chordOf(key('Enter'))).toBe('enter')
    expect(chordOf(key(' '))).toBe('space')
  })
  it('lone modifiers, dead keys and composition are no chord', () => {
    expect(chordOf(key('Shift', { shiftKey: true }))).toBeNull()
    expect(chordOf(key('Dead'))).toBeNull()
    expect(chordOf(key('a', { isComposing: true }))).toBeNull()
  })
  it('single-key bindings are letters, symbols and sequences; chords, arrows, Enter and Esc are not', () => {
    for (const b of ['s', '/', '?', 'g a']) expect(isSingleKey(b), b).toBe(true)
    for (const b of ['mod+k', 'mod+z', 'arrowdown', 'shift+arrowdown', 'enter', 'escape']) expect(isSingleKey(b), b).toBe(false)
  })
})

describe('the guard (behaviours 5 and 6)', () => {
  const palette = sc('palette', ['mod+k', '/'], { inFields: true, anywhere: true })
  const timer = sc('timer', ['t'])
  const weeks = sc('weeks', ['arrowleft', 'arrowright', 'w'])
  const list = [palette, timer, weeks]

  it('never takes a letter or / from a field; ⌘K does work there, unless the field used it (the editor\'s link)', () => {
    expect(ran(list, 't', ctx({ typing: true }))).toBe('none')
    expect(ran(list, '/', ctx({ typing: true }))).toBe('none')
    expect(ran(list, 'mod+k', ctx({ typing: true }))).toBe('palette')
    expect(ran(list, 'mod+k', ctx({ typing: true, defaultPrevented: true }))).toBe('none')
  })
  it('with a dialog open only ⌘K/⌘J and the dialog\'s own scope run', () => {
    const sheet = sc('sheet.status', ['s'], { scope: 'sheet' })
    expect(ran([...list, sheet], 't', ctx({ dialog: null }))).toBe('none')
    expect(ran([...list, sheet], 'mod+k', ctx({ dialog: null }))).toBe('palette')
    expect(ran([...list, sheet], '/', ctx({ dialog: null })), 'the single-key alternative is not «anywhere»').toBe('none')
    expect(ran([...list, sheet], 's', ctx({ dialog: 'sheet' }))).toBe('sheet.status')
    expect(ran([...list, sheet], 's', ctx({ dialog: null }))).toBe('none')
    expect(ran([...list, sheet], 's'), 'the sheet\'s keys need the sheet').toBe('none')
  })
  it('«Dreceres d\'una tecla» off: no letter, /, ? or g sequence; ⌘K and the arrows still work', () => {
    const go = sc('go.today', ['g a'])
    const off = ctx({ singleKey: false })
    expect(ran([...list, go], 't', off)).toBe('none')
    expect(ran([...list, go], '/', off)).toBe('none')
    expect(ran([...list, go], 'w', off)).toBe('none')
    expect(ran([...list, go], 'g', off), 'g does not start a sequence').toBe('none')
    expect(ran([...list, go], 'mod+k', off)).toBe('palette')
    expect(ran([...list, go], 'arrowleft', off)).toBe('weeks')
  })
  it('a list\'s key wins over the global one only while it applies (a current task)', () => {
    let current = false
    const taskTimer = sc('task.timer', ['t'], { scope: 'list', when: () => current })
    expect(ran([timer, taskTimer], 't')).toBe('timer')
    current = true
    expect(ran([timer, taskTimer], 't')).toBe('task.timer')
    expect(ran([taskTimer, timer], 't'), 'whatever the order of registration').toBe('task.timer')
  })
  it('the latest registered wins within a scope', () => {
    expect(ran([sc('a', ['x'], { scope: 'list' }), sc('b', ['x'], { scope: 'list' })], 'x')).toBe('b')
  })
  it('Enter on a link or a button is theirs', () => {
    const open = sc('task.open', ['enter'], { scope: 'list' })
    expect(ran([open], 'enter')).toBe('task.open')
    expect(ran([open], 'enter', ctx({ activatable: true }))).toBe('none')
  })
  it('a key someone already handled is left alone', () => {
    expect(ran(list, 'arrowleft', ctx({ defaultPrevented: true }))).toBe('none')
  })
  it('help-only entries never run', () => {
    expect(ran([sc('editor', ['/'], { run: undefined })], '/')).toBe('none')
  })
})

describe('sequences (g + letter)', () => {
  const list = [sc('go.today', ['g a']), sc('go.tasks', ['g t']), sc('timer', ['t'])]
  it('g waits for the next key; g t goes to Tasks instead of the timer', () => {
    expect(resolveShortcut(list, 'g', ctx(), null)).toEqual({ kind: 'prefix', prefix: 'g' })
    expect(ran(list, 't', ctx(), 'g')).toBe('go.tasks')
    expect(ran(list, 't', ctx(), null)).toBe('timer')
  })
  it('a key that completes nothing is dropped; a ⌘ chord still works', () => {
    expect(ran(list, 'x', ctx(), 'g')).toBe('drop')
    expect(ran([...list, sc('palette', ['mod+k'], { inFields: true, anywhere: true })], 'mod+k', ctx(), 'g')).toBe('palette')
  })
  it('Caps Lock does not break a sequence', () => {
    expect(ran(list, chordOf(key('T')), ctx(), chordOf(key('G')))).toBe('go.tasks')
  })
})

describe('the help\'s rows (the ? dialog and the /shortcuts page)', () => {
  const only = (name: string, keys: string[], over: Partial<Shortcut> = {}) => sc(name, keys, { run: undefined, ...over })
  const boardHelp = only('board.move', ['arrowup arrowdown arrowleft arrowright'], { scope: 'list', group: 'lists' })
  const listHelp = only('list.move', ['arrowdown arrowup', 'j k'], { scope: 'list', group: 'lists' })
  it('a help-only list row gives way to a live list entry of its group that shares a key', () => {
    const liveList = sc('list.move', ['arrowdown', 'arrowup', 'j', 'k'], { scope: 'list', group: 'lists' })
    expect(helpRows([liveList, boardHelp]).map(s => s.name)).toEqual(['list.move'])
    // Nothing live: both are listed.
    expect(helpRows([listHelp, boardHelp]).map(s => s.name)).toEqual(['list.move', 'board.move'])
  })
  it('other help-only rows stay: the week\'s ← → do not hide the planning grid\'s or Today\'s', () => {
    const weeks = sc('weeks', ['arrowleft', 'arrowright', 'w'], { group: 'planning' })
    const grid = only('moveBlock', ['arrowup arrowdown arrowleft arrowright'], { group: 'planning' })
    const today = only('today.moveBlock', ['arrowleft arrowright'], { group: 'planning' })
    expect(helpRows([weeks, grid, today]).map(s => s.name)).toEqual(['weeks', 'moveBlock', 'today.moveBlock'])
  })
  it('the search: one character is a key, longer is what it does, a picker\'s words or a key as written', () => {
    const label = (b: string) => shortcutLabel(b, 'mac')
    const status = sc('task.status', ['s'], { group: 'task', label: 'Canvia l\'estat' })
    const palette = sc('palette', ['mod+k', '/'], { label: 'Obre la paleta' })
    const goTasks = sc('go.t', ['g t'], { group: 'goTo', label: 'Tasques' })
    const due = only('picker.due', [], { group: 'pickers', label: 'Venciment', typed: ['avui', 'demà', 'cap'] })
    expect(shortcutMatches(status, 's', label)).toBe(true)
    expect(shortcutMatches(status, 'S', label)).toBe(true)
    expect(shortcutMatches(palette, 's', label)).toBe(false)
    expect(shortcutMatches(goTasks, 't', label), 'the t of g t').toBe(true)
    expect(shortcutMatches(palette, 'k', label), 'k alone is not ⌘K').toBe(false)
    expect(shortcutMatches(status, 'ESTAT', label)).toBe(true)
    expect(shortcutMatches(palette, '⌘k', label)).toBe(true)
    expect(shortcutMatches(palette, 'ctrl+k', label)).toBe(true)
    expect(shortcutMatches(goTasks, 'g t', label)).toBe(true)
    expect(shortcutMatches(due, 'dema', label), 'accents do not matter').toBe(true)
    expect(shortcutMatches(due, '', label)).toBe(true)
  })
  it('groups keep the help\'s order and leave out empty ones', () => {
    const rows = [sc('a', ['x'], { group: 'selection' }), sc('b', ['c']), only('c', [], { group: 'pickers' })]
    expect(groupRows(rows).map(g => g.group)).toEqual(['general', 'pickers', 'selection'])
  })
  it('the drawn keyboard: a key takes the tone of lists, then a task\'s letters, then the rest', () => {
    const rows = [
      sc('timer', ['t']), sc('go.a', ['g a'], { group: 'goTo' }), only('task.assignee', ['a'], { group: 'task' }),
      only('task.timer', ['t'], { group: 'task' }), only('list.move', ['arrowdown arrowup', 'j k'], { scope: 'list', group: 'lists' }),
      only('sheet.next', ['j k'], { scope: 'sheet', group: 'task' }), sc('palette', ['mod+k', '/']), only('editor.format', ['mod+b'], { group: 'editor' }),
    ]
    expect(keyGroup(rows, 't')).toBe('task')
    expect(keyGroup(rows, 'a')).toBe('task')
    expect(keyGroup(rows, 'g')).toBe('goTo')
    expect(keyGroup(rows, 'j')).toBe('lists')
    expect(keyGroup(rows, '/')).toBe('general')
    expect(keyGroup(rows, 'b'), '⌘B does not make B a shortcut').toBeNull()
    expect(keyGroup(rows, 'q')).toBeNull()
  })
})

describe('labels (decision 07: ⌘ on a Mac, Ctrl elsewhere)', () => {
  it('knows a Mac (and iPad, iPhone) from the rest', () => {
    expect(keyPlatform({ platform: 'MacIntel' })).toBe('mac')
    expect(keyPlatform({ userAgentData: { platform: 'macOS' } })).toBe('mac')
    expect(keyPlatform({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' })).toBe('mac')
    expect(keyPlatform({ platform: 'Win32', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' })).toBe('other')
    expect(keyPlatform({ userAgentData: { platform: 'Linux' }, platform: 'Linux x86_64' })).toBe('other')
    expect(keyPlatform(null)).toBe('other')
  })
  it('writes chords the way each keyboard shows them', () => {
    expect(shortcutLabel('mod+k', 'mac')).toBe('⌘K')
    expect(shortcutLabel('mod+k', 'other')).toBe('Ctrl+K')
    expect(shortcutLabel('mod+z', 'other')).toBe('Ctrl+Z')
    expect(shortcutLabel('shift+arrowdown', 'mac')).toBe('⇧↓')
    expect(shortcutLabel('shift+arrowdown', 'other')).toBe('Maj+↓')
    expect(shortcutLabel('g a', 'other')).toBe('g a')
    expect(shortcutLabel('s', 'mac')).toBe('s')
    expect(shortcutLabel('?', 'mac')).toBe('?')
    expect(shortcutLabel('escape', 'mac')).toBe('Esc')
    expect(shortcutLabel('enter', 'other')).toBe('Enter')
  })
  it('gives aria-keyshortcuts its own names, and leaves sequences out', () => {
    expect(ariaKeyshortcuts('mod+k', 'mac')).toBe('Meta+K')
    expect(ariaKeyshortcuts(['mod+k', '/'], 'other')).toBe('Control+K /')
    expect(ariaKeyshortcuts('shift+arrowdown', 'other')).toBe('Shift+ArrowDown')
    expect(ariaKeyshortcuts('s', 'mac')).toBe('S')
    expect(ariaKeyshortcuts('g a', 'mac')).toBe('')
  })
})

describe('typed due dates (spec: «Dates escrites al selector de venciment»)', () => {
  const MON = '2026-12-07' // a Monday
  const FRI = '2026-12-11'
  it('avui, demà (with or without the accent), cap', () => {
    expect(parseDueInput('avui', MON)).toBe(MON)
    expect(parseDueInput('demà', MON)).toBe('2026-12-08')
    expect(parseDueInput(' Dema ', MON)).toBe('2026-12-08')
    expect(parseDueInput('cap', MON)).toBeNull()
    expect(parseDueInput('CAP', MON)).toBeNull()
  })
  it('a weekday is the next one, never today', () => {
    expect(parseDueInput('divendres', MON)).toBe(FRI)
    expect(parseDueInput('dv', MON)).toBe(FRI)
    expect(parseDueInput('dv.', MON)).toBe(FRI)
    expect(parseDueInput('dilluns', MON)).toBe('2026-12-14')
    expect(parseDueInput('dl', MON)).toBe('2026-12-14')
    expect(parseDueInput('dt', MON)).toBe('2026-12-08')
    expect(parseDueInput('dc', MON)).toBe('2026-12-09')
    expect(parseDueInput('dj', MON)).toBe('2026-12-10')
    expect(parseDueInput('ds', MON)).toBe('2026-12-12')
    expect(parseDueInput('dg', MON)).toBe('2026-12-13')
    expect(parseDueInput('Diumenge', FRI)).toBe('2026-12-13')
    expect(parseDueInput('divendres', FRI)).toBe('2026-12-18')
  })
  it('d/m is the next time that day comes; d/m/aaaa is that day', () => {
    expect(parseDueInput('15/12', MON)).toBe('2026-12-15')
    expect(parseDueInput('7/12', MON), 'today counts').toBe(MON)
    expect(parseDueInput('5/1', MON), 'January is next year').toBe('2027-01-05')
    expect(parseDueInput('1/12', MON), 'a day already gone is next year').toBe('2027-12-01')
    expect(parseDueInput('3/2/2027', MON)).toBe('2027-02-03')
    expect(parseDueInput('3.2.2027', MON)).toBe('2027-02-03')
    expect(parseDueInput('1/1/2025', MON), 'a past date written in full is kept').toBe('2025-01-01')
    expect(parseDueInput('2027-03-04', MON)).toBe('2027-03-04')
  })
  it('29/2 waits for a leap year; days that do not exist are invalid', () => {
    expect(parseDueInput('29/2', MON)).toBe('2028-02-29')
    expect(parseDueInput('31/2/2027', MON)).toBe('invalid')
    expect(parseDueInput('32/1', MON)).toBe('invalid')
    expect(parseDueInput('0/5', MON)).toBe('invalid')
    expect(parseDueInput('15/13', MON)).toBe('invalid')
  })
  it('anything else is invalid (never a guess)', () => {
    for (const s of ['', '  ', 'demà passat', 'div', 'divendre', 'next friday', '15', '15/12/26', 'dm']) expect(parseDueInput(s, MON), s).toBe('invalid')
  })
  it('crosses a year end', () => {
    expect(parseDueInput('demà', '2026-12-31')).toBe('2027-01-01')
    expect(parseDueInput('dl', '2026-12-31')).toBe('2027-01-04')
  })
})

describe('typed estimates', () => {
  it('hours by default, with a comma or a point', () => {
    expect(parseEstimateInput('2')).toBe(120)
    expect(parseEstimateInput('1,5')).toBe(90)
    expect(parseEstimateInput('1.25')).toBe(75)
    expect(parseEstimateInput('2 h')).toBe(120)
    expect(parseEstimateInput('3 hores')).toBe(180)
  })
  it('h:mm, «1 h 30», minutes', () => {
    expect(parseEstimateInput('1:30')).toBe(90)
    expect(parseEstimateInput('1h30')).toBe(90)
    expect(parseEstimateInput('1 h 30 min')).toBe(90)
    expect(parseEstimateInput('45 min')).toBe(45)
    expect(parseEstimateInput('45m')).toBe(45)
    expect(parseEstimateInput('0')).toBe(0)
  })
  it('cap clears; the rest is invalid', () => {
    expect(parseEstimateInput('cap')).toBeNull()
    for (const s of ['', 'molt', '-1', '1:75', '2000 h', '1,5,5']) expect(parseEstimateInput(s), s).toBe('invalid')
  })
})
