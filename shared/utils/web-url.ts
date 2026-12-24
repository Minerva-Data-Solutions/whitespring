// The one rule for an address a client may be sent to (client-portal B29): a file version's website and, later, the
// project's links. The server never fetches it.

export const MAX_URL_LENGTH = 2000

/** The address as it will be shown and opened, or null: only http(s), with no user or password inside. */
export function webUrl(value: string): string | null {
  try {
    const url = new URL(value.trim())
    const web = (url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password
    return web && url.href.length <= MAX_URL_LENGTH ? url.href : null
  }
  catch {
    return null
  }
}
