// The views of the project page, as named in its address (`?tab=`). Older names stay valid: links in notices, mails
// and bookmarks were sent with them.
export const PROJECT_TABS = ['tasks', 'board', 'milestones', 'chain', 'wellDone', 'portal', 'tracking', 'automations', 'settings'] as const
export type ProjectTab = typeof PROJECT_TABS[number]

const OLD_NAMES: Record<string, ProjectTab> = {
  details: 'settings', edit: 'settings', list: 'tasks',
  hours: 'tracking', summary: 'tracking', economics: 'tracking', finance: 'tracking', contract: 'tracking', budget: 'tracking',
  // v0.48.0: everything of the «Client» tabs lives in «Portal».
  updates: 'portal', deliverables: 'portal', requests: 'portal', clientDocs: 'portal', portalCard: 'portal',
}

export const projectTab = (name: string): ProjectTab | null =>
  Object.hasOwn(OLD_NAMES, name) ? OLD_NAMES[name]! : PROJECT_TABS.find(t => t === name) ?? null
