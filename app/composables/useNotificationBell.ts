// The bell's state, shared with the phone menu (v0.36.3): its «Avisos» entry shows the same unread count and asks the
// bell to open once the menu has closed (the header is inert while the menu is open).

export const unreadCountKey = (base: string) => `unread-count:${base}`

/**
 * The server's unread total, not what is unread in one page of notices: the same count a push puts on the app icon. The
 * portal's also says how many conversations of each project have something unread. One read, shared by all who show it.
 */
export const useUnreadCount = (base: string) =>
  useRead<{ unread: number, conversations?: Record<string, number> }>(`${base}/notifications/unread-count`, { key: unreadCountKey(base) })

export function useNotificationBell() {
  const unread = useState('notify.unread', () => 0)
  /** Bumped to ask the bell to open and take focus. */
  const summon = useState('notify.summon', () => 0)
  return { unread, summon, show: () => { summon.value++ } }
}
