// The team's portal preview frames the client's pages of this same app (client-portal B24). Nothing else is framed, and
// nobody else may frame even these.
export default defineEventHandler((event) => {
  const url = getRequestURL(event)
  if (url.pathname.startsWith('/portal/projects/') && url.searchParams.has('preview')) setResponseHeader(event, 'X-Frame-Options', 'SAMEORIGIN')
})
