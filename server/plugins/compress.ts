// Pages and API answers go out compressed (v0.46.0): nothing in front of Node is asked to do it, so every installation
// gets it. The static files already have their build-time copies (`compressPublicAssets`). It also gives the app's texts
// (`/_i18n/<hash>/…`, the same for everyone) a year in the browser when their address names this build's content.
import { ServerResponse } from 'node:http'
import { appTextsPath } from '../../shared/utils/app-texts'
import { compressBody, encodingFor, textOf } from '../utils/compress'

export default defineNitroPlugin((nitro) => {
  const texts = [appTextsPath('ca'), appTextsPath('en')]
  nitro.hooks.hook('beforeResponse', async (event, response) => {
    // Rendering a page calls the API inside this process: those answers never reach the network.
    if (!(event.node.res instanceof ServerResponse) || response.body instanceof Error) return
    const kept = texts.includes(event.path)
    if (kept) setHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable')
    if (getResponseHeader(event, 'content-encoding') || getResponseHeader(event, 'content-length')) return
    const text = textOf(response.body)
    if (text === null) return
    appendResponseHeader(event, 'Vary', 'Accept-Encoding')
    // A page of another site must not learn anything from how well an answer compresses (BREACH).
    const encoding = getRequestHeader(event, 'sec-fetch-site') === 'cross-site' ? null : encodingFor(getRequestHeader(event, 'accept-encoding'))
    if (!encoding) return
    if (!getResponseHeader(event, 'content-type')) setHeader(event, 'Content-Type', typeof response.body === 'string' ? 'text/html' : 'application/json')
    setHeader(event, 'Content-Encoding', encoding)
    response.body = await compressBody(text, encoding, kept ? 9 : 4)
  })
})
