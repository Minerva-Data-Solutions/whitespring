// What waits for this person (new client requests, proposals to decide, unread conversations), as the API counts
// it. The navigation shows it as badges; nothing is counted in the browser.
export interface Attention { requests: number, proposals: number, conversations: number }

export function useAttention() {
  const counts = useState<Attention | null>('attention', () => null)
  const api = useApi()
  async function refresh() {
    try { counts.value = await api<Attention>('/api/v1/me/attention') }
    // Counts that cannot be refreshed are taken away rather than left looking current: no badge is honest, an old
    // number is not. The pages themselves report their own errors.
    catch (e) {
      counts.value = null
      console.error('[attention] refresh failed', errorCode(e))
    }
  }
  return { counts, refresh }
}
