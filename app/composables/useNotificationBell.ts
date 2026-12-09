// The bell's state, shared with the phone menu (v0.36.3): its «Avisos» entry shows the same unread count and asks the
// bell to open once the menu has closed (the header is inert while the menu is open).
export function useNotificationBell() {
  const unread = useState('notify.unread', () => 0)
  /** Bumped to ask the bell to open and take focus. */
  const summon = useState('notify.summon', () => 0)
  return { unread, summon, show: () => { summon.value++ } }
}
