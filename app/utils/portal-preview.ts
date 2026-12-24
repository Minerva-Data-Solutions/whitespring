// The team's preview of the client portal (client-portal B24–B26): the client's own pages in a frame of the Portal tab,
// at `?preview=live|draft`. These are the messages between the frame and the page that holds it.
import type { PortalKind } from '~/utils/portal-team'

export type PreviewView = 'live' | 'draft'
/** A team mark pressed inside the frame: change a draft or a section, or manage something published. */
export interface PreviewMark { action: 'edit' | 'manage', kind: PortalKind | 'file', id?: string }
export type FrameMessage = { portalPreview: PreviewMark }
/** To the frame: something changed, read again. */
export const PREVIEW_REFRESH = 'portal-preview-refresh'
