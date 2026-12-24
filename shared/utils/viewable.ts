// Which stored files are shown on screen instead of downloaded (client-portal): the type is the one read from the
// content at upload, never the file name.

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']
export const MAX_VIEW_IMAGE_BYTES = 10 * 1024 * 1024

export function viewableAs(file: { type: string, size: number }): 'image' | 'pdf' | null {
  if (file.type === 'application/pdf') return 'pdf'
  return IMAGE_TYPES.includes(file.type) && file.size <= MAX_VIEW_IMAGE_BYTES ? 'image' : null
}
