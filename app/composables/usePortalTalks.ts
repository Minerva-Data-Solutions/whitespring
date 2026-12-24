// The conversations of a project, shared by the page that lists them and the badge of its tab.
import type { PortalTalk } from '~/utils/portal-talks'

const key = (projectId: string) => `portal-talks:${projectId}`

export const usePortalTalks = (projectId: string) =>
  usePortalRead<PortalTalk[]>(`/api/v1/portal/projects/${projectId}/conversations`, { key: key(projectId), default: () => [] })

/** Opening a conversation reads its notices; the badge of the tab and the bell follow. */
export function useReadTalk(projectId: string) {
  // The team looking at the preview reads nothing for anybody (B26).
  if (usePreviewView()) return async (_type: PortalTalk['type'], _id: string) => {}
  const { unread } = useNotificationBell()
  return async (type: PortalTalk['type'], id: string) => {
    try {
      const { updated } = await $fetch<{ updated: number }>(`/api/v1/portal/conversations/${type}/${id}/read` as string, { method: 'POST' })
      if (!updated) return
      unread.value = Math.max(0, unread.value - updated)
      await refreshNuxtData(key(projectId))
    }
    catch (e) { console.error('[portal] mark conversation read failed', e) }
  }
}
