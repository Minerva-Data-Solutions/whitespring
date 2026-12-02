// The number on the installed app's icon (Badging API: iOS and iPadOS home-screen apps, macOS, Windows). Where the
// platform has no badge nothing happens; a refusal (e.g. no notification permission on iOS) is not an error to show.
export function setAppBadge(count: number) {
  if (typeof navigator === 'undefined' || !('setAppBadge' in navigator)) return
  const done = count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge()
  done.catch(() => {})
}
