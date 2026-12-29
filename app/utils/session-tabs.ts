// A browser has one session for all its tabs (well-done, v0.49.0). When it ends, or someone signs in, a tab with
// somebody's work on screen loads its page again: nothing of who was there stays in it, nor is sent as someone else.
const tabs = import.meta.client && 'BroadcastChannel' in window ? new BroadcastChannel('whitespring-session') : null

export const tellSessionChanged = () => tabs?.postMessage('changed')
export const onSessionChanged = (run: () => void) => tabs?.addEventListener('message', run)
